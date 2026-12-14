import { ComingSoon } from '../components/ComingSoon.tsx'
import { ScreenHeader } from '../components/ScreenHeader.tsx'

export function FuelScreen() {
  return (
    <div className="flex flex-col gap-4">
      <ScreenHeader title="Fuel" />
      <ComingSoon
        items={[
          'Three meal slots with one-tap templates and the meal-3 weekly rotation',
          'Calorie and macro rings, water counter',
          'Pork thali and alcohol nights as planned exceptions',
          'Weekly shopping list'
        ]}
      />
    </div>
  )
}
