const CM_PER_IN = 2.54

/**
 * US Navy body-fat estimate for men, all measurements in inches.
 * The primary body-fat number in the app; BIA scale readings are secondary only.
 */
export function navyBodyFatMale(heightCm: number, waistIn: number, neckIn: number): number {
  const heightIn = heightCm / CM_PER_IN
  const diff = waistIn - neckIn
  if (diff <= 0) throw new RangeError('Waist must be larger than neck')
  return 86.01 * Math.log10(diff) - 70.041 * Math.log10(heightIn) + 36.76
}

export function waistToHeight(waistIn: number, heightCm: number): number {
  return (waistIn * CM_PER_IN) / heightCm
}
