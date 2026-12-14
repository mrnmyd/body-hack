import { createBrowserRouter } from 'react-router'
import { AppShell } from './components/AppShell.tsx'
import { BackupScreen } from './screens/BackupScreen.tsx'
import { CheckInScreen } from './screens/CheckInScreen.tsx'
import { FuelScreen } from './screens/FuelScreen.tsx'
import { JourneyScreen } from './screens/JourneyScreen.tsx'
import { StatsScreen } from './screens/StatsScreen.tsx'
import { TodayScreen } from './screens/TodayScreen.tsx'
import { TrainScreen } from './screens/TrainScreen.tsx'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <TodayScreen /> },
      { path: 'train', element: <TrainScreen /> },
      { path: 'fuel', element: <FuelScreen /> },
      { path: 'stats', element: <StatsScreen /> },
      { path: 'journey', element: <JourneyScreen /> },
      { path: 'journey/check-in', element: <CheckInScreen /> },
      { path: 'journey/backup', element: <BackupScreen /> },
    ],
  },
])
