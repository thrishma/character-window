import type { FinderAnswer, FinderQuestion } from "./types";

/** Runs a finder in the background: one picture in, one answer out, in order. */
export function answerWith<T>(loading: Promise<(image: ImageBitmap, time: number) => T>): void {
  const answer = (message: FinderAnswer<T>) => postMessage(message);
  loading.then(
    () => answer({ kind: "ready" }),
    (error: unknown) => answer({ kind: "failed", reason: String(error) }),
  );
  addEventListener("message", (event: MessageEvent<FinderQuestion>) => {
    const { image, time } = event.data;
    loading
      .then((find) => answer({ kind: "found", found: find(image, time) }))
      .catch((error: unknown) => {
        console.error("A picture was not searched:", error);
        answer({ kind: "found", found: null });
      })
      .finally(() => image.close());
  });
}
