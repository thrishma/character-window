import { defineConfig } from "vite";
import { falProxy } from "./server/fal-proxy.ts";
import { saveVideos } from "./server/save-videos.ts";

export default defineConfig({
  plugins: [falProxy(), saveVideos()],
  server: { host: "localhost", port: 5199, strictPort: true },
});
