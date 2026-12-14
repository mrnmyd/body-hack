/**
 * Illustrated body that gets leaner with body fat: every number of the torso path is
 * interpolated between the 22% shape (t = 0) and the 10% shape (t = 1); abs fade in past halfway.
 */
const SOFT = [22, 40, 50, 32, 78, 40, 76, 70, 74, 88, 71, 98, 69, 122, 31, 122, 29, 98, 26, 88, 24, 70]
const LEAN = [18, 40, 50, 31, 82, 40, 78, 66, 70, 84, 65, 98, 65, 122, 35, 122, 35, 98, 30, 84, 22, 66]
const CMDS = ['M', ' ', ' Q', ' ', ' ', ' ', ' L', ' ', ' Q', ' ', ' ', ' ', ' L', ' ', ' L', ' ', ' L', ' ', ' Q', ' ', ' ', ' ']

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const f = (n: number) => n.toFixed(1)

function torso(t: number) {
  return SOFT.map((a, i) => `${CMDS[i]}${f(mix(a, LEAN[i], t))}`).join('') + ' Z'
}

type Props = { t: number; goal?: boolean; label: string; size?: number }

export function Avatar({ t, goal = false, label, size = 110 }: Props) {
  const fill = goal ? '#1b2a12' : '#3a4a63'
  const stroke = goal ? '#b8f35a' : 'none'
  const armTop = mix(21, 16, t)
  const armBottom = mix(13, 8, t)
  const armEnd = mix(96, 93, t)
  const abs = Math.max(0, (t - 0.5) * 2) * 0.7
  return (
    <svg width={size} height={(size * 130) / 100} viewBox="0 0 100 130" role="img" aria-label={label}>
      <circle cx="50" cy="18" r="11" fill={fill} stroke={stroke} strokeWidth="2" />
      {!goal && <rect x="45" y="27" width="10" height="8" fill={fill} />}
      <line x1={f(armTop)} y1="43" x2={f(armBottom)} y2={f(armEnd)} stroke={goal ? '#b8f35a' : fill} strokeWidth="9" strokeLinecap="round" opacity={goal ? 0.8 : 1} />
      <line x1={f(100 - armTop)} y1="43" x2={f(100 - armBottom)} y2={f(armEnd)} stroke={goal ? '#b8f35a' : fill} strokeWidth="9" strokeLinecap="round" opacity={goal ? 0.8 : 1} />
      <path d={torso(t)} fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
      {abs > 0 && (
        <path
          d="M50 46 V100 M42 66 H58 M43 78 H57 M44 90 H56 M36 52 Q50 60 64 52"
          fill="none"
          stroke={goal ? '#b8f35a' : '#8d99ab'}
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity={abs}
        />
      )}
    </svg>
  )
}
