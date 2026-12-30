import { sameAngle } from "./angle";
import type { AngleVerdict, Face } from "./types";

/** A wrong angle must last this long, so a quick look aside changes nothing. */
const WRONG_FOR_MS = 1500;
/** Time the AI gets to draw the villain again before he is judged. */
const REDRAW_MS = 25_000;
/** Each new picture costs money, so there are few. */
const TRIES = 2;

/** Decides when the villain has to be drawn again because he faces a different way from the person. */
export class AngleKeeper {
  private wrongSince: number | null = null;
  private waitUntil = 0;
  private tries = 0;

  check(person: Face, villain: Face | null, time: number): AngleVerdict {
    if (time < this.waitUntil) return "waiting";
    if (sameAngle(person, villain)) {
      this.wrongSince = null;
      this.tries = 0;
      return "same";
    }
    this.wrongSince ??= time;
    if (time - this.wrongSince < WRONG_FOR_MS) return "waiting";
    if (this.tries >= TRIES) return "stuck";
    this.tries++;
    this.wrongSince = null;
    this.waitUntil = time + REDRAW_MS;
    return "redraw";
  }
}
