import Phaser from 'phaser';
import { Match } from '../core/match';
import { chooseBotShot } from '../core/bot';
import type { Shot } from '../core/bot';
import { barrelPivot, launchRocket, stepRocket } from '../core/rocket';
import { distance, HEIGHT, STEP, WIDTH } from '../core/rules';
import type { Direction, Point } from '../core/rules';
import {
  addBackdrop, addWater, drawAim, drawEffects, drawFighter, drawRipples, drawRocket, GroundArt,
} from './arena-art';
import type { Effect } from './arena-art';
import { Hud } from './hud';

const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const JUMP = ['Space', 'KeyW', 'ArrowUp'];
const PLAY_KEYS = [...LEFT, ...RIGHT, ...JUMP];

export class ArenaScene extends Phaser.Scene {
  private match = new Match();
  private hud!: Hud;
  private ground!: GroundArt;
  private graphics!: Phaser.GameObjects.Graphics;
  private controls = new Set<string>();
  private jump = false;
  private pointer: Point | null = null;
  private shotPointer: number | null = null;
  private accumulator = 0;
  private elapsed = 0;
  private effects: Effect[] = [];
  private botTurn = 0;
  private botTime = 0;
  private botShot: Shot | null = null;

  constructor() {
    super('arena');
  }

  create(): void {
    this.hud = new Hud();
    addBackdrop(this);
    this.ground = new GroundArt(this);
    addWater(this);
    this.graphics = this.add.graphics();

    const canvas = this.game.canvas;
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Игровое поле артиллерийской дуэли');
    const inputs = new AbortController();
    const options = { signal: inputs.signal };
    window.addEventListener('keydown', this.onKeyDown, options);
    window.addEventListener('keyup', this.onKeyUp, options);
    window.addEventListener('blur', this.clearInputs, options);
    document.addEventListener('visibilitychange', this.onVisibility, options);
    canvas.addEventListener('pointermove', this.onPointerMove, options);
    canvas.addEventListener('pointerdown', this.onPointerDown, options);
    canvas.addEventListener('pointerup', this.onPointerUp, options);
    canvas.addEventListener('pointercancel', this.onPointerCancel, options);
    canvas.addEventListener('lostpointercapture', this.onPointerCancel, options);
    this.hud.restart.addEventListener('click', this.restartMatch, options);
    this.hud.replay.addEventListener('click', this.restartMatch, options);
    this.hud.skip.addEventListener('click', this.skipTurn, options);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.clearInputs();
      inputs.abort();
      this.textures.remove('sky');
      this.textures.remove('ground');
      this.textures.remove('sea');
    });
    this.renderMatch();
  }

  update(_time: number, delta: number): void {
    this.accumulator = Math.min(this.accumulator + delta / 1000, 0.125);
    while (this.accumulator >= STEP) {
      this.updateAim();
      this.tickBot();
      this.match.step(this.direction(), this.jump);
      this.jump = false;
      this.elapsed += STEP;
      for (const effect of this.effects) effect.age += STEP;
      this.effects = this.effects.filter((effect) => effect.age < 0.55);
      for (const event of this.match.events) this.effects.push({ ...event, age: 0 });
      this.accumulator -= STEP;
    }
    this.renderMatch();
  }

  private direction(): Direction {
    const right = RIGHT.some((key) => this.controls.has(key));
    const left = LEFT.some((key) => this.controls.has(key));
    if (left === right) return 0;
    return right ? 1 : -1;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'Escape') this.stopCharge();
    if (!PLAY_KEYS.includes(event.code) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    this.controls.add(event.code);
    if (JUMP.includes(event.code) && !event.repeat) this.jump = true;
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.controls.delete(event.code);
  };

  private readPointer(event: PointerEvent): void {
    const bounds = this.game.canvas.getBoundingClientRect();
    this.pointer = {
      x: (event.clientX - bounds.left) * WIDTH / bounds.width,
      y: (event.clientY - bounds.top) * HEIGHT / bounds.height,
    };
  }

  private updateAim(): void {
    if (!this.pointer || this.match.phase !== 'aim' || this.match.active !== 0) return;
    const pivot = barrelPivot(this.match.actor);
    const dx = this.pointer.x - pivot.x;
    const dy = this.pointer.y - pivot.y;
    if (dx * dx + dy * dy > 4) this.match.setAim(0, Math.atan2(dy, dx));
  }

  private onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') this.readPointer(event);
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || this.shotPointer !== null) return;
    this.game.canvas.focus({ preventScroll: true });
    this.readPointer(event);
    this.updateAim();
    if (!this.match.beginCharge()) return;
    event.preventDefault();
    this.shotPointer = event.pointerId;
    this.game.canvas.setPointerCapture(event.pointerId);
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (event.button !== 0 || event.pointerId !== this.shotPointer) return;
    this.shotPointer = null;
    this.readPointer(event);
    this.updateAim();
    this.match.releaseCharge();
  };

  private onPointerCancel = (event: PointerEvent): void => {
    if (event.pointerId === this.shotPointer) this.stopCharge();
  };

  private stopCharge(): void {
    const id = this.shotPointer;
    this.shotPointer = null;
    this.match.cancelCharge();
    if (id !== null && this.game.canvas.hasPointerCapture(id)) this.game.canvas.releasePointerCapture(id);
  }

  private clearInputs = (): void => {
    this.controls.clear();
    this.jump = false;
    this.stopCharge();
  };

  private onVisibility = (): void => {
    if (document.hidden) this.clearInputs();
  };

  private skipTurn = (): void => {
    this.match.pass(0);
    this.game.canvas.focus({ preventScroll: true });
  };

  private restartMatch = (): void => {
    this.clearInputs();
    this.match = new Match();
    this.effects = [];
    this.pointer = null;
    this.botTurn = 0;
    this.botShot = null;
    this.game.canvas.focus({ preventScroll: true });
    this.renderMatch();
  };

  private tickBot(): void {
    if (!this.match.canAct(1)) return;
    if (this.botTurn !== this.match.turn) {
      this.botTurn = this.match.turn;
      this.botTime = 0;
      this.botShot = null;
    }
    this.botTime += STEP;
    if (this.botTime >= 0.38 && !this.botShot) {
      this.botShot = chooseBotShot(this.match);
      this.match.setAim(1, this.botShot.angle);
    }
    if (this.botTime >= 0.98 && this.botShot) this.match.fire(1, this.botShot.angle, this.botShot.power);
  }

  private shortArc(): Point[] {
    if (!this.match.canAct(0)) return [];
    const initialPower = this.match.charge ?? 0.18;
    const rocket = launchRocket(this.match.actor, this.match.angle, initialPower);
    const start = { x: rocket.x, y: rocket.y };
    let previous = start;
    const dots: Point[] = [];
    while (rocket.age < 0.34 && dots.length < 10) {
      if (stepRocket(rocket, this.match.terrain, this.match.fighters)) break;
      if (distance(rocket, start) < 34 || distance(rocket, previous) < 8) continue;
      previous = { x: rocket.x, y: rocket.y };
      dots.push(previous);
    }
    return dots;
  }

  private renderMatch(): void {
    const match = this.match;
    this.ground.update(match.terrain);
    this.graphics.clear();
    drawRipples(this.graphics, this.elapsed);
    drawAim(this.graphics, this.shortArc());
    for (const actor of match.fighters) {
      if (actor.health === 0) continue;
      const isActive = match.phase === 'aim' && actor.side === match.active;
      const angle = isActive ? match.angle : actor.side === 0 ? 0 : Math.PI;
      drawFighter(this.graphics, actor, angle, isActive, this.elapsed);
    }
    if (match.rocket) drawRocket(this.graphics, match.rocket);
    drawEffects(this.graphics, this.effects);
    this.hud.update(match);
  }
}
