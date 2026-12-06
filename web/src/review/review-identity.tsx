import { useState } from 'react'
import { ReviewButton } from '../ui/review-controls'

const nameKey = 'scena/display-name'

function storedName() {
  try { return localStorage.getItem(nameKey) }
  catch { return null }
}

export function useReviewIdentity() {
  const [saved, setSaved] = useState(storedName)
  const [editing, setEditing] = useState(saved === null)

  function save(value: string) {
    const name = value.trim()
    setSaved(name)
    setEditing(false)
    try { localStorage.setItem(nameKey, name) } catch {}
  }

  return { name: saved || undefined, editing, setEditing, save }
}

export function DisplayNameForm({ name, onSave, onClose }:
  { name?: string, onSave: (name: string) => void, onClose: () => void }) {
  const [draft, setDraft] = useState(name ?? '')
  return <form aria-label="Review identity" data-review-occluder
    className="absolute bottom-16 left-3 z-[6] w-[264px] max-w-[calc(100%-24px)] rounded-[11px] bg-panel px-3 pt-2.5 pb-1.5 text-sm shadow-lift"
    onKeyDown={event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onClose()
    }}
    onSubmit={event => { event.preventDefault(); onSave(draft) }}>
    <label className="grid gap-1.5 font-medium">
      Display name <span className="sr-only">(optional)</span>
      <input className="min-h-11 w-full rounded-[6px] border border-solid border-border bg-field px-2 text-base font-normal text-ink"
        autoComplete="nickname" placeholder="Your name" value={draft} onChange={event =>
          setDraft(Array.from(event.target.value.replace(/\p{Cc}/gu, '')).slice(0, 80).join(''))} />
    </label>
    <div className="mt-1 flex justify-end gap-1">
      <ReviewButton type="button" onClick={name ? onClose : () => onSave('')}>{name ? 'Cancel' : 'Skip'}</ReviewButton>
      <ReviewButton type="submit" primary disabled={!draft.trim() && !name}>Save</ReviewButton>
    </div>
  </form>
}
