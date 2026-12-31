import React from "react";
import { createRoot } from "react-dom/client";
import { NewsletterForm } from "./NewsletterForm.jsx";
import { hoeheMelden } from "./embed.js";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <div className="nl-standalone">
    <NewsletterForm variante="block" />
  </div>
);
hoeheMelden();   // iframe-Höhe an die einbettende Website melden
