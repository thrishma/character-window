import { easeOut } from "./geometry";
import type { HandWindow } from "./types";

const TOGETHER_GAP = 0.25;
const WIDE_GAP = 0.55;
/** Hands this far apart that then vanish were thrown out of the picture, once they are gone this long. */
const LEAVING_GAP = 0.3;
const GONE_MS = 60;
const THROW_MS = 500;
const BURST_MS = 350;

/** The big finish: hands thrown wide apart make the window fill the whole picture. Hands together shut it. */
export class Finish {
  private togetherAt = Number.NEGATIVE_INFINITY;
  private lastSeen = { gap: 0, time: Number.NEGATIVE_INFINITY };
  private burstAt: number | null = null;

  /** Returns how far the window has burst open, from 0 to 1. */
  update(window: HandWindow | null, handsVisible: boolean, time: number, unlocked: boolean): number {
    if (handsVisible && window) this.lastSeen = { gap: window.gap, time };
    const together = handsVisible && (window === null || window.gap < TOGETHER_GAP);
    if (together) {
      this.togetherAt = time;
      this.burstAt = null;
    } else if (this.burstAt === null && unlocked && this.thrown(window, handsVisible, time)) {
      this.burstAt = time;
    }
    return this.burstAt === null ? 0 : easeOut((time - this.burstAt) / BURST_MS);
  }

  private thrown(window: HandWindow | null, handsVisible: boolean, time: number): boolean {
    const quick = (moment: number) => moment - this.togetherAt <= THROW_MS;
    if (window && window.gap > WIDE_GAP && quick(time)) return true;
    const { gap, time: seen } = this.lastSeen;
    return !handsVisible && gap > LEAVING_GAP && quick(seen) && time - seen >= GONE_MS && time - seen <= THROW_MS;
  }
}
