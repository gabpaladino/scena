import { Collapsible } from '@base-ui/react/collapsible'
import { useRef } from 'react'
import type { RefObject } from 'react'
import type { PreviewBridge } from '../preview/use-preview-bridge'
import type { RefineDirection } from '../preview/preview-protocol'
import { buttonClass, ReviewButton } from '../ui/review-controls'
import type { Snapshot } from './use-review'

const refinement: { direction: RefineDirection, label: string }[] = [
  { direction: 'parent', label: 'Parent' },
  { direction: 'child', label: 'Child' },
  { direction: 'overlap', label: 'Overlap' },
]
const toolGroup = 'flex flex-wrap items-center gap-1'

function statusText(phase: PreviewBridge['phase']) {
  switch (phase.state) {
    case 'loading': return 'Loading preview'
    case 'ready': return 'Ready'
    case 'timeout': return 'Preview did not respond'
    case 'blocked': return 'Blocked resource: ' + phase.resource
  }
}

type ReviewToolbarProps = {
  bridge: Pick<PreviewBridge, 'mode' | 'changeMode' | 'closed' | 'phase' | 'refine' | 'selection' | 'reload' | 'close'>
  browse: RefObject<HTMLButtonElement | null>
  threads: RefObject<HTMLButtonElement | null>
  connection: string
  sourceStatus: Snapshot['source_status'] | undefined
  canWrite: boolean
  replacing: boolean
  canPick: boolean
  onAcceptSelection: () => void
}

export function ReviewToolbar({ bridge, browse, threads, connection, sourceStatus, canWrite, replacing,
                                canPick, onAcceptSelection }: ReviewToolbarProps) {
  const { mode, changeMode, closed, phase, refine, selection, reload, close } = bridge
  const reloadButton = useRef<HTMLButtonElement>(null)
  const ready = phase.state === 'ready' && !closed
  const previewProblem = !closed && phase.state !== 'ready' && phase.state !== 'loading'
  return <footer aria-label="Preview controls"
    className="min-w-0 max-w-[min(100%,38rem)] justify-self-center rounded-xl border border-solid border-border bg-panel px-2 py-1 text-[.875rem] shadow-lift [grid-area:footer]">
    <div className={toolGroup + ' justify-center'} role="group" aria-label="Review tools">
      <ReviewButton ref={browse} aria-pressed={mode === 'browse'} onClick={() => changeMode('browse')}>Browse</ReviewButton>
      <ReviewButton aria-pressed={mode === 'element'} disabled={!canWrite || !ready} onClick={() => changeMode('element')}>Inspect</ReviewButton>
      <Collapsible.Trigger ref={threads} className={buttonClass}>Threads</Collapsible.Trigger>
    </div>
    <div className={toolGroup + ' justify-center'} role="group" aria-label="Inspect tools">
      <ReviewButton aria-pressed={mode === 'text'} disabled={!canWrite || !ready}
        onClick={() => changeMode('text')}>Pick text</ReviewButton>
      {mode === 'element' && refinement.map(({ direction, label }) =>
        <ReviewButton key={direction} disabled={!ready} onClick={() => refine(direction)}>{label}</ReviewButton>)}
      {mode === 'text' && <ReviewButton disabled={!selection || !canPick} onClick={onAcceptSelection}>
        {replacing ? 'Use selection' : 'Comment on selection'}</ReviewButton>}
    </div>
    <div className={toolGroup + ' justify-between border-0 border-t border-solid border-border text-muted'}>
      <div className="max-h-24 min-w-0 flex-[1_1_10rem] overflow-auto py-1 [overflow-wrap:anywhere]">
        <span role="status" className={previewProblem ? 'block text-warning' : 'block'}>
          {closed ? 'Preview closed' : statusText(phase)}
        </span>
        {connection && <span className="block">{connection}</span>}
        {sourceStatus && sourceStatus !== 'available' && <span className="block text-warning">
          {sourceStatus === 'invalid' ? 'Invalid source' : 'Source unavailable'}
        </span>}
      </div>
      <div className={toolGroup}>
        <ReviewButton ref={reloadButton} onClick={reload}>Reload</ReviewButton>
        {!closed && <ReviewButton onClick={() => { close(); reloadButton.current?.focus() }}>Close</ReviewButton>}
      </div>
    </div>
  </footer>
}
