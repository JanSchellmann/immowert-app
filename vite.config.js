import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";

// Drei Build-Ziele:
//  - Dev (command=serve): base "/", Proxy /api und /health ans Backend (8000).
//  - Backend-Einbettung (build, Standard): base "/tool/", Ausgabe nach dist/,
//    vier Einstiegsseiten. Das Backend liefert diesen Build unter /tool/ aus.
//  - Handy-App (VITE_TARGET=pages): base aus VITE_BASE (GitHub-Pages-Pfad,
//    z. B. /immowert-app/), Ausgabe nach docs/ (GitHub Pages liest main/docs),
//    nur die kombinierte App (index.html). Backend-Adresse über VITE_API_BASE.
export default defineConfig(({ command }) => {
  const pages = process.env.VITE_TARGET === "pages";
  const base = pages
    ? (process.env.VITE_BASE || "/immowert-app/")
    : (command === "build" ? "/tool/" : "/");

  const build = pages
    ? {
        outDir: "docs",
        emptyOutDir: true,
        rollupOptions: { input: { main: resolve(__dirname, "index.html") } },
      }
    : {
        rollupOptions: {
          input: {
            main: resolve(__dirname, "index.html"),
            kaufen: resolve(__dirname, "kaufen.html"),
            newsletter: resolve(__dirname, "newsletter.html"),
            admin: resolve(__dirname, "admin.html"),
          },
        },
      };

  return {
    base,
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        "/api": "http://localhost:8000",
        "/health": "http://localhost:8000",
      },
    },
    build,
  };
});
