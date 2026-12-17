import mdx from "@mdx-js/rollup";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  base: process.env.SKWYD_BASE || "/",
  plugins: [
    // .mdx pages (the portal's website changelog); components come from its MDXProvider
    { enforce: "pre", ...mdx({ providerImportSource: "@mdx-js/react" }) },
    react({ include: /\.(mdx|js|jsx|ts|tsx)$/ }),
    tailwindcss(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  // the pages: the back office (index.html), the POS web app (pos.html, packaged as the Android POS with Capacitor), online ordering (order-app.html), order tracking (track.html) and the free-trial sign-up (signup.html)
  build: { rollupOptions: { input: { main: path.resolve(import.meta.dirname, "index.html"), pos: path.resolve(import.meta.dirname, "pos.html"), order: path.resolve(import.meta.dirname, "order-app.html"), track: path.resolve(import.meta.dirname, "track.html"), signup: path.resolve(import.meta.dirname, "signup.html") } } },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
