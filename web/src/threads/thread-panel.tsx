import { Menu } from '@base-ui/react/menu'
import { useRef } from 'react'
import type { ReactNode, Ref } from 'react'
import { targetStates } from '../preview/use-preview-bridge'
import type { TargetGeometry } from '../preview/preview-protocol'
import { menuItem, menuPopup } from '../review/review-toolbar'
import type { Snapshot, Thread } from '../review/use-review'
import { buttonClass, EvidenceDetails, Icon, IconButton, ReviewButton } from '../ui/review-controls'
import { CommentComposer, pickPrompt, targetName } from './comment-composer'
import type { Pick, useCommentComposer } from './comment-composer'
import { ReplyComposer } from './reply-composer'
import type { useReplyComposer } from './reply-composer'

export type NumberedThread = { thread: Thread, number: number }
export type Filter = Thread['lifecycle']
export type DrawerSize = 'medium' | 'expanded'

export const drawerScroll = 'min-h-[var(--inbox-content-min,0px)] flex-1 overflow-auto overscroll-x-contain overscroll-y-[var(--inbox-scroll-chain,contain)] px-[13px] pt-[13px] pb-2.5 ' +
  '[scrollbar-width:thin] phone:px-[11px] phone:pt-2.5'

type Pane =
  | {
      page: 'list', filter: Filter, query: string, threads: NumberedThread[], scrollRef: Ref<HTMLDivElement>,
      onFilter: (filter: Filter) => void, onQuery: (query: string) => void,
      onOpen: (thread: Thread, opener: HTMLButtonElement) => void,
    }
  | {
      page: 'conversation', thread: Thread, review: Snapshot, replies: ReturnType<typeof useReplyComposer>,
      pending: boolean, canReplace: boolean, manualReference: boolean,
      onCopy: (reference: string) => void, onReveal: () => void, onReplace: () => void, onLifecycle: () => void,
    }
  | { page: 'compose', composer: ReturnType<typeof useCommentComposer>, onPick: () => void }
  | {
      page: 'replace', thread: Thread, pick: Pick | null, pending: boolean, canPick: boolean, onPick: () => void,
      onConfirm: () => void,
    }

type ThreadPanelProps = {
  pane: Pane
  size: DrawerSize
  headingRef: Ref<HTMLHeadingElement>
  geometry: ReadonlyMap<string, TargetGeometry>
  canWrite: boolean
  onBack: () => void
  onClose: () => void
  onSize: (size: DrawerSize) => void
}

export function ThreadPanel({ pane, size, headingRef, geometry, canWrite, onBack, onClose, onSize }: ThreadPanelProps) {
  const drag = useRef<{ id: number, y: number } | null>(null)
  const title = pane.page === 'list' ? 'Inbox' :
    pane.page === 'compose' ? 'Comment' : pane.page === 'replace' ? 'Replace attachment' :
    targetName(pane.thread.original_target)
  return <aside id="inbox-drawer" aria-labelledby="inbox-title" data-review-occluder data-size={size}
    className="inbox-drawer pointer-events-auto flex min-h-0 flex-col rounded-[11px] bg-panel text-[.875rem] leading-[1.42] shadow-lift [overflow-wrap:anywhere]">
    <div aria-hidden="true" className="hidden h-5 shrink-0 touch-none cursor-ns-resize place-items-center phone:grid"
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { id: event.pointerId, y: event.clientY }
      }}
      onPointerUp={event => {
        if (drag.current?.id !== event.pointerId) return
        const delta = event.clientY - drag.current.y
        drag.current = null
        if (Math.abs(delta) >= 28) onSize(delta < 0 ? 'expanded' : 'medium')
      }}
      onPointerCancel={() => { drag.current = null }}>
      <span className="h-1 w-[34px] rounded-[6px] bg-border" />
    </div>
    <header className="flex shrink-0 items-center gap-[3px] border-0 border-b border-solid border-border px-[5px] py-1 pl-[14px] phone:py-0 phone:pl-[11px]">
      {pane.page !== 'list' && <IconButton icon="left"
        label={pane.page === 'replace' ? 'Back to conversation' : 'Back to inbox'}
        className="-ml-[5px] mr-0.5" onClick={onBack} />}
      <h1 ref={headingRef} id="inbox-title" tabIndex={-1}
        className="m-0 line-clamp-2 flex-1 text-[.9375rem] leading-[1.22] tracking-[-.025em] outline-none">
        {title}
      </h1>
      {pane.page === 'conversation' && <ThreadActions {...pane} canWrite={canWrite} />}
      <IconButton className="hidden phone:inline-flex" icon={size === 'expanded' ? 'down' : 'up'}
        label={size === 'expanded' ? 'Show less of the inbox' : 'Expand inbox'}
        onClick={() => onSize(size === 'expanded' ? 'medium' : 'expanded')} />
      <IconButton icon="close" label={pane.page === 'compose' ? 'Close comment draft' : 'Close inbox'} onClick={onClose} />
    </header>
    {pane.page === 'list' && <InboxList {...pane} geometry={geometry} />}
    {pane.page === 'conversation' && <Conversation key={pane.thread.thread} {...pane} canWrite={canWrite}
      attachment={geometry.get(pane.thread.thread)} />}
    {pane.page === 'compose' && <CommentComposer composer={pane.composer} scrollClass={drawerScroll}
      onPick={pane.onPick} />}
    {pane.page === 'replace' && <ReplacementDraft {...pane} />}
  </aside>
}

