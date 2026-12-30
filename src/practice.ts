import type { Size } from "./types";

const BOLT_EVERY_MS = 420;
const BOLT_STEPS = 14;

/** A stand-in for the villain picture, drawn here for free, to practise the hand moves with. */
export function drawPractice(ctx: CanvasRenderingContext2D, image: CanvasImageSource, size: Size, time: number): void {
  ctx.save();
  ctx.filter = "grayscale(1) contrast(1.5) brightness(0.75)";
  ctx.drawImage(image, 0, 0, size.width, size.height);
  ctx.filter = "none";
  ctx.globalCompositeOperation = "color";
  ctx.fillStyle = "#1f8a4c";
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.globalCompositeOperation = "screen";
  ctx.strokeStyle = "#9dffb8";
  ctx.shadowColor = "#39ff7a";
  ctx.shadowBlur = 24;
  const seed = Math.floor(time / BOLT_EVERY_MS);
  const wobble = (n: number) => (Math.abs(Math.sin(seed * 91.7 + n * 47.3) * 43758.5) % 1) - 0.5;
  for (const [bolt, y] of [0.2, 0.55].entries()) {
    ctx.lineWidth = 4 - bolt;
    ctx.beginPath();
    for (let step = 0; step <= BOLT_STEPS; step++) {
      ctx.lineTo((step / BOLT_STEPS) * size.width, (y + wobble(step + bolt * 50) * 0.16) * size.height);
    }
    ctx.stroke();
  }
  ctx.restore();
}
