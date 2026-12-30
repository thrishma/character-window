import { ImageSegmenter } from "@mediapipe/tasks-vision";
import { BACKGROUND_WASM } from "./engine";

const MODEL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite";
/** The model's numbers for skin that is not the face (hands, arms and neck), and for clothes. */
const BODY_SKIN = 2;
const CLOTHES = 4;
const SIDE = 256;
/** Less sure than the first is not skin, surer than the second is. Between them the edge is soft. */
const SURE = [0.15, 0.5] as const;

/**
 * Loads the arm finder, for the background. It uses the graphics chip, unlike the others: 18 ms a picture instead of
 * 190, and it only runs during the big finish. Its answer is two
 * see-through pictures, one above the other: solid on hands, arms and neck, then solid on clothes.
 */
export async function loadArmFinder(): Promise<(image: ImageBitmap, time: number) => ImageBitmap | null> {
  const finder = await ImageSegmenter.createFromOptions(BACKGROUND_WASM, {
    baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
    runningMode: "VIDEO",
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
  const small = new OffscreenCanvas(SIDE, SIDE);
  const ctx = small.getContext("2d");
  const both = new OffscreenCanvas(SIDE, SIDE * 2);
  const answer = both.getContext("2d");
  if (!ctx || !answer) throw new Error("This browser cannot draw the picture.");
  const find = (image: ImageBitmap | OffscreenCanvas, time: number) => {
    // The model works at this size anyway, and a full-size answer would take far longer to copy out.
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(image, 0, 0, small.width, small.height);
    const result = finder.segmentForVideo(small, time);
    const pixels = new ImageData(SIDE, SIDE * 2);
    const [least, most] = SURE;
    [BODY_SKIN, CLOTHES].forEach((kind, half) => {
      result.confidenceMasks?.[kind]?.getAsFloat32Array().forEach((sure, index) => {
        pixels.data[(half * SIDE * SIDE + index) * 4 + 3] = 255 * Math.min(1, Math.max(0, (sure - least) / (most - least)));
      });
    });
    result.close();
    answer.putImageData(pixels, 0, 0);
    return both.transferToImageBitmap();
  };
  // The first search is slow while the graphics chip gets ready, so it happens now and not during the big finish.
  find(new OffscreenCanvas(small.width, small.height), 0)?.close();
  return find;
}
