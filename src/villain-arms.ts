import { PICTURE } from "./config";
import { coverOf } from "./cover";
import type { Cover, Colour, Face, Rect, StageFrame, StillVillain } from "./types";
import { pictureContext } from "./window-view";

/** Smooths the steps in the small cut-out's edge, in pixels. */
const EDGE_BLUR = 2;
/** The neck is skin too, but the villain has his own. In face heights: how far below the face it is, and its size. */
const NECK = { below: 0.7, wide: 0.65, tall: 0.6 };
/** Metal shows its dents and edges more than its overall light: what is finer than this many pixels is made stronger. */
const DETAIL_BLUR = 16;
const DETAIL = { metal: "contrast(3) brightness(0.72)", fabric: "contrast(2) brightness(0.95)" };
/** How light the metal is on average, out of 255, and the most it is brightened to get there. */
const METAL_LIGHT = 125;
const MOST_LIFT = 5;
/** Left edges and top edges of the places on the chest that are tried, in face heights from the middle of the mask. */
const CHEST_ACROSS = [-0.8, -0.5, -0.2, 0.1, 0.4];
const CHEST_DOWN = [0.95, 1.15, 1.35];
const SKIN = "contrast(1.1) brightness(0.8)";

/** How much brighter or darker the villain's metal must be made, as his chest may be in deep shade. */
export function metalLift({ red, green, blue }: Colour): number {
  const light = 0.3 * red + 0.59 * green + 0.11 * blue;
  return Math.min(MOST_LIFT, METAL_LIGHT / Math.max(1, light));
}

/** How much a colour looks like bare metal: light, and closer to grey than cloth or rust. */
export function shine({ red, green, blue }: Colour): number {
  return Math.min(red, green, blue) - (Math.max(red, green, blue) - Math.min(red, green, blue));
}

/** Where to look for metal on the villain's chest, which is not under his head when he turns, and for his cloth. */
export function patches({ centre, height }: Face): { chest: Rect[]; cloth: Rect[] } {
  const part = (x: number, y: number, wide: number, tall: number): Rect => ({
    x: Math.min(Math.max(0, centre.x + x * height), PICTURE.width - wide * height),
    y: Math.min(Math.max(0, centre.y + y * height), PICTURE.height - tall * height),
    width: wide * height,
    height: tall * height,
  });
  return { chest: CHEST_ACROSS.flatMap((x) => CHEST_DOWN.map((y) => part(x, y, 0.35, 0.25))), cloth: [-1.05, 0.8, -0.85, 0.6].map((x) => part(x, 0.95, 0.25, 0.25)) };
}

/** Less than this and a pixel belongs to the edge of the character or the place behind it. */
const SOLID = 200;

/** The average colour of the character in a part of its picture, or null when it is not there. */
function averageOf(canvas: HTMLCanvasElement, { x, y, width, height }: Rect): Colour | null {
  const pixels = canvas.getContext("2d")?.getImageData(x, y, width, height).data ?? new Uint8ClampedArray();
  const total = { red: 0, green: 0, blue: 0 };
  let count = 0;
  for (let at = 0; at < pixels.length; at += 4) {
    if ((pixels[at + 3] ?? 0) < SOLID) continue;
    count++;
    total.red += pixels[at] ?? 0;
    total.green += pixels[at + 1] ?? 0;
    total.blue += pixels[at + 2] ?? 0;
  }
  if (count === 0) return null;
  return { red: Math.round(total.red / count), green: Math.round(total.green / count), blue: Math.round(total.blue / count) };
}

const surface = () => pictureContext(document.createElement("canvas"), true);

/** The person's own hands, arms and sleeves, cut out of the webcam picture and dressed as the villain's. */
export class VillainArms {
  private readonly skin = surface();
  private readonly cloth = surface();
  private readonly detail = surface();
  private readonly cover: Cover;
  /** A piece of the villain's chest, to cover the arms with, and of his shoulder, for the sleeves. */
  private readonly material: HTMLCanvasElement;
  private readonly sleeve: HTMLCanvasElement;
  private dressed: ImageBitmap | null = null;

