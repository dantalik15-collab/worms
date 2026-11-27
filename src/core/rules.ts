export const WIDTH = 1120;
export const HEIGHT = 630;
export const WATER_Y = 551;
export const STEP = 1 / 120;

export const FIGHTER_RADIUS = 16;
export const MAX_HEALTH = 100;
export const MOVE_BUDGET = 160;
export const WALK_SPEED = 116;
export const JUMP_COST = 34;
export const JUMP_SPEED = 132;
export const JUMP_LIFT = 378;
export const GRAVITY = 840;

export const CHARGE_TIME = 1.35;
export const ROCKET_GRAVITY = 525;
export const BLAST_RADIUS = 75;
export const CRATER_RADIUS = 46;
export const MAX_DAMAGE = 55;

export type Side = 0 | 1;
export type Direction = -1 | 0 | 1;
export type Point = { x: number; y: number };

export function otherSide(side: Side): Side {
  return side === 0 ? 1 : 0;
}

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
