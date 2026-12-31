import { CopperSandBed, SAND_HZ, type SandDrive } from "./copperSandBed";
import type { MotionAudioFeatures } from "./motionAudio";
import type { ProceduralMotionScene } from "./ProceduralMotion.types";
import { evaluatedMotionValue } from "./utils/evaluatedMotionValue";
import { getMotionTrack } from "./utils/getMotionTrack";

// Eight-frame checkpoints keep short backward drags cheap; the clip is capped at 30 seconds.
const CHECKPOINT = 8;
export class CopperSandPlayback {
  readonly bed = new CopperSandBed();
  private readonly snapshots = new Map([[0, this.bed.state.slice()]]);
  private drives: SandDrive[] = [];
  private scene?: ProceduralMotionScene;
  private features?: MotionAudioFeatures;
  private tick = 0;

  seek(
    scene: ProceduralMotionScene,
    features: MotionAudioFeatures | undefined,
    seconds: number,
    budgetMs = Number.POSITIVE_INFINITY
  ) {
    if (scene !== this.scene || features !== this.features) {
      // Compare the actual control history: a late key edit only invalidates
      // checkpoints reached after the first affected simulation interval.
      const a = getMotionTrack(scene, "lowDrive").binding,
        b = getMotionTrack(scene, "highDrive").binding;
      let previousA = 0,
        previousB = 0;
      const drives = Array.from(
        { length: Math.ceil(scene.duration * SAND_HZ) },
        (_, i) => {
          const t = (i + 0.5) / SAND_HZ;
          const lowDrive = evaluatedMotionValue(scene, "lowDrive", t, features);
          const highDrive = evaluatedMotionValue(
            scene,
            "highDrive",
            t,
            features
          );
          const riseA =
            a?.enabled && a.follow ? Math.max(0, lowDrive - previousA) : 0;
          const riseB =
            b?.enabled && b.follow ? Math.max(0, highDrive - previousB) : 0;
          previousA = lowDrive;
          previousB = highDrive;
          return {
            lowDrive,
            highDrive,
            impact: Math.min(1, 1.8 * (riseA + riseB)),
            pitchA: evaluatedMotionValue(scene, "pitchA", t, features),
            pitchB: evaluatedMotionValue(scene, "pitchB", t, features),
            plateTuning: evaluatedMotionValue(
              scene,
              "plateTuning",
              t,
              features
            ),
            sandFriction: evaluatedMotionValue(
              scene,
              "sandFriction",
              t,
              features
            ),
          };
        }
      );
      const changed = drives.findIndex((d, i) => {
        const prev = this.drives[i];
        return (
          !prev ||
          d.impact !== prev.impact ||
          d.lowDrive !== prev.lowDrive ||
          d.highDrive !== prev.highDrive ||
          d.pitchA !== prev.pitchA ||
          d.pitchB !== prev.pitchB ||
          d.plateTuning !== prev.plateTuning ||
          d.sandFriction !== prev.sandFriction
        );
      });
      const valid = changed < 0 ? drives.length : changed;
      for (const k of this.snapshots.keys()) {
        if (k > valid) {
          this.snapshots.delete(k);
        }
      }
      if (this.tick > valid) {
        this.restore(valid);
      }
      this.drives = drives;
      this.scene = scene;
      this.features = features;
    }
    const target = Math.min(
      this.drives.length,
      Math.round(Math.max(0, seconds) * SAND_HZ)
    );
    const nearest = target - (target % CHECKPOINT);
    if (
      target < this.tick ||
      (nearest > this.tick && this.snapshots.has(nearest))
    ) {
      this.restore(target);
    }
    const deadline = performance.now() + budgetMs;
    while (this.tick < target) {
      this.bed.step(this.tick, this.drives[this.tick]);
      this.tick++;
      if (this.tick % CHECKPOINT === 0 && !this.snapshots.has(this.tick)) {
        this.snapshots.set(this.tick, this.bed.state.slice());
      }
      if (Number.isFinite(deadline) && performance.now() >= deadline) {
        break;
      }
    }
    return this.tick === target;
  }

  private restore(target: number) {
    let best = 0;
    for (const tick of this.snapshots.keys()) {
      if (tick <= target && tick > best) {
        best = tick;
      }
    }
    const state = this.snapshots.get(best);
    if (!state) {
      throw new Error("Missing initial sand bed.");
    }
    this.bed.state.set(state);
    this.tick = best;
  }
}
