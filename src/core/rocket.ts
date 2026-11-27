import {
  BLAST_RADIUS, clamp, distance, FIGHTER_RADIUS, MAX_DAMAGE, ROCKET_GRAVITY, STEP, WATER_Y, WIDTH,
} from './rules';
import type { Point, Side } from './rules';
import type { Terrain } from './terrain';

export type Target = Point & { side: Side; health: number };
export type Rocket = Point & {
  vx: number;
  vy: number;
  age: number;
  owner: Side;
  armed: boolean;
};
export type Impact = Point & { kind: 'blast' | 'water' | 'miss' };

export function barrelPivot(actor: Point): Point {
  return { x: actor.x, y: actor.y - 5 };
}

export function launchRocket(owner: Target, angle: number, power: number): Rocket {
  const speed = 185 + 635 * clamp(power, 0, 1);
  return {
    ...barrelPivot(owner),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    age: 0,
    owner: owner.side,
    armed: false,
  };
}

export function stepRocket(rocket: Rocket, terrain: Terrain, targets: readonly [Target, Target]): Impact | null {
  rocket.age += STEP;
  rocket.vy += ROCKET_GRAVITY * STEP;
  const steps = Math.max(1, Math.ceil(Math.hypot(rocket.vx, rocket.vy) * STEP / 1.5));
  const dx = rocket.vx * STEP / steps;
  const dy = rocket.vy * STEP / steps;
  for (let i = 0; i < steps; i += 1) {
    rocket.x += dx;
    rocket.y += dy;
    const { x, y } = rocket;
    if (x < 0 || x >= WIDTH || rocket.age > 5) return { x, y, kind: 'miss' };
    if (y >= WATER_Y) return { x, y: WATER_Y, kind: 'water' };
    if (terrain.solidAt(x, y)) return { x, y, kind: 'blast' };

    const hitRadius = FIGHTER_RADIUS + 2;
    if (!rocket.armed && distance(rocket, targets[rocket.owner]) > hitRadius) rocket.armed = true;
    for (const target of targets) {
      if (target.health === 0 || (target.side === rocket.owner && !rocket.armed)) continue;
      if (distance(rocket, target) < hitRadius) return { x, y, kind: 'blast' };
    }
  }
  return null;
}

export function blastDamage(origin: Point, target: Point): number {
  const gap = Math.max(0, distance(origin, target) - FIGHTER_RADIUS * 0.5);
  return Math.round(MAX_DAMAGE * clamp(1 - gap / BLAST_RADIUS, 0, 1));
}
