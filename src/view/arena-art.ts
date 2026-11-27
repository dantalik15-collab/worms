import Phaser from 'phaser';
import type { Fighter, MatchEvent } from '../core/match';
import { clamp, HEIGHT, WATER_Y, WIDTH } from '../core/rules';
import type { Point } from '../core/rules';
import { barrelPivot } from '../core/rocket';
import type { Rocket } from '../core/rocket';
import { CELL, COLS, ROWS } from '../core/terrain';
import type { Terrain, Bounds } from '../core/terrain';

const GROUND_BOUNDS: Bounds = { minX: 0, minY: 0, maxX: COLS - 1, maxY: ROWS - 1 };
const INK = 0x244244;
const TEAM_COLORS = [
  { suit: 0x43a793, light: 0x8cddbd, visor: 0xe5f9d9, scarf: 0xf3ca6f },
  { suit: 0xd66e55, light: 0xf8af84, visor: 0xffe4c0, scarf: 0xf4d5a2 },
];
const SOIL_COLORS = [[172, 120, 82], [194, 139, 94], [206, 151, 104], [183, 128, 88]];

function texture(scene: Phaser.Scene, name: string, width: number, height: number): Phaser.Textures.CanvasTexture {
  const result = scene.textures.createCanvas(name, width, height);
  if (!result) throw new Error('Could not create canvas texture: ' + name);
  return result;
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(-76, 14);
  ctx.bezierCurveTo(-79, 2, -65, -9, -46, -10);
  ctx.bezierCurveTo(-37, -31, -8, -32, 8, -14);
  ctx.bezierCurveTo(17, -18, 39, -16, 48, -3);
  ctx.bezierCurveTo(68, -4, 80, 9, 76, 18);
  ctx.bezierCurveTo(44, 26, -41, 24, -76, 14);
  ctx.fill();
  ctx.restore();
}

function drawBackdrop(ctx: CanvasRenderingContext2D): void {
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, '#80c7c3');
  sky.addColorStop(0.65, '#c8e7c7');
  sky.addColorStop(1, '#f6e9b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = '#fae9af';
  ctx.beginPath();
  ctx.arc(842, 169, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c977';
  ctx.beginPath();
  ctx.arc(842, 169, 73, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f3f5dcba';
  cloud(ctx, 183, 142, 1.12);
  cloud(ctx, 532, 113, 0.72);
  cloud(ctx, 942, 210, 0.74);
  cloud(ctx, 390, 218, 0.48);

  ctx.fillStyle = '#9cc8ba';
  ctx.fill(new Path2D('M0 382C59 338 108 356 154 316C191 282 201 286 235 309C284 343 325 347 380 360C431 369 464 407 521 434L521 570H0Z'));
  ctx.fill(new Path2D('M1120 328C1076 324 1034 293 996 311C960 319 949 356 900 360C852 362 821 342 777 381C749 407 718 417 688 431L688 570H1120Z'));
  ctx.fillStyle = '#83b7ac';
  ctx.fill(new Path2D('M0 422C78 414 112 382 155 387C221 377 260 406 317 420C374 436 433 456 475 472L475 565H0Z'));
  ctx.fill(new Path2D('M1120 385C1070 381 1034 389 996 400C969 405 954 431 916 441C864 452 841 434 810 450C774 459 746 465 713 473L713 565H1120Z'));
  ctx.fillStyle = '#6fa69f';
  ctx.fill(new Path2D('M0 494C104 481 150 517 255 508C370 503 399 478 488 490C532 496 556 513 594 509C669 500 716 495 780 511C929 530 994 496 1120 490V566H0Z'));

  const mist = ctx.createLinearGradient(0, 428, 0, WATER_Y);
  mist.addColorStop(0, '#d4eac400');
  mist.addColorStop(1, '#d4eac4a8');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 428, WIDTH, WATER_Y - 428);
}

function drawSea(ctx: CanvasRenderingContext2D): void {
  const sea = ctx.createLinearGradient(0, 0, 0, HEIGHT - WATER_Y);
  sea.addColorStop(0, '#559d9c');
  sea.addColorStop(1, '#286a73');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, WIDTH, HEIGHT - WATER_Y);
  ctx.fillStyle = '#d1eac8';
  ctx.fillRect(0, 0, WIDTH, 2);
  ctx.fillStyle = '#8bc2b2';
  ctx.fillRect(0, 2, WIDTH, 2);
}

