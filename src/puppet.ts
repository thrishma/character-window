import { PICTURE } from "./config";
import { FRAGMENT, VERTEX } from "./puppet-shaders";
import { puppetPose } from "./puppet-pose";
import { coverOf } from "./cover";
import type { Cover, Face, Pair, Point, StillVillain } from "./types";

const COLUMNS = 240;
const ROWS = 135;
/** The mesh reaches this far past the picture on each side, so moving it never uncovers a gap. */
const MARGIN = 2;

function shader(gl: WebGLRenderingContext, kind: number, source: string): WebGLShader {
  const made = gl.createShader(kind);
  if (!made) throw new Error("This browser cannot bend the picture.");
  gl.shaderSource(made, source);
  gl.compileShader(made);
  if (!gl.getShaderParameter(made, gl.COMPILE_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(made) ?? "unknown"}`);
  return made;
}

/** Two triangles for every square of the mesh, in shares of the picture. */
function meshPoints(): Float32Array {
  const points: number[] = [];
  const across = (column: number) => -MARGIN + (column / COLUMNS) * (1 + 2 * MARGIN);
  const down = (row: number) => -MARGIN + (row / ROWS) * (1 + 2 * MARGIN);
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const [l, r, t, b] = [across(column), across(column + 1), down(row), down(row + 1)];
      points.push(l, t, r, t, l, b, r, t, r, b, l, b);
    }
  }
  return new Float32Array(points);
}

const slope = ([left, right]: Pair<Point>): number => Math.atan2(right.y - left.y, right.x - left.x);

interface Expression {
  /** How far above and below the eye the picture is pressed together, in face heights: masks have far bigger eyes. */
  eyeReach: number;
  /** How far to its sides, in eye widths. */
  lidWidth: number;
  /** How hard: 1 is not at all, 0 is to a line. A mask's big lens only narrows, or it would drag the hood along. */
  lidPress: number;
  /** How much light is left in an open mouth. Under fabric it is only a hollow. */
  hollow: number;
}
const EXPRESSIONS: Record<Cover, Expression> = {
  metal: { eyeReach: 0.1, lidWidth: 1, lidPress: 1, hollow: 0.1 },
  fabric: { eyeReach: 0.3, lidWidth: 1.5, lidPress: 0.42, hollow: 0.55 },
  skin: { eyeReach: 0.1, lidWidth: 1, lidPress: 0.2, hollow: 0.12 },
};
/** The big eyes of a mask reach higher than the eyes behind it, in face heights. */
const LENS_LIFT = 0.045;
/** On a hard mask, an eye this much narrower than the other is turned too far away to be found well. */
const EYE_HIDDEN = 0.6;

/** One picture of the villain, bent on this computer to follow the person's head. No AI runs while it moves. */
export class Puppet {
  readonly canvas = document.createElement("canvas");
  readonly mask: Face;
  private readonly gl: WebGLRenderingContext;
  private readonly places = new Map<string, WebGLUniformLocation | null>();
  private readonly count: number;
  private readonly lidsSeen: Pair<number>;
  private readonly program: WebGLProgram;

  constructor(private readonly villain: StillVillain) {
    this.mask = villain.mask;
    this.canvas.width = PICTURE.width;
    this.canvas.height = PICTURE.height;
    const gl = this.canvas.getContext("webgl", { antialias: false, preserveDrawingBuffer: true });
    const program = gl?.createProgram();
    if (!gl || !program) throw new Error("This browser cannot bend the picture.");
    this.gl = gl;
    this.program = program;
    gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Shader: ${gl.getProgramInfoLog(program) ?? "unknown"}`);
    gl.useProgram(program);
    const points = meshPoints();
    this.count = points.length / 2;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    const spot = gl.getAttribLocation(program, "spot");
    gl.enableVertexAttribArray(spot);
    gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
    this.load("picture", 0, villain.figure);
    this.load("backdrop", 1, villain.place);
    const { mask } = this;
    const cover = coverOf(villain.prompt);
    const [left, right] = mask.lips;
    this.set("mouth", (left.x + right.x) / 2, (left.y + right.y) / 2);
    this.set("mouthLean", slope(mask.lips));
    this.set("mouthHalf", (0.5 * Math.hypot(right.x - left.x, right.y - left.y)) / mask.height);
    const lean = slope(mask.eyes);
    const lift = cover === "fabric" ? LENS_LIFT * mask.height : 0;
    this.set("leftEye", mask.eyes[0].x + lift * Math.sin(lean), mask.eyes[0].y - lift * Math.cos(lean));
    this.set("rightEye", mask.eyes[1].x + lift * Math.sin(lean), mask.eyes[1].y - lift * Math.cos(lean));
    this.set("eyeWidths", mask.eyeWidths[0] / mask.height, mask.eyeWidths[1] / mask.height);
    this.set("tall", mask.height);
    this.set("lean", lean);
    this.set("stiff", cover === "metal" ? 1 : 0);
    for (const [name, value] of Object.entries(EXPRESSIONS[cover])) this.set(name, value);
    const widest = Math.max(...mask.eyeWidths);
    const seen = (width: number) => (cover === "metal" && width < EYE_HIDDEN * widest ? 0 : 1);
    this.lidsSeen = [seen(mask.eyeWidths[0]), seen(mask.eyeWidths[1])];
    this.draw(villain.person, 0);
  }

  private load(name: string, unit: number, image: HTMLCanvasElement): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    // Without this, the see-through parts around the character leave a dark line along its edge.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform1i(gl.getUniformLocation(this.program, name), unit);
  }

  private set(name: string, ...values: number[]): void {
    const { gl } = this;
    if (!this.places.has(name)) this.places.set(name, gl.getUniformLocation(this.program, name));
    const at = this.places.get(name) ?? null;
    const [a = 0, b = 0, c = 0] = values;
    if (values.length === 1) gl.uniform1f(at, a);
    else if (values.length === 2) gl.uniform2f(at, a, b);
    else gl.uniform3f(at, a, b, c);
  }

  /** With `alone`, only the character is drawn, see-through around it. */
  draw(person: Face, now: number, alone = false): void {
    const { gl } = this;
    const pose = puppetPose(this.mask, this.villain.person, person);
    this.set("size", PICTURE.width, PICTURE.height);
    this.set("whole", pose.whole.scale, pose.whole.x, pose.whole.y);
    this.set("bridge", pose.bridge.x, pose.bridge.y);
    this.set("faceHeight", pose.height);
    this.set("move", pose.move.x, pose.move.y);
    this.set("growth", pose.growth);
    this.set("angles", pose.turn, pose.tip, pose.roll);
    this.set("alone", alone ? 1 : 0);
    this.set("jaw", person.jaw);
    this.set("lids", person.lids[0] * this.lidsSeen[0], person.lids[1] * this.lidsSeen[1]);
    this.set("time", (now / 1000) % 1000);
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
  }

  close(): void {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
