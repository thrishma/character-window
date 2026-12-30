import { HandLandmarker } from "@mediapipe/tasks-vision";
import { BACKGROUND_WASM } from "./engine";
import type { HandTips } from "./types";

const MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const THUMB_TIP = 4;
const INDEX_TIP = 8;

type FindHands = (image: ImageBitmap, time: number) => HandTips[];

/**
 * Loads the hand finder, for the background. It runs on this computer: no picture leaves it here. It stays off the
 * graphics chip, because sharing that with the screen halved the frame rate.
 */
export async function loadHandFinder(): Promise<FindHands> {
  const finder = await HandLandmarker.createFromOptions(
    BACKGROUND_WASM,
    {
      baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.4,
      minTrackingConfidence: 0.4,
    },
  );
  return (image, time) =>
    finder.detectForVideo(image, time).landmarks.flatMap((hand) => {
      const thumb = hand[THUMB_TIP];
      const index = hand[INDEX_TIP];
      if (!thumb || !index) return [];
      const scale = (p: { x: number; y: number }) => ({ x: p.x * image.width, y: p.y * image.height });
      return [{ thumb: scale(thumb), index: scale(index) }];
    });
}
