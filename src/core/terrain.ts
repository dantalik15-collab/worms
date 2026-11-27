import { clamp, HEIGHT, WIDTH } from './rules';
import type { Point } from './rules';

export const CELL = 2;
export const COLS = WIDTH / CELL;
export const ROWS = HEIGHT / CELL;

const BANK: readonly Point[] = [
  { x: 42, y: 566 }, { x: 48, y: 475 }, { x: 72, y: 414 },
  { x: 110, y: 384 }, { x: 155, y: 374 }, { x: 288, y: 374 },
  { x: 305, y: 358 }, { x: 323, y: 338 }, { x: 347, y: 333 },
  { x: 370, y: 340 }, { x: 388, y: 365 }, { x: 417, y: 391 },
  { x: 464, y: 391 }, { x: 505, y: 400 }, { x: 495, y: 422 },
  { x: 446, y: 429 }, { x: 421, y: 453 }, { x: 399, y: 520 },
  { x: 374, y: 579 }, { x: 66, y: 579 },
];

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

function insideBank(x: number, y: number): boolean {
  let inside = false;
  let previous = BANK[BANK.length - 1];
  for (const corner of BANK) {
    const crossesRow = (corner.y > y) !== (previous.y > y);
    if (crossesRow && x < corner.x + (previous.x - corner.x) * (y - corner.y) / (previous.y - corner.y)) {
      inside = !inside;
    }
    previous = corner;
  }
  return inside;
}

export class Terrain {
  private readonly cells = new Uint8Array(COLS * ROWS);
  revision = 0;
  dirty: Bounds = { minX: 0, minY: 0, maxX: COLS - 1, maxY: ROWS - 1 };

  constructor() {
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS / 2; x += 1) {
        if (!insideBank((x + 0.5) * CELL, (y + 0.5) * CELL)) continue;
        const material = this.tile(x, y - 2) === 0 ? 2 : 1;
        this.cells[y * COLS + x] = material;
        this.cells[y * COLS + COLS - 1 - x] = material;
      }
    }
  }

  tile(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 0;
    return this.cells[y * COLS + x];
  }

  solidAt(x: number, y: number): boolean {
    return this.tile(Math.floor(x / CELL), Math.floor(y / CELL)) !== 0;
  }

  intersectsCircle(x: number, y: number, radius: number): boolean {
    const minX = Math.max(0, Math.floor((x - radius) / CELL));
    const minY = Math.max(0, Math.floor((y - radius) / CELL));
    const maxX = Math.min(COLS - 1, Math.floor((x + radius) / CELL));
    const maxY = Math.min(ROWS - 1, Math.floor((y + radius) / CELL));
    for (let row = minY; row <= maxY; row += 1) {
      const dy = y - clamp(y, row * CELL, (row + 1) * CELL);
      for (let col = minX; col <= maxX; col += 1) {
        if (this.cells[row * COLS + col] === 0) continue;
        const dx = x - clamp(x, col * CELL, (col + 1) * CELL);
        if (dx * dx + dy * dy < radius * radius) return true;
      }
    }
    return false;
  }

  crater(x: number, y: number, radius: number): void {
    const minX = Math.max(0, Math.floor((x - radius) / CELL));
    const minY = Math.max(0, Math.floor((y - radius) / CELL));
    const maxX = Math.min(COLS - 1, Math.floor((x + radius) / CELL));
    const maxY = Math.min(ROWS - 1, Math.floor((y + radius) / CELL));
    let changed = false;
    for (let row = minY; row <= maxY; row += 1) {
      const dy = (row + 0.5) * CELL - y;
      for (let col = minX; col <= maxX; col += 1) {
        const dx = (col + 0.5) * CELL - x;
        const index = row * COLS + col;
        if (this.cells[index] === 0 || dx * dx + dy * dy > radius * radius) continue;
        this.cells[index] = 0;
        changed = true;
      }
    }
    if (!changed) return;
    this.revision += 1;
    this.dirty = {
      minX: Math.max(0, minX - 1), minY: Math.max(0, minY - 1),
      maxX: Math.min(COLS - 1, maxX + 1), maxY: Math.min(ROWS - 1, maxY + 1),
    };
  }
}
