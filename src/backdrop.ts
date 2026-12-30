import { PICTURE } from "./config";
import type { Face, Rect, Size } from "./types";
import { pictureContext } from "./window-view";

/** The hood and shoulders reach about this many face heights from between the eyes. */
const CLEAR_SIDE = 0.95;
const CLEAR_BELOW = 0.85;
const LEAST = 0.12;
/** Each half reaches past the middle by this share, to blend into the other. */
const OVERLAP = 0.12;

/** Share of a picture that melts into the backdrop at each side, and at the top, where the hood is close. */
const SOFT_SIDE = 0.14;
const SOFT_TOP = 0.06;

/** Solid in the middle, see-through at the sides and top. */
export function softEdges(): HTMLCanvasElement {
  const ctx = pictureContext(document.createElement("canvas"), true);
  const { width, height } = PICTURE;
  const across = ctx.createLinearGradient(0, 0, width, 0);
  across.addColorStop(0, "transparent");
  across.addColorStop(SOFT_SIDE, "#000");
  across.addColorStop(1 - SOFT_SIDE, "#000");
  across.addColorStop(1, "transparent");
  const down = ctx.createLinearGradient(0, 0, 0, height);
  down.addColorStop(0, "transparent");
  down.addColorStop(SOFT_TOP, "#000");
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = down;
  ctx.fillRect(0, 0, width, height);
  return ctx.canvas;
}

/** The parts of the villain's picture left and right of him, with only sky and ruins in them. */
export function clearParts(mask: Face, size: Size): { left: Rect; right: Rect } {
  const height = Math.min(size.height, Math.max(size.height * 0.3, mask.bridge.y + CLEAR_BELOW * mask.height));
  const least = size.width * LEAST;
  const left = Math.max(least, mask.bridge.x - CLEAR_SIDE * mask.height);
  const right = Math.min(size.width - least, mask.bridge.x + CLEAR_SIDE * mask.height);
  return {
    left: { x: 0, y: 0, width: left, height },
    right: { x: right, y: 0, width: size.width - right, height },
  };
}

/** The place behind the villain, made bigger from the clear parts of his own picture, so it costs nothing. */
export function drawBackdrop(picture: HTMLCanvasElement, mask: Face): HTMLCanvasElement {
  const { width, height } = picture;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const half = document.createElement("canvas");
  half.width = width * (0.5 + OVERLAP);
  half.height = height;
  const brush = half.getContext("2d");
  if (!ctx || !brush) throw new Error("This browser cannot draw the picture.");
  const { left, right } = clearParts(mask, { width, height });

  const paint = (part: Rect, side: "left" | "right") => {
    const scale = Math.max(half.width / part.width, half.height / part.height);
    const w = part.width * scale;
    const h = part.height * scale;
    // Kept against the outer edge and the ground, where the ruins are.
    brush.drawImage(picture, part.x, part.y, part.width, part.height, side === "left" ? 0 : half.width - w, half.height - h, w, h);
  };
  paint(left, "left");
  ctx.drawImage(half, 0, 0);
  brush.clearRect(0, 0, half.width, half.height);
  paint(right, "right");
  const fade = brush.createLinearGradient(0, 0, 2 * OVERLAP * width, 0);
  fade.addColorStop(0, "transparent");
  fade.addColorStop(1, "#000");
  brush.globalCompositeOperation = "destination-in";
  brush.fillStyle = fade;
  brush.fillRect(0, 0, half.width, half.height);
  ctx.drawImage(half, width - half.width, 0);
  return canvas;
}
