import { Collapsible } from '@base-ui/react/collapsible'
import type { ReactNode } from 'react'
import type { Snapshot, Thread } from '../review/use-review'
import { EvidenceDetails, ReviewButton } from '../ui/review-controls'
import { headingClass, pickPrompt, sectionClass, targetName } from './comment-composer'
import type { Pick } from './comment-composer'

type Replacement = {
  body: string | undefined
  pick: Pick | null
  canConfirm: boolean
  onConfirm: () => void
  onCancel: () => void
}

type ThreadPanelProps = {
  review: Snapshot | undefined
  draft: { type: 'comment', content: ReactNode } | { type: 'replacement', replacement: Replacement }
  notice: string
  pending: boolean
  selected: string
  attachment: string
  showEmpty: boolean
  canWrite: boolean
  canReplace: boolean
  onClose: () => void
  onCopy: (reference: string) => void
  onReveal: (thread: Thread) => void
  onReplace: (thread: Thread) => void
  onLifecycle: (thread: Thread) => void
}

export function ThreadPanel({ review, draft, notice, pending, selected, attachment, showEmpty,
                              canWrite, canReplace, onClose, onCopy, onReveal, onReplace, onLifecycle }: ThreadPanelProps) {
  return <Collapsible.Panel id="threads" render={<aside aria-label="Threads" />}
    className="min-h-0 w-[clamp(15rem,29vw,21rem)] overflow-auto scroll-auto scroll-p-2 rounded-xl border border-solid border-border bg-panel px-3 py-2 text-[.875rem] [grid-area:threads] [overflow-wrap:anywhere] narrow:max-h-[clamp(7rem,calc(var(--shell-height)*.38),20rem)] narrow:w-full">
    <header className="flex flex-wrap items-center justify-between">
      <h1 className={headingClass}>Threads</h1>
      <ReviewButton onClick={onClose}>Hide threads</ReviewButton>
    </header>
    {draft.type === 'replacement'
      ? <ReplacementDraft {...draft.replacement} pending={pending} />
      : draft.content}
    {notice && <p className="my-2" role="alert">{notice}</p>}
    {showEmpty && <p className="my-2">No threads yet.</p>}
    {review?.threads.map(thread => {
      const reference = review.review + '/' + thread.thread
      return <article className={sectionClass} key={thread.thread}>
        <h2 className={headingClass}>{targetName(thread.original_target)}</h2>
        <span>{thread.lifecycle === 'open' ? 'Open' : 'Resolved'}</span>
        <blockquote className="mx-0 my-2 whitespace-pre-wrap">{thread.body}</blockquote>
        <EvidenceDetails label="Original target">
          <p className="my-2">Revision {thread.original_revision}</p>
          <p className="my-2">{thread.original_target.before} <b>{thread.original_target.quote}</b> {thread.original_target.after}</p>
          {thread.original_target.incomplete && <span>Target evidence incomplete</span>}
          {thread.original_target.truncated && <span>Target evidence truncated</span>}
        </EvidenceDetails>
        <EvidenceDetails label="Current attachment">
          <p className="my-2">{targetName(thread.current_target)}</p>
          <p className="my-2">Revision {thread.current_revision}</p>
        </EvidenceDetails>
        <code className="mt-2 block select-all" data-testid="reference">{reference}</code>
        <ReviewButton onClick={() => onCopy(reference)}>Copy reference</ReviewButton>
        <ReviewButton onClick={() => onReveal(thread)}>Reveal</ReviewButton>
        <ReviewButton disabled={!canReplace} onClick={() => onReplace(thread)}>Replace attachment</ReviewButton>
        <ReviewButton disabled={!canWrite || pending} onClick={() => onLifecycle(thread)}>
          {thread.lifecycle === 'open' ? 'Resolve' : 'Reopen'}
        </ReviewButton>
        {selected === thread.thread && <p aria-live="polite"
          className={attachment === 'Attached' ? 'my-2 text-success' : 'my-2 text-warning'}>
          {attachment || 'Target unavailable'}
        </p>}
      </article>
    })}
  </Collapsible.Panel>
}

function ReplacementDraft({ body, pick, canConfirm, pending, onConfirm, onCancel }: Replacement & { pending: boolean }) {
  return <section aria-label="Replacement attachment" className={sectionClass}>
    <h2 className={headingClass}>Replace attachment</h2>
    <blockquote className="mx-0 my-2 whitespace-pre-wrap">{body}</blockquote>
    <p className="my-2">{pick ? targetName(pick.target) : pickPrompt}</p>
    {pick?.target.incomplete && <p className="my-2">Target evidence incomplete</p>}
    {pick?.target.truncated && <p className="my-2">Target evidence truncated</p>}
    <ReviewButton disabled={!canConfirm} onClick={onConfirm}>Confirm replacement</ReviewButton>
    <ReviewButton disabled={pending} onClick={onCancel}>Cancel replacement</ReviewButton>
  </section>
}
