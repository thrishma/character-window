import type { Face } from "./types";

/** Turned less than this, a face counts as looking at the camera. */
const STRAIGHT = 10;
/** Up to this far apart, the two faces look turned the same way. */
const SAME = 18;
/** A mask turned further than about this cannot be found any more, so not finding one is itself a sign of it. */
const HIDDEN = 20;

const HOLD_STILL = "Do not move, resize, turn or recentre the person: the head and shoulders stay on exactly the same pixels as in the photo. ";
/** Hands in the drawing would stay there for good, next to the person's own moving ones. */
const NO_HANDS =
  "Both arms hang straight down at the sides and leave the picture at its bottom edge. If the photo shows hands or raised " +
  "arms, remove them and show the chest and the background there instead. ";
const FINISH = "Photorealistic live-action film. No text, no captions, no logos.";

function turnInWords(turn: number, face: "mask" | "face"): string {
  const amount = Math.round(Math.abs(turn) / 5) * 5;
  if (amount < STRAIGHT) return "The head faces the camera straight on. ";
  const [side, other] = turn < 0 ? ["left", "right"] : ["right", "left"];
  return (
    `The head is turned about ${amount} degrees towards the ${side} edge of the picture: the nose of the ${face} points ` +
    `${side}, and we see more of the ${other} side of the ${face}. `
  );
}

/** Only a character described with a mask is told about one, or every character would get one. */
const faceOf = (look: string) => (/\bmask/i.test(look) ? "mask" : "face");

/** What the live AI is told, on top of the look: there, the hands are the person's own and move. */
export const liveLook = (prompt: string): string => prompt.replace(NO_HANDS, "The hands wear gloves that match the costume. ");

/** What to draw. */
export const promptFor = (look: string, person: Face): string => `${look} ${HOLD_STILL}${NO_HANDS}${turnInWords(person.turn, faceOf(look))}${FINISH}`;

/** Whether the villain faces the same way. `villain` is null when his mask was not found. */
export const sameAngle = (person: Face, villain: Face | null): boolean =>
  villain ? Math.abs(person.turn - villain.turn) <= SAME : Math.abs(person.turn) >= HIDDEN;
