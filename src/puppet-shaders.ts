/**
 * Bends the picture. The head moves fully with the person, the cloak follows less the further it is from the head, and
 * the ruins stay still. Turning is faked by treating the head as a ball: its front slides further than its edge.
 */
export const VERTEX = `
attribute vec2 spot;
varying vec2 at;
uniform highp vec2 size;
uniform vec2 bridge, move;
uniform vec3 whole, angles;
uniform float faceHeight, growth, time;

void main() {
  at = spot;
  vec2 p = spot * size * whole.x + whole.yz;
  vec2 head = bridge + vec2(0.0, 0.12 * faceHeight);
  vec2 away = (p - head) / faceHeight;

  // 1 on the head and hood, fading to 0. It fades slower downwards, where the shoulders are.
  vec2 shape = away / vec2(1.0, away.y > 0.0 ? 1.5 : 1.0);
  float follow = 1.0 - smoothstep(0.75, 2.1, length(shape));

  vec2 fromBridge = p - bridge;
  float c = cos(angles.z), s = sin(angles.z);
  vec2 turned = vec2(c * fromBridge.x + s * fromBridge.y, -s * fromBridge.x + c * fromBridge.y) * growth;
  vec2 shifted = move + turned - fromBridge;

  // A true ball is endlessly steep at its rim, where the picture would fold over itself.
  float front = 0.5 + 0.5 * cos(3.14159 * min(1.0, length(away / vec2(0.62, 0.85))));
  float radius = 0.5 * faceHeight;
  vec2 slide = (front - 1.0) * radius * vec2(sin(angles.x), -sin(angles.y));

  float body = smoothstep(0.6, 1.6, away.y) * (1.0 - smoothstep(1.2, 2.4, abs(away.x)));
  vec2 breath = vec2(0.0, -1.5 * sin(time * 1.6)) * body;

  p += follow * (shifted + slide) + breath;
  vec2 screen = p / size * 2.0 - 1.0;
  gl_Position = vec4(screen.x, -screen.y, 0.0, 1.0);
}`;

/**
 * Moves the mouth and eyes inside the picture, as shares of the face's height. The chin slides down to open the mouth,
 * with shade in the gap. Eyes are pressed together from above and below. Metal does not bend, so its eye holes go dark.
 */
const EXPRESSION = `
uniform vec2 mouth, leftEye, rightEye, eyeWidths, lids;
uniform float tall, lean, mouthLean, mouthHalf, jaw, stiff, eyeReach, lidWidth, lidPress, hollow;

// From the picture to along a line on the face and down from it, and back.
vec2 lie(vec2 v, float lean) { float c = cos(lean), s = sin(lean); return vec2(c * v.x + s * v.y, -s * v.x + c * v.y); }
vec2 stand(vec2 v, float lean) { float c = cos(lean), s = sin(lean); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }

vec2 shutEye(vec2 p, vec2 eye, float width, float shut, inout float shade) {
  vec2 d = lie(p - eye, lean) / tall;
  if (stiff > 0.5) {
    shade *= 1.0 - 0.9 * shut * (1.0 - smoothstep(0.6, 1.0, length(d / vec2(0.65 * width, 0.065))));
    return p;
  }
  float near = 1.0 - smoothstep(0.5, 1.0, abs(d.x) / (width * lidWidth));
  float far = abs(d.y) / eyeReach;
  if (far >= 1.0 || near <= 0.0) return p;
  float pressed = pow(far, mix(1.0, lidPress, shut * near)) * eyeReach;
  return eye + stand(vec2(d.x, d.y < 0.0 ? -pressed : pressed), lean) * tall;
}

vec2 openMouth(vec2 p, inout float inside) {
  vec2 d = lie(p - mouth, mouthLean) / tall;
  float open = jaw * (1.0 - stiff);
  float across = d.x / mouthHalf;
  float gap = 0.1 * open * max(0.0, 1.0 - across * across);
  // The chin comes down as a whole, a little further in the middle.
  float slide = max(gap, 0.03 * open * (1.0 - smoothstep(0.6, 2.6, abs(across))));
  if (d.y <= 0.0 || slide <= 0.0) return p;
  float soft = 0.25 * gap + 0.004;
  inside = smoothstep(0.0, soft, d.y) * (1.0 - smoothstep(gap - soft, gap, d.y)) * smoothstep(0.0, 0.025, gap);
  float slid = slide * (1.0 - smoothstep(slide, slide + 0.45, d.y));
  return mouth + stand(vec2(d.x, max(0.0, d.y - slid)), mouthLean) * tall;
}`;

/**
 * The villain, cut out, in front of the backdrop, which fills the whole view and stays still. Green lightning flickers.
 */
export const FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D picture, backdrop;
uniform highp vec2 size;
uniform float time, alone;
${EXPRESSION}

void main() {
  vec2 screen = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  float shade = 1.0;
  float inside = 0.0;
  vec2 from = openMouth(at * size, inside);
  from = shutEye(from, leftEye, eyeWidths.x, lids.x, shade);
  from = shutEye(from, rightEye, eyeWidths.y, lids.y, shade);
  vec4 figure = texture2D(picture, clamp(from / size, 0.0, 1.0));
  vec3 villain = figure.rgb * shade;
  // An open mouth shows shaded cloth or skin, taken from the plain part of the chin.
  vec3 deep = texture2D(picture, (mouth + stand(vec2(0.0, 0.13), mouthLean) * tall) / size).rgb * hollow;
  villain = mix(villain, deep, inside);
  // Below the picture he goes on. Beside and above it there is nothing of him.
  float shown = step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y);
  if (alone > 0.5) {
    gl_FragColor = vec4(villain * shown, figure.a * shown);
    return;
  }
  vec3 colour = texture2D(backdrop, screen).rgb * (1.0 - figure.a * shown) + villain * shown;
  float bolt = smoothstep(0.12, 0.4, colour.g - max(colour.r, colour.b)) * smoothstep(0.55, 0.85, colour.g);
  float flicker = sin(time * 23.0) * sin(time * 7.3 + at.x * 9.0) * 0.5 + sin(time * 2.1) * 0.3;
  gl_FragColor = vec4(colour * (1.0 + bolt * flicker * 0.35), 1.0);
}`;
