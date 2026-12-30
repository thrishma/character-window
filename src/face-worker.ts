import { BACKGROUND_WASM } from "./engine";
import { loadFinder, measure } from "./face";
import { answerWith } from "./worker-side";

answerWith(
  loadFinder("VIDEO", BACKGROUND_WASM, "CPU", true).then(
    (finder) => (image: ImageBitmap, time: number) => measure(finder.detectForVideo(image, time), image),
  ),
);
