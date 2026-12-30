import { alignFaces, mixAlignments } from "./alignment";
import { softEdges } from "./backdrop";
import { LINE_UP_SHARE, PICTURE } from "./config";
import type { FindFace } from "./face";
import type { Alignment, Face, Rect } from "./types";
import { pictureContext } from "./window-view";

/** The live AI's close-up video, put back where the person is in the whole picture, over the backdrop. */
export class LivePicture {
  private alignment: Alignment;
  private linedUp = false;
  private readonly soft = pictureContext(document.createElement("canvas"), true);
  private readonly edges = softEdges();

  /** `part` is what the close-up sent to the AI shows of the whole picture. */
  constructor(private readonly video: HTMLVideoElement, private readonly backdrop: HTMLCanvasElement, part: Rect) {
    this.alignment = { scale: part.width / PICTURE.width, x: part.x, y: part.y };
  }

  /** Puts the mask on the person's face. Returns the mask, or null if it was not found. */
  lineUp(person: Face, findFace: FindFace): Face | null {
    const mask = findFace(this.video);
    const target = mask && alignFaces(person, mask);
    if (target) {
      this.alignment = this.linedUp ? mixAlignments(this.alignment, target, LINE_UP_SHARE) : target;
      this.linedUp = true;
    }
    return mask;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const { width, height } = PICTURE;
    const { soft } = this;
    soft.globalCompositeOperation = "copy";
    soft.drawImage(this.video, 0, 0, width, height);
    soft.globalCompositeOperation = "destination-in";
    soft.drawImage(this.edges, 0, 0);
    const { scale, x, y } = this.alignment;
    ctx.drawImage(this.backdrop, 0, 0);
    ctx.drawImage(soft.canvas, x, y, width * scale, height * scale);
  }
}