export class GroundArt {
  private readonly canvas: Phaser.Textures.CanvasTexture;
  private readonly pixels: ImageData;
  private revision = -1;
  private previous: Terrain | null = null;

  constructor(scene: Phaser.Scene) {
    this.canvas = texture(scene, 'ground', COLS, ROWS);
    this.canvas.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.pixels = this.canvas.context.createImageData(COLS, ROWS);
    scene.add.image(0, 0, 'ground').setOrigin(0).setScale(CELL);
  }

  update(terrain: Terrain): void {
    if (terrain === this.previous && terrain.revision === this.revision) return;
    const bounds = terrain === this.previous && terrain.revision === this.revision + 1
      ? terrain.dirty
      : GROUND_BOUNDS;
    const { minX, minY, maxX, maxY } = bounds;
    const rgba = this.pixels.data;
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const value = terrain.tile(x, y);
        const offset = (y * COLS + x) * 4;
        if (value === 0) {
          rgba[offset + 3] = 0;
          continue;
        }
        const outline = terrain.tile(x, y - 1) === 0 || terrain.tile(x, y + 1) === 0
          || terrain.tile(x - 1, y) === 0 || terrain.tile(x + 1, y) === 0;
        const noise = (((x * 1597334677) ^ (y * 3812015801)) >>> 0) % 113;
        const band = Math.floor((y + 2 * Math.sin(x * 0.08) + 4 * Math.sin(x * 0.027)) / 13) % SOIL_COLORS.length;
        const [red, green, blue] = value === 2 ? (outline ? [49, 99, 77] : [124, 169, 91])
          : outline ? [94, 69, 58] : SOIL_COLORS[band];
        const fleck = noise < 2 && !outline ? -19 : noise % 9 - 4;
        rgba[offset] = red + fleck;
        rgba[offset + 1] = green + fleck;
        rgba[offset + 2] = blue + fleck;
        rgba[offset + 3] = 255;
      }
    }
    this.canvas.context.putImageData(this.pixels, 0, 0, minX, minY, maxX - minX + 1, maxY - minY + 1);
    this.canvas.refresh();
    this.previous = terrain;
    this.revision = terrain.revision;
  }
}

export function addBackdrop(scene: Phaser.Scene): void {
  const sky = texture(scene, 'sky', WIDTH, HEIGHT);
  drawBackdrop(sky.context);
  sky.refresh();
  scene.add.image(0, 0, 'sky').setOrigin(0);
}

export function addWater(scene: Phaser.Scene): void {
  const sea = texture(scene, 'sea', WIDTH, HEIGHT - WATER_Y);
  drawSea(sea.context);
  sea.refresh();
  scene.add.image(0, WATER_Y, 'sea').setOrigin(0);
}

export function drawRipples(graphics: Phaser.GameObjects.Graphics, time: number): void {
  for (let i = 0; i < 18; i += 1) {
    const width = 14 + i % 4 * 13;
    const x = (57 + i * 137 + time * (2 + i % 3)) % (WIDTH + 50) - 25;
    const y = WATER_Y + 12 + i * 31 % 60 + Math.sin(i + time * 0.9) * 2;
    graphics.fillStyle(0xb3dac7, 0.2 + i % 3 * 0.11).fillRoundedRect(x, y, width, 2, 1);
  }
}

