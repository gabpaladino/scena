import { Button } from '@base-ui/react/button'
import type { Ref } from 'react'

export const buttonClass = 'review-button min-h-11 min-w-11 max-w-full touch-manipulation ' +
  'rounded-control px-2 py-1 [overflow-wrap:anywhere]'

const glyphs = {
  comment: 'M4 5h16v11H9l-5 4V5Zm5 5.5h6m-3-3v6',
  threads: 'M4 5h16v11H9l-5 4V5Zm4 4h8m-8 3h5',
  inspect: 'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4m-4-10v6m-3-3h6',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  left: 'm14 6-6 6 6 6',
  right: 'm10 6 6 6-6 6',
  close: 'm6 6 12 12M18 6 6 18',
  check: 'm5 12 4 4L19 6',
  reopen: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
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
  return <Button className={buttonClass + (primary ? ' review-button-primary font-[650]' : '') + ' ' + className}
    {...props} />
}

export function IconButton({ icon, label, tooltip, className = '', children, ...props }:
  ReviewButtonProps & { icon: IconName, label: string, tooltip?: string }) {
  return <ReviewButton aria-label={label} data-tip={tooltip} className={
    'inline-flex items-center justify-center gap-1 px-0 ' + className
  } {...props}>
    <Icon name={icon} />{children}
  </ReviewButton>
}
