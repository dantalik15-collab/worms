import { describe, expect, it } from 'vitest';
import { chooseBotShot } from './bot';
import { Match } from './match';
import { FIGHTER_RADIUS, JUMP_COST, MAX_HEALTH, MOVE_BUDGET, STEP, WIDTH } from './rules';
import type { Direction } from './rules';

function advance(match: Match, seconds: number, direction: Direction = 0): void {
  for (let step = 0; step < Math.ceil(seconds / STEP); step += 1) match.step(direction);
}

describe('the first playtest', () => {
  it('keeps the turn open and limits walking by distance', () => {
    const match = new Match();
    const start = match.actor.x;
    advance(match, 5, -1);
    expect(match.actor.x).toBeCloseTo(start - MOVE_BUDGET);
    expect(match.movement).toBeCloseTo(0);
    expect(match.active).toBe(0);
    expect(match.phase).toBe('aim');
    expect(match.beginCharge()).toBe(true);
  });

  it('reaches the firing ledge in one turn and pays for a jump once', () => {
    const match = new Match();
    advance(match, 0.27, 1);
    const beforeJump = match.movement;
    match.step(1, true);
    expect(match.movement).toBeCloseTo(beforeJump - JUMP_COST);
    expect(match.actor.grounded).toBe(false);
    advance(match, 1.4);
    expect(match.movement).toBeCloseTo(beforeJump - JUMP_COST);
    expect(match.actor.grounded).toBe(true);
    advance(match, 0.3, 1);
    expect(match.actor.x).toBeGreaterThan(430);
    expect(match.canAct(0)).toBe(true);
  });

  it('reaches full charge, fires on release and hits across the valley', () => {
    const match = new Match();
    match.setAim(0, -0.37);
    expect(match.beginCharge()).toBe(true);
    advance(match, 3);
    expect(match.charge).toBe(1);
    expect(match.rocket).toBeNull();
    match.cancelCharge();
    expect(match.releaseCharge()).toBe(false);

    match.setAim(0, -0.45);
    expect(match.beginCharge()).toBe(true);
    advance(match, 0.97);
    expect(match.releaseCharge()).toBe(true);
    expect(match.phase).toBe('flight');
    advance(match, 4.5);
    expect(match.fighters[1].health).toBeLessThan(MAX_HEALTH);
    expect(match.active).toBe(1);
    expect(match.movement).toBe(MOVE_BUDGET);
  });

  it('makes a crater on terrain impact and restores the ground in a new match', () => {
    const match = new Match();
    const { x } = match.actor;
    expect(match.terrain.solidAt(x, 380)).toBe(true);
    expect(match.fire(0, Math.PI / 2, 0.4)).toBe(true);
    advance(match, 2);
    expect(match.terrain.revision).toBe(1);
    expect(match.terrain.solidAt(x, 380)).toBe(false);
    expect(match.fighters[0].health).toBeLessThan(MAX_HEALTH);
    expect(new Match().terrain.solidAt(x, 380)).toBe(true);
  });

  it('waits for a fighter with no support to fall into the water before awarding a win', () => {
    const match = new Match();
    const bot = match.fighters[1];
    bot.x = WIDTH - 481;
    bot.y = 394 - FIGHTER_RADIUS;
    expect(match.pass(0)).toBe(true);
    match.terrain.crater(bot.x, bot.y + FIGHTER_RADIUS, 48);
    advance(match, 0.36);
    expect(match.phase).toBe('settling');
    advance(match, 1);
    expect(bot.health).toBe(0);
    expect(match.outcome).toBe(0);
    expect(match.phase).toBe('finished');
  });

  it('lets a bot choose and execute a legal shot with the same turn rules', () => {
    const match = new Match();
    const initialPositions = match.fighters.map(({ x, y }) => ({ x, y }));
    expect(match.fire(1, Math.PI, 1)).toBe(false);
    expect(match.pass(0)).toBe(true);
    advance(match, 0.5);
    const shot = chooseBotShot(match);
    expect(match.fighters.map(({ x, y }) => ({ x, y }))).toEqual(initialPositions);
    expect(match.fire(1, shot.angle, shot.power)).toBe(true);
    expect(match.fire(1, shot.angle, shot.power)).toBe(false);
    advance(match, 5.9);
    expect(match.active).toBe(0);
    expect(match.rocket).toBeNull();
  });
});