function InboxList({ filter, query, threads, scrollRef, onFilter, onQuery, onOpen, geometry }:
  Extract<Pane, { page: 'list' }> & { geometry: ReadonlyMap<string, TargetGeometry> }) {
  const search = query.trim().toLocaleLowerCase()
  const matches = threads.filter(({ thread }) => {
    if (thread.lifecycle !== filter) return false
    if (!search) return true
    return [targetName(thread.original_target), thread.original_target.quote, targetName(thread.current_target),
      thread.current_target.quote, thread.body, ...thread.replies.map(reply => reply.body)]
      .some(text => text.toLocaleLowerCase().includes(search))
  })
  const openCount = threads.filter(({ thread }) => thread.lifecycle === 'open').length
  return <div ref={scrollRef} className={drawerScroll}>
    <label className="mb-2 block">
      <span className="sr-only">Search threads</span>
      <input type="search" className="min-h-11 w-full rounded-[6px] border border-solid border-border bg-field px-2 py-1 text-base text-ink placeholder:text-muted"
        placeholder="Search threads…" autoComplete="off" value={query} onChange={event => onQuery(event.target.value)} />
    </label>
    <div role="group" aria-label="Thread status" className="mb-2.5 flex items-center gap-[3px]">
      <ReviewButton className="text-[.8125rem]" aria-pressed={filter === 'open'} onClick={() => onFilter('open')}>
        Open <span className="ml-1 tabular-nums text-muted">{openCount}</span>
      </ReviewButton>
      <ReviewButton className="text-[.8125rem]" aria-pressed={filter === 'resolved'} onClick={() => onFilter('resolved')}>
        Resolved <span className="ml-1 tabular-nums text-muted">{threads.length - openCount}</span>
      </ReviewButton>
    </div>
    {matches.length ? <ul className="m-0 list-none p-0">
      {matches.map(({ thread, number }) => {
        const attachment = geometry.get(thread.thread)?.status
        return <li key={thread.thread} className="border-0 border-solid border-border [&+li]:border-t">
          <ReviewButton data-thread-row={thread.thread} onClick={event => onOpen(thread, event.currentTarget)}
            className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-[9px] px-1 py-2.5 text-left text-ink">
            <span aria-label={`Thread ${number}`}
              className="grid size-[30px] place-items-center rounded-full bg-avatar text-[.6875rem] font-bold tabular-nums text-action">{number}</span>
            <span>
              <strong className="block text-[.875rem] leading-[1.25] font-[650]">{targetName(thread.original_target)}</strong>
              <span className="mt-[3px] line-clamp-2 text-[.8125rem] leading-[1.35] text-muted">{thread.body}</span>
            </span>
            <span className="grid justify-items-end gap-1 text-right text-[.6875rem] whitespace-nowrap text-muted">
              {attachment === 'removed' || attachment === 'ambiguous' ? targetStates[attachment] : <Icon name="right" />}
              {!!thread.replies.length && <span>{thread.replies.length} {thread.replies.length === 1 ? 'reply' : 'replies'}</span>}
            </span>
          </ReviewButton>
        </li>
      })}
    </ul> : <p className="my-2 text-muted">{search ? 'No matching conversations.' : `No ${filter} threads.`}</p>}
  </div>
}

function ThreadActions({ thread, review, pending, canWrite, canReplace, onCopy, onReplace, onLifecycle }:
  Extract<Pane, { page: 'conversation' }> & { canWrite: boolean }) {
  return <Menu.Root>
    <Menu.Trigger className={buttonClass + ' inline-flex items-center justify-center px-0'} aria-label="Thread actions">
      <Icon name="more" />
    </Menu.Trigger>
    <Menu.Portal>
      <Menu.Positioner side="bottom" sideOffset={3} align="end" className="z-20">
        <Menu.Popup className={menuPopup}>
          <Menu.Item className={menuItem} onClick={() => onCopy(review.review + '/' + thread.thread)}>Copy reference</Menu.Item>
          {canWrite && <>
            <Menu.Item className={menuItem} disabled={!canReplace} onClick={onReplace}>Replace attachment</Menu.Item>
            <Menu.Item className={menuItem} disabled={pending} onClick={onLifecycle}>
              {thread.lifecycle === 'open' ? 'Resolve' : 'Reopen'}
            </Menu.Item>
          </>}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>
}

