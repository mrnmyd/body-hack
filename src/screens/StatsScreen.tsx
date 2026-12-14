import { ComingSoon } from '../components/ComingSoon.tsx'
import { ScreenHeader } from '../components/ScreenHeader.tsx'

export function StatsScreen() {
  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title="Stats" />
      <ComingSoon
        items={[
          'Weight with 7-day trend and a projected finish-date range',
          'Learned maintenance calories and the coach card (adjustment rules)',
          'Body fat, waist, strength trends, muscle map and adherence calendar'
        ]}
      />
    </div>
  )
}
