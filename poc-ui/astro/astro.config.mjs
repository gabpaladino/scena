import { defineConfig } from "astro/config";

export default defineConfig({
  base: "/astro",
  output: "static",
  build: {
    format: "directory",
    inlineStylesheets: "always",
  },
  devToolbar: { enabled: false },
});
