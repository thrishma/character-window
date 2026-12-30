import { FINISH_UNLOCK_MS, PICTURE } from "./config";
import { Finish } from "./finish";
import { fullQuad, mixQuads } from "./geometry";
import type { HandWindow, Quad, StageFrame } from "./types";

export function pictureContext(canvas: HTMLCanvasElement, alpha = false): CanvasRenderingContext2D {
  canvas.width = PICTURE.width;
  canvas.height = PICTURE.height;
  const ctx = canvas.getContext("2d", { alpha });
  if (!ctx) throw new Error("This browser cannot draw the picture.");
  return ctx;
}

/** One mirrored view of the person, with something else showing between their hands. */
export class WindowView {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly finish = new Finish();
  /** Whether the big finish has begun, and hides the real hands. */
  bursting = false;
  private lastQuad: Quad | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = pictureContext(canvas);
  }

  /** `inside` draws the whole picture that the window shows a part of. */
  paint(time: number, frame: StageFrame, recordingSince: number | null, inside: (ctx: CanvasRenderingContext2D) => void): void {
    const { image, window, handsVisible } = frame;
    const unlocked = recordingSince === null || time - recordingSince > FINISH_UNLOCK_MS;
    const burst = this.finish.update(window, handsVisible, time, unlocked);
    this.bursting = burst > 0;
    const shape = this.shape(window, burst);
    const { ctx } = this;
    ctx.save();
    ctx.translate(PICTURE.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(image, 0, 0, PICTURE.width, PICTURE.height);
    if (shape) {
      ctx.beginPath();
      for (const point of shape) ctx.lineTo(point.x, point.y);
      ctx.closePath();
      ctx.clip();
      inside(ctx);
    }
    ctx.restore();
  }

  private shape(window: HandWindow | null, burst: number): Quad | null {
    const full = fullQuad(PICTURE);
    if (window) this.lastQuad = window.quad;
    if (burst >= 1) return full;
    // Thrown hands leave the picture, so the window grows from where it was last seen.
    if (burst > 0) return mixQuads(window?.quad ?? this.lastQuad ?? full, full, burst);
    return window?.quad ?? null;
  }
}