function Conversation({ thread, review, replies, canWrite, onReveal, attachment, manualReference }:
  Extract<Pane, { page: 'conversation' }> & { canWrite: boolean, attachment?: TargetGeometry }) {
  const current = thread.current_target
  const original = thread.original_target
  return <>
    <div className={drawerScroll}>
      <ReviewButton aria-label={`Reveal ${targetName(current)}`} onClick={onReveal}
        className="mb-2 flex w-full items-center gap-[9px] bg-field px-2 text-left leading-snug">
        <Icon name="target" />
        <span className="flex-1 truncate text-[.8rem]">{current.quote || targetName(current)}</span>
        <Icon name="right" />
      </ReviewButton>
      {attachment && attachment.status !== 'attached' &&
        <p className="my-1 text-xs text-muted">{targetStates[attachment.status]}</p>}
      {thread.lifecycle === 'resolved' && <p className="my-1 text-xs text-muted">Resolved</p>}
      {manualReference && <label className="mb-2 grid gap-1 text-xs">Thread reference
        <input className="min-h-11 w-full rounded-[6px] border border-solid border-border bg-field p-2 text-base"
          readOnly value={review.review + '/' + thread.thread} onFocus={event => event.currentTarget.select()} />
      </label>}
      <article aria-label="Conversation" className="my-2.5">
        <Message body={thread.body} date={thread.created_at} />
        {thread.replies.map(reply => <Message key={reply.id} body={reply.body} date={reply.created_at} reply />)}
      </article>
      <EvidenceDetails label="Original target">
        <p className="mx-2 my-1 text-xs text-muted">Revision {thread.original_revision}</p>
        <p className="mx-2 my-1 text-[.8rem]">{original.before} <b>{original.quote}</b> {original.after}</p>
        {original.incomplete && <p className="mx-2 my-1 text-xs text-muted">Target evidence incomplete</p>}
        {original.truncated && <p className="mx-2 my-1 text-xs text-muted">Target evidence truncated</p>}
      </EvidenceDetails>
      <EvidenceDetails label="Current attachment">
        <p className="mx-2 my-1 text-[.8rem]">{targetName(current)}</p>
        <p className="mx-2 my-1 text-xs text-muted">Revision {thread.current_revision}</p>
        <code className="mx-2 my-1 block select-all text-xs" data-testid="reference">{review.review}/{thread.thread}</code>
      </EvidenceDetails>
    </div>
    {canWrite && <ReplyComposer thread={thread.thread} composer={replies} />}
  </>
}

const displayDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

function Message({ body, date, reply = false }: { body: string, date: string, reply?: boolean }) {
  const timestamp = new Date(date)
  return <div className="mb-2.5 grid grid-cols-[auto_minmax(0,1fr)] gap-[9px] last:mb-0">
    <span aria-hidden="true" className={'grid size-[30px] place-items-center rounded-full text-[.6875rem] font-bold text-action ' +
      (reply ? 'bg-avatar-alt' : 'bg-avatar')}>R</span>
    <div>
      <header className="flex flex-wrap items-baseline justify-between gap-x-2">
        <strong className="text-[.8125rem]">Reviewer</strong>
        {Number.isFinite(timestamp.valueOf()) && <time dateTime={date} className="text-[.6875rem] whitespace-nowrap text-muted">
          {displayDate.format(timestamp)}
        </time>}
      </header>
      <p className="mt-[3px] mb-0 text-[.9375rem] leading-[1.43] whitespace-pre-wrap phone:text-[.875rem]">{body}</p>
    </div>
  </div>
}

function ReplacementDraft({ thread, pick, pending, canPick, onPick, onConfirm }: Extract<Pane, { page: 'replace' }>) {
  return <>
    <div className={drawerScroll}>
      <blockquote className="m-0 whitespace-pre-wrap">{thread.body}</blockquote>
      <p className="my-2 rounded-[6px] bg-field px-2.5 py-2 text-[.8rem]">
        {pick ? pick.target.quote || targetName(pick.target) : pickPrompt}
      </p>
      {pick?.target.incomplete && <p className="my-1 text-xs">Target evidence incomplete</p>}
      {pick?.target.truncated && <p className="my-1 text-xs">Target evidence truncated</p>}
    </div>
    <div className="flex shrink-0 flex-wrap justify-end gap-1 px-[11px] py-2">
      <ReviewButton disabled={!canPick} onClick={onPick}>{pick ? 'Pick another target' : 'Pick a target'}</ReviewButton>
      <ReviewButton primary disabled={!pick || pending} onClick={onConfirm}>Confirm replacement</ReviewButton>
    </div>
  </>
}
