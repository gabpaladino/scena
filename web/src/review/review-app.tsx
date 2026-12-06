import { Collapsible } from '@base-ui/react/collapsible'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { ArtifactPreview } from '../preview/artifact-preview'
import type { Target } from '../preview/preview-protocol'
import { usePreviewBridge } from '../preview/use-preview-bridge'
import { CommentComposer, pickPrompt, useCommentComposer } from '../threads/comment-composer'
import type { Pick } from '../threads/comment-composer'
import { ThreadPanel } from '../threads/thread-panel'
import { ReviewToolbar } from './review-toolbar'
import { canWrite, useReview, writeReview } from './use-review'
import type { Thread } from './use-review'

export function ReviewApp() {
  const { review, connection, refresh, reportUnavailable } = useReview(observe)
  const [pick, setPick] = useState<Pick | null>(null)
  const [replacing, setReplacing] = useState('')
  const [panel, setPanel] = useState(false)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState('')
  const shell = useRef<HTMLElement>(null)
  const browse = useRef<HTMLButtonElement>(null)
  const toolbarThreads = useRef<HTMLButtonElement>(null)
  const revision = review?.revision
  const validPick = pick?.revision === revision ? pick : null
  const composer = useCommentComposer({
    pick: validPick, pending, setPending, clearPick: () => setPick(null), setNotice, refresh, reportUnavailable,
  })
  const canPick = !pending && !composer.attempt
  const preview = usePreviewBridge(revision, {
    onPick: pickTarget,
    onReset: () => setPick(null),
    onBrowse: () => browse.current?.focus(),
    onObservation: ({ request, revision, status }) => {
      void writeReview('/observations/' + request, { revision, status }).catch(() => {})
    },
  })
  const ready = !preview.closed && preview.phase.state === 'ready'
  const canReplace = canWrite && canPick && ready
  const canConfirm = !!validPick && !pending && ready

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

  function observe(data: unknown) {
    preview.observe(data, review)
  }

  function pickTarget(target: Target, revision: string) {
    if (!canPick) return
    composer.setManualLabel('')
    setPick({ revision, target })
    setPanel(true)
    setNotice('')
  }

  function acceptSelection() {
    if (preview.selection && revision && preview.mode === 'text') pickTarget(preview.selection, revision)
  }

  function reveal(thread: Thread) {
    setSelected(thread.thread)
    preview.reveal(thread.current_target)
  }

  const revealedThread = review?.threads.find(thread => thread.thread === selected)
  const revealedTarget = JSON.stringify(revealedThread?.current_target)
  const previousReveal = useRef({ selected, revealedTarget })
  const revealChangedTarget = useEffectEvent(() => {
    if (revealedThread) reveal(revealedThread)
  })
  useEffect(() => {
    const previous = previousReveal.current
    if (previous.selected === selected && previous.revealedTarget !== revealedTarget) revealChangedTarget()
    previousReveal.current = { selected, revealedTarget }
  }, [selected, revealedTarget])

  function replaceAttachment(thread: Thread) {
    setReplacing(thread.thread)
    setPick(null)
    setNotice('')
    preview.changeMode('element')
  }

  function cancelReplacement() {
    setReplacing('')
    setPick(null)
    preview.changeMode('browse')
  }

  async function confirmAttachment() {
    if (!replacing || !validPick || !canConfirm) return
    setPending(true)
    try {
      const response = await writeReview('/threads/' + replacing + '/attach', validPick)
      if (response.status === 409) {
        setPick(null)
        setNotice(pickPrompt)
      } else if (response.ok) {
        setSelected(replacing)
        preview.setAttachment('Replacement saved')
        cancelReplacement()
        setNotice('')
      } else throw Error()
      await refresh()
    } catch {
      setNotice('Could not confirm replacement.')
    } finally {
      setPending(false)
    }
  }

  async function lifecycle(thread: Thread) {
    setPending(true)
    try {
      const action = thread.lifecycle === 'open' ? 'resolve' : 'reopen'
      const response = await writeReview('/threads/' + thread.thread + '/' + action)
      if (!response.ok) throw Error()
      await refresh()
      setNotice('')
    } catch {
      setNotice('Thread update failed.')
    } finally {
      setPending(false)
    }
  }

  function changePanel(open: boolean) {
    setPanel(open)
    if (!open) toolbarThreads.current?.focus()
  }

  const draft = replacing ? {
    type: 'replacement' as const,
    replacement: {
      body: review?.threads.find(thread => thread.thread === replacing)?.body,
      pick: validPick, canConfirm, onConfirm: confirmAttachment, onCancel: cancelReplacement,
    },
  } : {
    type: 'comment' as const,
    content: (pick || composer.body || composer.attempt) && <CommentComposer composer={composer} />,
  }

  return <Collapsible.Root open={panel} onOpenChange={changePanel}
    render={<main ref={shell} onKeyDown={event => {
      if (event.key === 'Escape' && preview.mode !== 'browse') {
        event.preventDefault()
        preview.changeMode('browse')
        browse.current?.focus()
      }
    }} />}
    className="review-layout">
    <ArtifactPreview src={review?.preview} bridge={preview} />
    <ReviewToolbar bridge={preview} browse={browse} threads={toolbarThreads}
      connection={connection} sourceStatus={review?.source_status} canWrite={canWrite}
      replacing={!!replacing} canPick={canPick} onAcceptSelection={acceptSelection} />
    <ThreadPanel review={review} draft={draft} notice={notice} pending={pending}
      selected={selected} attachment={preview.attachment} showEmpty={!review?.threads.length && !pick && !composer.body}
      canWrite={canWrite} canReplace={canReplace} onClose={() => changePanel(false)}
      onCopy={reference => void navigator.clipboard.writeText(reference)
        .catch(() => setNotice('Select the reference to copy it.'))}
      onReveal={reveal} onReplace={replaceAttachment} onLifecycle={lifecycle} />
  </Collapsible.Root>
}
