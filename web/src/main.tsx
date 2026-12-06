import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { previewStatus } from './bridge'
import './shell.css'

function Browse() {
  const frame = useRef<HTMLIFrameElement>(null)
  const [generation, setGeneration] = useState(() => crypto.randomUUID())
  const [preview, setPreview] = useState('')
  const [status, setStatus] = useState('Loading preview')
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    if (closed) return
    const abort = new AbortController()
    const timeout = window.setTimeout(() => setStatus('Preview did not respond'), 5000)
    let blocked = false
    function receive(event: MessageEvent) {
      const status = previewStatus(event, frame.current?.contentWindow ?? null, generation)
      if (status && !blocked) {
        blocked = status !== 'Ready'
        clearTimeout(timeout)
        setStatus(status)
      }
    }
    window.addEventListener('message', receive)
    fetch('/api' + location.pathname, { signal: abort.signal })
      .then(async response => {
        if (!response.ok) throw Error()
        const { preview } = await response.json()
        if (!abort.signal.aborted) setPreview(preview + '?generation=' + generation)
      })
      .catch(() => {
        if (!abort.signal.aborted) {
          clearTimeout(timeout)
          setStatus('Preview unavailable')
        }
      })
    return () => {
      clearTimeout(timeout)
      abort.abort()
      window.removeEventListener('message', receive)
    }
  }, [generation, closed])

  function reload() {
    setPreview('')
    setStatus('Loading preview')
    setClosed(false)
    setGeneration(crypto.randomUUID())
  }

  return <main>
    {!closed && preview && <iframe key={preview} ref={frame} sandbox="allow-scripts"
      title="Artifact preview" src={preview} referrerPolicy="no-referrer" />}
    <footer aria-label="Preview controls">
      <strong>Browse</strong><span role="status">{closed ? 'Preview closed' : status}</span>
      <button onClick={reload}>Reload</button>
      {!closed && <button onClick={() => setClosed(true)}>Close</button>}
    </footer>
  </main>
}

createRoot(document.getElementById('root')!).render(<Browse />)
