import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { adminStatus, uploadOnoffice, parseListing, listAngebote, addAngebot, deleteAngebot,
  uploadInventar, clearInventar, newsletterStatus, newsletterVorschlag,
  newsletterTest, newsletterVersand } from "./api.js";
import "./styles.css";

const pct = (x) => (x == null ? "–" : `${(x * 100).toFixed(1).replace(".", ",")} %`);
const zahl = (x) => (x == null ? "–" : Number(x).toLocaleString("de-DE"));

function fmtDatum(iso) {
  if (!iso) return "–";
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit" });
}

function Stat({ label, value, hint }) {
  return (
    <div className="adm-stat">
      <div className="adm-stat-val">{value}</div>
      <div className="adm-stat-lbl">{label}</div>
      {hint && <div className="adm-stat-hint">{hint}</div>}
    </div>
  );
}

const TYP_OPTS = [["haus", "Haus"], ["wohnung", "Wohnung"]];
const ZUSTAND_OPTS = [[1, "1 – unsaniert"], [2, "2 – renovierungsbedürftig"],
  [3, "3 – gepflegt / normal"], [4, "4 – modernisiert / saniert"], [5, "5 – neuwertig / Erstbezug"]];

const LEER_FORM = {
  typ: "haus", wohnflaeche: "", baujahr: "", zimmer: "", grundstuecksflaeche: "",
  plz: "", ort: "", kaufpreis: "", zustand: 3, abschlag: "8", notiz: "",
};

