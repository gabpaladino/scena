import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { previewMessage } from './bridge'
import './shell.css'

type Target = { anchor?: string, kind?: 'element' | 'range', tag?: string, path?: number[], label: string, quote: string, before: string, after: string, context?: { before: string, after: string }, truncated: boolean, incomplete?: boolean }
type Attempt = { attempt: string, revision: string, body: string, target: Target }
type Thread = { thread: string, lifecycle: string, body: string, original_target: Target, current_target: Target, original_revision: string, current_revision: string }
type Snapshot = { review: string, revision: string, preview: string, version: number, source_status: string,
  threads: Thread[] }
const commentLimit = 8192
const api = '/api' + location.pathname
// The owner supplies a review-scoped capability in the launch URL fragment.
if (/^#[0-9a-f]{64}$/.test(location.hash)) {
  sessionStorage.setItem(api, location.hash.slice(1))
  history.replaceState(null, '', location.pathname)
}
const authority = sessionStorage.getItem(api)
const targetStates: Record<string, string> = { attached: 'Attached', hidden: 'Target hidden',
  ambiguous: 'Needs review', removed: 'Target removed' }

function targetName(target: Target) {
  if (target.kind === 'range') return target.quote
  if (target.kind === 'element') return [target.tag, target.label].filter(Boolean).join(' · ')
  return target.label || target.anchor
}

