// Standalone-Einstieg für /kaufen.html (reine Käufer-Suche, ohne Bewertungs-Tab).
// Dieselbe Komponente läuft im kombinierten Tool (App.jsx) unter dem Reiter „Kaufen".
import React from "react";
import { createRoot } from "react-dom/client";
import { Kaufen } from "./KaufenTool.jsx";
import { hoeheMelden } from "./embed.js";
import "./styles.css";

createRoot(document.getElementById("root")).render(<Kaufen />);
hoeheMelden();   // iframe-Höhe an die einbettende Website melden
