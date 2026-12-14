import { ComingSoon } from '../components/ComingSoon.tsx'
import { ScreenHeader } from '../components/ScreenHeader.tsx'

export function JourneyScreen() {
  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title="Journey to 10%" />
      <ComingSoon
        items={[
          '12-stage map from 22% to 10% body fat, with bosses',
          'Avatar now vs goal, achievements',
          'Sunday check-in, progress photos, backup (file export + Google Drive)'
        ]}
      />
    </div>
  )
}
