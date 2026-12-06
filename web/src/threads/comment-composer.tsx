import { useRef, useState } from 'react'
import { isRecord, validTarget } from '../preview/preview-protocol'
import type { Target } from '../preview/preview-protocol'
import { EvidenceDetails, ReviewButton } from '../ui/review-controls'
import { writeReview } from '../review/use-review'
import { commentLimit, useDraft } from './draft-storage'

export type Pick = { revision: string, target: Target }
type Attempt = Pick & { attempt: string, body: string }
type Draft = { body: string, attempt?: Attempt }
const emptyDraft: Draft = { body: '' }
export const pickPrompt = 'Pick a target in the current preview.'
export const composerField = 'block w-full rounded-[6px] border border-solid border-border bg-field ' +
  'px-2.5 py-2 text-base text-ink placeholder:text-muted'
export const composerActions = 'flex flex-wrap items-center justify-end gap-1 phone:[&>button:last-child]:w-full'

export function targetName(target: Target) {
  if ('anchor' in target) return target.label || target.anchor
  if (target.kind === 'range') return target.label || target.quote
  return target.label || target.tag
}

function parseDraft(value: unknown): Draft {
  if (!isRecord(value) || typeof value.body !== 'string') return emptyDraft
  const attempt = value.attempt
  if (isRecord(attempt) && validTarget(attempt.target) && typeof attempt.revision === 'string' &&
      typeof attempt.attempt === 'string' && attempt.body === value.body) {
    return { body: value.body, attempt: { target: attempt.target, revision: attempt.revision,
      attempt: attempt.attempt, body: value.body } }
  }
  return { body: value.body }
}

type ComposerOptions = {
  pick: Pick | null
  clearPick: () => void
  onPosted: (thread: string | null) => void
  refresh: () => Promise<unknown>
  reportUnavailable: () => void
}

export function useCommentComposer({ pick, clearPick, onPosted, refresh, reportUnavailable }: ComposerOptions) {
  const [{ body, attempt }, update] = useDraft('comment', parseDraft, emptyDraft)
  const [manualLabel, setManualLabel] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const posting = useRef(false)
  const excess = Array.from(body).length - commentLimit
  const canSubmit = !pending && (!!attempt || (!!pick && !!body.trim() && excess <= 0))

  async function submit() {
    if (!canSubmit || posting.current) return
    const label = manualLabel.trim()
    const payload = attempt ?? (pick && {
      attempt: crypto.randomUUID(), body, revision: pick.revision,
      target: label ? { ...pick.target, label, incomplete: true as const } : pick.target,
    })
    if (!payload) return
    posting.current = true
    setPending(true)
    setNotice('')
    update(() => ({ body, attempt: payload }))
    try {
      const response = await writeReview('/threads', payload)
      if (response.status === 409) {
        update(() => ({ body }))
        clearPick()
        setNotice(pickPrompt)
        await refresh().catch(reportUnavailable)
      } else if (!response.ok) {
        setNotice('Could not save the comment.')
        if (response.status >= 400 && response.status < 500) update(() => ({ body }))
      } else {
        const next: unknown = await response.json()
        update(() => emptyDraft)
        clearPick()
        await refresh().catch(reportUnavailable)
        onPosted(isRecord(next) && typeof next.thread === 'string' ? next.thread : null)
      }
    } catch {
      setNotice('Submission unconfirmed. Retry this comment.')
    } finally {
      posting.current = false
      setPending(false)
    }
  }

  return {
    attempt, body, canSubmit, excess, manualLabel, notice, pending, readOnly: !!attempt || pending,
    setBody: (body: string) => update(() => ({ body })),
    resetTarget: () => { setManualLabel(''); setNotice('') },
    setManualLabel: (value: string) => setManualLabel(Array.from(value).slice(0, 256).join('')),
    submit, target: attempt?.target ?? pick?.target,
  }
}

type CommentComposerProps = {
  composer: ReturnType<typeof useCommentComposer>
  scrollClass: string
  onPick: () => void
}

export function CommentComposer({ composer, scrollClass, onPick }: CommentComposerProps) {
  const { target, body, manualLabel, readOnly, excess, attempt, canSubmit, notice,
    setBody, setManualLabel, submit } = composer
  return <>
    <div className={scrollClass}>
      {target ? <>
        <p className="m-0 rounded-[6px] bg-field px-2.5 py-2 text-[.8rem]">{target.quote || targetName(target)}</p>
        <EvidenceDetails label="Target context">
          <p className="mx-2 my-1 text-[.8rem]">{target.before} <b>{target.quote}</b> {target.after}</p>
        </EvidenceDetails>
      </> : <ReviewButton onClick={onPick}>Pick a target</ReviewButton>}
      {target?.incomplete && <p className="my-1 text-xs text-muted">Target evidence incomplete</p>}
      {target && (target.incomplete || (!target.label && !target.quote)) &&
        <label>Reviewer label (optional)
          <input className={composerField + ' mt-1'} value={manualLabel} readOnly={readOnly}
            onChange={event => setManualLabel(event.target.value)} />
        </label>}
      {target?.truncated && <p className="my-1 text-xs text-muted">Target evidence truncated</p>}
    </div>
    <form className="shrink-0 space-y-1.5 border-0 border-t border-solid border-border px-[11px] py-2"
      onSubmit={event => { event.preventDefault(); void submit() }}>
      {notice && <p role="alert" className="my-1 text-xs">{notice}</p>}
      <textarea aria-label="Comment" aria-describedby={excess > 0 ? 'comment-limit' : undefined} aria-invalid={excess > 0}
        className={composerField + ' min-h-11 max-h-[90px] resize-y'} value={body} readOnly={readOnly} rows={2}
        placeholder="Write a comment…" onChange={event => setBody(event.target.value)} />
      {excess > 0 && <small id="comment-limit" className="block text-muted">
        Remove {excess} {excess === 1 ? 'character' : 'characters'} to post.
      </small>}
      <div className={composerActions}>
        <ReviewButton type="submit" primary disabled={!canSubmit}>
          {attempt ? 'Retry comment' : 'Post comment'}
        </ReviewButton>
      </div>
    </form>
  </>
}
