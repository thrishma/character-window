import type { TimedFrame } from "./types";

/** Holds recent frames so the normal picture can be shown late, in step with the slower AI picture. */
export class FrameBuffer<T> {
  private frames: TimedFrame<T>[] = [];

  constructor(private readonly release: (data: T) => void) {}

  add(time: number, data: T): void {
    this.frames.push({ time, data });
  }

  /** The newest frame that is at least `delay` old (or the oldest there is). Older ones are released. */
  at(now: number, delay: number): TimedFrame<T> | null {
    while (this.frames[1] && this.frames[1].time <= now - delay) {
      const old = this.frames.shift();
      if (old) this.release(old.data);
    }
    return this.frames[0] ?? null;
  }

  /** The frame `at` last returned, or the oldest one there is. */
  get newestShown(): TimedFrame<T> | null {
    return this.frames[0] ?? null;
  }

  /** The latest frame, however late the others are shown. */
  get newest(): TimedFrame<T> | null {
    return this.frames[this.frames.length - 1] ?? null;
  }

  clear(): void {
    for (const frame of this.frames) this.release(frame.data);
    this.frames = [];
  }
}
