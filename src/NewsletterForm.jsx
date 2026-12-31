import React, { useState } from "react";
import { newsletterAnmelden } from "./api.js";

// Newsletter-Anmeldung mit Double-Opt-In. `variante`:
//  - "block":  eigenständiger Abschnitt (Standalone-Seite)
//  - "leiste": schlanke Zeile am Ende des kombinierten Tools
export function NewsletterForm({ variante = "block" }) {
  const [email, setEmail] = useState("");
  const [einwilligung, setEinwilligung] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const [fehler, setFehler] = useState(null);

  async function senden(e) {
    e?.preventDefault();
    if (!/\S+@\S+\.\S+/.test(email)) { setFehler("Bitte eine gültige E-Mail-Adresse angeben."); return; }
    if (!einwilligung) { setFehler("Bitte der Zusendung des Newsletters zustimmen."); return; }
    setBusy(true); setFehler(null);
    try {
      await newsletterAnmelden(email.trim());
      setOk(true); setEmail(""); setEinwilligung(false);
    } catch (e) { setFehler(e.message); } finally { setBusy(false); }
  }

  if (ok) return (
    <div className={`nl ${variante}`}>
      <div className="nl-ok">
        <div className="nl-ok-icon">✓</div>
        <div>
          <strong>Fast geschafft.</strong> Bitte bestätigen Sie die Anmeldung über den Link
          in der E-Mail, die wir Ihnen gerade geschickt haben.
        </div>
      </div>
    </div>
  );

  return (
    <div className={`nl ${variante}`}>
      <div className="nl-text">
        <h3>Immobilien-Marktbrief</h3>
        <p>Zinsen, Preise und Chancen in Ravensburg und Bodensee-Oberschwaben.
          Monatlich, kostenlos, jederzeit abbestellbar.</p>
      </div>
      <form className="nl-form" onSubmit={senden}>
        <div className="nl-zeile">
          <input type="email" placeholder="Ihre E-Mail-Adresse" value={email}
            onChange={(e) => setEmail(e.target.value)} aria-label="E-Mail-Adresse" />
          <button className="nl-btn" disabled={busy}>{busy ? "Senden …" : "Anmelden"}</button>
        </div>
        <label className="nl-check">
          <input type="checkbox" checked={einwilligung}
            onChange={(e) => setEinwilligung(e.target.checked)} />
          <span>Ich möchte den Newsletter erhalten und bin mit der Verarbeitung meiner
            E-Mail-Adresse einverstanden. Abmeldung jederzeit über den Link in jeder E-Mail.</span>
        </label>
        {fehler && <div className="nl-fehler">{fehler}</div>}
      </form>
    </div>
  );
}
