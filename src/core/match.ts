import {
  BLAST_RADIUS, CHARGE_TIME, clamp, CRATER_RADIUS, distance, FIGHTER_RADIUS, GRAVITY,
  JUMP_COST, JUMP_LIFT, JUMP_SPEED, MAX_HEALTH, MOVE_BUDGET, otherSide, STEP, WALK_SPEED, WATER_Y, WIDTH,
} from './rules';
import type { Direction, Side } from './rules';
import { blastDamage, launchRocket, stepRocket } from './rocket';
import type { Impact, Rocket, Target } from './rocket';
import { Terrain } from './terrain';

export type Fighter = Target & { vx: number; vy: number; grounded: boolean };
export type Phase = 'aim' | 'flight' | 'settling' | 'finished';
export type Outcome = Side | 'draw';
export type MatchEvent = Impact & { kind: 'blast' | 'water' };

function makeFighter(side: Side, x: number): Fighter {
  return { side, x, y: 374 - FIGHTER_RADIUS, health: MAX_HEALTH, vx: 0, vy: 0, grounded: true };
}

export class Match {
  readonly terrain = new Terrain();
  readonly fighters: [Fighter, Fighter] = [makeFighter(0, 254), makeFighter(1, WIDTH - 254)];
  readonly events: MatchEvent[] = [];
  active: Side = 0;
  phase: Phase = 'aim';
  outcome: Outcome | null = null;
  turn = 1;
  movement = MOVE_BUDGET;
  angle = -0.22;
  charge: number | null = null;
  rocket: Rocket | null = null;
  private settleTime = 0;

  get actor(): Fighter {
    return this.fighters[this.active];
  }

  canAct(side: Side): boolean {
    return this.phase === 'aim' && this.active === side && this.actor.health > 0 && this.actor.grounded;
  }

  setAim(side: Side, angle: number): void {
    if (this.phase === 'aim' && this.active === side && Number.isFinite(angle)) this.angle = angle;
  }

  beginCharge(): boolean {
    if (!this.canAct(0) || this.charge !== null) return false;
    this.charge = 0;
    return true;
  }

  cancelCharge(): void {
    this.charge = null;
  }

  releaseCharge(): boolean {
    const power = this.charge;
    this.cancelCharge();
    return power !== null && this.fire(0, this.angle, power);
  }

  fire(side: Side, angle: number, power: number): boolean {
    if (!this.canAct(side) || !Number.isFinite(angle) || !Number.isFinite(power)) return false;
    this.cancelCharge();
    this.angle = angle;
    this.rocket = launchRocket(this.actor, angle, power);
    this.phase = 'flight';
    return true;
  }

  pass(side: Side): boolean {
    if (!this.canAct(side) || this.charge !== null) return false;
    this.startSettling();
    return true;
  }

  step(direction: Direction = 0, jump = false): void {
    this.events.length = 0;
    if (this.phase === 'finished') return;

    if (this.canAct(0)) this.applyMovement(direction, jump);
    for (const fighter of this.fighters) this.stepFighter(fighter);

    if (this.phase === 'aim') {
      if (this.actor.health === 0) this.startSettling();
      if (this.charge !== null) this.charge = Math.min(1, this.charge + STEP / CHARGE_TIME);
    }
    if (this.rocket) {
      const impact = stepRocket(this.rocket, this.terrain, this.fighters);
      if (impact) this.resolveImpact(impact);
    }
    if (this.phase === 'settling') this.settle();
  }

  private applyMovement(direction: Direction, jump: boolean): void {
    if (this.charge !== null) return;
    const actor = this.actor;
    if (jump && this.movement >= JUMP_COST) {
      this.movement -= JUMP_COST;
      actor.vx = direction * JUMP_SPEED;
      actor.vy = -JUMP_LIFT;
      actor.grounded = false;
      return;
    }
    const step = Math.min(this.movement, WALK_SPEED * STEP);
    const travelled = this.moveHorizontal(actor, direction * step, 4);
    this.movement = Math.max(0, this.movement - Math.abs(travelled));
  }

