import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { previewMessage } from './bridge'
import './shell.css'

type Target = { anchor: string, label: string, quote: string, before: string, after: string, truncated: boolean, incomplete?: boolean }
type Attempt = { attempt: string, revision: string, body: string, target: Target }
type Thread = { thread: string, lifecycle: string, body: string, original_target: Target }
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
  const [highlight, setHighlight] = useState<{ box: number[], hint: string } | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const browse = useRef<HTMLButtonElement>(null)
  const toolbarThreads = useRef<HTMLButtonElement>(null)
  const session = useRef({ generation: '', document: '', state: 'loading', request: '' })
  const lifetime = useRef<MessagePort | null>(null)
  const observations = useRef(new Map<string, number>())
  const timer = useRef<number | undefined>(undefined)
  const revision = review?.revision
  const generation = revision + '-' + reload

  function send(message: object) {
    const { generation, document } = session.current
    frame.current?.contentWindow?.postMessage(JSON.stringify({ generation, document, ...message }), '*')
  }
  const observe = useEffectEvent((event: MessageEvent<string>) => {
    if (!review || session.current.state !== 'ready' || event.data.length > 512) return
    let query
    try { query = JSON.parse(event.data) } catch { return }
    if (!query || query.revision !== revision || typeof query.request !== 'string' ||
        !/^[a-f0-9-]{36}$/.test(query.request)) return
    const thread = review.threads.find(thread => thread.thread === query.thread)
    if (!thread) return
    const requests = observations.current
    const now = performance.now()
    for (const [id, expires] of requests) if (expires <= now) requests.delete(id)
    if (requests.size >= 32) return
    requests.set(query.request, now + 5000)
    send({ type: 'observe', target: thread.original_target, request: query.request })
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
        send({ type: 'mode', inspect })
      } else if (active.state === 'ready' && msg.type === 'browse' && inspect) {
        setInspect(false)
        browse.current?.focus()
      } else if (active.state === 'ready' && msg.type === 'highlight') {
        setHighlight(msg.box ? { box: msg.box, hint: msg.hint } : null)
      } else if (msg.type === 'blocked') {
        clearTimeout(timer.current)
        active.state = 'blocked'
        setPick(null)
        setStatus('Blocked resource: ' + msg.resource)
      } else if (active.state === 'ready' && msg.type === 'pick' && inspect && !pending && !attempt) {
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
  }, [generation, revision, inspect, pending, attempt])

  function mode(next: boolean) {
    if (next) frame.current?.focus()
    setInspect(next)
    send({ type: 'mode', inspect: next })
  }
  function reveal(thread: Thread) {
    setSelected(thread.thread)
    setAttachment('Target unavailable')
    session.current.request = crypto.randomUUID()
    if (status === 'Ready' && !closed) send({ type: 'reveal', target: thread.original_target, request: session.current.request })
  }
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
  return <main>
    <div className="workspace">
      <div className="canvas">
        {!closed && review && <iframe key={generation} ref={frame} sandbox="allow-scripts"
          title="Artifact preview" src={review.preview + '&generation=' + generation}
          referrerPolicy="no-referrer" onLoad={loaded} />}
        {!closed && status === 'Ready' && highlight && <>
          <div aria-hidden="true" data-scena-outline style={{ left: highlight.box[0], top: highlight.box[1],
            width: highlight.box[2], height: highlight.box[3] }} />
          {highlight.hint && <span aria-hidden="true" className="anchor-hint"
            style={{ left: `clamp(0px, ${highlight.box[0]}px, 100% - 96px)`, top: Math.max(0, highlight.box[1] - 20) }}>
            {highlight.hint}</span>}
        </>}
      </div>
      {panel && <aside aria-label="Threads">
        <header><h1>Threads</h1><button onClick={closePanel}>Hide threads</button></header>
        {(pick || body || attempt) && <section aria-label="Comment draft">
          <h2>Comment</h2>
          <p>{draftTarget ? draftTarget.label || draftTarget.anchor : 'Pick a target in the current preview.'}</p>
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
          <button disabled={pending || (!attempt && (!validPick || !body.trim() || excess > 0))} onClick={submit}>
            {attempt ? 'Retry comment' : 'Post comment'}</button>
        </section>}
        {notice && <p role="alert">{notice}</p>}
        {!review?.threads.length && !pick && !body && <p>No threads yet.</p>}
        {review?.threads.map(thread => {
          const reference = review.review + '/' + thread.thread
          return <article key={thread.thread}><h2>{thread.original_target.label || thread.original_target.anchor}</h2>
            <span>{thread.lifecycle === 'open' ? 'Open' : 'Resolved'}</span>
            <blockquote>{thread.body}</blockquote>
            <details><summary>Original target</summary><p>{thread.original_target.before} <b>{thread.original_target.quote}</b> {thread.original_target.after}</p>
              {thread.original_target.incomplete && <span>Target evidence incomplete</span>}
              {thread.original_target.truncated && <span>Target evidence truncated</span>}</details>
            <code data-testid="reference">{reference}</code>
            <button onClick={() => navigator.clipboard.writeText(reference).catch(() => setNotice('Select the reference to copy it.'))}>Copy reference</button>
            <button onClick={() => reveal(thread)}>Reveal</button>
            <button disabled={!authority || pending} onClick={() => lifecycle(thread)}>{thread.lifecycle === 'open' ? 'Resolve' : 'Reopen'}</button>
            {selected === thread.thread && <p>{attachment || 'Target unavailable'}</p>}
          </article>
        })}
      </aside>}
    </div>
    <footer aria-label="Preview controls">
      <button ref={browse} aria-pressed={!inspect} onClick={() => mode(false)}>Browse</button>
      <button aria-pressed={inspect} disabled={!authority || status !== 'Ready' || closed} onClick={() => mode(true)}>Inspect</button>
      <button ref={toolbarThreads} aria-expanded={panel} onClick={() => setPanel(!panel)}>Threads</button>
      <span role="status">{closed ? 'Preview closed' : status}</span>
      {connection && <span>{connection}</span>}
      {review && review.source_status !== 'available' && <span>{review.source_status === 'invalid' ? 'Invalid source' : 'Source unavailable'}</span>}
      <button onClick={() => { setClosed(false); setReload(n => n + 1) }}>Reload</button>
      {!closed && <button onClick={() => setClosed(true)}>Close</button>}
    </footer>
  </main>
}

createRoot(document.getElementById('root')!).render(<App />)
