import { useRef, useState } from 'react'

export const commentLimit = 8192

export function useDraft<T>(name: string, parse: (value: unknown) => T, initial: T) {
  const key = 'scena/drafts/' + location.pathname + '/' + name
  const [value, setValue] = useState(() => {
    try { return parse(JSON.parse(sessionStorage.getItem(key) ?? 'null')) }
    catch { return initial }
  })
  const current = useRef(value)

  function update(change: (draft: T) => T) {
    const next = change(current.current)
    current.current = next
    setValue(next)
    try { sessionStorage.setItem(key, JSON.stringify(next)) } catch {}
  }
  return [value, update] as const
}
