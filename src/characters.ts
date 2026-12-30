import { PICTURE } from "./config";
import type { Character } from "./types";
import { toJpeg } from "./jpeg";

export const CHARACTERS: [Character, ...Character[]] = [
  {
    id: "spider-hero",
    name: "Spider hero",
    look:
      "Dress the person in a real, film-quality superhero costume of matte stretch fabric with fine texture and seams: " +
      "a smooth white full-face mask that hides the whole face, with large white eye lenses edged in dark pink, a white " +
      "hood that is up, with all hair hidden inside it, a pink lining and a thin turquoise web pattern, and a black and white suit top with " +
      "white shoulders and white sleeves with pink web panels. Replace only the room behind them " +
      "with a night city of blurred pink, magenta and red neon lights with a few thick white web strands.",
    picture: "/characters/spider-hero.webp",
  },
  {
    id: "doom",
    name: "Steel mask villain",
    look:
      "Dress the person in a scratched dull steel face mask with rivets and dark eye holes, a heavy dark green hooded cloak " +
      "with the hood up and all hair hidden inside it, and worn steel armor on the chest and arms. Replace only the room behind them with a ruined city " +
      "under a burning orange sky with green lightning.",
    picture: null,
  },
];

/** For a picture the person picked themselves, when they have not described it. */
export const PICTURE_ONLY_LOOK =
  "Dress the person in the full costume of the character in the second image, with its mask, hood and headwear if it " +
  "has them, made of real materials. Replace only the room behind them with a place that suits that character.";

/** Added when a picture of the character is sent along, because its pose and drawing style must not be copied. */
export const FROM_PICTURE =
  " The second image only shows what the costume looks like: copy its colours, shapes and patterns onto the person in the " +
  "first image. Do not copy its pose, body, framing or drawing style.";

/** The character's picture, small enough to send. Null if it is not on this computer: the words are used alone. */
export async function pictureOf(source: string | File | null): Promise<Blob | null> {
  if (!source) return null;
  let file: Blob = new Blob();
  if (typeof source === "string") {
    const response = await fetch(source);
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
      console.warn(`No picture at ${source}, so only the description is used.`);
      return null;
    }
    file = await response.blob();
  } else file = source;
  const image = await createImageBitmap(file);
  const scale = Math.min(1, PICTURE.width / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("This browser cannot draw the picture.");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return toJpeg(canvas);
}