  constructor({ canvas, figure, mask, prompt }: StillVillain) {
    this.cover = coverOf(prompt);
    const { chest, cloth } = patches(mask);
    const seen = (parts: Rect[]) =>
      parts.flatMap((part) => {
        const colour = averageOf(figure, part);
        return colour ? [{ part, colour }] : [];
      });
    const piece = (found: { part: Rect; colour: Colour } | undefined, filter: (colour: Colour) => string) => {
      const ctx = surface();
      // Nothing of him there to copy: plain dark cloth.
      ctx.fillStyle = "#282828";
      ctx.fillRect(0, 0, PICTURE.width, PICTURE.height);
      if (!found) return ctx.canvas;
      const { red, green, blue } = found.colour;
      if (this.cover === "fabric") {
        // One plain colour: a suit's patch can hold two, which would stretch into a wrong tint along one arm.
        ctx.fillStyle = `rgb(${red} ${green} ${blue})`;
        ctx.fillRect(0, 0, PICTURE.width, PICTURE.height);
        return ctx.canvas;
      }
      const { x, y, width, height } = found.part;
      ctx.filter = filter(found.colour);
      ctx.drawImage(canvas, x, y, width, height, 0, 0, PICTURE.width, PICTURE.height);
      return ctx.canvas;
    };
    const [shiniest] = seen(chest).sort((one, other) => shine(other.colour) - shine(one.colour));
    this.material = piece(shiniest, (colour) => (this.cover === "metal" ? `saturate(0.6) brightness(${metalLift(colour)})` : "none"));
    // A suit is one piece, so its sleeves are made of the same cloth as its gloves.
    this.sleeve = this.cover === "fabric" ? this.material : piece(seen(cloth)[0], () => "none");
  }

  /**
   * Dresses the arms in a new frame. The screen redraws more often than that, and doing this each time froze it.
   * With no cut-out, because it was not ready in time, the arms stay as they were for that frame.
   */
  update({ image, arms, face }: StageFrame): void {
    if (!arms || arms === this.dressed) return;
    this.dressed = arms;
    // A cloak is often dark, and "overlay" keeps it dark where a bright wall behind the arm would leave a pale edge.
    this.drawMaterial(this.cloth, this.sleeve, image, DETAIL.fabric, this.cover === "fabric" ? "hard-light" : "overlay");
    this.cutOut(this.cloth, arms, 1);
    this.drawSkin(image, arms, face);
  }

  /** Forgets the arms, so old ones do not show at the start of the next big finish. */
  clear(): void {
    if (!this.dressed) return;
    this.dressed = null;
    for (const ctx of [this.cloth, this.skin]) ctx.clearRect(0, 0, PICTURE.width, PICTURE.height);
  }

  /** Goes behind the character, so the sleeves come out from under his shoulders without a gap. */
  drawSleeves(target: CanvasRenderingContext2D): void {
    target.drawImage(this.cloth.canvas, 0, 0);
  }

  drawArms(target: CanvasRenderingContext2D): void {
    target.drawImage(this.skin.canvas, 0, 0);
  }

  /** Keeps only the arms or clothes of a finished picture. `cut` has skin in its top half, clothes in the bottom. */
  private cutOut(ctx: CanvasRenderingContext2D, cut: ImageBitmap, half: 0 | 1): void {
    const tall = cut.height / 2;
    ctx.globalCompositeOperation = "destination-in";
    ctx.filter = `blur(${EDGE_BLUR}px)`;
    ctx.drawImage(cut, 0, half * tall, cut.width, tall, 0, 0, PICTURE.width, PICTURE.height);
    ctx.filter = "none";
    ctx.globalCompositeOperation = "destination-out";
  }

  // Colours are laid over the whole picture and the shape is cut out last, or its soft edges would turn pale.

  private drawSkin(image: ImageBitmap, cut: ImageBitmap, face: Face | null): void {
    const { skin: ctx, cover } = this;
    const { width, height } = PICTURE;
    ctx.save();
    if (cover === "skin") {
      ctx.globalCompositeOperation = "copy";
      ctx.filter = SKIN;
      ctx.drawImage(image, 0, 0, width, height);
    } else this.drawMaterial(ctx, this.material, image, DETAIL[cover]);
    this.cutOut(ctx, cut, 0);
    if (face) {
      const { centre, height: tall } = face;
      ctx.beginPath();
      ctx.ellipse(centre.x, centre.y + tall * NECK.below, tall * NECK.wide, tall * NECK.tall, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** The villain's own metal or fabric, with the light and shade of the person's arms on it. */
  private drawMaterial(ctx: CanvasRenderingContext2D, material: HTMLCanvasElement, image: ImageBitmap, look: string, blend: GlobalCompositeOperation = "hard-light"): void {
    this.drawDetail(image, look);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(material, 0, 0);
    ctx.globalCompositeOperation = blend;
    ctx.drawImage(this.detail.canvas, 0, 0);
  }

  /** Only the fine light and shade of the picture, around a middle grey. */
  private drawDetail(image: ImageBitmap, look: string): void {
    const { detail: ctx } = this;
    const { width, height } = PICTURE;
    ctx.globalCompositeOperation = "copy";
    ctx.filter = "grayscale(1)";
    ctx.drawImage(image, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.5;
    ctx.filter = `grayscale(1) invert(1) blur(${DETAIL_BLUR}px)`;
    ctx.drawImage(image, 0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.filter = look;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(ctx.canvas, 0, 0);
    ctx.filter = "none";
  }
}
