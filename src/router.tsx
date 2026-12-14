import { createBrowserRouter } from 'react-router'
import { AppShell } from './components/AppShell.tsx'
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
    ],
  },
])
