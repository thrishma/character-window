const FORMATS = ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
const BITS_PER_SECOND = 16_000_000;

function download(video: Blob, file: string): void {
  const url = URL.createObjectURL(video);
  const link = document.createElement("a");
  link.href = url;
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The local server writes the file, because Chrome may block a page that downloads several at once. */
async function save(video: Blob, file: string): Promise<void> {
  try {
    const response = await fetch(`/api/save/${file}`, { method: "POST", body: video });
    if (!response.ok) throw new Error(`The local server answered ${response.status}`);
  } catch (error) {
    console.error("Saving through the local server failed, downloading instead:", error);
    download(video, file);
  }
}

/** Records each named stream and saves them all to Downloads when stopped. */
export function startRecording(streams: Record<string, MediaStream>, onError: (message: string) => void): () => void {
  const mimeType = FORMATS.find((format) => MediaRecorder.isTypeSupported(format));
  if (!mimeType) throw new Error("This browser cannot record video.");
  const recorders = Object.entries(streams).map(([name, stream]) => {
    const parts: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITS_PER_SECOND });
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) parts.push(event.data);
    };
    recorder.onerror = () => onError(`Recording "${name}" failed.`);
    recorder.onstop = () =>
      void save(new Blob(parts, { type: mimeType }), `${name}.${mimeType.includes("mp4") ? "mp4" : "webm"}`);
    recorder.start(1000);
    return recorder;
  });
  return () => {
    for (const recorder of recorders) if (recorder.state !== "inactive") recorder.stop();
  };
}
