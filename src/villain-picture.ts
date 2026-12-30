import { createFalClient } from "@fal-ai/client";
import { alignFaces } from "./alignment";
import { liveLook, promptFor, sameAngle } from "./angle";
import { PICTURE, PICTURE_ENDPOINT, PICTURE_TRIES } from "./config";
import { FROM_PICTURE, pictureOf } from "./characters";
import type { FindFace } from "./face";
import { findUnderMask } from "./bare-face";
import { addressOf, canvasOf, load } from "./fal-picture";
import { toJpeg } from "./jpeg";
import { findMask } from "./mask";
import { paintScene, plainScene } from "./scene";
import type { ChosenLook, FacePhoto, Scene, StillVillain, VillainPicture } from "./types";

const MOST_MISSED = 2;

/** The villain's picture for the live AI to start from, moved so the mask sits on the face. */
export async function forLive({ canvas, person, mask, prompt }: StillVillain): Promise<VillainPicture> {
  const moved = document.createElement("canvas");
  moved.width = PICTURE.width;
  moved.height = PICTURE.height;
  const ctx = moved.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("This browser cannot draw the picture.");
  ctx.drawImage(canvas, 0, 0);
  const move = alignFaces(person, mask);
  // The unmoved picture stays underneath: only a sliver of it can show, at an edge.
  if (move) ctx.drawImage(canvas, move.x, move.y, PICTURE.width * move.scale, PICTURE.height * move.scale);
  const fal = createFalClient({ proxyUrl: "/api/fal/proxy" });
  return { url: await fal.storage.upload(await toJpeg(moved)), prompt: liveLook(prompt) };
}

/**
 * Draws the villain over a photo of the person exactly as they sit, and checks he faces the same way.
 * Each try costs money, so there are only a few. `onPaid` is called for every one.
 */
export async function drawVillain(
  { photo, person }: FacePhoto,
  { look, picture }: ChosenLook,
  findFace: FindFace,
  onPaid: () => void,
): Promise<StillVillain> {
  const fal = createFalClient({ proxyUrl: "/api/fal/proxy" });
  const prompt = promptFor(look, person);
  const source = document.createElement("canvas");
  source.width = PICTURE.width;
  source.height = PICTURE.height;
  source.getContext("2d")?.drawImage(photo, 0, 0, PICTURE.width, PICTURE.height);
  photo.close();
  const costume = await pictureOf(picture);
  const images = await Promise.all([toJpeg(source), ...(costume ? [costume] : [])].map(async (file) => fal.storage.upload(await file)));

  let missed = 0;
  let best: { villain: Omit<StillVillain, keyof Scene>; address: string; off: number } | null = null;
  for (let attempt = 0; attempt < PICTURE_TRIES; attempt++) {
    const result = await fal.subscribe(PICTURE_ENDPOINT, {
      input: { prompt: costume ? prompt + FROM_PICTURE : prompt, image_urls: images, image_size: PICTURE, output_format: "jpeg" },
    });
    onPaid();
    const address = addressOf(result.data);
    const canvas = canvasOf(await load(address));
    const under = await findUnderMask(fal, address, findFace, onPaid);
    const mask = await findMask(canvas, under ?? person, findFace, PICTURE);
    // A mask that was not found is the worst, and is taken to be where the bare face was.
    const villain = { canvas, prompt, person, mask: mask ?? under ?? person };
    const off = mask ? Math.abs(person.turn - mask.turn) : Number.MAX_VALUE;
    if (!best || off < best.off) best = { villain, address, off };
    if (mask && sameAngle(person, mask)) break;
    // A mask with no features cannot be found, and paying for more tries would not change that.
    if (!mask && ++missed >= MOST_MISSED) break;
  }
  if (!best) throw new Error("No villain picture was made.");
  const { villain, address } = best;
  const scene = (await paintScene(fal, address, onPaid)) ?? plainScene(villain.canvas, villain.mask);
  return { ...villain, ...scene };
}
