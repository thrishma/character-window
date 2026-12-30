/** fal puts the real reason in `body.detail`, as text or as a list, behind a vague title like "Unprocessable Entity". */
function falReason(error: Error): string | null {
  const body: unknown = "body" in error ? error.body : null;
  if (typeof body !== "object" || body === null || !("detail" in body)) return null;
  const { detail } = body;
  if (typeof detail === "string") return detail;
  const first: unknown = Array.isArray(detail) ? detail[0] : null;
  if (typeof first !== "object" || first === null) return null;
  if ("type" in first && first.type === "content_policy_violation") {
    return "The picture AI refused to draw this. Try changing the description of the villain.";
  }
  return "msg" in first && typeof first.msg === "string" ? first.msg : null;
}

/** An error in words a person can act on. */
export function explain(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return falReason(error) ?? error.message;
}
