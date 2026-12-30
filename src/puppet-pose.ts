import type { Alignment, Face, Point, PuppetPose } from "./types";

/** How far the head can move or grow by itself before the whole picture has to come along, or the ruins would fold. */
const FREE_MOVE = 0.45;
const FREE_GROWTH = 1.2;
const SMALLEST = 0.15;
const LARGEST = 2;
/** Past this the flat picture can't fake a turn any more. */
const MOST_DEGREES = 28;

const between = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), high);
const radians = (degrees: number): number => (between(degrees, -MOST_DEGREES, MOST_DEGREES) * Math.PI) / 180;

const place = ({ scale, x, y }: Alignment, point: Point): Point => ({ x: point.x * scale + x, y: point.y * scale + y });

/**
 * How the villain's picture is bent so his mask sits on the person's face right now.
 * `mask` is where the mask is in the picture, `start` the face it was drawn over, `now` the face at this moment.
 */
export function puppetPose(mask: Face, start: Face, now: Face): PuppetPose {
  const drawn = between(start.upper / mask.upper, SMALLEST, LARGEST);
  const wanted = between(now.upper / mask.upper, SMALLEST, LARGEST);
  const growth = between(wanted / drawn, 1 / FREE_GROWTH, FREE_GROWTH);
  const scale = wanted / growth;

  // The ruins stay where they were at the start, unless the head goes further than it can alone.
  const reach = FREE_MOVE * mask.height * scale;
  const far = { x: now.bridge.x - start.bridge.x, y: now.bridge.y - start.bridge.y };
  const distance = Math.hypot(far.x, far.y);
  const alone = distance > reach ? reach / distance : 1;
  const move = { x: far.x * alone, y: far.y * alone };
  const whole: Alignment = {
    scale,
    x: now.bridge.x - move.x - mask.bridge.x * scale,
    y: now.bridge.y - move.y - mask.bridge.y * scale,
  };
  return {
    whole,
    bridge: place(whole, mask.bridge),
    height: mask.height * scale,
    move,
    growth,
    // Only makes up for how the mask was drawn. Following the person's turns made the face swing from side to side.
    turn: radians(start.turn - mask.turn),
    tip: radians(now.tip - mask.tip),
    roll: radians(now.roll - mask.roll),
  };
}
