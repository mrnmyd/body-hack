import { ComingSoon } from '../components/ComingSoon.tsx'
import { ScreenHeader } from '../components/ScreenHeader.tsx'

export function TrainScreen() {
  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title="Train" />
      <ComingSoon
        items={[
          "Today's session with ramp-up and deload rules applied",
          'Pre-filled sets: one tap logs a set and starts the rest timer',
          'One tick per accessory exercise; Finish session logs the rest as planned',
          "Shoulder check with the plan's swaps; progression suggestions"
        ]}
      />
    </div>
  )
}
