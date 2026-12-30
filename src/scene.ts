import type { FalClient } from "@fal-ai/client";
import { drawBackdrop, softEdges } from "./backdrop";
import { CUT_OUT_ENDPOINT, PICTURE, PICTURE_ENDPOINT } from "./config";
import { addressOf, canvasOf, load } from "./fal-picture";
import type { Face, Scene } from "./types";

const EMPTY_PLACE =
  "Remove the person completely. Show only the empty place behind them, as a wide establishing photograph of the same " +
  "place with the same light and colours, filling the whole frame. Nobody is in it. No text, no captions, no logos.";

/** Made on this computer: the picture melts at its edges into a blown-up copy of its own clear parts. */
export function plainScene(picture: HTMLCanvasElement, mask: Face): Scene {
  const figure = softEdges();
  const ctx = figure.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the picture.");
  ctx.globalCompositeOperation = "source-in";
  ctx.drawImage(picture, 0, 0);
  return { figure, place: drawBackdrop(picture, mask) };
}

/** The character cut out, and the empty place behind it, so it stands in one whole view. Null if that did not work. */
export async function paintScene(fal: FalClient, address: string, onPaid: () => void): Promise<Scene | null> {
  const place = async () => {
    const { data } = await fal.subscribe(PICTURE_ENDPOINT, {
      input: { prompt: EMPTY_PLACE, image_urls: [address], image_size: PICTURE, output_format: "jpeg" },
    });
    onPaid();
    return canvasOf(await load(addressOf(data)));
  };
  const figure = async () => {
    const { data } = await fal.subscribe(CUT_OUT_ENDPOINT, {
      input: { image_url: address, model: "General Use (Light)", output_format: "png", refine_foreground: true },
    });
    onPaid();
    return canvasOf(await load(addressOf(data)), true);
  };
  try {
    const [cutOut, empty] = await Promise.all([figure(), place()]);
    return { figure: cutOut, place: empty };
  } catch (error) {
    console.error("The whole scene was not painted, so the simple one is used:", error);
    return null;
  }
}
