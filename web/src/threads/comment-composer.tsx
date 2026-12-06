import { useState } from 'react'
import type { Target } from '../preview/preview-protocol'
import { EvidenceDetails, ReviewButton } from '../ui/review-controls'
import { writeReview } from '../review/use-review'

export type Pick = { revision: string, target: Target }
type Attempt = Pick & { attempt: string, body: string }
const commentLimit = 8192
export const sectionClass = 'border-0 border-t border-solid border-border py-3'
export const headingClass = 'm-0 text-[1rem]'
export const pickPrompt = 'Pick a target in the current preview.'

export function targetName(target: Target) {
  if ('anchor' in target) return target.label || target.anchor
  if (target.kind === 'range') return target.quote
  return [target.tag, target.label].filter(Boolean).join(' · ')
}

type ComposerOptions = {
  pick: Pick | null
  pending: boolean
  setPending: (pending: boolean) => void
  clearPick: () => void
  setNotice: (notice: string) => void
  refresh: () => Promise<void>
  reportUnavailable: () => void
}

export function useCommentComposer({ pick, pending, setPending, clearPick, setNotice,
                                     refresh, reportUnavailable }: ComposerOptions) {
  const [body, setBody] = useState('')
  const [manualLabel, setManualLabel] = useState('')
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const excess = Array.from(body).length - commentLimit
  const readOnly = !!attempt || pending
  const canSubmit = !pending && (!!attempt || (!!pick && !!body.trim() && excess <= 0))

  async function submit() {
    if (!canSubmit) return
    const label = manualLabel.trim()
    const payload = attempt ?? (pick && {
      attempt: crypto.randomUUID(), body, revision: pick.revision,
      target: label ? { ...pick.target, label, incomplete: true as const } : pick.target,
    })
    if (!payload) return
    setPending(true)
    setAttempt(payload)
    try {
      const response = await writeReview('/threads', payload)
      if (response.status === 409) {
        setAttempt(null)
        clearPick()
        setNotice(pickPrompt)
        void refresh().catch(reportUnavailable)
      } else if (!response.ok) {
        setNotice('Comment could not be saved.')
        if (response.status >= 400 && response.status < 500) setAttempt(null)
      } else {
        setAttempt(null)
        clearPick()
        setBody('')
        setNotice('')
        await refresh().catch(reportUnavailable)
      }
    } catch {
      setNotice('Submission unconfirmed. Retry this comment.')
    } finally {
      setPending(false)
    }
  }

  return {
    attempt, body, canSubmit, excess, manualLabel, readOnly, setBody,
    setManualLabel: (value: string) => setManualLabel(Array.from(value).slice(0, 256).join('')),
    submit, target: attempt?.target ?? pick?.target,
  }
}

type CommentComposerProps = { composer: ReturnType<typeof useCommentComposer> }
const fieldClass = 'my-2 block w-full rounded-lg border border-solid border-border bg-canvas p-2 ' +
  '[font:1rem/1.4_system-ui,sans-serif] text-ink'

export function CommentComposer({ composer }: CommentComposerProps) {
  const { target, body, manualLabel, readOnly, excess, attempt, canSubmit,
    setBody, setManualLabel, submit } = composer
  return <section aria-label="Comment draft" className={sectionClass}>
    <h2 className={headingClass}>Comment</h2>
    <p className="my-2">{target ? targetName(target) : pickPrompt}</p>
    {target && <EvidenceDetails label="Target context">
      <p className="my-2">{target.before} <b>{target.quote}</b> {target.after}</p>
    </EvidenceDetails>}
    {target?.incomplete && <p className="my-2">Target evidence incomplete</p>}
    {target && (target.incomplete || (!target.label && !target.quote)) &&
      <label>Reviewer label (optional)
        <input className={fieldClass} value={manualLabel} readOnly={readOnly}
          onChange={event => setManualLabel(event.target.value)} />
      </label>}
    {target?.truncated && <p className="my-2">Target evidence truncated</p>}
    <textarea aria-label="Comment" aria-describedby="comment-limit" aria-invalid={excess > 0}
      className={fieldClass + ' min-h-16 resize-y'} value={body} readOnly={readOnly}
      onChange={event => setBody(event.target.value)} />
    <small id="comment-limit" className="block text-muted">{excess > 0
      ? `Remove ${excess} more character${excess === 1 ? '' : 's'} to post.`
      : '8,192 characters maximum.'}</small>
    <ReviewButton primary disabled={!canSubmit} onClick={submit}>
      {attempt ? 'Retry comment' : 'Post comment'}
    </ReviewButton>
  </section>
}
