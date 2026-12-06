import { Button } from '@base-ui/react/button'
import { Collapsible } from '@base-ui/react/collapsible'
import type { Ref, ReactNode } from 'react'

const buttonBase = 'min-h-[44px] min-w-[44px] max-w-full cursor-pointer rounded-lg border-0 ' +
  'bg-transparent px-2 py-1 text-action [overflow-wrap:anywhere] ' +
  'data-disabled:cursor-default data-disabled:text-muted ' +
  'aria-pressed:bg-action-bg aria-pressed:font-[650] data-panel-open:bg-action-bg data-panel-open:font-[650]'

export const buttonClass = buttonBase + ' enabled:hover:bg-action-bg'

type ReviewButtonProps = Omit<Button.Props, 'className'> & {
  ref?: Ref<HTMLButtonElement>
  primary?: boolean
}

export function ReviewButton({ primary, ...props }: ReviewButtonProps) {
  const classes = primary
    ? buttonBase + ' font-[650] enabled:bg-action enabled:text-on-action'
    : buttonClass
  return <Button className={classes} {...props} />
}

export function EvidenceDetails({ label, children }: { label: string, children: ReactNode }) {
  return <Collapsible.Root>
    <Collapsible.Trigger className="group block w-full cursor-pointer border-0 bg-transparent p-0 text-left text-ink">
      <span aria-hidden="true" className="mr-1 inline-block group-data-panel-open:rotate-90">▸</span>
      {label}
    </Collapsible.Trigger>
    <Collapsible.Panel keepMounted>{children}</Collapsible.Panel>
  </Collapsible.Root>
}
