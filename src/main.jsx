import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { hoeheMelden } from "./embed.js";
import { ladeConfig } from "./api.js";
import "./styles.css";

// Erst die Backend-Adresse aus app-config.json laden, dann die App starten,
// damit der erste API-Aufruf schon den richtigen Server trifft.
ladeConfig().finally(() => {
  createRoot(document.getElementById("root")).render(<App />);
  hoeheMelden();   // iframe-Höhe an die einbettende Website melden
});

// Als installierbare App (PWA) registrieren. Nur im Produktionsbuild, damit
// der Dev-Server nicht durch Caching stört. Scope folgt dem Build-Basepfad.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
