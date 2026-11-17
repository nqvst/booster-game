import { COLOR } from './theme.ts'
import { TAU, additive, glowDot } from './brush.ts'

// What a trail is made of: one entry per kind of particle, with how it moves, its color and how it's drawn.
// trail.ts sheds and moves them. A new trail = an entry in KINDS and an option in skins.ts SKINS.trail.

export type Particle = {
  kind: ParticleKind
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number // life at birth
  size: number
  color: string
  spin: number // random per particle: turn rate, or a phase
  angle: number // the rocket's angle when it was shed
}

// rate: per second per engine. life: seconds. speed: px/s along the plume. scatter: radians off it.
// gravity: px/s², negative rises. size: px. drag: 1/s. ride: adds the rocket's own velocity, like real exhaust.
type Look = {
  rate: number
  life: [number, number]
  speed: [number, number]
  scatter: number
  gravity: number
  size: [number, number]
  drag?: number
  ride?: boolean
}
// lifeLeft: 1 at birth → 0.
type Draw = (ctx: CanvasRenderingContext2D, particle: Particle, lifeLeft: number, clock: number) => void
// color: picked at birth. flame: the middle color of the rocket's flame skin.
type Kind = { look: Look; color(clock: number, flame: string): string; draw: Draw }

const EMBER = '#ff8a3a'
const pick = (...colors: string[]) => () => colors[Math.floor(Math.random() * colors.length)]
const hue = (speed: number, light: number) => (clock: number) => `hsl(${(clock * speed) % 360} 100% ${light}%)`
const fade = (lifeLeft: number) => Math.min(1, lifeLeft * 2) // solid, then gone in the last half

