import { middleCrop } from "./alignment";
import { PICTURE } from "./config";
import { pictureContext } from "./window-view";

const field = (data: unknown, name: string): unknown =>
  typeof data === "object" && data !== null && name in data ? (data as Record<string, unknown>)[name] : null;

/** Where the picture is in an answer: some send a list of `images`, others one `image`. */
export function addressOf(data: unknown): string {
  const images = field(data, "images");
  const url = field(Array.isArray(images) ? images[0] : field(data, "image"), "url");
  if (typeof url === "string") return url;
  throw new Error("The picture AI sent back no picture.");
}

export async function load(url: string): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The picture did not load (${response.status}).`);
  return createImageBitmap(await response.blob());
}

/** The picture at the size used here. `alpha` keeps what is see-through. */
export function canvasOf(picture: ImageBitmap, alpha = false): HTMLCanvasElement {
  const ctx = pictureContext(document.createElement("canvas"), alpha);
  const { x, y, width, height } = middleCrop(picture, PICTURE);
  ctx.drawImage(picture, x, y, width, height, 0, 0, PICTURE.width, PICTURE.height);
  picture.close();
  return ctx.canvas;
}
