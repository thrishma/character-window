import type { Face, FinderAnswer, FinderQuestion, HandTips } from "./types";

/** More waiting than this means the computer can't keep up, so a picture is skipped instead of falling behind. */
const MOST_WAITING = 2;

/** Searches a picture in the background. Null when it was skipped. The picture is used up. */
export type Follow<T> = (image: ImageBitmap, time: number) => Promise<T | null>;

/** Finders run in the background so the picture on screen never waits for them. */
export function inBackground<T>(worker: Worker): Promise<Follow<T>> {
  const waiting: ((found: T | null) => void)[] = [];
  const follow: Follow<T> = (image, time) => {
    if (waiting.length >= MOST_WAITING) {
      image.close();
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      waiting.push(resolve);
      const question: FinderQuestion = { image, time };
      worker.postMessage(question, [image]);
    });
  };
  return new Promise((resolve, reject) => {
    worker.addEventListener("error", (event) => {
      console.error("A finder stopped:", event.message);
      reject(new Error(`A finder stopped: ${event.message}`));
    });
    worker.addEventListener("message", ({ data }: MessageEvent<FinderAnswer<T>>) => {
      if (data.kind === "ready") resolve(follow);
      else if (data.kind === "failed") reject(new Error(data.reason));
      else waiting.shift()?.(data.found);
    });
  });
}

/** The answer if it comes in time, or null. A picture that comes later is thrown away. */
export function inTime(answer: Promise<ImageBitmap | null>, most: number): Promise<ImageBitmap | null> {
  return new Promise((resolve, reject) => {
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      resolve(null);
    }, most);
    answer.then((found) => {
      clearTimeout(timer);
      if (late) found?.close();
      else resolve(found);
    }, reject);
  });
}

export const loadFaceFollower = (): Promise<Follow<Face>> =>
  inBackground(new Worker(new URL("./face-worker.ts", import.meta.url), { type: "module" }));

export const loadHandFollower = (): Promise<Follow<HandTips[]>> =>
  inBackground(new Worker(new URL("./hand-worker.ts", import.meta.url), { type: "module" }));

export const loadArmFollower = (): Promise<Follow<ImageBitmap>> =>
  inBackground(new Worker(new URL("./arm-worker.ts", import.meta.url), { type: "module" }));
