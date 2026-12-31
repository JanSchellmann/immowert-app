import React, { useState, useRef, useEffect } from "react";
import { valuate, scenarios, importComparablesCsv, openReport, saveOutcome } from "./api.js";
import { Kaufen } from "./KaufenTool.jsx";
import { NewsletterForm } from "./NewsletterForm.jsx";

const eur = (v) => (v == null ? "–" :
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v));
const pct = (v) => (v == null ? "–" : `${v > 0 ? "+" : ""}${v} %`);

const VERFAHREN_LABEL = { vergleichswert: "Vergleichswert", ertragswert: "Ertragswert", sachwert: "Sachwert", avm: "KI-Modell (AVM)" };

// Zustand = Erhaltungszustand/Pflege (getrennt von Modernisierung).
const ZUSTAND_TXT = { 1: "stark abgenutzt", 2: "renovierungsbedürftig", 3: "gepflegt", 4: "sehr gepflegt", 5: "neuwertig" };
const ZUSTAND_DESC = {
  1: "Deutlicher Instandsetzungsstau, Schäden, vieles muss gemacht werden",
  2: "Einzelne Mängel, in die Jahre gekommen, Renovierung steht an",
  3: "Normaler, gepflegter Zustand ohne wesentliche Mängel",
  4: "Hochwertig instand gehalten, nichts zu tun",
  5: "Wie neu / Erstbezug, keinerlei Abnutzung",
};
const AUSST_TXT = { 1: "einfach", 2: "normal", 3: "gehoben", 4: "luxuriös" };
const AUSST_DESC = {
  1: "Einfache Materialien, Basis-Standard",
  2: "Üblicher, solider Standard",
  3: "Gehobene Materialien, hochwertige Bäder/Küche",
  4: "Luxuriös, exklusive Ausstattung",
};

// Modernisierungsstand (Haupt-Angabe, getrennt vom Erhaltungszustand).
const MOD_STAND = [
  ["", "– bitte wählen –"],
  ["original", "Originalzustand (Baujahr), nicht modernisiert"],
  ["teilweise", "Teilweise modernisiert (einzelne Gewerke)"],
  ["ueberwiegend", "Überwiegend modernisiert (die meisten Gewerke)"],
  ["kernsaniert", "Umfassend saniert / kernsaniert"],
];

// Objektarten gruppiert; jede Art bildet auf einen Basistyp für die Bewertung ab.
const OBJEKTARTEN = [
  ["Wohnung", [
    ["eigentumswohnung", "Eigentumswohnung"], ["etagenwohnung", "Etagenwohnung"],
    ["erdgeschosswohnung", "Erdgeschosswohnung"], ["dachgeschoss", "Dachgeschosswohnung"],
    ["maisonette", "Maisonette"], ["penthouse", "Penthouse"]]],
  ["Haus", [
    ["einfamilienhaus", "Einfamilienhaus"], ["doppelhaushaelfte", "Doppelhaushälfte"],
    ["reihenmittelhaus", "Reihenmittelhaus"], ["reihenendhaus", "Reihenendhaus"],
    ["bungalow", "Bungalow"], ["villa", "Villa / Landhaus"], ["zweifamilienhaus", "Zweifamilienhaus"]]],
  ["Zinshaus / Gewerbe", [
    ["mehrfamilienhaus", "Mehrfamilienhaus"], ["wohn_geschaeftshaus", "Wohn- und Geschäftshaus"],
    ["gewerbe", "Gewerbeobjekt"]]],
];
const BASE_TYP = {
  eigentumswohnung: "wohnung", etagenwohnung: "wohnung", erdgeschosswohnung: "wohnung",
  dachgeschoss: "wohnung", maisonette: "wohnung", penthouse: "wohnung",
  einfamilienhaus: "haus", doppelhaushaelfte: "haus", reihenmittelhaus: "haus",
  reihenendhaus: "haus", bungalow: "haus", villa: "haus", zweifamilienhaus: "haus",
  mehrfamilienhaus: "mehrfamilienhaus", wohn_geschaeftshaus: "mehrfamilienhaus", gewerbe: "gewerbe",
  // Rückwärtskompatibilität mit alten gespeicherten Werten:
  wohnung: "wohnung", haus: "haus",
};
const baseTyp = (art) => BASE_TYP[art] || "wohnung";

// Klartext-Erklärungen für Fachbegriffe (Info-Tooltips)
const GLOSSAR = {
  bodenrichtwert: "Durchschnittlicher Bodenwert je m² Grundstück, festgelegt vom Gutachterausschuss (BORIS).",
  liegenschaftszins: "Marktüblicher Zinssatz zur Kapitalisierung der Mieterträge. Höher = niedrigerer Wert.",
  nettokaltmiete: "Monatliche Miete ohne Betriebskosten, gesamt für das Objekt.",
  energie: "Energiekennwert in kWh pro m² und Jahr. Niedriger = effizienter.",
  konfidenz: "Wie belastbar die Bewertung ist – abhängig von Menge und Qualität der Daten.",
  kaufpreisfaktor: "Marktwert geteilt durch Jahresnettomiete (x Jahresmieten). Niedriger = günstiger im Verhältnis zur Miete.",
  bruttomietrendite: "Jahresnettomiete geteilt durch Marktwert, in Prozent.",
  nettomietrendite: "Reinertrag nach Bewirtschaftungskosten geteilt durch Marktwert.",
  restnutzungsdauer: "Verbleibende wirtschaftliche Nutzungsdauer des Gebäudes in Jahren.",
  modernisierung: "Wie umfassend das Gebäude modernisiert ist – aus dem Modernisierungsstand bzw. den Bauteilangaben errechnet.",
  modernisierungsstand: "Wurde das Gebäude seit dem Bau modernisiert? Originalzustand senkt die Restnutzungsdauer, eine Kernsanierung verjüngt das Objekt deutlich.",
  objekttyp: "Die Objektart bestimmt, welche Bewertungsverfahren wie gewichtet werden.",
  vergleichswert: "Wert aus Preisen ähnlicher, tatsächlich verkaufter Objekte.",
  ertragswert: "Wert aus den nachhaltig erzielbaren Mieterträgen (für Kapitalanlagen).",
  sachwert: "Wert aus Herstellungskosten des Gebäudes plus Bodenwert.",
  avm: "KI-Modell, das aus vielen Verkaufsdaten lernt.",
  shap: "Zeigt, welches Merkmal den KI-Wert um wie viel Euro erhöht (grün) oder senkt (rot).",
  spanne: "Wertspanne von P10 bis P90 – in etwa 8 von 10 Fällen liegt der echte Wert darin.",
  preisqm: "Marktwert geteilt durch Wohnfläche.",
};
const KONFIDENZ_TXT = {
  hoch: "Belastbare Datenlage, enge Wertspanne.",
  mittel: "Solide Einschätzung mit mittlerer Unsicherheit.",
  niedrig: "Grobe Orientierung – mehr oder bessere Vergleichsdaten erhöhen die Genauigkeit.",
};

