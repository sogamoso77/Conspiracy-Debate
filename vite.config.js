import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

const page = (f) => fileURLToPath(new URL(f, import.meta.url));

// Relative base so the site works at https://<owner>.github.io/<repo>/
export default defineConfig({
  base: "./",
  build: {
    target: "es2020",
    rollupOptions: {
      input: {
        main: page("./index.html"),
        config: page("./config.html"),
        privacy: page("./privacy.html"),
        terms: page("./terms.html"),
      },
    },
  },
});
