import { strings } from '../../strings'
import { CloudUpIcon } from './icons'

export function PendingIcon({ nextToPendingText = false }: { nextToPendingText?: boolean }) {
  const a11y = nextToPendingText
    ? ({ 'aria-hidden': true } as const)
    : ({ role: 'img', 'aria-label': strings.pending, title: strings.pending } as const)
  return (
    <span
      {...a11y}
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary"
    >
      <CloudUpIcon size={14} />
    </span>
  )
}

export function EmptyTag() {
  return (
    <span className="rounded-[6px] bg-empty px-[7px] py-0.5 text-xs font-bold text-on-primary">
      {strings.empty}
    </span>
  )
}