const LEER_OBJEKT = {
  typ: "eigentumswohnung", nutzung: "eigennutzung", wohnflaeche: "", baujahr: "",
  grundstuecksflaeche: "", zimmer: "", zustand: 3, ausstattung: 2,
  energie_kennwert: "", adresse: "", plz: "", ort: "",
  bodenrichtwert: "", nettokaltmiete_monat: "", liegenschaftszins: "",
};
const LEER_VERGLEICH = { wohnflaeche: "", baujahr: "", kaufpreis: "", zustand: 3, ausstattung: 2, plz: "", adresse: "", kaufdatum: "" };
const LEER_DETAILS = {
  modernisierungsstand: "", modernisierung_jahr: "",
  // Modernisierung je Bauteil: { dach: {umfang, jahr|range}, ... }
  bauteile: {},
  heizungsart: "", heizung_baujahr: "", fensterverglasung: "", energieklasse: "", kueche: "", boden: "", baeder_anzahl: "", gaeste_wc: false,
  mikrolage: "", laermbelastung: "", ausrichtung: "",
  keller: "", baumaengel: "", sanierungsstau: false, aufzug: false, barrierefrei: false, denkmalschutz: false,
  balkon: false, terrasse: false, garten: false, garagen: "", carports: "", stellplaetze: "",
  erbbaurecht: false, erbbau_restlaufzeit: "", instandhaltungsruecklage: "", hausgeld_monat: "", vermietet: false,
};
const INT_KEYS = new Set(["baeder_anzahl", "garagen", "carports", "stellplaetze", "erbbau_restlaufzeit", "heizung_baujahr", "modernisierung_jahr"]);
const FLOAT_KEYS = new Set(["instandhaltungsruecklage", "hausgeld_monat", "erbbauzins_jahr"]);

// Beispielobjekt (Ravensburg, Kapitalanlage) zum sofortigen Ausprobieren
const BEISPIEL = {
  objekt: { typ: "eigentumswohnung", nutzung: "kapitalanlage", wohnflaeche: 84, baujahr: 1994, grundstuecksflaeche: "",
    zimmer: 3, zustand: 3, ausstattung: 2, energie_kennwert: 110, adresse: "Kuppelnaustraße 9", plz: "88212",
    ort: "Ravensburg", bodenrichtwert: 520, nettokaltmiete_monat: 1150, liegenschaftszins: 0.032 },
  details: { modernisierungsstand: "ueberwiegend", heizungsart: "waermepumpe",
    fensterverglasung: "dreifach", energieklasse: "B", kueche: "hochwertig", mikrolage: "gut",
    keller: "voll", garagen: 1, balkon: true },
  vergleiche: [
    { wohnflaeche: 78, baujahr: 1992, kaufpreis: 315000, zustand: 3, ausstattung: 2, plz: "88212", adresse: "Gartenstraße 21", kaufdatum: "2025-03-14" },
    { wohnflaeche: 86, baujahr: 1996, kaufpreis: 335000, zustand: 3, ausstattung: 3, plz: "88212", adresse: "Meersburger Str. 12", kaufdatum: "2024-11-02" },
    { wohnflaeche: 80, baujahr: 1990, kaufpreis: 322000, zustand: 3, ausstattung: 2, plz: "88212", adresse: "Eywiesenstraße 4", kaufdatum: "2025-06-20" },
    { wohnflaeche: 72, baujahr: 1988, kaufpreis: 289000, zustand: 2, ausstattung: 2, plz: "88213", adresse: "Ulmer Straße 55", kaufdatum: "2024-08-11" },
  ],
};

function num(v) {
  if (v == null) return null;
  let s = String(v).trim();
  if (s === "") return null;
  // Deutsche Eingaben robust parsen:
  //  - Komma vorhanden -> Komma = Dezimaltrenner, Punkt = Tausender ("315.000,50" -> 315000.5)
  //  - nur Tausenderpunkte ("315.000" -> 315000); kleine Dezimalzahlen wie "0.032"
  //    bleiben dank >=1000-Schutz unverändert (sonst würde 0.032 zu 32).
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s) && Number(s.replace(/\./g, "")) >= 1000) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  return Number.isNaN(n) ? null : n;
}
// Bauteil-Angaben säubern: nur Bauteile mit gewähltem Umfang, Jahr als Zahl.
function cleanBauteile(b) {
  const out = {};
  for (const [comp, info] of Object.entries(b || {})) {
    const umfang = (info?.umfang || "").trim();
    if (!umfang) continue;
    const entry = { umfang };
    const jahr = parseInt(info.jahr, 10);
    if (!Number.isNaN(jahr)) entry.jahr = jahr;
    else if (info.range) entry.range = info.range;
    out[comp] = entry;
  }
  return out;
}
function cleanDetails(d) {
  const out = {};
  for (const [k, v] of Object.entries(d)) {
    if (k === "bauteile") { const bt = cleanBauteile(v); if (Object.keys(bt).length) out[k] = bt; continue; }
    if (v === "" || v == null) continue;
    if (typeof v === "boolean") { if (v) out[k] = true; continue; }
    if (INT_KEYS.has(k)) { const n = parseInt(v, 10); if (!Number.isNaN(n)) out[k] = n; continue; }
    if (FLOAT_KEYS.has(k)) { const n = parseFloat(v); if (!Number.isNaN(n)) out[k] = n; continue; }
    out[k] = v;
  }
  return out;
}
function buildPayload(objekt, vergleiche, details) {
  const o = { ...objekt };
  ["grundstuecksflaeche", "zimmer", "energie_kennwert", "nettokaltmiete_monat", "liegenschaftszins", "bodenrichtwert"].forEach((k) => (o[k] = num(o[k])));
  o.wohnflaeche = num(o.wohnflaeche); o.baujahr = num(o.baujahr);
  // Detaillierte Objektart auf den Basistyp für die Bewertung abbilden.
  const bt = baseTyp(objekt.typ);
  o.typ = bt;
  o.nutzung = bt === "mehrfamilienhaus" ? "kapitalanlage" : objekt.nutzung;
  o.details = details ? cleanDetails(details) : null;
  const v = vergleiche
    .filter((c) => num(c.wohnflaeche) && num(c.kaufpreis) && num(c.baujahr))
    .map((c) => ({
      wohnflaeche: num(c.wohnflaeche), baujahr: num(c.baujahr), kaufpreis: num(c.kaufpreis),
      zustand: num(c.zustand) || 3, ausstattung: num(c.ausstattung) || 2,
      plz: c.plz || null, adresse: c.adresse || null, kaufdatum: c.kaufdatum || null,
    }));
  return { objekt: o, vergleiche: v };
}

