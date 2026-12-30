import { MAX_DELAY_MS } from "./config";
import type { TimedFrame } from "./types";

const STEP_MS = 40;
/** How much recent movement is compared. */
const COMPARE_MS = 3000;
const KEEP_MS = COMPARE_MS + MAX_DELAY_MS + 500;
/** How alike the two movements must be, from 0 to 1, before the result is believed. */
const ALIKE = 0.55;
const REMEMBER = 5;
const SMALL = { width: 32, height: 18 };

/** Measures how much a picture changes from one frame to the next. */
export class MotionMeter {
  readonly samples: TimedFrame<number>[] = [];
  private readonly ctx: CanvasRenderingContext2D;
  private last: Uint8ClampedArray | null = null;

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = SMALL.width;
    canvas.height = SMALL.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("This browser cannot measure movement.");
    this.ctx = ctx;
  }

  add(image: CanvasImageSource, time: number): void {
    this.ctx.drawImage(image, 0, 0, SMALL.width, SMALL.height);
    const { data } = this.ctx.getImageData(0, 0, SMALL.width, SMALL.height);
    const last = this.last;
    if (last) this.samples.push({ time, data: data.reduce((sum, value, i) => sum + Math.abs(value - (last[i] ?? 0)), 0) });
    this.last = data;
    while (this.samples[0] && this.samples[0].time < time - KEEP_MS) this.samples.shift();
  }
}

/** The movement at evenly spaced times ending at `end`, softened so single frames matter less. */
function resample(samples: TimedFrame<number>[], end: number): number[] | null {
  const count = COMPARE_MS / STEP_MS;
  const start = end - COMPARE_MS;
  if (!samples[0] || samples[0].time > start) return null;
  const values: number[] = [];
  for (let step = 0; step < count; step++) {
    const time = start + step * STEP_MS;
    const near = samples.filter((sample) => Math.abs(sample.time - time) <= STEP_MS * 1.5);
    values.push(near.length ? near.reduce((sum, { data }) => sum + data, 0) / near.length : (values.at(-1) ?? 0));
  }
  return values;
}

/** How alike two lines are: 1 is the same shape, 0 is unrelated. */
function likeness(a: number[], b: number[]): number {
  const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const [ma, mb] = [mean(a), mean(b)];
  let [ab, aa, bb] = [0, 0, 0];
  for (const [i, value] of a.entries()) {
    const da = value - ma;
    const db = (b[i] ?? 0) - mb;
    ab += da * db;
    aa += da * da;
    bb += db * db;
  }
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
}

/** How many milliseconds the villain's movements come after the person's, or null if that is not clear. */
export function measureLag(person: TimedFrame<number>[], villain: TimedFrame<number>[]): number | null {
  const end = villain.at(-1)?.time;
  const late = end === undefined ? null : resample(villain, end);
  if (!late || end === undefined) return null;
  let best = { lag: 0, likeness: 0 };
  for (let lag = 0; lag <= MAX_DELAY_MS; lag += STEP_MS / 2) {
    const early = resample(person, end - lag);
    if (!early) break;
    const found = likeness(early, late);
    if (found > best.likeness) best = { lag, likeness: found };
  }
  return best.likeness >= ALIKE ? best.lag : null;
}

/** Keeps the last few measurements and gives the middle one, so one wrong one changes nothing. */
export class SteadyLag {
  private readonly recent: number[] = [];

  add(lag: number): number {
    this.recent.push(lag);
    if (this.recent.length > REMEMBER) this.recent.shift();
    const sorted = [...this.recent].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? lag;
  }
}