const TABLE = {
  // Plain exhaust is puffs and embers.
  puff: {
    look: {
      rate: 70, life: [0.45, 0.85], speed: [150, 260], scatter: 0.15, gravity: 0, size: [2.5, 4.5],
      drag: 2.5, ride: true,
    },
    color: () => COLOR.exhaust,
    draw: (ctx, puff, lifeLeft) => disc(ctx, puff, puff.size * (3.2 - 2.2 * lifeLeft), lifeLeft * 0.4),
  },
  ember: {
    look: { rate: 70, life: [0.15, 0.35], speed: [150, 260], scatter: 0.15, gravity: 0, size: [1.2, 2.4], ride: true },
    color: (_clock, flame) => flame,
    draw(ctx, ember, lifeLeft) {
      // White-hot out of the nozzle, then the flame's color
      const glowing = { ...ember, color: lifeLeft > 0.5 ? COLOR.flame[0] : ember.color }
      additive(ctx, () => disc(ctx, glowing, ember.size * (0.5 + lifeLeft * 0.5), lifeLeft))
    },
  },
  rainbow: {
    look: { rate: 70, life: [0.6, 0.9], speed: [20, 50], scatter: 0.6, gravity: 0, size: [3, 5] },
    color: hue(240, 65),
    draw(ctx, dot, lifeLeft) {
      const radius = dot.size * (2 - lifeLeft)
      additive(ctx, () => glowDot(ctx, dot.x, dot.y, { radius, color: dot.color, alpha: lifeLeft * 0.9 }))
    },
  },
  petals: {
    look: { rate: 14, life: [1.4, 2.2], speed: [30, 70], scatter: 0.6, gravity: 35, size: [2, 3.2] },
    color: pick('#ffb7d5', '#fff0f5', '#ff8ab8', '#ffd166'),
    draw(ctx, petal, lifeLeft, clock) {
      const flutter = Math.sin(clock * 6 + petal.spin) * 1.8
      turned(ctx, { ...petal, x: petal.x + flutter }, fade(lifeLeft), () => {
        ctx.beginPath()
        ctx.ellipse(0, 0, petal.size, petal.size * 0.55, 0, 0, TAU)
        ctx.fill()
      })
    },
  },
  ash: {
    look: { rate: 30, life: [1.5, 2.5], speed: [15, 45], scatter: 0.6, gravity: 12, size: [1, 2.4] },
    color: () => (Math.random() < 0.2 ? EMBER : pick('#8a8a8a', '#5a5450', '#3a3634')()),
    draw(ctx, fleck, lifeLeft) {
      const ember = fleck.color === EMBER
      ctx.globalAlpha = ember ? lifeLeft : Math.min(1, lifeLeft * 1.5) * 0.8
      ctx.fillStyle = fleck.color
      ctx.fillRect(fleck.x - fleck.size / 2, fleck.y - fleck.size / 2, fleck.size, fleck.size)
      ctx.globalAlpha = 1
      if (ember) additive(ctx, () => glowDot(ctx, fleck.x, fleck.y, { radius: 4, color: EMBER, alpha: lifeLeft * 0.6 }))
    },
  },
  glitter: {
    look: { rate: 45, life: [0.7, 1.2], speed: [30, 90], scatter: 0.6, gravity: 40, size: [0.8, 1.6] },
    color: pick('#ffffff', '#ffe08a', '#8af0ff', '#ff9af5'),
    draw(ctx, sparkle, lifeLeft, clock) {
      const twinkle = 0.5 + 0.5 * Math.sin(clock * 30 + sparkle.spin * 10)
      additive(ctx, () => {
        ctx.globalAlpha = lifeLeft * twinkle
        ctx.fillStyle = sparkle.color
        ctx.fillRect(sparkle.x - sparkle.size, sparkle.y - 0.4, sparkle.size * 2, 0.8)
        ctx.fillRect(sparkle.x - 0.4, sparkle.y - sparkle.size, 0.8, sparkle.size * 2)
        ctx.globalAlpha = 1
      })
    },
  },
  bubbles: {
    look: { rate: 16, life: [1, 1.8], speed: [30, 80], scatter: 0.6, gravity: -45, size: [1.5, 3.5], drag: 1.5 },
    color: pick('#c8f0ff', '#e8fbff', '#9adcf5'),
    draw(ctx, bubble, lifeLeft) {
      const radius = bubble.size * (1.6 - 0.6 * lifeLeft)
      ctx.globalAlpha = fade(lifeLeft) * 0.85
      ctx.strokeStyle = bubble.color
      ctx.lineWidth = 0.6
      ctx.beginPath()
      ctx.arc(bubble.x, bubble.y, radius, 0, TAU)
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(bubble.x - radius * 0.5, bubble.y - radius * 0.5, 0.8, 0.8) // glint
      ctx.globalAlpha = 1
    },
  },
  hearts: {
    look: { rate: 10, life: [1, 1.6], speed: [25, 60], scatter: 0.6, gravity: -18, size: [2.2, 3.4], drag: 1 },
    color: pick('#ff4f7a', '#ff86a8', '#ff2d55', '#ffc2d4'),
    draw(ctx, heart, lifeLeft, clock) {
      const s = heart.size
      const sway = { ...heart, spin: 0, angle: Math.sin(clock * 4 + heart.spin) * 0.3 }
      turned(ctx, sway, fade(lifeLeft), () => {
        ctx.beginPath()
        ctx.moveTo(0, s * 0.9)
        ctx.bezierCurveTo(-s * 1.6, -s * 0.2, -s * 0.7, -s * 1.2, 0, -s * 0.4)
        ctx.bezierCurveTo(s * 0.7, -s * 1.2, s * 1.6, -s * 0.2, 0, s * 0.9)
        ctx.fill()
      })
    },
  },
  snow: {
    look: { rate: 30, life: [1.5, 2.5], speed: [10, 40], scatter: 0.6, gravity: 18, size: [0.8, 1.8], drag: 1 },
    color: pick('#ffffff', '#eaf4ff', '#d4e8ff'),
    draw(ctx, flake, lifeLeft, clock) {
      const drift = Math.sin(clock * 3 + flake.spin) * 2.5
      disc(ctx, { ...flake, x: flake.x + drift }, flake.size, fade(lifeLeft) * 0.9)
    },
  },
  confetti: {
    look: { rate: 30, life: [1, 1.8], speed: [40, 110], scatter: 0.8, gravity: 60, size: [1.4, 2.4], drag: 1 },
    color: pick('#ff4d4d', '#ffd23f', '#3ddc84', '#3fa9ff', '#c86bff', '#ff8a3a'),
    draw(ctx, scrap, lifeLeft, clock) {
      const tumble = Math.cos(clock * 9 + scrap.spin * 3) // seen edge-on as it flips
      const { size } = scrap
      turned(ctx, scrap, fade(lifeLeft), () => ctx.fillRect(-size, -size * 0.5 * tumble, size * 2, size * tumble))
    },
  },
  smoke: {
    look: { rate: 40, life: [0.9, 1.6], speed: [40, 90], scatter: 0.3, gravity: -12, size: [3, 5], drag: 1.5 },
    color: pick('#2a2a2e', '#3c3a3a', '#1c1c20'),
    draw: (ctx, cloud, lifeLeft) => disc(ctx, cloud, cloud.size * (2.6 - 1.6 * lifeLeft), lifeLeft * 0.4),
  },
  sparks: {
    look: { rate: 50, life: [0.25, 0.6], speed: [140, 260], scatter: 0.5, gravity: 240, size: [0.7, 1.3] },
    color: pick('#ffffff', '#fff2a8', '#ffc24a'),
    draw(ctx, spark, lifeLeft) {
      additive(ctx, () => {
        ctx.globalAlpha = lifeLeft
        ctx.strokeStyle = spark.color
        ctx.lineWidth = spark.size
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(spark.x, spark.y)
        ctx.lineTo(spark.x - spark.vx * 0.03, spark.y - spark.vy * 0.03) // streak back along its path
        ctx.stroke()
      })
    },
  },
  stars: {
    look: { rate: 12, life: [0.9, 1.5], speed: [25, 70], scatter: 0.7, gravity: 0, size: [2, 3.4], drag: 1 },
    color: pick('#fff3a0', '#ffd84a', '#ffffff'),
    draw(ctx, star, lifeLeft) {
      const glow = { radius: star.size * 2.5, color: star.color, alpha: lifeLeft * 0.35 }
      additive(ctx, () => glowDot(ctx, star.x, star.y, glow))
      turned(ctx, star, fade(lifeLeft), () => {
        ctx.beginPath()
        for (let i = 0; i < 10; i++) {
          const radius = i % 2 ? star.size * 0.45 : star.size
          ctx.lineTo(Math.sin((i * TAU) / 10) * radius, -Math.cos((i * TAU) / 10) * radius)
        }
        ctx.fill()
      })
    },
  },
  // Hoops the rocket leaves behind, widening as they fade. The scoreboard record holder's trail.
  rings: {
    look: { rate: 8, life: [0.8, 1.1], speed: [60, 90], scatter: 0.04, gravity: 0, size: [3.5, 4.5], drag: 1.5 },
    color: hue(300, 62),
    draw(ctx, ring, lifeLeft) {
      const radius = ring.size * (2.6 - 1.6 * lifeLeft)
      additive(ctx, () => {
        ctx.globalAlpha = lifeLeft
        ctx.strokeStyle = ring.color
        ctx.lineWidth = 1.4
        ctx.beginPath()
        // Seen from the side: flat across the plume
        ctx.ellipse(ring.x, ring.y, radius, radius * 0.38, ring.angle, 0, TAU)
        ctx.stroke()
      })
    },
  },
} satisfies Record<string, Kind>

export type ParticleKind = keyof typeof TABLE
export const KINDS: Record<ParticleKind, Kind> = TABLE
export type TrailKind = Exclude<ParticleKind, 'puff' | 'ember'> // the ones a skin can pick

function disc(ctx: CanvasRenderingContext2D, { x, y, color }: Pick<Particle, 'x' | 'y' | 'color'>, radius: number, alpha: number) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, TAU)
  ctx.fill()
  ctx.globalAlpha = 1
}

// Draws at the particle, turned as far as it has spun since birth (from its birth angle), filled with its color.
function turned(ctx: CanvasRenderingContext2D, particle: Particle, alpha: number, draw: () => void) {
  ctx.save()
  ctx.translate(particle.x, particle.y)
  ctx.rotate(particle.angle + particle.spin * (particle.max - particle.life))
  ctx.globalAlpha = alpha
  ctx.fillStyle = particle.color
  draw()
  ctx.restore()
}
