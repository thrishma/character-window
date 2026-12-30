import type { Cover } from "./types";

/** What the character is covered with, from how it is described. Skin stays the person's own. */
export function coverOf(look: string): Cover {
  if (/\b(steel|metal|iron|armou?r(ed)?)\b/i.test(look)) return "metal";
  return /\b(suit|bodysuit|costume|gloves?)\b/i.test(look) ? "fabric" : "skin";
}
