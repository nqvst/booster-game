import { SKINS } from './skins.ts'
import { NOZZLE_Y } from './sprites.ts'
import { rand } from './brush.ts'
import { KINDS } from './trail-kinds.ts'
import type { Particle, ParticleKind } from './trail-kinds.ts'
import type { Rocket } from '../sim/rocket.ts'

// Trails: what a rocket's engines shed besides flame, per its skin. The default is plain exhaust:
// embers and puffs blown out of the nozzles. Render-only, so Math.random is fine.
// Each engine that is on sheds its kind's rate of particles a second from its nozzle; what the
// particles are and look like is in trail-kinds.ts.

// Joiners don't know a rocket's velocity; its exhaust then leaves the nozzle as if it stood still.
type Shedding = Pick<Rocket, 'x' | 'y' | 'angle' | 'input' | 'skin'> & Partial<Pick<Rocket, 'vx' | 'vy'>>

const EMBER_SHARE = 0.45 // of exhaust particles

export function createTrails() {
  let particles: Particle[] = []
  let clock = 0

  return {
    // Call once per frame per alive rocket, with its drawn position.
    shed(rocket: Shedding, engineOffset: number, dt: number) {
      const trail = SKINS.trail[rocket.skin.trail].kind
      const { rate } = KINDS[trail === 'exhaust' ? 'puff' : trail].look
      for (const side of [-1, 1]) {
        if (!(side < 0 ? rocket.input.left : rocket.input.right)) continue
        const count = Math.floor(rate * dt + Math.random()) // stochastic rounding keeps the rate without state
        for (let i = 0; i < count; i++) particles.push(spawn(particleKind(trail), rocket, side * engineOffset, clock))
      }
    },

    draw(ctx: CanvasRenderingContext2D, dt: number) {
      clock += dt
      particles = particles.filter((p) => {
        p.life -= dt
        return p.life > 0
      })
      for (const p of particles) {
        const { gravity, drag = 0 } = KINDS[p.kind].look
        p.vy += gravity * dt
        p.vx *= 1 - drag * dt
        p.vy *= 1 - drag * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        KINDS[p.kind].draw(ctx, p, p.life / p.max, clock)
      }
    },
  }
}

function particleKind(trail: (typeof SKINS.trail)[keyof typeof SKINS.trail]['kind']): ParticleKind {
  if (trail !== 'exhaust') return trail
  return Math.random() < EMBER_SHARE ? 'ember' : 'puff'
}

// At the nozzle, leaving the way the plume points plus some scatter.
function spawn(kind: ParticleKind, rocket: Shedding, nozzleX: number, clock: number): Particle {
  const { look, color } = KINDS[kind]
  const cos = Math.cos(rocket.angle)
  const sin = Math.sin(rocket.angle)
  const speed = rand(...look.speed)
  const scatter = rand(-look.scatter, look.scatter)
  const max = rand(...look.life)
  return {
    kind,
    x: rocket.x + nozzleX * cos - NOZZLE_Y * sin + rand(-2, 2),
    y: rocket.y + nozzleX * sin + NOZZLE_Y * cos,
    vx: (look.ride ? (rocket.vx ?? 0) : 0) + Math.sin(rocket.angle + scatter) * -speed + rand(-15, 15),
    vy: (look.ride ? (rocket.vy ?? 0) : 0) + Math.cos(rocket.angle + scatter) * speed,
    life: max,
    max,
    size: rand(...look.size),
    color: color(clock, SKINS.flame[rocket.skin.flame].colors[1]),
    spin: rand(-6, 6),
    angle: rocket.angle,
  }
}
