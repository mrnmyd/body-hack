import { Outlet } from 'react-router'
import { useDriveAutoSync } from '../db/useDriveSync.ts'
import { BottomNav } from './BottomNav.tsx'
import { RestTimerBar } from './train/RestTimerBar.tsx'

/** Phone-width column with the 5-tab bar pinned to the bottom. */
export function AppShell() {
  useDriveAutoSync()
  return (
    <div className="mx-auto min-h-dvh max-w-md">
      <main className="px-5 pt-[max(20px,env(safe-area-inset-top))] pb-32">
        <Outlet />
      </main>
      <RestTimerBar />
      <BottomNav />
    </div>
  )
}
