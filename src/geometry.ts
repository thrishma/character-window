import type { HandTips, HandWindow, Point, Quad, Size } from "./types";

/** Closer than this share of the width, the hands count as together and the window is shut. */
const CLOSED_GAP = 0.07;

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export const mixPoints = (a: Point, b: Point, amount: number): Point => ({
  x: a.x + (b.x - a.x) * amount,
  y: a.y + (b.y - a.y) * amount,
});

const byHeight = ({ thumb, index }: HandTips): [Point, Point] =>
  thumb.y < index.y ? [thumb, index] : [index, thumb];

/** The window stretched between two hands, or null when there are not two hands or they are together. */
export function windowFromHands(hands: HandTips[], size: Size): HandWindow | null {
  const [first, second] = hands;
  if (!first || !second) return null;
  const centre = (hand: HandTips) => middle(hand.thumb, hand.index);
  const [left, right] = centre(first).x <= centre(second).x ? [first, second] : [second, first];
  const a = centre(left);
  const b = centre(right);
  const gap = Math.hypot(b.x - a.x, b.y - a.y) / size.width;
  if (gap < CLOSED_GAP) return null;
  const [leftTop, leftBottom] = byHeight(left);
  const [rightTop, rightBottom] = byHeight(right);
  return { quad: [leftTop, rightTop, rightBottom, leftBottom], gap };
}

export function mixQuads(from: Quad, to: Quad, amount: number): Quad {
  return [
    mixPoints(from[0], to[0], amount),
    mixPoints(from[1], to[1], amount),
    mixPoints(from[2], to[2], amount),
    mixPoints(from[3], to[3], amount),
  ];
}

export function fullQuad({ width, height }: Size): Quad {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
}

export const easeOut = (amount: number): number => 1 - (1 - Math.min(1, Math.max(0, amount))) ** 3;