// Markt-Vergleiche: Anzeigentext einfügen -> auslesen -> prüfen -> speichern.
function MarktVergleiche({ token, onChange }) {
  const [text, setText] = useState("");
  const [form, setForm] = useState(LEER_FORM);
  const [gefunden, setGefunden] = useState(null);
  const [liste, setListe] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [fehler, setFehler] = useState(null);

  async function ladeListe() {
    try {
      const r = await listAngebote(token);
      setListe(r.angebote || []);
    } catch (e) { /* Liste ist nachrangig */ }
  }
  useEffect(() => { ladeListe(); /* eslint-disable-next-line */ }, []);

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function auslesen() {
    if (!text.trim()) { setFehler("Bitte zuerst den Anzeigentext einfügen."); return; }
    setBusy(true); setFehler(null); setMsg(null);
    try {
      const r = await parseListing(text, token);
      const f = r.felder || {};
      setForm((prev) => ({
        ...prev,
        typ: f.typ || prev.typ,
        wohnflaeche: f.wohnflaeche ?? prev.wohnflaeche,
        baujahr: f.baujahr ?? prev.baujahr,
        zimmer: f.zimmer ?? prev.zimmer,
        grundstuecksflaeche: f.grundstuecksflaeche ?? prev.grundstuecksflaeche,
        plz: f.plz ?? prev.plz,
        ort: f.ort ?? prev.ort,
        kaufpreis: f.kaufpreis ?? prev.kaufpreis,
        zustand: f.zustand ?? prev.zustand,
      }));
      setGefunden(r.gefunden || []);
      if (!r.gefunden?.length) setFehler("Nichts Eindeutiges erkannt – Felder bitte manuell ausfüllen.");
    } catch (e) {
      setFehler(e.message);
    } finally { setBusy(false); }
  }

  const angebot = parseFloat(String(form.kaufpreis).replace(/\./g, "").replace(",", ".")) || 0;
  const absProzent = Math.max(0, Math.min(50, parseFloat(String(form.abschlag).replace(",", ".")) || 0));
  const vergleichspreis = angebot ? Math.round(angebot * (1 - absProzent / 100)) : 0;

  async function speichern() {
    const wf = parseFloat(String(form.wohnflaeche).replace(/\./g, "").replace(",", "."));
    const bj = parseInt(String(form.baujahr), 10);
    if (!wf || !bj || !angebot) { setFehler("Wohnfläche, Baujahr und Angebotspreis sind Pflicht."); return; }
    setBusy(true); setFehler(null); setMsg(null);
    try {
      const num = (v) => { const n = parseFloat(String(v).replace(/\./g, "").replace(",", ".")); return isNaN(n) ? null : n; };
      const payload = {
        typ: form.typ, wohnflaeche: wf, baujahr: bj, kaufpreis: angebot,
        abschlag: absProzent / 100,
        zimmer: num(form.zimmer), grundstuecksflaeche: num(form.grundstuecksflaeche),
        zustand: parseInt(form.zustand, 10) || 3,
        plz: form.plz || null, ort: form.ort || null, notiz: form.notiz || null,
      };
      const r = await addAngebot(payload, token);
      setMsg(`Gespeichert: Vergleichspreis ${r.eintrag.kaufpreis.toLocaleString("de-DE")} €` +
        (r.geokodiert ? " · Lage erkannt" : " · ohne Koordinaten (PLZ-Nähe)"));
      setForm(LEER_FORM); setText(""); setGefunden(null);
      await ladeListe();
      onChange?.();
    } catch (e) {
      if (e.status === 401) setFehler("Admin-Token nötig.");
      else setFehler(e.message);
    } finally { setBusy(false); }
  }

  async function loeschen(id) {
    try { await deleteAngebot(id, token); await ladeListe(); onChange?.(); }
    catch (e) { setFehler(e.message); }
  }

  const treffer = (k) => gefunden?.includes(k) ? " adm-feld-ok" : "";

  return (
    <section className="adm-card">
      <h2>Markt-Vergleiche · aktuelle Angebote</h2>
      <p className="adm-note">Anzeige (ImmoScout, Kleinanzeigen, Exposé) kopieren und einfügen –
        das Tool liest die Eckdaten aus. Angebotspreise werden mit Abschlag und geringerem Gewicht
        als echte Verkäufe in Bewertungen einbezogen.</p>

      <textarea className="adm-paste" rows={5} value={text}
        placeholder="Anzeigentext hier einfügen … z. B. „Einfamilienhaus, Wohnfläche ca. 142 m², Baujahr 1998, 5 Zimmer, Kaufpreis 549.000 €, 88212 Ravensburg“"
        onChange={(e) => setText(e.target.value)} />
      <div className="adm-paste-row">
        <button className="btn ghost" disabled={busy} onClick={auslesen}>
          {busy ? "…" : "Text auslesen"}
        </button>
        {gefunden && <span className="adm-note">{gefunden.length} Feld(er) erkannt – bitte prüfen.</span>}
      </div>

      <div className="adm-grid">
        <label className={`adm-feld${treffer("typ")}`}><span>Typ</span>
          <select value={form.typ} onChange={(e) => set("typ", e.target.value)}>
            {TYP_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select></label>
        <label className={`adm-feld${treffer("wohnflaeche")}`}><span>Wohnfläche (m²)</span>
          <input inputMode="decimal" value={form.wohnflaeche} onChange={(e) => set("wohnflaeche", e.target.value)} /></label>
        <label className={`adm-feld${treffer("baujahr")}`}><span>Baujahr</span>
          <input inputMode="numeric" value={form.baujahr} onChange={(e) => set("baujahr", e.target.value)} /></label>
        <label className={`adm-feld${treffer("zimmer")}`}><span>Zimmer</span>
          <input inputMode="decimal" value={form.zimmer} onChange={(e) => set("zimmer", e.target.value)} /></label>
        {form.typ !== "wohnung" && (
          <label className={`adm-feld${treffer("grundstuecksflaeche")}`}><span>Grundstück (m²)</span>
            <input inputMode="decimal" value={form.grundstuecksflaeche} onChange={(e) => set("grundstuecksflaeche", e.target.value)} /></label>
        )}
        <label className={`adm-feld${treffer("plz")}`}><span>PLZ</span>
          <input inputMode="numeric" value={form.plz} onChange={(e) => set("plz", e.target.value)} /></label>
        <label className={`adm-feld${treffer("ort")}`}><span>Ort</span>
          <input value={form.ort} onChange={(e) => set("ort", e.target.value)} /></label>
        <label className={`adm-feld${treffer("zustand")}`}><span>Zustand</span>
          <select value={form.zustand} onChange={(e) => set("zustand", e.target.value)}>
            {ZUSTAND_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select></label>
        <label className={`adm-feld${treffer("kaufpreis")}`}><span>Angebotspreis (€)</span>
          <input inputMode="decimal" value={form.kaufpreis} onChange={(e) => set("kaufpreis", e.target.value)} /></label>
        <label className="adm-feld"><span>Abschlag (%)</span>
          <input inputMode="decimal" value={form.abschlag} onChange={(e) => set("abschlag", e.target.value)} /></label>
      </div>

      <div className="adm-vergleichspreis">
        <span>Vergleichspreis (nach Abschlag):</span>
        <b>{vergleichspreis ? vergleichspreis.toLocaleString("de-DE") + " €" : "–"}</b>
      </div>

      <div className="adm-paste-row">
        <button className="btn" disabled={busy} onClick={speichern}>Als Vergleich speichern</button>
        {msg && <span className="adm-ok-inline">✓ {msg}</span>}
      </div>
      {fehler && <div className="adm-fehler">{fehler}</div>}

      {liste.length > 0 && (
        <details className="adm-acc" open>
          <summary>Gespeicherte Markt-Vergleiche ({liste.length})</summary>
          <ul className="adm-angebote">
            {liste.map((a) => (
              <li key={a.id}>
                <span className="adm-ang-haupt">
                  {a.typ === "wohnung" ? "Wohnung" : "Haus"} · {zahl(a.wohnflaeche)} m² · Bj. {a.baujahr}
                  {a.plz ? ` · ${a.plz}${a.ort ? " " + a.ort : ""}` : ""}
                </span>
                <span className="adm-ang-preis">
                  {zahl(a.kaufpreis)} € <em>(Angebot {zahl(a.angebotspreis)} € − {Math.round((a.abschlag || 0) * 100)} %)</em>
                </span>
                <button className="adm-del" title="Löschen" onClick={() => loeschen(a.id)}>✕</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

// Angebotsbestand für die öffentliche Käufer-Suche: onOffice-Export hochladen.
function Angebotsbestand({ token, bestand, onChange }) {
  const [datei, setDatei] = useState(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [ergebnis, setErgebnis] = useState(null);
  const [fehler, setFehler] = useState(null);
  const ref = useRef(null);

  function waehle(f) {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".csv")) { setFehler("Bitte eine CSV-Datei wählen."); return; }
    setFehler(null); setErgebnis(null); setDatei(f);
  }

  async function hochladen() {
    if (!datei) { setFehler("Bitte zuerst eine CSV-Datei wählen."); return; }
    setBusy(true); setFehler(null); setErgebnis(null);
    try {
      const r = await uploadInventar(datei, token);
      setErgebnis(r);
      setDatei(null);
      if (ref.current) ref.current.value = "";
      onChange?.();
    } catch (e) {
      if (e.status === 401) setFehler("Admin-Token nötig.");
      else setFehler(e.message);
    } finally { setBusy(false); }
  }

  async function leeren() {
    if (!window.confirm("Den gesamten Angebotsbestand der Käufer-Suche leeren?")) return;
    try { await clearInventar(token); onChange?.(); } catch (e) { setFehler(e.message); }
  }

  return (
    <section className="adm-card">
      <h2>Angebotsbestand · Käufer-Suche</h2>
      <p className="adm-note">onOffice-Export mit Spalte „Kaufpreis" (Angebotspreise) hochladen –
        speist die öffentliche Käufer-Suche (<a className="adm-link" href="/kaufen.html" target="_blank" rel="noreferrer">/kaufen.html</a>).
        Übernommen werden verfügbare Objekte; bereits verkaufte (mit erzieltem Preis) werden
        übersprungen. Der Upload ersetzt den Bestand. Es werden nur Eckdaten, PLZ/Ort und Lage
        veröffentlicht – keine genaue Adresse.</p>

      <div className={`adm-drop${drag ? " drag" : ""}${datei ? " hat" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); waehle(e.dataTransfer.files?.[0]); }}
        onClick={() => ref.current?.click()}>
        <input ref={ref} type="file" accept=".csv,text/csv" hidden onChange={(e) => waehle(e.target.files?.[0])} />
        {datei
          ? <div className="adm-datei">📄 {datei.name} <span>({Math.round(datei.size / 1024)} KB)</span></div>
          : <div className="adm-drop-hint">CSV hierher ziehen oder <b>klicken</b> zum Auswählen</div>}
      </div>

      <div className="adm-optrow">
        <span className="adm-note" style={{ margin: 0 }}>Aktuell im Angebot: <b>{zahl(bestand)}</b> Objekte
          {bestand > 0 && <> · <button className="adm-linkbtn" onClick={leeren}>Bestand leeren</button></>}</span>
        <button className="btn adm-upload" disabled={busy || !datei} onClick={hochladen}>
          {busy ? "Importiere …" : "Bestand importieren"}
        </button>
      </div>

      {fehler && <div className="adm-fehler">{fehler}</div>}
      {ergebnis && (
        <div className="adm-ok">
          <div className="adm-ok-titel">✓ Angebotsbestand aktualisiert</div>
          <div className="adm-stats">
            <Stat label="Objekte im Angebot" value={zahl(ergebnis.bestand)} />
            <Stat label="Zeilen im Export" value={zahl(ergebnis.zeilen)} />
            <Stat label="Bereits verkauft (übersprungen)" value={zahl(ergebnis.verkauft_uebersprungen)} />
            <Stat label="Ohne Angebotspreis" value={zahl(ergebnis.ohne_preis)} />
          </div>
        </div>
      )}
    </section>
  );
}

function Newsletter({ token }) {
  const [daten, setDaten] = useState(null);
  const [issue, setIssue] = useState(null);
  const [busy, setBusy] = useState(false);
  const [meldung, setMeldung] = useState(null);
  const [fehler, setFehler] = useState(null);

  async function laden() {
    try { setDaten(await newsletterStatus(token)); }
    catch (e) { if (e.status !== 401) setFehler(e.message); }
  }
  async function ladeVorschlag() {
    try { setIssue(await newsletterVorschlag(token)); setMeldung(null); setFehler(null); }
    catch (e) { setFehler(e.message); }
  }
  useEffect(() => { laden(); if (!issue) ladeVorschlag(); /* eslint-disable-next-line */ }, [token]);

  const setFeld = (k, v) => setIssue((p) => ({ ...p, [k]: v }));
  const setAbschnitt = (i, k, v) => setIssue((p) => {
    const a = [...(p.abschnitte || [])]; a[i] = { ...a[i], [k]: v }; return { ...p, abschnitte: a };
  });
  const addAbschnitt = () => setIssue((p) => ({ ...p, abschnitte: [...(p.abschnitte || []), { ueberschrift: "", kernaussage: "", text: "" }] }));
  const removeAbschnitt = (i) => setIssue((p) => ({ ...p, abschnitte: p.abschnitte.filter((_, j) => j !== i) }));

  async function testen() {
    setBusy(true); setFehler(null); setMeldung(null);
    try { const r = await newsletterTest(issue, token); setMeldung(`Testmail an ${r.an} versendet.`); }
    catch (e) { setFehler(e.message); } finally { setBusy(false); }
  }
  async function versenden() {
    const n = daten?.stats?.aktiv || 0;
    if (!window.confirm(`Newsletter jetzt an ${n} bestätigte Abonnenten senden?`)) return;
    setBusy(true); setFehler(null); setMeldung(null);
    try {
      const r = await newsletterVersand({ ...issue, bestaetigt: true }, token);
      setMeldung(`Versendet: ${r.gesendet} von ${r.empfaenger}${r.fehler ? ` (${r.fehler} fehlgeschlagen)` : ""}.`);
    } catch (e) { setFehler(e.message); } finally { setBusy(false); }
  }

  const s = daten?.stats || {};
  const smtp = daten?.smtp_aktiv;

  return (
    <section className="adm-card">
      <h2>Newsletter · Immobilien-Marktbrief</h2>
      <p className="adm-note">Anmeldung läuft über Double-Opt-In (Bestätigungsmail, gesetzlich Pflicht).
        Öffentliche Anmeldeseite: <a className="adm-link" href="/newsletter.html" target="_blank" rel="noreferrer">/newsletter.html</a>.
        Jede Ausgabe enthält automatisch Abmeldelink und Impressum.</p>

      <div className="adm-stats">
        <Stat label="Bestätigt (aktiv)" value={zahl(s.aktiv)} />
        <Stat label="Unbestätigt" value={zahl(s.pending)} hint="Bestätigung ausstehend" />
        <Stat label="Abgemeldet" value={zahl(s.abgemeldet)} />
        <Stat label="E-Mail-Versand" value={smtp ? "bereit" : "aus"}
          hint={smtp ? "SMTP konfiguriert" : "SMTP in .env setzen"} />
      </div>

      {!smtp && <div className="adm-note" style={{ color: "#a33" }}>
        Versand ist erst möglich, wenn SMTP in der .env gesetzt ist (SMTP_HOST, SMTP_USER,
        SMTP_PASSWORD). Anmeldungen werden auch ohne SMTP gespeichert, die Bestätigungsmail
        geht dann aber nicht raus.</div>}

      {issue && (
        <div className="adm-nl-editor">
          <label className="adm-feld"><span>Betreff</span>
            <input value={issue.betreff || ""} onChange={(e) => setFeld("betreff", e.target.value)} /></label>
          <label className="adm-feld"><span>Titel (im Mailkopf)</span>
            <input value={issue.titel || ""} onChange={(e) => setFeld("titel", e.target.value)} /></label>
          <label className="adm-feld"><span>Vorspann</span>
            <textarea rows={2} value={issue.vorspann || ""} onChange={(e) => setFeld("vorspann", e.target.value)} /></label>

          {(issue.abschnitte || []).map((a, i) => (
            <div className="adm-nl-abschnitt" key={i}>
              <input className="adm-nl-ueberschrift" placeholder="Überschrift" value={a.ueberschrift || ""}
                onChange={(e) => setAbschnitt(i, "ueberschrift", e.target.value)} />
              <input className="adm-nl-kernaussage" placeholder="Kernaussage (ein Satz, steht oben im Überblick)"
                value={a.kernaussage || ""} onChange={(e) => setAbschnitt(i, "kernaussage", e.target.value)} />
              <textarea rows={3} placeholder="Text (kurz, ein bis zwei Sätze)" value={a.text || ""}
                onChange={(e) => setAbschnitt(i, "text", e.target.value)} />
              <button className="adm-linkbtn" onClick={() => removeAbschnitt(i)}>Abschnitt entfernen</button>
            </div>
          ))}
          <button className="adm-linkbtn" onClick={addAbschnitt}>+ Abschnitt hinzufügen</button>

          <div className="adm-feld-row">
            <label className="adm-feld"><span>Button-Text (optional)</span>
              <input value={issue.cta_text || ""} onChange={(e) => setFeld("cta_text", e.target.value)} /></label>
            <label className="adm-feld"><span>Button-Link</span>
              <input value={issue.cta_url || ""} onChange={(e) => setFeld("cta_url", e.target.value)} /></label>
          </div>

          <div className="adm-optrow">
            <button className="adm-linkbtn" onClick={ladeVorschlag}>Vorschlag neu laden</button>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn adm-sekundaer" disabled={busy || !smtp} onClick={testen}>Testmail an mich</button>
              <button className="btn adm-upload" disabled={busy || !smtp || !(s.aktiv > 0)} onClick={versenden}>
                {busy ? "Sende …" : `An alle senden (${zahl(s.aktiv)})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {fehler && <div className="adm-fehler">{fehler}</div>}
      {meldung && <div className="adm-ok"><div className="adm-ok-titel">✓ {meldung}</div></div>}

      {daten?.abonnenten?.length > 0 && (
        <details className="adm-nl-liste">
          <summary>{zahl(daten.abonnenten.length)} Abonnenten anzeigen</summary>
          <table>
            <thead><tr><th>E-Mail</th><th>Status</th><th>Angemeldet</th></tr></thead>
            <tbody>
              {daten.abonnenten.map((a) => (
                <tr key={a.id}>
                  <td>{a.email}</td>
                  <td><span className={`adm-nl-status ${a.status}`}>{a.status}</span></td>
                  <td>{fmtDatum(a.angemeldet_am)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}

function AdminPanel() {
  const [token, setToken] = useState(() => localStorage.getItem("immowert_admin_token") || "");
  const [status, setStatus] = useState(null);
  const [statusFehler, setStatusFehler] = useState(null);
  const [tokenNoetig, setTokenNoetig] = useState(false);

  const [datei, setDatei] = useState(null);
  const [abschlag, setAbschlag] = useState("");
  const [busy, setBusy] = useState(false);
  const [ergebnis, setErgebnis] = useState(null);
  const [fehler, setFehler] = useState(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

  async function ladeStatus() {
    setStatusFehler(null);
    try {
      const s = await adminStatus(token);
      setStatus(s);
      setTokenNoetig(!!s.token_noetig);
    } catch (e) {
      if (e.status === 401) { setTokenNoetig(true); setStatusFehler("Bitte Admin-Token eingeben."); }
      else setStatusFehler(e.message);
      setStatus(null);
    }
  }
  useEffect(() => { ladeStatus(); /* eslint-disable-next-line */ }, []);

  function speicherToken() {
    localStorage.setItem("immowert_admin_token", token);
    ladeStatus();
  }

  function waehle(f) {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".csv")) { setFehler("Bitte eine CSV-Datei wählen."); return; }
    setFehler(null); setErgebnis(null); setDatei(f);
  }

  async function hochladen() {
    if (!datei) { setFehler("Bitte zuerst eine CSV-Datei wählen."); return; }
    setBusy(true); setFehler(null); setErgebnis(null);
    try {
      const ab = abschlag ? Math.max(0, Math.min(0.5, parseFloat(abschlag.replace(",", ".")) / 100)) : 0;
      const r = await uploadOnoffice(datei, ab, token);
      setErgebnis(r);
      setDatei(null);
      if (inputRef.current) inputRef.current.value = "";
      if (r.stand) { setStatus(r.stand); } else { ladeStatus(); }
    } catch (e) {
      if (e.status === 401) setTokenNoetig(true);
      setFehler(e.message);
    } finally {
      setBusy(false);
    }
  }

  const m = status?.modell || {};

  return (
    <div className="adm-wrap">
      <header className="adm-head">
        <div className="adm-brand">Schellmann Immobilien</div>
        <h1>ImmoWert Pro · Datenbereich</h1>
        <p className="adm-sub">Echte Verkaufsdaten aus onOffice einpflegen – das KI-Modell und die
          Vergleichsdatenbank aktualisieren sich damit automatisch.</p>
        <a className="adm-link" href="/">← zurück zum Bewertungstool</a>
      </header>

      {tokenNoetig && (
        <section className="adm-card">
          <h2>Zugang</h2>
          <div className="adm-tokenrow">
            <input type="password" placeholder="Admin-Token" value={token}
              onChange={(e) => setToken(e.target.value)} />
            <button className="btn" onClick={speicherToken}>Speichern</button>
          </div>
          <p className="adm-note">Das Token steht in der .env des Backends (ADMIN_TOKEN). Lokal meist leer.</p>
        </section>
      )}

      <section className="adm-card">
        <h2>Aktueller Stand</h2>
        {statusFehler && <div className="adm-fehler">{statusFehler}</div>}
        {status && (
          <>
            <div className="adm-stats">
              <Stat label="Verkäufe in der Datenbank" value={zahl(status.repo_verkaeufe)} />
              <Stat label="Trainingsdatensätze" value={zahl(m.n_train)} />
              <Stat label="Mittlerer Fehler (MAPE)" value={pct(m.mape)} hint="kleiner = genauer" />
              <Stat label="Median-Fehler" value={pct(m.medape)} />
              <Stat label="Markt-Vergleiche (Angebote)" value={zahl(status.angebote)} />
              <Stat label="Objekte im Angebot (Käufer-Suche)" value={zahl(status.inventar)} />
            </div>
            <div className="adm-meta">
              <div><b>Datenquelle:</b> {m.quelle || "–"} {m.synthetic ? "(synthetisch)" : ""}</div>
              <div><b>Zuletzt trainiert:</b> {fmtDatum(m.trained_at)}</div>
            </div>
            {status.verarbeitet?.length > 0 && (
              <details className="adm-acc">
                <summary>Zuletzt verarbeitete Exporte ({status.verarbeitet.length})</summary>
                <ul className="adm-list">
                  {status.verarbeitet.map((v, i) => (
                    <li key={i}><span>{v.datei}</span><span className="adm-zeit">{v.zeit}</span></li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </section>

      <section className="adm-card">
        <h2>Neue Daten hochladen</h2>
        <p className="adm-note">onOffice-Export als CSV (Spalte „Erzielter Kaufpreis" bevorzugt).
          Dubletten werden über die Objektnummer automatisch erkannt.</p>

        <div className={`adm-drop${drag ? " drag" : ""}${datei ? " hat" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); waehle(e.dataTransfer.files?.[0]); }}
          onClick={() => inputRef.current?.click()}>
          <input ref={inputRef} type="file" accept=".csv,text/csv" hidden
            onChange={(e) => waehle(e.target.files?.[0])} />
          {datei
            ? <div className="adm-datei">📄 {datei.name} <span>({Math.round(datei.size / 1024)} KB)</span></div>
            : <div className="adm-drop-hint">CSV hierher ziehen oder <b>klicken</b> zum Auswählen</div>}
        </div>

        <div className="adm-optrow">
          <label className="adm-abschlag">
            <span>Abschlag Angebot → Verkauf (optional)</span>
            <div className="adm-inpsuffix">
              <input inputMode="decimal" placeholder="0" value={abschlag}
                onChange={(e) => setAbschlag(e.target.value)} />
              <em>%</em>
            </div>
            <small>Nur falls die CSV Angebotspreise enthält. Bei echten Verkaufspreisen leer lassen.</small>
          </label>
          <button className="btn adm-upload" disabled={busy || !datei} onClick={hochladen}>
            {busy ? "Trainiere …" : "Hochladen & Trainieren"}
          </button>
        </div>

        {fehler && <div className="adm-fehler">{fehler}</div>}
        {ergebnis && (
          <div className="adm-ok">
            <div className="adm-ok-titel">✓ Modell neu trainiert</div>
            <div className="adm-stats">
              <Stat label="Verwendete Objekte" value={zahl(ergebnis.verwendet)} />
              <Stat label="Dubletten entfernt" value={zahl(ergebnis.dubletten_entfernt)} />
              <Stat label="Median-Kaufpreis" value={ergebnis.median_preis ? zahl(ergebnis.median_preis) + " €" : "–"} />
              <Stat label="Neuer Fehler (MAPE)" value={pct(ergebnis.mape)} />
            </div>
            {ergebnis.preis_spalte && <p className="adm-note">Preisspalte: {ergebnis.preis_spalte}
              {ergebnis.realisiert ? " (realisierte Verkaufspreise)" : " (Angebotspreise)"}</p>}
          </div>
        )}
      </section>

      <Angebotsbestand token={token} bestand={status?.inventar || 0} onChange={ladeStatus} />

      <MarktVergleiche token={token} onChange={ladeStatus} />

      <Newsletter token={token} />

      <footer className="adm-foot">ImmoWert Pro – interner Datenbereich. Nicht im öffentlichen Widget verlinkt.</footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<AdminPanel />);
