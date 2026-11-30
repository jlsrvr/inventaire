import type { ReactNode } from 'react'

export function PinkHeader({ variant = 'app', children }: { variant?: 'app' | 'login'; children: ReactNode }) {
  const layout =
    variant === 'app'
      ? 'flex items-start justify-between gap-3 rounded-b-sheet px-5 pt-7 pb-10'
      : 'flex flex-col gap-[18px] rounded-b-[32px] px-6 py-[72px]'
  return <header className={`bg-primary text-on-primary ${layout}`}>{children}</header>
}

export function HeaderTitle({
  title,
  subtitle,
  size = 'app',
}: {
  title: string
  subtitle?: ReactNode
  size?: 'app' | 'login'
}) {
  const app = size === 'app'
  return (
    <div className={`flex flex-col ${app ? 'gap-1' : 'gap-1.5'}`}>
      <h1
        className={`m-0 leading-none font-extrabold tracking-[-0.03em] ${app ? 'text-[38px]' : 'text-[40px]'}`}
      >
        {title}
      </h1>
      {subtitle}
    </div>
  )
}
