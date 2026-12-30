import { mixPoints } from "./geometry";
import type { HandWindow, Quad } from "./types";

/** Share of each new position used when the hands are still: lower shakes less. */
const STILL_FOLLOW = 0.4;
/** A corner moving this many pixels between frames is a real move, and is followed exactly. */
const REAL_MOVE = 30;
/** How long the window stays put when a hand is lost for a moment, for example in a blur. */
const HOLD_MS = 120;

/** Each corner is smoothed on its own, so a fast hand never drags behind. */
function follow(from: Quad, to: Quad): Quad {
  const corner = (index: 0 | 1 | 2 | 3) => {
    const moved = Math.hypot(to[index].x - from[index].x, to[index].y - from[index].y);
    const share = Math.min(1, STILL_FOLLOW + (1 - STILL_FOLLOW) * (moved / REAL_MOVE));
    return mixPoints(from[index], to[index], share);
  };
  return [corner(0), corner(1), corner(2), corner(3)];
}

/** Takes the shake out of the window and bridges moments when a hand is not found. */
export class WindowTracker {
  private last: HandWindow | null = null;
  private lastSeen = 0;

  update(found: HandWindow | null, handsVisible: boolean, time: number): HandWindow | null {
    if (found) {
      const quad = this.last ? follow(this.last.quad, found.quad) : found.quad;
      this.last = { quad, gap: found.gap };
      this.lastSeen = time;
    } else if (handsVisible || time - this.lastSeen > HOLD_MS) {
      this.last = null;
    }
    return this.last;
  }
}
