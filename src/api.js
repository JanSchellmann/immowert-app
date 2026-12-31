// Schmale API-Schicht zum Backend.
// Basis-URL des Backends. Leer = gleiche Herkunft (Dev-Proxy bzw. /tool/ am
// Backend). Für die getrennt gehostete Handy-App per Build-Variable VITE_API_BASE
// auf den öffentlichen Server zeigen (z. B. https://immowert-api.example.com).
// Backend-Adresse. Reihenfolge: Laufzeit-Datei app-config.json (gesetzt beim
// Deploy, ohne Neu-Build änderbar) > Build-Variable VITE_API_BASE > leer
// (gleiche Herkunft: Dev-Proxy bzw. /tool/ am Backend).
let _apiBase = (import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");
const api = (path) => _apiBase + path;
export const getApiBase = () => _apiBase;

// Deutsche Feldnamen für Prüffehler (Pydantic nennt sie technisch).
const FELD_LABEL = {
  baujahr: "Baujahr", wohnflaeche: "Wohnfläche", kaufpreis: "Kaufpreis",
  grundstuecksflaeche: "Grundstücksfläche", zimmer: "Zimmer", zustand: "Zustand",
  ausstattung: "Ausstattung", nettokaltmiete_monat: "Nettokaltmiete",
  liegenschaftszins: "Liegenschaftszins", energie_kennwert: "Energiekennwert",
  email: "E-Mail", name: "Name",
};

// Übersetzt eine einzelne Pydantic-Fehlermeldung ins Deutsche, mit Feldbezug.
function einFehler(item) {
  if (!item || typeof item !== "object") return typeof item === "string" ? item : null;
  const loc = Array.isArray(item.loc) ? item.loc : [];
  const feldKey = [...loc].reverse().find((x) => typeof x === "string" && x !== "body");
  const feld = FELD_LABEL[feldKey] || feldKey;
  const typ = item.type || "";
  let text = item.msg || "ungültiger Wert";
  if (typ.includes("greater_than") || typ.includes("less_than")) {
    const g = item.ctx && (item.ctx.ge ?? item.ctx.gt ?? item.ctx.le ?? item.ctx.lt);
    text = g != null ? `Wert außerhalb des gültigen Bereichs (Grenze ${g})` : "Wert außerhalb des gültigen Bereichs";
  } else if (typ.includes("missing")) {
    text = "Pflichtangabe fehlt";
  } else if (typ.includes("parsing") || typ.includes("type") || typ.includes("int") || typ.includes("float")) {
    text = "Zahl erwartet";
  }
  return feld ? `${feld}: ${text}` : text;
}

// Macht aus einer Server-Fehlerantwort immer einen lesbaren Text. FastAPI liefert
// bei Schema-Prüffehlern "detail" als Liste von Objekten; ohne Aufbereitung würde
// im UI "[object Object]" stehen.
function fehlerText(body, status, fallback) {
  const d = body && body.detail;
  if (typeof d === "string" && d.trim()) return d;
  if (Array.isArray(d)) {
    const msgs = d.map(einFehler).filter((m) => typeof m === "string" && m);
    if (msgs.length) return "Bitte Eingaben prüfen – " + [...new Set(msgs)].join("; ");
  } else if (d && typeof d === "object" && typeof d.msg === "string") {
    return d.msg;
  }
  return fallback || `Fehler ${status}`;
}

// Liest die Backend-Adresse aus app-config.json neben der App. Vor dem ersten
// API-Aufruf aufrufen (siehe main.jsx). Fehlt die Datei, bleibt die Vorgabe.
export async function ladeConfig() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}app-config.json`, { cache: "no-store" });
    if (res.ok) {
      const cfg = await res.json();
      if (cfg && typeof cfg.apiBase === "string") _apiBase = cfg.apiBase.replace(/\/+$/, "");
    }
  } catch {
    /* keine Config erreichbar: Vorgabe beibehalten */
  }
}

async function post(path, body) {
  const res = await fetch(api(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    throw new Error(fehlerText(detail, res.status, `Fehler ${res.status}`));
  }
  return res.json();
}

export const valuate = (payload) => post("/api/valuation", payload);
export const scenarios = (payload) => post("/api/scenarios", payload);

// Tatsächlich erzielten Verkaufspreis zu einer Schätzung nachtragen.
// Das Backend berechnet die Abweichung und aktualisiert die Selbstkalibrierung.
export const saveOutcome = (eid, body) =>
  post(`/api/estimates/${eid}/outcome`, body);

export async function importComparablesCsv(file) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(api("/api/import/comparables"), { method: "POST", body: fd });
  if (!res.ok) throw new Error(`Import-Fehler ${res.status}`);
  return res.json();
}

// ---- Datenbereich / Admin ------------------------------------------------
function adminHeaders(token) {
  return token ? { "X-Admin-Token": token } : {};
}

// Aktueller Stand: Anzahl Verkäufe, Modellgüte, letzte Trainings.
export async function adminStatus(token) {
  const res = await fetch(api("/api/admin/status"), { headers: adminHeaders(token) });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Status-Fehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// onOffice-CSV hochladen und Modell + Vergleichsdatenbank neu trainieren.
export async function uploadOnoffice(file, abschlag, token) {
  const fd = new FormData();
  fd.append("file", file);
  const q = abschlag ? `?abschlag=${encodeURIComponent(abschlag)}` : "";
  const res = await fetch(api(`/api/admin/upload-onoffice${q}`), {
    method: "POST", body: fd, headers: adminHeaders(token),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Upload-Fehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// ---- Öffentliche Käufer-Suche --------------------------------------------
export async function sucheAngebote(params) {
  const q = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== "" && v !== null && v !== undefined) q.append(k, v);
  });
  const res = await fetch(api(`/api/angebote?${q.toString()}`));
  if (!res.ok) throw new Error(`Suchfehler ${res.status}`);
  return res.json();
}

export async function getAngebot(id) {
  const res = await fetch(api(`/api/angebote/${encodeURIComponent(id)}`));
  if (!res.ok) throw new Error(`Objekt nicht gefunden (${res.status})`);
  return res.json();
}

// Käufer-Kontaktanfrage zu einem Objekt (nutzt die bestehende Lead-Erfassung).
export async function sendLead(payload) {
  return post("/api/leads", payload);
}

// ---- Newsletter (öffentlich, Double-Opt-In) ------------------------------
export async function newsletterAnmelden(email) {
  return post("/api/newsletter/anmeldung", { email, einwilligung: true });
}

// ---- Newsletter (Datenbereich) -------------------------------------------
async function adminGet(path, token) {
  const res = await fetch(api(path), { headers: adminHeaders(token) });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Fehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function adminPost(path, body, token) {
  const res = await fetch(api(path), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...adminHeaders(token) },
    body: JSON.stringify(body || {}),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Fehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const newsletterStatus = (token) => adminGet("/api/admin/newsletter", token);
export const newsletterVorschlag = (token) => adminGet("/api/admin/newsletter/vorschlag", token);
export const newsletterTest = (issue, token) => adminPost("/api/admin/newsletter/test", issue, token);
export const newsletterVersand = (issue, token) => adminPost("/api/admin/newsletter/versand", issue, token);

// ---- Inventar (Angebotsbestand) im Datenbereich --------------------------
export async function uploadInventar(file, token) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(api("/api/admin/upload-inventar"), {
    method: "POST", body: fd, headers: adminHeaders(token),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Upload-Fehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function clearInventar(token) {
  const res = await fetch(api("/api/admin/inventar"), { method: "DELETE", headers: adminHeaders(token) });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Fehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Anzeigentext auslesen (assistierter Vergleichs-Import).
export async function parseListing(text, token) {
  const res = await fetch(api("/api/admin/parse-listing"), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...adminHeaders(token) },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Auslesefehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Gespeicherte Markt-Vergleiche (Angebote) laden.
export async function listAngebote(token) {
  const res = await fetch(api("/api/admin/angebote"), { headers: adminHeaders(token) });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Fehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Einen Markt-Vergleich anlegen (Angebotspreis + Abschlag).
export async function addAngebot(felder, token) {
  const res = await fetch(api("/api/admin/angebote"), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...adminHeaders(token) },
    body: JSON.stringify(felder),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Speicherfehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Einen Markt-Vergleich löschen.
export async function deleteAngebot(id, token) {
  const res = await fetch(api(`/api/admin/angebote/${encodeURIComponent(id)}`), {
    method: "DELETE", headers: adminHeaders(token),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Löschfehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// HTML-Report laden (als Text) - Basis für Ansicht und Druck-PDF-Fallback.
async function fetchReportHtml(payload) {
  const res = await fetch(api("/api/report/html"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(fehlerText(d, res.status, `Report-Fehler ${res.status}`));
  }
  return res.text();
}

// Report im neuen Tab anzeigen; optional direkt den Druckdialog öffnen
// (dort "Als PDF sichern"). Druck-Fallback, wenn der Server kein PDF rendern kann.
async function openReportHtml(payload, autoPrint) {
  const html = await fetchReportHtml(payload);
  const w = window.open("", "_blank");
  if (!w) throw new Error("Popup blockiert - bitte Popups für diese Seite erlauben.");
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  if (autoPrint) {
    // kurze Verzögerung, bis Layout/Fonts stehen, dann Druckdialog
    setTimeout(() => { try { w.print(); } catch { /* Nutzer druckt manuell */ } }, 500);
  }
}

// Server-seitiges PDF (WeasyPrint). Wirft bei fehlenden nativen Libs (HTTP 501).
async function downloadServerPdf(payload) {
  const res = await fetch(api("/api/report/pdf"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err = new Error(fehlerText(d, res.status, `Report-Fehler ${res.status}`));
    err.status = res.status;
    throw err;
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = "bewertung.pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Einstieg: 'html' zeigt den Report, 'pdf' lädt das Server-PDF und fällt bei
// fehlender Server-Unterstützung automatisch auf den Browser-Druck zurück.
export async function openReport(payload, kind /* 'html' | 'pdf' */) {
  if (kind === "pdf") {
    try {
      await downloadServerPdf(payload);
    } catch (e) {
      // Kein Server-PDF (z. B. native Libs fehlen) -> Browser-Druck als PDF.
      await openReportHtml(payload, true);
    }
    return;
  }
  await openReportHtml(payload, false);
}