export function drawFighter(
  graphics: Phaser.GameObjects.Graphics, actor: Fighter, angle: number, active: boolean, time: number,
): void {
  const { x, y, grounded, side } = actor;
  const team = TEAM_COLORS[side];
  const facing = Math.cos(angle) < 0 ? -1 : 1;
  const bob = grounded ? Math.sin(time * 4 + side) * 0.8 : 0;
  const headY = y - 4 + bob;
  if (active) {
    const top = y - 47 + Math.sin(time * 5) * 2;
    graphics.fillStyle(INK, 0.9).fillTriangle(x - 8, top, x + 8, top, x, top + 12);
    graphics.fillStyle(0xffedb5).fillTriangle(x - 5, top + 2, x + 5, top + 2, x, top + 9);
  }
  graphics.fillStyle(INK, grounded ? 0.25 : 0.1).fillEllipse(x, y + 15, 34, 8);
  graphics.fillStyle(INK).fillRoundedRect(x - 13, y + 7, 26, 9, 4);
  graphics.fillStyle(team.suit).fillRoundedRect(x - 12, y + 2, 24, 10, 4);
  graphics.fillStyle(INK).fillEllipse(x, headY, 34, 29);
  graphics.fillStyle(team.suit).fillEllipse(x, headY - 1, 29, 25);
  graphics.fillStyle(team.light).fillEllipse(x - facing * 3, headY - 6, 19, 12);
  graphics.fillStyle(INK).fillRoundedRect(x + facing * 4 - 9, headY - 6, 18, 12, 5);
  graphics.fillStyle(team.visor).fillRoundedRect(x + facing * 4 - 7, headY - 4, 14, 8, 3);
  graphics.fillStyle(INK).fillCircle(x + facing * 8, headY, 1.8);
  graphics.fillStyle(team.scarf).fillRoundedRect(x - 11, y + 5, 22, 4, 2);

  if (active) {
    const pivot = barrelPivot(actor);
    const tip = { x: pivot.x + Math.cos(angle) * 27, y: pivot.y + Math.sin(angle) * 27 };
    const back = { x: pivot.x + Math.cos(angle) * 8, y: pivot.y + Math.sin(angle) * 8 };
    graphics.lineStyle(8, INK).lineBetween(back.x, back.y, tip.x, tip.y);
    graphics.lineStyle(4, 0x99ad97).lineBetween(back.x, back.y, tip.x, tip.y);
    graphics.fillStyle(0xf1cd82).fillCircle(tip.x, tip.y, 3);
  }
}

export function drawRocket(graphics: Phaser.GameObjects.Graphics, rocket: Rocket): void {
  const speed = Math.hypot(rocket.vx, rocket.vy);
  const dx = rocket.vx / speed;
  const dy = rocket.vy / speed;
  const { x, y } = rocket;
  graphics.lineStyle(3, 0xffe4a5, 0.4).lineBetween(x - dx * 28, y - dy * 28, x, y);
  graphics.lineStyle(4, 0xffcb79).lineBetween(x - dx * 13, y - dy * 13, x, y);
  graphics.fillStyle(INK).fillCircle(x, y, 4.5);
  graphics.fillStyle(0xffefd9).fillCircle(x + dx, y + dy, 2.5);
}

export type Effect = MatchEvent & { age: number };

export function drawEffects(graphics: Phaser.GameObjects.Graphics, effects: readonly Effect[]): void {
  for (const { age, x, y, kind } of effects) {
    const progress = clamp(age / 0.55, 0, 1);
    const alpha = 1 - progress;
    if (kind === 'blast') {
      graphics.lineStyle(4 * alpha, 0xffe7ae, alpha).strokeCircle(x, y, 10 + progress * 56);
      graphics.fillStyle(0xffd084, alpha * alpha).fillCircle(x, y, 22 + progress * 10);
    } else {
      graphics.lineStyle(2, 0xd5f4dc, alpha).strokeEllipse(x, y, 9 + progress * 71, 4 + progress * 11);
    }
    for (let i = 0; i < 9; i += 1) {
      const angle = kind === 'blast' ? i * 2.399 : Math.PI + i * Math.PI / 8;
      const reach = (24 + i % 3 * 11) * progress;
      const drop = kind === 'blast' ? progress * progress * 22 : progress * progress * 16;
      graphics.fillStyle(kind === 'blast' ? 0xffdc9f : 0xe6f7dc, alpha)
        .fillCircle(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach + drop, 1.5 + 2 * alpha);
    }
  }
}

export function drawAim(graphics: Phaser.GameObjects.Graphics, dots: readonly Point[]): void {
  for (const [i, dot] of dots.entries()) {
    const alpha = 0.95 - i * 0.055;
    graphics.fillStyle(INK, alpha * 0.73).fillCircle(dot.x, dot.y, 3.5);
    graphics.fillStyle(0xfff6cf, alpha).fillCircle(dot.x, dot.y, 2);
  }
}
