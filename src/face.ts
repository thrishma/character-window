import { FaceLandmarker, type FaceLandmarkerResult } from "@mediapipe/tasks-vision";
import { WASM } from "./engine";
import type { Face, Pair, Point, Size } from "./types";

const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const FOREHEAD = 10;
const CHIN = 152;
const NOSE = 1;
const BRIDGE = 168;
const UNDER_NOSE = 2;
const CHEEKS = [234, 454] as const;
/** The corners of each eye, and of the mouth. The picture's left comes first. */
const EYES = [[33, 133], [362, 263]] as const;
const MOUTH = [78, 308] as const;
/** The inner edges of the lips. Their gap, next to the upper face, also counts: the jaw hardly moves in a smile. */
const LIPS = [13, 14] as const;
const GAP_FROM = [0.03, 0.4] as const;
/** How sure the finder is of an open mouth or a shut eye: below the first it is not, from the second it fully is. */
const JAW_FROM = [0.04, 0.45] as const;
const LID_FROM = [0.35, 0.65] as const;
const SURE = 0.2;

const degrees = (radians: number): number => (radians * 180) / Math.PI;

const share = (value: number, [from, to]: readonly [number, number]): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** `size` is what the answer is measured in, and is the picture's unless given. */
export type FindFace = (image: ImageBitmap | HTMLVideoElement | HTMLCanvasElement, size?: Size) => Face | null;

export const loadFinder = (runningMode: "IMAGE" | "VIDEO", engine: typeof WASM, delegate: "CPU" | "GPU", expressions = false): Promise<FaceLandmarker> =>
  FaceLandmarker.createFromOptions(engine, {
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode,
    numFaces: 1,
    outputFacialTransformationMatrixes: true,
    outputFaceBlendshapes: expressions,
    minFaceDetectionConfidence: SURE,
    minFacePresenceConfidence: SURE,
  });

/** Loads the face finder. It finds the villain's mask as well as a face, and runs on this computer. */
export async function loadFaceFinder(size: Size): Promise<FindFace> {
  const finder = await loadFinder("IMAGE", WASM, "GPU");
  return (image, measuredIn = size) => measure(finder.detect(image), measuredIn);
}

/** What was found, in the pixels of `size`. */
export function measure(found: FaceLandmarkerResult, size: Size): Face | null {
  const face = found.faceLandmarks[0];
  const matrix = found.facialTransformationMatrixes[0]?.data;
  const top = face?.[FOREHEAD];
  const bottom = face?.[CHIN];
  const nose = face?.[NOSE];
  const bridge = face?.[BRIDGE];
  const underNose = face?.[UNDER_NOSE];
  const cheeks = [face?.[CHEEKS[0]], face?.[CHEEKS[1]]] as const;
  if (!top || !bottom || !nose || !bridge || !underNose || !cheeks[0] || !cheeks[1] || !matrix) return null;
  const distance = (a: Point, b: Point) => Math.hypot((b.x - a.x) * size.width, (b.y - a.y) * size.height);
  const pixels = (point: Point): Point => ({ x: point.x * size.width, y: point.y * size.height });
  const middle = ([one, other]: readonly [number, number]): Point => {
    const [a, b] = [pixels(face?.[one] ?? bridge), pixels(face?.[other] ?? bridge)];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const width = ([one, other]: readonly [number, number]) => distance(face?.[one] ?? bridge, face?.[other] ?? bridge);
  const expression = (name: string) => found.faceBlendshapes[0]?.categories.find(({ categoryName }) => categoryName === name)?.score ?? 0;
  // The webcam picture is not mirrored, so the person's right eye is on its left.
  const lids: Pair<number> = [share(expression("eyeBlinkRight"), LID_FROM), share(expression("eyeBlinkLeft"), LID_FROM)];
  // The third column of the matrix (stored column by column) is where the face points, the first its sideways line.
  const [right = 0, up = 0, forward = 1] = matrix.slice(8, 11);
  const [across = 1, rise = 0] = matrix;
  const side = Math.sign(nose.x - (cheeks[0].x + cheeks[1].x) / 2);
  return {
    centre: { x: ((top.x + bottom.x) / 2) * size.width, y: ((top.y + bottom.y) / 2) * size.height },
    bridge: pixels(bridge),
    height: distance(top, bottom),
    upper: distance(top, underNose),
    turn: side * degrees(Math.atan2(Math.abs(right), forward)),
    tip: degrees(Math.atan2(up, Math.hypot(right, forward))),
    roll: degrees(Math.atan2(rise, across)),
    eyes: [middle(EYES[0]), middle(EYES[1])],
    eyeWidths: [width(EYES[0]), width(EYES[1])],
    lips: [pixels(face?.[MOUTH[0]] ?? underNose), pixels(face?.[MOUTH[1]] ?? underNose)],
    jaw: Math.max(share(expression("jawOpen"), JAW_FROM), share(width(LIPS) / Math.max(1, distance(top, underNose)), GAP_FROM)),
    lids,
  };
}
