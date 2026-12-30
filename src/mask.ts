import { moveFace } from "./alignment";
import type { FindFace } from "./face";
import type { Face, Point, Size } from "./types";

/** Square cuts around the head, in face heights, and how far each is shifted. */
const CUTS = [2.2, 2.7, 3.2, 3.6];
const SHIFTS = [-0.25, 0, 0.25];
const RAISES = [-0.3, 0];
const CUT_SIZE = 512;
/**
 * Ways of looking that bring a mask's features out. Rivets and scratches confuse the face finder until they are blurred.
 * A plain white mask has too little shade, until it is made dark and hard.
 */
const LOOKS = ["blur(5px)", "grayscale(1) brightness(0.55) contrast(2.2) blur(2px)"];
const ENOUGH = 5;

const middle = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/** The middle value of every measurement, so a few wrong answers change nothing. */
export function middleFace(faces: Face[]): Face | null {
  if (faces.length < ENOUGH) return null;
  const of = (read: (face: Face) => number) => middle(faces.map(read));
  const point = (read: (face: Face) => Point): Point => ({ x: of((f) => read(f).x), y: of((f) => read(f).y) });
  return {
    centre: point((f) => f.centre),
    bridge: point((f) => f.bridge),
    height: of((f) => f.height),
    upper: of((f) => f.upper),
    turn: of((f) => f.turn),
    tip: of((f) => f.tip),
    roll: of((f) => f.roll),
    eyes: [point((f) => f.eyes[0]), point((f) => f.eyes[1])],
    eyeWidths: [of((f) => f.eyeWidths[0]), of((f) => f.eyeWidths[1])],
    lips: [point((f) => f.lips[0]), point((f) => f.lips[1])],
    jaw: 0,
    lids: [0, 0],
  };
}

/** Finds the villain's mask by looking many times near where the person's face was. Takes under a second. */
export async function findMask(picture: HTMLCanvasElement, near: Face, findFace: FindFace, whole: Size): Promise<Face | null> {
  const cut = document.createElement("canvas");
  cut.width = CUT_SIZE;
  cut.height = CUT_SIZE;
  const ctx = cut.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("This browser cannot draw the picture.");
  const found: Face[][] = LOOKS.map(() => []);
  for (const size of CUTS.map((share) => share * near.height)) {
    const zoom = CUT_SIZE / size;
    for (const shift of SHIFTS) {
      for (const raise of RAISES) {
        const x = near.centre.x + shift * near.height - size / 2;
        const y = near.centre.y + raise * near.height - size / 2;
        for (const [index, look] of LOOKS.entries()) {
          ctx.filter = "none";
          ctx.fillStyle = "#555";
          ctx.fillRect(0, 0, CUT_SIZE, CUT_SIZE);
          ctx.filter = look;
          ctx.drawImage(picture, -x * zoom, -y * zoom, whole.width * zoom, whole.height * zoom);
          const face = findFace(cut, { width: CUT_SIZE, height: CUT_SIZE });
          if (face) found[index]?.push(moveFace(face, { scale: 1 / zoom, x, y }));
        }
      }
    }
    // Lets the picture on screen keep moving in between.
    await new Promise((resolve) => setTimeout(resolve));
  }
  // The way of looking that worked most often is the one to trust.
  const [best = []] = found.sort((one, other) => other.length - one.length);
  return middleFace(best);
}
