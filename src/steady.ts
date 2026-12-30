import type { Face } from "./types";

/** Calm when still, quick when moving (the "one euro" filter), so the mask neither shakes nor trails behind. */
class SteadyNumber {
  private value: number | null = null;
  private speed = 0;
  constructor(private readonly calm: number, private readonly quick: number) {}

  add(next: number, seconds: number): number {
    if (this.value === null) return (this.value = next);
    const share = (cutoff: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * seconds));
    this.speed += ((next - this.value) / seconds - this.speed) * share(1);
    this.value += (next - this.value) * share(this.calm + this.quick * Math.abs(this.speed));
    return this.value;
  }
}

/** After this long without a face, the next one is taken as it is. */
const FORGET_MS = 700;

/** Smooths the person's face from frame to frame. While it is hidden, the last one is kept. */
export class SteadyFace {
  private filters = SteadyFace.fresh();
  private last: { face: Face; time: number } | null = null;

  private static fresh() {
    const place = () => new SteadyNumber(1.5, 0.03);
    const angle = () => new SteadyNumber(0.8, 0.03);
    const quick = () => new SteadyNumber(6, 1);
    return { jaw: quick(), lids: [quick(), quick()] as const, x: place(), y: place(), upper: new SteadyNumber(0.8, 0.02), turn: angle(), tip: angle(), roll: angle() };
  }

  update(face: Face | null, time: number): Face | null {
    if (!face) return this.last?.face ?? null;
    if (this.last && time - this.last.time > FORGET_MS) this.filters = SteadyFace.fresh();
    const seconds = Math.max(0.001, (time - (this.last?.time ?? time)) / 1000);
    const { jaw, lids, x, y, upper, turn, tip, roll } = this.filters;
    const steady: Face = {
      ...face,
      bridge: { x: x.add(face.bridge.x, seconds), y: y.add(face.bridge.y, seconds) },
      upper: upper.add(face.upper, seconds),
      turn: turn.add(face.turn, seconds),
      tip: tip.add(face.tip, seconds),
      roll: roll.add(face.roll, seconds),
      jaw: jaw.add(face.jaw, seconds),
      lids: [lids[0].add(face.lids[0], seconds), lids[1].add(face.lids[1], seconds)],
    };
    this.last = { face: steady, time };
    return steady;
  }
}