function App() {
  const [review, setReview] = useState<Snapshot>()
  const [connection, setConnection] = useState('')
  const refresh = useCallback(async () => {
    const response = await fetch(api, { signal: AbortSignal.timeout(5000) })
    if (!response.ok) throw Error()
    const next: Snapshot = await response.json()
    setReview(prev => prev && prev.version > next.version ? prev : next)
    setConnection('')
  }, [])
  useEffect(() => {
    let stopped = false
    let retry: number | undefined
    let syncing = false
    let requested = false
    async function sync() {
      requested = true
      if (syncing) return
      syncing = true
      clearTimeout(retry)
      try {
        while (requested && !stopped) {
          requested = false
          await refresh()
        }
      } catch {
        if (!stopped) {
          setConnection('Review unavailable')
          retry = window.setTimeout(sync, 1000)
        }
      } finally {
        syncing = false
      }
    }
    const events = new EventSource(api + '/events')
    events.onopen = sync
    events.onmessage = sync
    events.addEventListener('observe', observe)
    events.onerror = () => setConnection('Reconnecting to review')
    sync()
    return () => {
      stopped = true
      clearTimeout(retry)
      events.close()
    }
  }, [refresh])

  const [reload, setReload] = useState(0)
  const [closed, setClosed] = useState(false)
  const [inspect, setInspect] = useState(false)
  const [textMode, setTextMode] = useState(false)
  const [selection, setSelection] = useState<Target | null>(null)
  const [replacing, setReplacing] = useState('')
  const [panel, setPanel] = useState(false)
  const [status, setStatus] = useState('Loading preview')
  const [body, setBody] = useState('')
  const [manualLabel, setManualLabel] = useState('')
  const [pick, setPick] = useState<{ revision: string, target: Target } | null>(null)
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState('')
  const [attachment, setAttachment] = useState('')
  const [highlight, setHighlight] = useState<{ boxes: number[][], hint: string } | null>(null)
  const shell = useRef<HTMLElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const browse = useRef<HTMLButtonElement>(null)
  const toolbarThreads = useRef<HTMLButtonElement>(null)
  const reloadPreview = useRef<HTMLButtonElement>(null)
  const session = useRef({ generation: '', document: '', state: 'loading', request: '' })
  const lifetime = useRef<MessagePort | null>(null)
  const observations = useRef(new Map<string, number>())
  const timer = useRef<number | undefined>(undefined)
  const revision = review?.revision
  const generation = revision + '-' + reload

  useLayoutEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    function fitViewport() {
      // The software keyboard can shrink the visible area without resizing
      // the layout viewport. Leave pinch zoom under the browser's control.
      if (viewport?.scale === 1 && viewport.height < window.innerHeight) {
        shell.current?.style.setProperty('--shell-height', viewport.height + 'px')
      } else {
        shell.current?.style.removeProperty('--shell-height')
      }
    }
    fitViewport()
    viewport.addEventListener('resize', fitViewport)
    return () => viewport.removeEventListener('resize', fitViewport)
  }, [])

  function send(message: object) {
    const { generation, document } = session.current
    frame.current?.contentWindow?.postMessage(JSON.stringify({ generation, document, ...message }), '*')
  }
  const observe = useEffectEvent((event: MessageEvent<string>) => {
    if (!review || session.current.state !== 'ready' || event.data.length > 512) return
    let query
    try { query = JSON.parse(event.data) } catch { return }
    if (!query || query.version !== review.version || query.revision !== revision || typeof query.request !== 'string' ||
        !/^[a-f0-9-]{36}$/.test(query.request)) return
    const thread = review.threads.find(thread => thread.thread === query.thread)
    if (!thread) return
    const requests = observations.current
    const now = performance.now()
    for (const [id, expires] of requests) if (expires <= now) requests.delete(id)
    if (requests.size >= 32) return
    requests.set(query.request, now + 5000)
    send({ type: 'observe', target: thread.current_target, request: query.request })
  })
  function arm() {
    clearTimeout(timer.current)
    setHighlight(null)
    setStatus('Loading preview')
    timer.current = window.setTimeout(() => {
      session.current.state = 'timeout'
      setStatus('Preview did not respond')
    }, 5000)
  }
  function loaded() {
    if (!frame.current || closed) return
    observations.current.clear()
    session.current = { generation, document: crypto.randomUUID(), state: 'loading', request: '' }
    setPick(null)
    setSelection(null)
    setAttachment('')
    arm()
    const channel = new MessageChannel()
    lifetime.current?.close()
    lifetime.current = channel.port1
    const active = session.current
    const departed = () => {
      if (session.current !== active || !active.document) return
      active.document = ''
      active.request = ''
      active.state = 'loading'
      observations.current.clear()
      setPick(null)
      setSelection(null)
      setAttachment('')
      arm()
    }
    channel.port1.onmessage = event => { if (event.data === 'departed') departed() }
    channel.port1.addEventListener('close', departed)
    frame.current.contentWindow?.postMessage(JSON.stringify({ type: 'hello', generation, document: active.document }),
      '*', [channel.port2])
  }
  useLayoutEffect(() => {
    observations.current.clear()
    session.current = { generation, document: '', state: 'loading', request: '' }
    setPick(null)
    setSelection(null)
    setAttachment('')
    if (!closed && revision) arm()
    return () => { clearTimeout(timer.current); lifetime.current?.close() }
  }, [generation, closed, revision])

  useLayoutEffect(() => {
    function receive(event: MessageEvent) {
      const active = session.current
      const msg = previewMessage(event, frame.current?.contentWindow ?? null, generation, active.document)
      if (!msg || !revision) return
      if (active.state === 'timeout' || active.state === 'blocked') return
      if (msg.type === 'ready' && active.state === 'loading') {
        clearTimeout(timer.current)
        active.state = 'ready'
        setStatus('Ready')
        send({ type: 'mode', inspect, text: textMode })
      } else if (active.state === 'ready' && msg.type === 'browse' && inspect) {
        mode(false)
        browse.current?.focus()
      } else if (active.state === 'ready' && msg.type === 'highlight') {
        const boxes = msg.boxes ?? (msg.box ? [msg.box] : [])
        setHighlight(boxes.length ? { boxes, hint: msg.hint } : null)
      } else if (active.state === 'ready' && msg.type === 'selection' && inspect && textMode) {
        setSelection(msg.target)
      } else if (msg.type === 'blocked') {
        clearTimeout(timer.current)
        active.state = 'blocked'
        setPick(null)
        setSelection(null)
        setStatus('Blocked resource: ' + msg.resource)
      } else if (active.state === 'ready' && msg.type === 'pick' && inspect && !textMode && !pending && !attempt) {
        setManualLabel('')
        setPick({ revision, target: msg.target })
        setPanel(true)
        setNotice('')
      } else if (active.state === 'ready' && msg.type === 'observation') {
        const expires = observations.current.get(msg.request)
        observations.current.delete(msg.request)
        if (expires && expires > performance.now()) {
          void write('/observations/' + msg.request, { revision, status: msg.status }).catch(() => {})
        }
      } else if (active.state === 'ready' && msg.type === 'attachment' && msg.request === active.request) {
        setAttachment(targetStates[msg.status])
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [generation, revision, inspect, textMode, pending, attempt])

  function mode(next: boolean, text = false) {
    setSelection(null)
    setTextMode(text)
    if (next) frame.current?.focus()
    setInspect(next)
    send({ type: 'mode', inspect: next, text })
  }
  function reveal(thread: Thread) {
    setSelected(thread.thread)
    setAttachment('Target unavailable')
    session.current.request = crypto.randomUUID()
    if (status === 'Ready' && !closed) send({ type: 'reveal', target: thread.current_target, request: session.current.request })
  }
  const revealedThread = review?.threads.find(thread => thread.thread === selected)
  const revealedTarget = JSON.stringify(revealedThread?.current_target)
  const previousReveal = useRef({ selected, revealedTarget })
  useEffect(() => {
    const previous = previousReveal.current
    if (previous.selected === selected && previous.revealedTarget !== revealedTarget && revealedThread) {
      reveal(revealedThread)
    }
    previousReveal.current = { selected, revealedTarget }
  }, [selected, revealedTarget])

  async function write(path: string, payload?: object) {
    return fetch(api + path, { method: 'POST', signal: AbortSignal.timeout(5000), headers: {
      Authorization: 'Bearer ' + authority, 'Content-Type': 'application/json',
    }, body: JSON.stringify(payload ?? {}) })
  }
  const excess = Array.from(body).length - commentLimit
  async function submit() {
    const payload = attempt ?? (pick && pick.revision === revision && body.trim() && excess <= 0
      ? { attempt: crypto.randomUUID(), body, revision: pick.revision,
          target: manualLabel.trim() ? { ...pick.target, label: manualLabel.trim(), incomplete: true } : pick.target } : null)
    if (!payload || pending) return
    setPending(true)
    setAttempt(payload)
    try {
      const response = await write('/threads', payload)
      if (response.status === 409) {
        setAttempt(null)
        setPick(null)
        setNotice('Pick a target in the current preview.')
        void refresh().catch(() => setConnection('Review unavailable'))
      } else if (!response.ok) {
        setNotice('Comment could not be saved.')
        if (response.status >= 400 && response.status < 500) setAttempt(null)
      } else {
        setAttempt(null)
        setPick(null)
        setBody('')
        setNotice('')
        await refresh().catch(() => setConnection('Review unavailable'))
      }
    } catch {
      setNotice('Submission unconfirmed. Retry this comment.')
    } finally {
      setPending(false)
    }
  }
  async function confirmAttachment() {
    if (!replacing || !pick || pick.revision !== revision || pending || status !== 'Ready') return
    setPending(true)
    try {
      const response = await write('/threads/' + replacing + '/attach', pick)
      if (response.status === 409) {
        setPick(null)
        setNotice('Pick a target in the current preview.')
      } else if (response.ok) {
        setSelected(replacing)
        setAttachment('Replacement saved')
        setPick(null)
        setReplacing('')
        setNotice('')
        mode(false)
      } else throw Error()
      await refresh()
    } catch { setNotice('Could not confirm replacement.') }
    finally { setPending(false) }
  }
  function acceptSelection() {
    if (!selection || !revision || !inspect || !textMode || attempt || pending) return
    setManualLabel('')
    setPick({ revision, target: selection })
    setPanel(true)
    setNotice('')
  }
  async function lifecycle(thread: Thread) {
    setPending(true)
    try {
      const action = thread.lifecycle === 'open' ? 'resolve' : 'reopen'
      const response = await write('/threads/' + thread.thread + '/' + action)
      if (!response.ok) throw Error()
      await refresh()
      setNotice('')
    } catch { setNotice('Thread update failed.') }
    finally { setPending(false) }
  }
  function closePanel() {
    setPanel(false)
    toolbarThreads.current?.focus()
  }
  const validPick = pick && pick.revision === revision
  const draftTarget = attempt?.target ?? (validPick ? pick.target : null)
  const previewProblem = !closed && status !== 'Ready' && status !== 'Loading preview'
  return <main ref={shell} onKeyDown={event => {
    if (event.key === 'Escape' && inspect) {
      event.preventDefault()
      mode(false)
      browse.current?.focus()
    }
  }}>
    <div className="canvas">
      {!closed && review && <iframe key={generation} ref={frame} sandbox="allow-scripts"
        title="Artifact preview" src={review.preview + '&generation=' + generation}
        referrerPolicy="no-referrer" onLoad={loaded} />}
      {!closed && status === 'Ready' && highlight && <>
        {highlight.boxes.map(([left, top, width, height], i) =>
          <div key={i} aria-hidden="true" data-scena-outline style={{ left, top, width, height }} />)}
        {highlight.hint && <span aria-hidden="true" className="anchor-hint"
          style={{ left: `clamp(4px, ${highlight.boxes[0][0]}px, 100% - min(9rem, 50%))`, top: Math.max(0, highlight.boxes[0][1] - 20) }}>
          {highlight.hint}</span>}
      </>}
    </div>
    <footer aria-label="Preview controls">
      <div className="review-tools" role="group" aria-label="Review tools">
        <button ref={browse} aria-pressed={!inspect} onClick={() => mode(false)}>Browse</button>
        <button aria-pressed={inspect && !textMode} disabled={!authority || status !== 'Ready' || closed} onClick={() => mode(true)}>Inspect</button>
        <button ref={toolbarThreads} aria-controls={panel ? 'threads' : undefined} aria-expanded={panel}
          onClick={() => panel ? closePanel() : setPanel(true)}>Threads</button>
      </div>
      <div className="target-tools" role="group" aria-label="Inspect tools">
        <button aria-pressed={inspect && textMode} disabled={!authority || status !== 'Ready' || closed}
          onClick={() => mode(true, true)}>Pick text</button>
        {inspect && !textMode && ['parent', 'child', 'overlap'].map(direction =>
          <button key={direction} disabled={status !== 'Ready' || closed} onClick={() => send({ type: 'refine', direction })}>
            {direction[0].toUpperCase() + direction.slice(1)}</button>)}
        {inspect && textMode && <button disabled={!selection || pending || !!attempt} onClick={acceptSelection}>
          {replacing ? 'Use selection' : 'Comment on selection'}</button>}
      </div>
      <div className="preview-status">
        <div className="status-text">
          <span role="status" className={previewProblem ? 'warning' : undefined}>{closed ? 'Preview closed' : status}</span>
          {connection && <span>{connection}</span>}
          {review && review.source_status !== 'available' && <span className="warning">{review.source_status === 'invalid' ? 'Invalid source' : 'Source unavailable'}</span>}
        </div>
        <div className="recovery-tools">
          <button ref={reloadPreview} onClick={() => { setClosed(false); setReload(n => n + 1) }}>Reload</button>
          {!closed && <button onClick={() => { setClosed(true); reloadPreview.current?.focus() }}>Close</button>}
        </div>
      </div>
    </footer>
    {panel && <aside id="threads" aria-label="Threads">
      <header><h1>Threads</h1><button onClick={closePanel}>Hide threads</button></header>
      {replacing && <section aria-label="Replacement attachment">
        <h2>Replace attachment</h2>
        <blockquote>{review?.threads.find(thread => thread.thread === replacing)?.body}</blockquote>
        <p>{validPick ? targetName(pick.target) : 'Pick a target in the current preview.'}</p>
        {validPick && pick.target.incomplete && <p>Target evidence incomplete</p>}
        {validPick && pick.target.truncated && <p>Target evidence truncated</p>}
        <button disabled={!validPick || pending || closed || status !== 'Ready'} onClick={confirmAttachment}>Confirm replacement</button>
        <button disabled={pending} onClick={() => { setReplacing(''); setPick(null); mode(false) }}>Cancel replacement</button>
      </section>}
      {!replacing && (pick || body || attempt) && <section aria-label="Comment draft">
        <h2>Comment</h2>
        <p>{draftTarget ? targetName(draftTarget) : 'Pick a target in the current preview.'}</p>
        {draftTarget && <details><summary>Target context</summary>
          <p>{draftTarget.before} <b>{draftTarget.quote}</b> {draftTarget.after}</p></details>}
        {draftTarget?.incomplete && <p>Target evidence incomplete</p>}
        {draftTarget && (draftTarget.incomplete || (!draftTarget.label && !draftTarget.quote)) &&
          <label>Reviewer label (optional)
            <input value={manualLabel} readOnly={!!attempt || pending}
              onChange={e => setManualLabel(Array.from(e.target.value).slice(0, 256).join(''))} />
          </label>}
        {draftTarget?.truncated && <p>Target evidence truncated</p>}
        <textarea aria-label="Comment" aria-describedby="comment-limit" aria-invalid={excess > 0} value={body} readOnly={!!attempt || pending} onChange={e => setBody(e.target.value)} />
        <small id="comment-limit">{excess > 0
          ? `Remove ${excess} more character${excess === 1 ? '' : 's'} to post.`
          : '8,192 characters maximum.'}</small>
        <button className="primary" disabled={pending || (!attempt && (!validPick || !body.trim() || excess > 0))} onClick={submit}>
          {attempt ? 'Retry comment' : 'Post comment'}</button>
      </section>}
      {notice && <p role="alert">{notice}</p>}
      {!review?.threads.length && !pick && !body && <p>No threads yet.</p>}
      {review?.threads.map(thread => {
        const reference = review.review + '/' + thread.thread
        return <article key={thread.thread}><h2>{targetName(thread.original_target)}</h2>
          <span>{thread.lifecycle === 'open' ? 'Open' : 'Resolved'}</span>
          <blockquote>{thread.body}</blockquote>
          <details><summary>Original target</summary><p>Revision {thread.original_revision}</p><p>{thread.original_target.before} <b>{thread.original_target.quote}</b> {thread.original_target.after}</p>
            {thread.original_target.incomplete && <span>Target evidence incomplete</span>}
            {thread.original_target.truncated && <span>Target evidence truncated</span>}</details>
          <details><summary>Current attachment</summary><p>{targetName(thread.current_target)}</p>
            <p>Revision {thread.current_revision}</p></details>
          <code data-testid="reference">{reference}</code>
          <button onClick={() => navigator.clipboard.writeText(reference).catch(() => setNotice('Select the reference to copy it.'))}>Copy reference</button>
          <button onClick={() => reveal(thread)}>Reveal</button>
          <button disabled={!authority || pending || !!attempt || closed || status !== 'Ready'} onClick={() => {
            setReplacing(thread.thread); setPick(null); setNotice(''); mode(true)
          }}>Replace attachment</button>
          <button disabled={!authority || pending} onClick={() => lifecycle(thread)}>{thread.lifecycle === 'open' ? 'Resolve' : 'Reopen'}</button>
          {selected === thread.thread && <p aria-live="polite" className={attachment === 'Attached' ? 'attached' : 'warning'}>
            {attachment || 'Target unavailable'}</p>}
        </article>
      })}
    </aside>}
  </main>
}

createRoot(document.getElementById('root')!).render(<App />)
