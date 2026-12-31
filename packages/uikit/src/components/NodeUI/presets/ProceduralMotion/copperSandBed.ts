/** biome-ignore-all lint/suspicious/noBitwiseOperators: The seeded integer hash provides repeatable per-grain impulses when scrubbing. */
import {
  SAND_HALF_HEIGHT,
  SAND_HALF_WIDTH,
  SandPlateField,
} from "./sandPlateField";
import type { CopperSandParameter } from "./timelineTypes";

export const SAND_HZ = 30;
export type SandDrive = Record<CopperSandParameter, number> & {
  impact?: number;
};
// The broad phase uses cells at least one maximum grain diameter across.
const CELL = 0.014;
const COLS = Math.ceil((2 * SAND_HALF_WIDTH) / CELL) + 2;
const ROWS = Math.ceil((2 * SAND_HALF_HEIGHT) / CELL) + 2;

export class CopperSandBed {
  /** Per grain: x, y, horizontal velocity, vertical-in-plane velocity. */
  readonly state: Float32Array;
  /** Stable radius, orientation, copper finish and face shape for the renderer. */
  readonly material: Float32Array;
  private readonly field = new SandPlateField();
  private readonly heads = new Int32Array(COLS * ROWS);
  private readonly links: Int32Array;

  constructor(count = 7200) {
    this.state = new Float32Array(count * 4);
    this.material = new Float32Array(count * 4);
    this.links = new Int32Array(count);
    let seed = 307_739;
    const random = () => {
      seed = (Math.imul(1_664_525, seed) + 1_013_904_223) >>> 0;
      return seed / 4_294_967_296;
    };
    for (let i = 0; i < count; i++) {
      let x = (random() * 2 - 1) * SAND_HALF_WIDTH;
      let y = (random() * 2 - 1) * SAND_HALF_HEIGHT;
      // The opening is a loose pour across a scattering of isolated grains.
      if (random() < 0.53) {
        x = (random() + random() - 1) * SAND_HALF_WIDTH;
        y = 0.21 * Math.sin(3.8 * x - 0.3) + (random() + random() - 1) * 0.31;
      }
      const j = i * 4;
      this.state[j] = x;
      this.state[j + 1] = y;
      this.material[j] =
        0.0017 + 0.003 * random() ** 2 + (random() < 0.028 ? 0.002 : 0);
      this.material[j + 1] = random();
      this.material[j + 2] = random();
      this.material[j + 3] = random();
    }
    for (let pass = 0; pass < 12; pass++) {
      this.contacts();
    }
  }

