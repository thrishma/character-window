import type { FindFace } from "./face";
import type { FacePhoto } from "./types";

const TRY_EVERY_MS = 200;
const FACE_MS = 15_000;

/** A photo with a clear face in it. Nothing is paid for without one, because then the angle is unknown. */
export async function takeFacePhoto(
  takePhoto: () => Promise<ImageBitmap>,
  findFace: FindFace,
  onWait: () => void,
  tryEvery = TRY_EVERY_MS,
): Promise<FacePhoto> {
  for (let waited = 0; waited < FACE_MS; waited += tryEvery) {
    const photo = await takePhoto();
    const person = findFace(photo);
    if (person) return { photo, person };
    photo.close();
    if (waited === 0) onWait();
    await new Promise((resolve) => setTimeout(resolve, tryEvery));
  }
  throw new Error("Your face could not be found, so nothing was spent. Make sure it is in the picture and not covered, then try again.");
}