function Bewerten() {
  const [objekt, setObjekt] = useState(LEER_OBJEKT);
  const [details, setDetails] = useState({ ...LEER_DETAILS });
  const [vergleiche, setVergleiche] = useState([{ ...LEER_VERGLEICH }]);
  const [result, setResult] = useState(null);
  const [szen, setSzen] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const resultRef = useRef(null);

  const setO = (k, v) => setObjekt((o) => ({ ...o, [k]: v }));
  const setD = (k, v) => setDetails((d) => ({ ...d, [k]: v }));
  // Ein Bauteil aktualisieren. Umfang "" (original) räumt Jahr/Zeitraum weg.
  const setBauteil = (comp, patch) => setDetails((d) => {
    const cur = (d.bauteile && d.bauteile[comp]) || {};
    const next = patch.umfang === "" ? { umfang: "" } : { ...cur, ...patch };
    return { ...d, bauteile: { ...d.bauteile, [comp]: next } };
  });
  const setV = (i, k, v) => setVergleiche((arr) => arr.map((c, idx) => (idx === i ? { ...c, [k]: v } : c)));
  const addV = () => setVergleiche((a) => [...a, { ...LEER_VERGLEICH }]);
  const delV = (i) => setVergleiche((a) => (a.length > 1 ? a.filter((_, idx) => idx !== i) : a));

  const bTyp = baseTyp(objekt.typ);
  const kapital = objekt.nutzung === "kapitalanlage" || bTyp === "mehrfamilienhaus" || !!objekt.nettokaltmiete_monat;

  function ladeBeispiel() {
    setObjekt({ ...LEER_OBJEKT, ...BEISPIEL.objekt });
    setDetails({ ...LEER_DETAILS, bauteile: {}, ...BEISPIEL.details });
    setVergleiche(BEISPIEL.vergleiche.map((c) => ({ ...LEER_VERGLEICH, ...c })));
    setError(null);
  }
  function zuruecksetzen() {
    setObjekt(LEER_OBJEKT); setDetails({ ...LEER_DETAILS, bauteile: {} });
    setVergleiche([{ ...LEER_VERGLEICH }]); setResult(null); setSzen(null); setError(null);
  }

  async function onBewerten() {
    if (!num(objekt.wohnflaeche) || !num(objekt.baujahr)) { setError("Bitte Wohnfläche und Baujahr angeben."); return; }
    setLoading(true); setError(null); setSzen(null);
    try {
      const payload = buildPayload(objekt, vergleiche, details);
      const r = await valuate(payload);
      setResult(r);
      const s = await scenarios(payload);
      setSzen(s);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function onCsv(e) {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const res = await importComparablesCsv(file);
      if (res.vergleiche?.length) {
        setVergleiche(res.vergleiche.map((c) => ({
          wohnflaeche: c.wohnflaeche, baujahr: c.baujahr, kaufpreis: c.kaufpreis,
          zustand: c.zustand ?? 3, ausstattung: c.ausstattung ?? 2, plz: c.plz || "",
          adresse: c.adresse || "", kaufdatum: c.kaufdatum || "",
        })));
      }
      setError(res.fehler?.length ? res.fehler.join(" | ") : null);
    } catch (err) { setError(err.message); }
    e.target.value = "";
  }
  async function onReport(kind) {
    try { await openReport(buildPayload(objekt, vergleiche, details), kind); } catch (e) { setError(e.message); }
  }

  return (
    <div className="app">
      <header className="hdr">
        <div>
          <h1>ImmoWert Pro</h1>
          <div className="sub">Immobilienbewertung in drei Schritten – nachvollziehbar und belastbar.</div>
        </div>
        <div className="hdr-actions">
          <button className="ghost" onClick={ladeBeispiel}>Beispiel laden</button>
          <button className="link" onClick={zuruecksetzen}>Zurücksetzen</button>
        </div>
      </header>

      <div className="grid">
        <section className="col-input">
          <StepCard n="1" titel="Objekt" hint="Die Grunddaten der Immobilie.">
            <div className="form">
              <Field label={<>Objektart <Info t="objekttyp" /></>}>
                <select value={objekt.typ} onChange={(e) => setO("typ", e.target.value)}>
                  {OBJEKTARTEN.map(([gruppe, opts]) => (
                    <optgroup key={gruppe} label={gruppe}>
                      {opts.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
                    </optgroup>
                  ))}
                </select>
              </Field>
              <Field label="Nutzung">
                <select value={objekt.nutzung} onChange={(e) => setO("nutzung", e.target.value)}>
                  <option value="eigennutzung">Eigennutzung</option><option value="kapitalanlage">Kapitalanlage</option>
                </select>
              </Field>
              <Inp label="Wohnfläche (m²)" v={objekt.wohnflaeche} on={(x) => setO("wohnflaeche", x)} req />
              <Inp label="Baujahr" v={objekt.baujahr} on={(x) => setO("baujahr", x)} req />
              <Inp label="Zimmer" v={objekt.zimmer} on={(x) => setO("zimmer", x)} />
              {bTyp !== "wohnung" && <Inp label="Grundstück (m²)" v={objekt.grundstuecksflaeche} on={(x) => setO("grundstuecksflaeche", x)} />}
              <Inp label="Adresse (Straße + Nr.)" v={objekt.adresse} on={(x) => setO("adresse", x)} />
              <Inp label="PLZ" v={objekt.plz} on={(x) => setO("plz", x)} />
              <Inp label="Ort" v={objekt.ort} on={(x) => setO("ort", x)} />
            </div>
            <div className="hint">Adresse ist optional – sie wird für eine präzisere Lagegewichtung automatisch in Koordinaten umgewandelt (OpenStreetMap).</div>
          </StepCard>

          <StepCard n="2" titel="Zustand, Modernisierung & Ausstattung" hint="Bestimmt maßgeblich den Wert.">
            <OptionCards label="Erhaltungszustand" hint="Wie gepflegt ist die Immobilie – unabhängig davon, ob modernisiert wurde?"
              v={objekt.zustand} on={(x) => setO("zustand", x)} opts={[1, 2, 3, 4, 5]} txt={ZUSTAND_TXT} desc={ZUSTAND_DESC} />
            <Field label={<>Modernisierungsstand <Info t="modernisierungsstand" /></>}>
              <select value={details.modernisierungsstand || ""} onChange={(e) => setD("modernisierungsstand", e.target.value)}>
                {MOD_STAND.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
              </select>
            </Field>
            {details.modernisierungsstand && details.modernisierungsstand !== "original" &&
              <Inp label="Jahr der Modernisierung (optional)" v={details.modernisierung_jahr} on={(x) => setD("modernisierung_jahr", x)} ph="z. B. 2015" />}
            <OptionCards label="Ausstattung" hint="Qualität von Bädern, Küche, Böden und Materialien."
              v={objekt.ausstattung} on={(x) => setO("ausstattung", x)} opts={[1, 2, 3, 4]} txt={AUSST_TXT} desc={AUSST_DESC} />
            <div className="form">
              {bTyp !== "wohnung" &&
                <Inp label={<>Bodenrichtwert (€/m²) <Info t="bodenrichtwert" /></>} v={objekt.bodenrichtwert} on={(x) => setO("bodenrichtwert", x)} />}
              <Inp label={<>Energiekennwert <Info t="energie" /></>} v={objekt.energie_kennwert} on={(x) => setO("energie_kennwert", x)} />
            </div>
          </StepCard>

          {kapital && (
            <StepCard n="3" titel="Vermietung" hint="Nur für Kapitalanlagen – Basis des Ertragswerts.">
              <div className="form">
                <Inp label={<>Nettokaltmiete (€/Monat) <Info t="nettokaltmiete" /></>} v={objekt.nettokaltmiete_monat} on={(x) => setO("nettokaltmiete_monat", x)} />
                <Inp label={<>Liegenschaftszins <Info t="liegenschaftszins" /></>} v={objekt.liegenschaftszins} on={(x) => setO("liegenschaftszins", x)} ph="z. B. 0.032" />
              </div>
            </StepCard>
          )}

          <StepCard n="+" titel="Detailangaben" hint="Optional. Je mehr Sie ausfüllen, desto genauer die Bewertung." offen={false}>
            <DetailSections d={details} setD={setD} setBauteil={setBauteil} typ={bTyp} />
          </StepCard>

          <StepCard n="4" titel="Vergleichsobjekte" hint="Tatsächlich verkaufte, ähnliche Objekte – das Herz der Bewertung.">
            <div className="vtab-wrap">
              <table className="vtab">
                <thead><tr><th>m²</th><th>Baujahr</th><th>Kaufpreis</th><th>Zust.</th><th>Ausst.</th><th>PLZ</th><th>Adresse</th><th></th></tr></thead>
                <tbody>
                  {vergleiche.map((c, i) => (
                    <tr key={i}>
                      <td><input value={c.wohnflaeche} onChange={(e) => setV(i, "wohnflaeche", e.target.value)} /></td>
                      <td><input value={c.baujahr} onChange={(e) => setV(i, "baujahr", e.target.value)} /></td>
                      <td><input value={c.kaufpreis} onChange={(e) => setV(i, "kaufpreis", e.target.value)} /></td>
                      <td><input value={c.zustand} onChange={(e) => setV(i, "zustand", e.target.value)} /></td>
                      <td><input value={c.ausstattung} onChange={(e) => setV(i, "ausstattung", e.target.value)} /></td>
                      <td><input value={c.plz} onChange={(e) => setV(i, "plz", e.target.value)} /></td>
                      <td><input value={c.adresse} placeholder="Straße + Nr." onChange={(e) => setV(i, "adresse", e.target.value)} /></td>
                      <td><button className="del" title="entfernen" onClick={() => delV(i)}>×</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="row-btns">
              <button className="ghost sm" onClick={addV}>+ Zeile</button>
              <label className="csv-btn">CSV importieren<input type="file" accept=".csv" onChange={onCsv} hidden /></label>
            </div>
            <div className="hint">Keine Verkaufsdaten zur Hand? „Beispiel laden" oben zeigt einen vollständigen Fall.</div>
          </StepCard>

          <button className="primary big" onClick={onBewerten} disabled={loading}>
            {loading ? "Bewerte…" : "Bewertung erstellen"}
          </button>
          {error && <div className="error">{error}</div>}
        </section>

        <section className="col-result" ref={resultRef}>
          {!result ? (
            <div className="empty">
              <div className="empty-ico">🏠</div>
              <h3>Ihre Bewertung erscheint hier</h3>
              <p>Objektdaten links eingeben und „Bewertung erstellen". Zum Ausprobieren oben „Beispiel laden".</p>
            </div>
          ) : (
            <Ergebnis result={result} szen={szen} kapital={kapital} onReport={onReport} details={details} />
          )}
        </section>
      </div>

      <footer className="foot">
        Methodisch gestützte Markteinschätzung nach ImmoWertV-Logik. Kein Verkehrswertgutachten nach § 194 BauGB.
      </footer>
    </div>
  );
}

// ---------- Kombiniertes Tool: Reiter „Bewerten" / „Kaufen" ---------------
const TABS = [["bewerten", "Immobilie bewerten"], ["kaufen", "Immobilie kaufen"]];

function initialTab() {
  const h = (window.location.hash || "").replace("#", "").toLowerCase();
  if (h === "kaufen" || h === "bewerten") return h;
  const q = new URLSearchParams(window.location.search).get("tab");
  return q === "kaufen" ? "kaufen" : "bewerten";
}

export default function App() {
  const [tab, setTab] = useState(initialTab);

  // Reiter in der URL spiegeln (Deep-Link / Einbettung) + auf Zurück/Vor reagieren.
  useEffect(() => {
    const onHash = () => setTab(initialTab());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  function wechsel(t) {
    setTab(t);
    if (window.location.hash !== `#${t}`) window.history.replaceState(null, "", `#${t}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="tool">
      <div className="toolbar">
        <div className="toolbar-brand">Schellmann Immobilien</div>
        <div className="tabs" role="tablist">
          {TABS.map(([v, l]) => (
            <button key={v} role="tab" aria-selected={tab === v}
              className={`tab${tab === v ? " aktiv" : ""}`} onClick={() => wechsel(v)}>{l}</button>
          ))}
        </div>
      </div>
      {tab === "kaufen" ? <Kaufen embedded /> : <Bewerten />}
      <div className="tool-nl"><NewsletterForm variante="leiste" /></div>
    </div>
  );
}

// ---------- Ergebnis-Dashboard --------------------------------------------
// Feedback-Schleife: tatsächlich erzielten Verkaufspreis erfassen. Das Tool
// lernt daraus (Selbstkalibrierung) und wird mit jedem echten Verkauf besser.
function Feedback({ eid, wert }) {
  const [offen, setOffen] = useState(false);
  const [preis, setPreis] = useState("");
  const [datum, setDatum] = useState("");
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!eid) return null;

  async function speichern() {
    const p = num(preis);
    if (!p) { setStatus({ err: "Bitte einen gültigen Verkaufspreis eingeben." }); return; }
    setBusy(true); setStatus(null);
    try {
      const r = await saveOutcome(eid, { realisiert_preis: p, realisiert_am: datum || null });
      setStatus({ ok: true, abw: r.abweichung_prozent });
    } catch (e) {
      setStatus({ err: e.message });
    } finally { setBusy(false); }
  }

  if (status?.ok) {
    const a = status.abw;
    return (
      <div className="feedback done">
        Danke – Verkaufspreis gespeichert.
        {a != null && <> Schätzung lag <b>{a > 0 ? `${a} % über` : `${Math.abs(a)} % unter`}</b> dem erzielten Preis.</>}
        {" "}Die Kalibrierung wurde aktualisiert.
      </div>
    );
  }

  return (
    <div className="feedback">
      {!offen ? (
        <button className="linkbtn" onClick={() => setOffen(true)}>
          Objekt verkauft? Erzielten Preis erfassen – das Tool lernt daraus
        </button>
      ) : (
        <div className="feedback-form">
          <div className="muted small">Tatsächlich erzielter Verkaufspreis (Schätzung war {eur(wert)})</div>
          <div className="feedback-row">
            <input type="text" inputMode="numeric" placeholder="z. B. 395.000"
              value={preis} onChange={(e) => setPreis(e.target.value)} />
            <input type="text" placeholder="Datum (optional, JJJJ-MM-TT)"
              value={datum} onChange={(e) => setDatum(e.target.value)} />
            <button className="primary" disabled={busy} onClick={speichern}>
              {busy ? "…" : "Speichern"}
            </button>
          </div>
          {status?.err && <div className="feedback-err">{status.err}</div>}
        </div>
      )}
    </div>
  );
}

// Marktstand/Stichtag: zeigt, auf welchen Monat die Bewertung bezogen ist und
// (falls ein Trend gesetzt ist) um wie viel der Wert auf heute angepasst wurde.
function MarktStand({ m }) {
  if (!m || !m.stichtag) return null;
  const fmt = (ym) => {
    if (!ym || !ym.includes("-")) return ym;
    const [j, mo] = ym.split("-");
    return `${mo}/${j}`;
  };
  const f = m.faktor ?? 1;
  const angepasst = Math.abs(f - 1) > 0.0005;
  const pz = ((f - 1) * 100).toFixed(1).replace(".", ",");
  return (
    <div className="marktstand" title={`Datenstand ${fmt(m.basis_monat)} · Quelle: ${m.quelle || "manuell"}`}>
      Marktstand {fmt(m.stichtag)}
      {angepasst
        ? <> · auf heute angepasst <b>{f > 1 ? "+" : ""}{pz} %</b></>
        : <> · keine Zeitanpassung</>}
    </div>
  );
}

function Ergebnis({ result, szen, kapital, onReport, details }) {
  const g = result.gesamt;
  const k = result.kennzahlen || {};
  // Zustand sichtbar machen ("eingestuft") + bei schlechtem Zustand auf die
  // starken Wert-Hebel hinweisen, die sonst im Detailbereich untergehen.
  const zVal = result.objekt?.zustand;
  const zLabel = ZUSTAND_TXT[zVal];
  const schlecht = zVal != null && zVal <= 2;
  const hebelGesetzt = !!(details?.sanierungsstau || details?.baumaengel || details?.dach || details?.heizung || details?.fenster);
  return (
    <div className="panel">
      <div className="res-head">
        <div>
          <div className="muted small">Ermittelter Marktwert</div>
          <div className="value">{eur(g.gesamtwert)}</div>
          <div className="value-sub">Spanne {eur(g.p10)} – {eur(g.p90)} <Info t="spanne" /></div>
          {zLabel && <div className={`zustand-tag${schlecht ? " warn" : ""}`}>Zustand: {zLabel}</div>}
          <MarktStand m={result.marktanpassung} />
        </div>
        <div className={`kbadge ${g.konfidenz}`}>
          <div className="kbadge-t">Konfidenz</div>
          <div className="kbadge-v">{g.konfidenz}</div>
        </div>
      </div>
      <p className="konf-txt">{KONFIDENZ_TXT[g.konfidenz]}</p>
      {schlecht && !hebelGesetzt && (
        <p className="reno-hinweis">
          Als <b>{zLabel}</b> eingestuft. Der Zustandsregler allein senkt den Wert nur moderat.
          Für die volle Wertwirkung zusätzlich unter <b>Detailangaben</b> „Sanierungsstau" und „Baumängel"
          erfassen sowie die modernisierten bzw. nicht modernisierten Bauteile angeben – das kann den Wert
          um weitere 15–25 % senken.
        </p>
      )}
      <ConfidenceBar g={g} />

      <div className="kpis">
        <Kpi label={<>Preis / m² <Info t="preisqm" /></>} value={eur(k.preis_pro_qm)} />
        {k.vergleich_median_qm != null &&
          <Kpi label="ggü. Markt-Median" value={pct(k.abweichung_markt_prozent)}
            tone={k.abweichung_markt_prozent > 0 ? "up" : k.abweichung_markt_prozent < 0 ? "down" : ""} />}
        {kapital && k.bruttomietrendite != null &&
          <Kpi label={<>Bruttomietrendite <Info t="bruttomietrendite" /></>} value={`${k.bruttomietrendite} %`} />}
        {kapital && k.kaufpreisfaktor != null &&
          <Kpi label={<>Kaufpreisfaktor <Info t="kaufpreisfaktor" /></>} value={`${k.kaufpreisfaktor}×`} />}
        {kapital && k.nettomietrendite != null &&
          <Kpi label={<>Nettomietrendite <Info t="nettomietrendite" /></>} value={`${k.nettomietrendite} %`} />}
        {k.restnutzungsdauer != null &&
          <Kpi label={<>Restnutzungsdauer <Info t="restnutzungsdauer" /></>} value={`${k.restnutzungsdauer} J.`} />}
        {k.modernisierungsgrad != null &&
          <Kpi label={<>Modernisierungsgrad <Info t="modernisierung" /></>} value={`${k.modernisierungsgrad} %`} />}
      </div>

      <Section titel="Wie kommt der Wert zustande?" hint="Drei Verfahren, gewichtet nach Objekt und Datenqualität.">
        <table className="mtab">
          <thead><tr><th>Verfahren</th><th>Wert</th><th>Bandbreite</th><th>Gewicht</th></tr></thead>
          <tbody>
            {Object.entries(result.verfahren).map(([key, v]) => (
              <tr key={key} className={v.anwendbar ? "" : "off"}>
                <td>{VERFAHREN_LABEL[key]} <Info t={key} txt={key === "avm" ? avmInfo(v) : undefined} /></td>
                {v.anwendbar ? (<>
                  <td>{eur(v.wert)}</td>
                  <td className="muted">{eur(v.p10)}–{eur(v.p90)}</td>
                  <td><b>{Math.round((g.gewichte[key] || 0) * 100)} %</b></td>
                </>) : <td colSpan={3} className="muted">nicht anwendbar</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <VergleicheTable result={result} />

      {result.detailbewertung?.objektanpassung?.positionen?.length > 0 && (
        <Section titel="Objektspezifische Zu-/Abschläge" hint="Aus Ihren Detailangaben (§ 8 ImmoWertV).">
          <table className="mtab">
            <tbody>
              {result.detailbewertung.objektanpassung.positionen.map((p, i) => (
                <tr key={i}>
                  <td>{p.label}</td>
                  <td className={p.betrag_eur >= 0 ? "up" : "down"}>{p.betrag_eur >= 0 ? "+" : ""}{eur(p.betrag_eur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <ShapBars result={result} />

      <Section titel="Einflussfaktoren" hint="Was den Wert nach oben oder unten treibt.">
        <p className="klartext">{result.erklaerung.klartext}</p>
        <ul className="treiber">
          {result.erklaerung.haupttreiber.slice(0, 8).map((t, i) => (
            <li key={i}><b>{t.faktor}</b> <span className={`tag ${t.richtung}`}>{t.richtung}</span>
              {t.kommentar && <span className="muted"> — {t.kommentar}</span>}</li>
          ))}
        </ul>
      </Section>

      {szen && <Section titel="Was-wäre-wenn (Szenarien)" hint="Wie Renovierung, Zins oder Markt den Wert verändern.">
        <table className="mtab">
          <thead><tr><th>Szenario</th><th>Wert</th><th>Veränderung</th></tr></thead>
          <tbody>
            {szen.szenarien.map((s, i) => (
              <tr key={i}>
                <td>{s.name}<div className="muted small">{s.beschreibung}</div></td>
                <td>{eur(s.gesamtwert)}</td>
                <td className={s.delta_eur > 0 ? "up" : s.delta_eur < 0 ? "down" : ""}>{pct(s.delta_prozent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>}

      <div className="report-actions">
        <button className="primary" onClick={() => onReport("html")}>Report ansehen</button>
        <button className="ghost" onClick={() => onReport("pdf")}>PDF herunterladen</button>
      </div>
      <Feedback eid={result.estimate_id} wert={g.gesamtwert} />
      {result.hinweise?.length > 0 && (
        <details className="hinweise"><summary>Hinweise zur Datenlage ({result.hinweise.length})</summary>
          <ul>{result.hinweise.map((h, i) => <li key={i}>{h}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

// ---------- kleine Bausteine ----------------------------------------------
// Beschreibt die AVM-Datenbasis ehrlich: echte Verkäufe vs. Demo.
function avmInfo(v) {
  const d = v?.details || {};
  if (d.synthetic) return GLOSSAR.avm + " (Demo mit synthetischen Daten).";
  if (d.quelle) return GLOSSAR.avm + ` Basis: ${d.quelle}.`;
  return GLOSSAR.avm;
}

function Info({ t, txt }) {
  const text = txt ?? GLOSSAR[t];
  if (!text) return null;
  // Eigener Tooltip statt nativem title: zeigt zuverlässig bei Hover UND Tastatur-Fokus.
  return (
    <span className="info" tabIndex={0} role="note" aria-label={text}>
      i<span className="info-tip">{text}</span>
    </span>
  );
}
function StepCard({ n, titel, hint, children, offen = true }) {
  return (
    <details className="stepcard" open={offen}>
      <summary><span className="stepnum">{n}</span><span className="steptitel">{titel}</span><span className="stephint">{hint}</span></summary>
      <div className="stepbody">{children}</div>
    </details>
  );
}
function Section({ titel, hint, children }) {
  return (<div className="rsec"><h3>{titel}</h3>{hint && <div className="rsec-hint">{hint}</div>}{children}</div>);
}
function Kpi({ label, value, tone = "" }) {
  return (<div className="kpi"><div className="kpi-l">{label}</div><div className={`kpi-v ${tone}`}>{value}</div></div>);
}
function Field({ label, children }) { return <label className="fld"><span>{label}</span>{children}</label>; }
function Inp({ label, v, on, req, ph }) {
  return <Field label={<>{label}{req && <span className="req">*</span>}</>}><input value={v ?? ""} placeholder={ph || ""} onChange={(e) => on(e.target.value)} /></Field>;
}
function Range({ label, v, on, max, txt }) {
  return (
    <Field label={<>{label}: <b>{v}</b> <span className="rangetxt">{txt?.[v]}</span></>}>
      <input type="range" min="1" max={max} value={v} onChange={(e) => on(Number(e.target.value))} />
    </Field>
  );
}

// Beschreibende Auswahlkarten statt Schieberegler - genauer und selbsterklärend.
function OptionCards({ label, hint, v, on, opts, txt, desc }) {
  return (
    <div className="optcards-wrap">
      <div className="optcards-label">{label}</div>
      {hint && <div className="optcards-hint">{hint}</div>}
      <div className="optcards">
        {opts.map((o) => (
          <button type="button" key={o} className={`optcard${v === o ? " sel" : ""}`}
            onClick={() => on(o)} aria-pressed={v === o}>
            <span className="optcard-t">{txt[o]}</span>
            {desc?.[o] && <span className="optcard-d">{desc[o]}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
function VergleicheTable({ result }) {
  const v = result.verfahren?.vergleichswert;
  const rows = v?.details?.vergleiche;
  if (!v?.anwendbar || !rows?.length) return null;
  const auto = result.auto_vergleiche;
  const hint = auto ? `${auto} reale Verkäufe automatisch nach Lage, Größe und Zustand ausgewählt.`
    : "Ihre eingegebenen Vergleichsobjekte.";
  return (
    <Section titel="Herangezogene Vergleichsverkäufe" hint={hint}>
      <div className="tbl-scroll">
        <table className="mtab">
          <thead><tr><th>Fläche</th><th>Baujahr</th><th>Zust.</th><th>Kaufpreis</th><th>€/m²*</th><th>Entfernung</th></tr></thead>
          <tbody>
            {rows.map((c, i) => (
              <tr key={i}>
                <td>{Math.round(c.wohnflaeche)} m²</td>
                <td>{c.baujahr}</td>
                <td>{c.zustand}</td>
                <td>{eur(c.kaufpreis)}</td>
                <td>{eur(c.angepasst_eur_qm)}</td>
                <td className="muted">{c.distanz_km != null ? `${c.distanz_km} km` : (c.plz || "–")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rsec-hint">* €/m² auf Ihr Objekt angepasst (Zustand, Ausstattung, Baujahr, Größe). Median ergibt den Vergleichswert.</div>
    </Section>
  );
}

function ConfidenceBar({ g }) {
  const span = g.p90 - g.p10 || 1;
  const pos = Math.min(100, Math.max(0, ((g.gesamtwert - g.p10) / span) * 100));
  return (
    <div className="cbar-wrap">
      <div className="cbar"><div className="cmark" style={{ left: `${pos}%` }} /></div>
      <div className="cbar-labels"><span>{eur(g.p10)}</span><span>{eur(g.p90)}</span></div>
    </div>
  );
}
function ShapBars({ result }) {
  const shap = result.verfahren?.avm?.details?.shap_beitraege;
  if (!shap?.length) return null;
  const top = shap.slice(0, 6);
  const max = Math.max(...top.map((b) => Math.abs(b.beitrag_eur)), 1);
  return (
    <Section titel={<>KI-Merkmalsbeiträge <Info t="shap" /></>} hint="Wie einzelne Merkmale den KI-Wert bewegen.">
      {top.map((b, i) => (
        <div className="srow" key={i}>
          <span className="slbl">{b.label}</span>
          <span className="strack"><span className={`sbar ${b.beitrag_eur >= 0 ? "pos" : "neg"}`} style={{ width: `${(Math.abs(b.beitrag_eur) / max) * 100}%` }} /></span>
          <span className="sval">{b.beitrag_eur >= 0 ? "+" : ""}{eur(b.beitrag_eur)}</span>
        </div>
      ))}
    </Section>
  );
}

// ---------- Detail-Eingabe -------------------------------------------------
// Je Bauteil: wie viel wurde gemacht ...
const UMFANG_OPTS = [["", "nicht / original"], ["teilweise", "teilweise"], ["komplett", "komplett"]];
// ... und wann (Jahr, oder ein Zeitraum wenn das Jahr nicht genau bekannt ist).
const RANGE_OPTS = [["", "Zeitraum wählen …"], ["lt5", "in den letzten 5 Jahren"],
  ["5_15", "vor 5–15 Jahren"], ["15_30", "vor 15–30 Jahren"], ["gt30", "vor über 30 Jahren"]];
const BAUTEILE = [["dach", "Dach / Dachdämmung"], ["daemmung", "Außenwand-Dämmung"],
  ["heizung", "Heizungsanlage"], ["fenster", "Fenster / Außentüren"],
  ["leitungen", "Leitungen (Strom/Wasser)"], ["baeder", "Bäder"],
  ["innenausbau", "Innenausbau / Böden"], ["grundriss", "Grundriss / Wohnwert"]];
const opts = (...vals) => [["", "–"], ...vals.map((v) => (Array.isArray(v) ? v : [v, v]))];
function DSel({ label, k, d, setD, options }) {
  return (<Field label={label}><select value={d[k] ?? ""} onChange={(e) => setD(k, e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Field>);
}
function DNum({ label, k, d, setD }) { return <Field label={label}><input value={d[k] ?? ""} onChange={(e) => setD(k, e.target.value)} /></Field>; }
// Ein Bauteil: Umfang (nicht/teilweise/komplett) + Wann (Jahr oder Zeitraum).
function Bauteil({ comp, label, bauteile, setBauteil }) {
  const info = (bauteile && bauteile[comp]) || {};
  const umfang = info.umfang || "";
  const hatJahr = info.jahr != null && String(info.jahr) !== "";
  return (
    <div className="bauteil">
      <div className="bauteil-top">
        <span className="bauteil-label">{label}</span>
        <div className="dseg-btns">
          {UMFANG_OPTS.map(([val, lab]) => (
            <button type="button" key={val || "_"} aria-pressed={umfang === val}
              className={`dseg-b${umfang === val ? " sel" : ""}`}
              onClick={() => setBauteil(comp, { umfang: val })}>{lab}</button>
          ))}
        </div>
      </div>
      {umfang && (
        <div className="bauteil-wann">
          <span className="bauteil-wann-lbl">Wann?</span>
          <input className="bauteil-jahr" inputMode="numeric" maxLength={4} placeholder="Jahr z. B. 2016"
            value={hatJahr ? info.jahr : ""} onChange={(e) => setBauteil(comp, { jahr: e.target.value, range: "" })} />
          <span className="bauteil-oder">oder</span>
          <select className="bauteil-range" value={hatJahr ? "" : (info.range ?? "")} disabled={hatJahr}
            onChange={(e) => setBauteil(comp, { range: e.target.value, jahr: "" })}>
            {RANGE_OPTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}
function DChk({ label, k, d, setD }) {
  return (<label className="chk"><input type="checkbox" checked={!!d[k]} onChange={(e) => setD(k, e.target.checked)} /><span>{label}</span></label>);
}
function DetailSections({ d, setD, setBauteil, typ }) {
  return (
    <div className="details-block">
      <details className="acc">
        <summary>Modernisierung einzelner Bauteile (optional, genauer als der Modernisierungsstand)</summary>
        <div className="hint" style={{ margin: "0 12px 10px" }}>Nur nötig, wenn Sie es genauer wollen: Pro Bauteil angeben, <b>wie viel</b> gemacht wurde (teilweise / komplett) und <b>wann</b> (Jahr, oder ein Zeitraum wenn das Jahr nicht genau bekannt ist). Je neuer die Erneuerung, desto höher die Restnutzungsdauer. Diese Angaben haben Vorrang vor dem Modernisierungsstand oben.</div>
        <div className="bauteil-list">
          {BAUTEILE.map(([comp, label]) => (
            <Bauteil key={comp} comp={comp} label={label} bauteile={d.bauteile} setBauteil={setBauteil} />
          ))}
        </div>
      </details>
      <details className="acc">
        <summary>Ausstattung im Detail</summary>
        <div className="form">
          <DSel label="Heizungsart" k="heizungsart" d={d} setD={setD} options={opts(["gas", "Gas"], ["oel", "Öl"], ["waermepumpe", "Wärmepumpe"], ["fernwaerme", "Fernwärme"], ["pellet", "Pellet"], ["nachtspeicher", "Nachtspeicher"])} />
          <DNum label="Baujahr der Heizung" k="heizung_baujahr" d={d} setD={setD} />
          <DSel label="Verglasung" k="fensterverglasung" d={d} setD={setD} options={opts(["einfach", "einfach"], ["zweifach", "2-fach"], ["dreifach", "3-fach"])} />
          <DSel label="Energieklasse" k="energieklasse" d={d} setD={setD} options={opts("A+", "A", "B", "C", "D", "E", "F", "G", "H")} />
          <DSel label="Küche" k="kueche" d={d} setD={setD} options={opts(["keine", "keine"], ["einfach", "einfach"], ["standard", "Standard-EBK"], ["hochwertig", "hochwertig"])} />
          <DSel label="Bodenbeläge" k="boden" d={d} setD={setD} options={opts(["laminat", "Laminat"], ["fliesen", "Fliesen"], ["parkett", "Parkett"], ["hochwertig", "hochwertig"])} />
          <DNum label="Anzahl Bäder" k="baeder_anzahl" d={d} setD={setD} />
        </div>
        <div className="chk-row"><DChk label="Gäste-WC" k="gaeste_wc" d={d} setD={setD} /></div>
      </details>
      <details className="acc">
        <summary>Lage &amp; Umfeld</summary>
        <div className="form">
          <DSel label="Mikrolage" k="mikrolage" d={d} setD={setD} options={opts(["einfach", "einfach"], ["mittel", "mittel"], ["gut", "gut"], ["sehr_gut", "sehr gut"])} />
          <DSel label="Lärmbelastung" k="laermbelastung" d={d} setD={setD} options={opts(["keine", "keine"], ["gering", "gering"], ["mittel", "mittel"], ["hoch", "hoch"])} />
          <DSel label="Ausrichtung (Balkon/Terrasse)" k="ausrichtung" d={d} setD={setD} options={opts(["nord", "Nord"], ["ost", "Ost"], ["sued", "Süd"], ["west", "West"], ["suedwest", "Südwest"])} />
        </div>
      </details>
      <details className="acc">
        <summary>Substanz &amp; Extras</summary>
        <div className="form">
          <DSel label="Keller" k="keller" d={d} setD={setD} options={opts(["kein", "kein"], ["teil", "Teilkeller"], ["voll", "Vollkeller"])} />
          <DSel label="Baumängel" k="baumaengel" d={d} setD={setD} options={opts(["keine", "keine"], ["gering", "gering"], ["mittel", "mittel"], ["erheblich", "erheblich"])} />
          <DNum label="Garagen" k="garagen" d={d} setD={setD} />
          <DNum label="Carports" k="carports" d={d} setD={setD} />
          <DNum label="Stellplätze" k="stellplaetze" d={d} setD={setD} />
        </div>
        <div className="chk-row">
          <DChk label="Sanierungsstau" k="sanierungsstau" d={d} setD={setD} />
          {typ === "wohnung" && <DChk label="Aufzug" k="aufzug" d={d} setD={setD} />}
          <DChk label="Barrierefrei" k="barrierefrei" d={d} setD={setD} />
          <DChk label="Denkmalschutz" k="denkmalschutz" d={d} setD={setD} />
          <DChk label="Balkon" k="balkon" d={d} setD={setD} />
          <DChk label="Terrasse" k="terrasse" d={d} setD={setD} />
          {typ === "wohnung" && <DChk label="Garten/Sondernutzung" k="garten" d={d} setD={setD} />}
        </div>
      </details>
      <details className="acc">
        <summary>Recht &amp; WEG</summary>
        <div className="form">
          <DNum label="Erbbau-Restlaufzeit (Jahre)" k="erbbau_restlaufzeit" d={d} setD={setD} />
          <DNum label="Instandhaltungsrücklage (€)" k="instandhaltungsruecklage" d={d} setD={setD} />
          <DNum label="Hausgeld (€/Monat)" k="hausgeld_monat" d={d} setD={setD} />
        </div>
        <div className="chk-row">
          <DChk label="Erbbaurecht" k="erbbaurecht" d={d} setD={setD} />
          <DChk label="Aktuell vermietet" k="vermietet" d={d} setD={setD} />
        </div>
      </details>
    </div>
  );
}
