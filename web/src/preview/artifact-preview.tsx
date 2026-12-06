import type { PreviewBridge } from './use-preview-bridge'

type ArtifactPreviewProps = {
  src: string | undefined
  bridge: Pick<PreviewBridge, 'closed' | 'generation' | 'frame' | 'loaded' | 'phase' | 'highlight'>
}

export function ArtifactPreview({ src, bridge }: ArtifactPreviewProps) {
  const { closed, generation, frame, loaded, phase, highlight } = bridge
  const firstBox = highlight?.boxes[0]
  return <div className="relative overflow-hidden rounded-xl border border-solid border-border bg-canvas [grid-area:canvas]">
    {!closed && src && <iframe key={generation} ref={frame} sandbox="allow-scripts"
      className="block size-full border-0 bg-[Canvas] focus-visible:outline-offset-[-2px]"
      title="Artifact preview" src={src + '&generation=' + generation}
      referrerPolicy="no-referrer" onLoad={loaded} />}
    {!closed && phase.state === 'ready' && highlight && <>
      {highlight.boxes.map(([left, top, width, height], index) =>
        <div key={index} aria-hidden="true" data-scena-outline style={{ left, top, width, height }}
          className="pointer-events-none absolute outline-solid outline-[3px] outline-offset-[1px] outline-selection [box-shadow:0_0_0_6px_var(--linen-canvas)]" />)}
      {firstBox && highlight.hint && <span aria-hidden="true"
        className="anchor-hint pointer-events-none absolute max-w-[min(9rem,50%-4px)] rounded bg-action px-2 py-0.5 text-[.75rem] text-on-action [overflow-wrap:anywhere]"
        style={{ left: `clamp(4px, ${firstBox[0]}px, 100% - min(9rem, 50%))`, top: Math.max(0, firstBox[1] - 20) }}>
        {highlight.hint}</span>}
    </>}
  </div>
}