  step(tick: number, drive: SandDrive) {
    const { lowDrive, highDrive, plateTuning, sandFriction } = drive;
    const active = lowDrive + highDrive > 0.0001;
    if (!active) {
      let rolling = false;
      for (let i = 2; i < this.state.length; i += 4) {
        if (this.state[i] || this.state[i + 1]) {
          rolling = true;
          break;
        }
      }
      if (!rolling) {
        return;
      }
    }
    if (active) {
      this.field.setDrive(
        lowDrive,
        highDrive,
        plateTuning,
        drive.pitchA,
        drive.pitchB
      );
    }
    const dt = 1 / SAND_HZ;
    const drag = Math.exp(-(1.8 + 8 * sandFriction) * dt);
    const staticSpeed = 0.0008 + 0.005 * sandFriction;
    const s = this.state;
    for (let i = 0; i < this.links.length; i++) {
      const j = i * 4;
      let vx = s[j + 2] * drag;
      let vy = s[j + 3] * drag;
      if (active) {
        this.field.sample(s[j], s[j + 1]);
        // Averaged transport down the vibration-energy gradient plus local
        // scattering. No grain has a destination or a prescribed path.
        let hash =
          Math.imul(i + 1, 0x27_d4_eb_2d) ^ Math.imul(tick + 1, 0x16_56_67_b1);
        hash = Math.imul(hash ^ (hash >>> 15), 0x85_eb_ca_6b);
        hash ^= hash >>> 13;
        // An attack jars settled contacts, even along a quiet seam. Sustained
        // energy then gathers the scattered grains into the selected mode.
        const impulse = (drive.impact ?? 0) * (0.88 - 63 * this.material[j]);
        const noise =
          0.14 * Math.sqrt(Math.max(0, this.field.vibration)) + impulse;
        // Heavier flakes skid less readily; rough grains hold longer as a note decays.
        const mobility =
          (0.74 - 52 * this.material[j]) * (0.55 + 0.65 * this.material[j + 2]);
        vx +=
          -mobility * dt * this.field.x +
          noise * ((hash & 65_535) / 32_768 - 1);
        vy +=
          -mobility * dt * this.field.y + noise * ((hash >>> 16) / 32_768 - 1);
      }
      const resistance =
        dt * sandFriction * (0.05 + 0.85 * this.material[j + 3] ** 6);
      const speed = Math.sqrt(vx * vx + vy * vy);
      const retained = Math.max(0, 1 - resistance / Math.max(0.000_01, speed));
      vx *= retained;
      vy *= retained;
      if (Math.abs(vx) + Math.abs(vy) < staticSpeed) {
        vx = 0;
        vy = 0;
      }
      s[j + 2] = Math.min(0.64, Math.max(-0.64, vx));
      s[j + 3] = Math.min(0.64, Math.max(-0.64, vy));
      s[j] += dt * s[j + 2];
      s[j + 1] += dt * s[j + 3];
    }
    this.contacts();
  }

  // Visit each nearby pair once; resolve penetration and exchange the
  // approaching normal velocity using disk mass proportional to radius².
  private contacts() {
    this.heads.fill(-1);
    const s = this.state;
    for (let i = 0; i < this.links.length; i++) {
      const j = i * 4;
      const r = this.material[j];
      s[j] = Math.max(r - SAND_HALF_WIDTH, Math.min(SAND_HALF_WIDTH - r, s[j]));
      s[j + 1] = Math.max(
        r - SAND_HALF_HEIGHT,
        Math.min(SAND_HALF_HEIGHT - r, s[j + 1])
      );
      const cell =
        1 +
        Math.floor((s[j] + SAND_HALF_WIDTH) / CELL) +
        COLS * (1 + Math.floor((s[j + 1] + SAND_HALF_HEIGHT) / CELL));
      for (let row = cell - COLS; row <= cell + COLS; row += COLS) {
        for (let k = row - 1; k <= row + 1; k++) {
          for (
            let other = this.heads[k];
            other >= 0;
            other = this.links[other]
          ) {
            const at = other * 4;
            const rr = this.material[at];
            const dx = s[j] - s[at],
              dy = s[j + 1] - s[at + 1];
            const ds = dx * dx + dy * dy;
            const span = r + rr;
            if (ds >= span * span) {
              continue;
            }
            const dist = Math.sqrt(ds);
            const nx = dist ? dx / dist : 1,
              ny = dist ? dy / dist : 0;
            const share = (rr * rr) / (rr * rr + r * r);
            const overlap = (span - dist) * 0.85;
            s[j] += nx * overlap * share;
            s[j + 1] += ny * overlap * share;
            s[at] -= nx * overlap * (1 - share);
            s[at + 1] -= ny * overlap * (1 - share);
            const approach =
              (s[j + 2] - s[at + 2]) * nx + (s[j + 3] - s[at + 3]) * ny;
            if (approach < 0) {
              const impulse = -1.16 * approach;
              s[j + 2] += nx * impulse * share;
              s[j + 3] += ny * impulse * share;
              s[at + 2] -= nx * impulse * (1 - share);
              s[at + 3] -= ny * impulse * (1 - share);
            }
          }
        }
      }
      this.links[i] = this.heads[cell];
      this.heads[cell] = i;
    }
  }
}
