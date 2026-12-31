import { SAND_RESONANCES, sandModeAt } from "./sandResonances";

// Modal displacements on a plate, in units of the visible frame height.
export const SAND_HALF_WIDTH = 8 / 9 + 0.035;
export const SAND_HALF_HEIGHT = 0.535;
const COLUMNS = 141;
const ROWS = 85;
const scaleX = (COLUMNS - 1) / (2 * SAND_HALF_WIDTH);
const scaleY = (ROWS - 1) / (2 * SAND_HALF_HEIGHT);

function buildModes() {
  const modes = new Float32Array(COLUMNS * ROWS * SAND_RESONANCES.length * 2);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLUMNS; col++) {
      const x = col / scaleX - SAND_HALF_WIDTH;
      const y = row / scaleY - SAND_HALF_HEIGHT;
      const u = 0.94 * x + 0.34 * y + 0.11;
      const v = -0.34 * x + 0.94 * y - 0.055;
      const at = (row * COLUMNS + col) * SAND_RESONANCES.length * 2;
      // Crossed standing waves within each mode interfere in signed amplitude.
      modes[at] =
        Math.cos(5.8 * u) * Math.cos(3.8 * v) -
        0.76 * Math.cos(3.1 * u + 0.24) * Math.cos(8.2 * v);
      modes[at + 1] = Math.sin(7.4 * u - 0.51) * Math.sin(5.7 * v + 0.37);
      modes[at + 2] = Math.cos(17 * Math.hypot(x + 0.07, y - 0.015));
      modes[at + 3] = Math.sin(13 * Math.hypot(u, 1.2 * v));
      modes[at + 4] = Math.sin(8.3 * (x + y)) * Math.sin(8.3 * (x - y));
      modes[at + 5] = Math.cos(9 * u) * Math.sin(9 * v);
      modes[at + 8] = Math.sin(19 * (0.88 * x + 0.47 * y));
      modes[at + 9] = Math.cos(12 * v + 0.4);
      modes[at + 6] =
        Math.sin(10.9 * u + 0.58) * Math.cos(5.4 * v) +
        0.84 * Math.cos(5.4 * u) * Math.sin(10.9 * v - 0.32);
      modes[at + 7] =
        Math.cos(7.8 * (x - 0.42 * y)) * Math.sin(9.3 * (y + 0.31 * x));
    }
  }
  return modes;
}

let modes: Float32Array | undefined;

export class SandPlateField {
  private readonly energy = new Float32Array(COLUMNS * ROWS);
  x = 0;
  y = 0;
  vibration = 0;

  setDrive(
    low: number,
    high: number,
    tuning: number,
    pitchA = 110,
    pitchB = 330
  ) {
    modes ??= buildModes();
    const mix = (tuning - 0.34) * 1.65;
    const aMode = sandModeAt(pitchA),
      bMode = sandModeAt(pitchB);
    const field = modes;
    const amplitude = (j: number, mode: ReturnType<typeof sandModeAt>) => {
      const left = j + 2 * mode.left,
        right = j + 2 * mode.right;
      const a = field[left] + mix * field[left + 1];
      const b = field[right] + mix * field[right + 1];
      return a + mode.mix * (b - a);
    };
    for (let i = 0; i < this.energy.length; i++) {
      const j = i * SAND_RESONANCES.length * 2;
      const a = amplitude(j, aMode);
      const b = amplitude(j, bMode);
      // Distinct frequency bands contribute independent mean-square energies.
      this.energy[i] = low * low * a * a + high * high * b * b;
    }
  }

  sample(x: number, y: number) {
    const u = Math.max(
      0,
      Math.min(COLUMNS - 1.0001, (x + SAND_HALF_WIDTH) * scaleX)
    );
    const v = Math.max(
      0,
      Math.min(ROWS - 1.0001, (y + SAND_HALF_HEIGHT) * scaleY)
    );
    const col = Math.floor(u);
    const row = Math.floor(v);
    const i = row * COLUMNS + col;
    const fx = u - col;
    const fy = v - row;
    const a = this.energy[i];
    const b = this.energy[i + 1];
    const c = this.energy[i + COLUMNS];
    const d = this.energy[i + COLUMNS + 1];
    const cross = d - c - b + a;
    this.x = scaleX * (b - a + fy * cross);
    this.y = scaleY * (c - a + fx * cross);
    this.vibration = a + fx * (b - a) + fy * (c - a + fx * cross);
  }
}
