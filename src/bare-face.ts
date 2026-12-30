import type { FalClient } from "@fal-ai/client";
import { PICTURE, PICTURE_ENDPOINT } from "./config";
import type { FindFace } from "./face";
import { addressOf, canvasOf, load } from "./fal-picture";
import type { Face } from "./types";

const TAKE_MASK_OFF =
  "Replace only the mask with the bare face of an ordinary adult: natural skin, clear eyebrows, open eyes, nose and " +
  "closed lips. The face fills exactly the same place as the mask, with the same size, the same tilt and turned the same " +
  "way. The hood, clothes, body, framing and background stay exactly the same. Photorealistic. No text, no captions, no logos.";

/**
 * About where the mask is in the villain's picture. The AI may draw the head higher than the person's, and a mask is hard
 * to find without knowing where to look, so a face is found in a copy without the mask. The copy is never shown.
 */
export async function findUnderMask(fal: FalClient, address: string, findFace: FindFace, onPaid: () => void): Promise<Face | null> {
  try {
    const { data } = await fal.subscribe(PICTURE_ENDPOINT, {
      input: { prompt: TAKE_MASK_OFF, image_urls: [address], image_size: PICTURE, output_format: "jpeg" },
    });
    onPaid();
    return findFace(canvasOf(await load(addressOf(data))));
  } catch (error) {
    console.error("The copy without the mask was not made, so the mask is looked for where the person's face was:", error);
    return null;
  }
}
