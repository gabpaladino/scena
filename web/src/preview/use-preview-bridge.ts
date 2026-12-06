import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { Snapshot } from '../review/use-review'
import { observationQuery, previewMessage } from './preview-protocol'
import type { AttachmentStatus, Box, PreviewCommand, RefineDirection, Target } from './preview-protocol'

export type PreviewMode = 'browse' | 'element' | 'text'
type Phase = { state: 'loading' | 'ready' | 'timeout' } | { state: 'blocked', resource: string }
type Session = { phase: Phase, document: string | null, revealRequest: string }
type Highlight = { boxes: Box[], hint: string }
type Observation = { request: string, revision: string, status: AttachmentStatus | 'unavailable' }

const initialPhase: Phase = { state: 'loading' }
const targetStates: Record<AttachmentStatus, string> = {
  attached: 'Attached',
  hidden: 'Target hidden',
  ambiguous: 'Needs review',
  removed: 'Target removed',
}

type PreviewEvents = {
  onPick: (target: Target, revision: string) => void
  onReset: () => void
  onBrowse: () => void
  onObservation: (observation: Observation) => void
}

export function usePreviewBridge(revision: string | undefined, events: PreviewEvents) {
  const [reload, setReload] = useState(0)
  const [closed, setClosed] = useState(false)
  const [mode, setMode] = useState<PreviewMode>('browse')
  const [phase, setPhase] = useState<Phase>(initialPhase)
  const [selection, setSelection] = useState<Target | null>(null)
  const [highlight, setHighlight] = useState<Highlight | null>(null)
  const [attachment, setAttachment] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)
  const session = useRef<Session>({ document: null, phase: initialPhase, revealRequest: '' })
  const lifetime = useRef<MessagePort | null>(null)
  const observations = useRef(new Map<string, number>())
  const timer = useRef<number | undefined>(undefined)
  const generation = revision + '-' + reload

  function send(message: PreviewCommand) {
    frame.current?.contentWindow?.postMessage(
      JSON.stringify({ generation, document: session.current.document, ...message }), '*')
  }

  function changeMode(next: PreviewMode) {
    setSelection(null)
    if (next !== 'browse') frame.current?.focus()
    setMode(next)
    send({ type: 'mode', inspect: next !== 'browse', text: next === 'text' })
  }

  function observe(data: unknown, review: Snapshot | undefined) {
    if (!review || session.current.phase.state !== 'ready') return
    const query = observationQuery(data, review.version, review.revision)
    if (!query) return
    const thread = review.threads.find(thread => thread.thread === query.thread)
    if (!thread) return
    const requests = observations.current
    const now = performance.now()
    for (const [id, expires] of requests) if (expires <= now) requests.delete(id)
    if (requests.size >= 32) return
    requests.set(query.request, now + 5000)
    send({ type: 'observe', target: thread.current_target, request: query.request })
  }

  function showPhase(next: Phase) {
    session.current.phase = next
    setPhase(next)
  }

  function arm() {
    clearTimeout(timer.current)
    setHighlight(null)
    showPhase(initialPhase)
    timer.current = window.setTimeout(() => showPhase({ state: 'timeout' }), 5000)
  }

  function resetEvidence() {
    observations.current.clear()
    setAttachment('')
    setSelection(null)
    events.onReset()
  }

  function loaded() {
    if (!frame.current || closed) return
    const active: Session = { document: crypto.randomUUID(), phase: initialPhase, revealRequest: '' }
    session.current = active
    resetEvidence()
    arm()
    const channel = new MessageChannel()
    lifetime.current?.close()
    lifetime.current = channel.port1

    const departed = () => {
      if (session.current !== active || !active.document) return
      active.document = null
      active.revealRequest = ''
      resetEvidence()
      arm()
    }
    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data === 'departed') departed()
    }
    channel.port1.addEventListener('close', departed)
    frame.current.contentWindow?.postMessage(JSON.stringify({
      type: 'hello', generation, document: active.document,
    }), '*', [channel.port2])
  }

  const resetSession = useEffectEvent(() => {
    session.current = { document: null, phase: initialPhase, revealRequest: '' }
    resetEvidence()
    if (!closed && revision) arm()
  })
  useLayoutEffect(() => {
    resetSession()
    return () => {
      clearTimeout(timer.current)
      session.current.document = null
      lifetime.current?.close()
    }
  }, [generation, closed])

  const receive = useEffectEvent((event: MessageEvent<unknown>) => {
    const active = session.current
    const msg = previewMessage(event, frame.current?.contentWindow ?? null, generation, active.document)
    if (!msg || !revision || active.phase.state === 'timeout' || active.phase.state === 'blocked') return

    if (msg.type === 'blocked') {
      clearTimeout(timer.current)
      events.onReset()
      setSelection(null)
      showPhase({ state: 'blocked', resource: msg.resource })
      return
    }
    if (active.phase.state === 'loading') {
      if (msg.type === 'ready') {
        clearTimeout(timer.current)
        showPhase({ state: 'ready' })
        send({ type: 'mode', inspect: mode !== 'browse', text: mode === 'text' })
      }
      return
    }

    switch (msg.type) {
      case 'browse':
        if (mode !== 'browse') {
          changeMode('browse')
          events.onBrowse()
        }
        break
      case 'highlight': {
        const boxes = 'boxes' in msg ? msg.boxes : msg.box ? [msg.box] : []
        setHighlight(boxes.length ? { boxes, hint: msg.hint } : null)
        break
      }
      case 'selection':
        if (mode === 'text') setSelection(msg.target)
        break
      case 'pick':
        if (mode === 'element') events.onPick(msg.target, revision)
        break
      case 'observation': {
        const expires = observations.current.get(msg.request)
        observations.current.delete(msg.request)
        if (expires && expires > performance.now()) {
          events.onObservation({ request: msg.request, revision, status: msg.status })
        }
        break
      }
      case 'attachment':
        if (msg.request === active.revealRequest) setAttachment(targetStates[msg.status])
        break
    }
  })
  useLayoutEffect(() => {
    const onMessage = (event: MessageEvent<unknown>) => receive(event)
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  function reveal(target: Target) {
    setAttachment('Target unavailable')
    session.current.revealRequest = crypto.randomUUID()
    if (phase.state === 'ready' && !closed) {
      send({ type: 'reveal', target, request: session.current.revealRequest })
    }
  }

  function refine(direction: RefineDirection) {
    send({ type: 'refine', direction })
  }

  function reloadPreview() {
    setClosed(false)
    setReload(value => value + 1)
  }

  return {
    attachment, changeMode, closed, close: () => setClosed(true), frame, generation, highlight,
    loaded, mode, observe, phase, refine, reload: reloadPreview, reveal, selection, setAttachment,
  }
}

export type PreviewBridge = ReturnType<typeof usePreviewBridge>
