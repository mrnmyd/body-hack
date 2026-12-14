import type { ReactNode } from 'react'
import { NavLink } from 'react-router'

type Tab = { to: string; label: string; icon: ReactNode }

const iconProps = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

const tabs: Tab[] = [
  {
    to: '/',
    label: 'Today',
    icon: (
      <svg {...iconProps}>
        <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
      </svg>
    ),
  },
  {
    to: '/train',
    label: 'Train',
    icon: (
      <svg {...iconProps}>
        <path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12" />
      </svg>
    ),
  },
  {
    to: '/fuel',
    label: 'Fuel',
    icon: (
      <svg {...iconProps}>
        <path d="M3 12h18a9 9 0 0 1-18 0z" />
        <path d="M8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4" />
      </svg>
    ),
  },
  {
    to: '/stats',
    label: 'Stats',
    icon: (
      <svg {...iconProps}>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </svg>
    ),
  },
  {
    to: '/journey',
    label: 'Journey',
    icon: (
      <svg {...iconProps}>
        <path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" />
        <path d="M9 4v14M15 6v14" />
      </svg>
    ),
  },
]

export function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-md px-3 pb-[max(14px,env(safe-area-inset-bottom))]"
    >
      <div className="grid h-17 grid-cols-5 items-center rounded-[22px] border border-line bg-surface/95 backdrop-blur">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 text-[11px] ${isActive ? 'font-semibold text-lime' : 'text-muted'}`
            }
          >
            {tab.icon}
            {tab.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
