import { Button } from '@base-ui/react/button'
import { Collapsible } from '@base-ui/react/collapsible'
import type { Ref, ReactNode } from 'react'

const buttonBase = 'min-h-11 min-w-11 max-w-full touch-manipulation cursor-pointer rounded-[6px] ' +
  'border-0 bg-transparent px-2.5 py-1 text-action [overflow-wrap:anywhere] ' +
  'data-disabled:cursor-default data-disabled:text-muted aria-pressed:bg-active aria-expanded:bg-active'
export const buttonClass = buttonBase + ' enabled:hover:bg-active'

const glyphs = {
  mark: 'M20 8V5h-3M4 8V5h3m13 11v3h-3M4 16v3h3m0-9 3 3 6-6',
  threads: 'M4 5h16v11H9l-5 4V5Zm4 4h8m-8 3h5',
  inspect: 'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4m-4-10v6m-3-3h6',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  left: 'm14 6-6 6 6 6',
  right: 'm10 6 6 6-6 6',
  close: 'm6 6 12 12M18 6 6 18',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  target: 'M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM12 2v4m0 12v4M2 12h4m12 0h4',
  text: 'M4 7V4h16v3M12 4v16m-4 0h8',
}

type IconName = keyof typeof glyphs

export function Icon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" className="pointer-events-none size-[18px] shrink-0"
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.55}
    strokeLinecap="round" strokeLinejoin="round">
    <path d={glyphs[name]} />
  </svg>
}

type ReviewButtonProps = Omit<Button.Props, 'className'> & {
  ref?: Ref<HTMLButtonElement>
  primary?: boolean
  className?: string
}

export function ReviewButton({ primary, className = '', ...props }: ReviewButtonProps) {
  const classes = primary
    ? buttonBase + ' bg-active font-[650] enabled:bg-action enabled:text-on-action enabled:hover:brightness-110'
    : buttonClass
  return <Button className={classes + ' ' + className} {...props} />
}

export function IconButton({ icon, label, tooltip, className = '', children, ...props }:
  ReviewButtonProps & { icon: IconName, label: string, tooltip?: string }) {
  return <ReviewButton aria-label={label} data-tip={tooltip} className={
    'inline-flex items-center justify-center gap-1 px-0 ' + className
  } {...props}>
    <Icon name={icon} />{children}
  </ReviewButton>
}

export function EvidenceDetails({ label, children }: { label: string, children: ReactNode }) {
  return <Collapsible.Root>
    <Collapsible.Trigger className={buttonClass + ' group block w-full text-left text-[.8125rem]'}>
      <span className="mr-1 inline-flex align-middle group-data-panel-open:rotate-90"><Icon name="right" /></span>
      {label}
    </Collapsible.Trigger>
    <Collapsible.Panel>{children}</Collapsible.Panel>
  </Collapsible.Root>
}