  private stepFighter(actor: Fighter): void {
    if (actor.health === 0) return;
    const resting = actor.vy >= 0 && this.touchesGround(actor);
    if (resting) {
      actor.vy = 0;
      actor.vx *= 0.88;
      if (Math.abs(actor.vx) < 4) actor.vx = 0;
    } else {
      actor.vy += GRAVITY * STEP;
    }

    if (actor.vy < 0) this.moveVertical(actor);
    const horizontal = actor.vx * STEP;
    const travelled = this.moveHorizontal(actor, horizontal, 0);
    if (Math.abs(travelled - horizontal) > 0.01) actor.vx = 0;
    if (actor.vy > 0) this.moveVertical(actor);
    actor.grounded = actor.vy >= 0 && this.touchesGround(actor);

    if (actor.y + FIGHTER_RADIUS * 0.6 >= WATER_Y) {
      actor.health = 0;
      this.events.push({ x: actor.x, y: WATER_Y, kind: 'water' });
    }
  }

  private touchesGround(actor: Fighter): boolean {
    return this.terrain.intersectsCircle(actor.x, actor.y + 1.6, FIGHTER_RADIUS);
  }

  private moveHorizontal(actor: Fighter, amount: number, stepUp: number): number {
    if (amount === 0) return 0;
    const start = actor.x;
    const steps = Math.ceil(Math.abs(amount) / 1.4);
    const dx = amount / steps;
    for (let i = 0; i < steps; i += 1) {
      const x = clamp(actor.x + dx, FIGHTER_RADIUS, WIDTH - FIGHTER_RADIUS);
      const y = this.findStepHeight(actor, x, stepUp);
      if (y === null) break;
      actor.x = x;
      actor.y = y;
    }
    return actor.x - start;
  }

  private findStepHeight(actor: Fighter, x: number, stepUp: number): number | null {
    for (let rise = 0; rise <= stepUp; rise += 1) {
      const y = actor.y - rise;
      if (rise > 0 && this.terrain.intersectsCircle(actor.x, y, FIGHTER_RADIUS)) break;
      if (!this.terrain.intersectsCircle(x, y, FIGHTER_RADIUS)) return y;
    }
    return null;
  }

  private moveVertical(actor: Fighter): void {
    const amount = actor.vy * STEP;
    if (amount === 0) return;
    const steps = Math.ceil(Math.abs(amount) / 1.4);
    const dy = amount / steps;
    for (let i = 0; i < steps; i += 1) {
      const y = actor.y + dy;
      if (this.terrain.intersectsCircle(actor.x, y, FIGHTER_RADIUS)) {
        actor.vy = 0;
        return;
      }
      actor.y = y;
    }
  }

  private startSettling(): void {
    this.cancelCharge();
    this.phase = 'settling';
    this.settleTime = 0;
  }

  private resolveImpact(impact: Impact): void {
    this.rocket = null;
    if (impact.kind === 'blast') {
      this.events.push({ ...impact, kind: 'blast' });
      this.terrain.crater(impact.x, impact.y, CRATER_RADIUS);
      for (const actor of this.fighters) {
        if (actor.health === 0) continue;
        const damage = blastDamage(impact, actor);
        if (damage === 0) continue;
        const falloff = clamp(1 - distance(impact, actor) / (BLAST_RADIUS + FIGHTER_RADIUS), 0, 1);
        const direction = actor.x >= impact.x ? 1 : -1;
        actor.health = Math.max(0, actor.health - damage);
        actor.vx += direction * falloff * 255;
        actor.vy = Math.min(actor.vy, -falloff * 275);
        actor.grounded = false;
      }
    } else if (impact.kind === 'water') {
      this.events.push({ ...impact, kind: 'water' });
    }
    this.startSettling();
  }

  private settle(): void {
    this.settleTime += STEP;
    if (this.settleTime < 0.3) return;
    if (this.fighters.some((actor) => actor.health > 0 && (!actor.grounded || actor.vx !== 0))) return;
    const [player, bot] = this.fighters;
    if (player.health === 0 || bot.health === 0) {
      this.outcome = player.health === bot.health ? 'draw' : player.health > 0 ? 0 : 1;
      this.phase = 'finished';
      return;
    }
    this.active = otherSide(this.active);
    this.turn += 1;
    this.movement = MOVE_BUDGET;
    this.angle = this.active === 0 ? -0.22 : Math.PI + 0.22;
    this.phase = 'aim';
  }
}
