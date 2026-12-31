import React, { useEffect, useState } from "react";
import { sucheAngebote, getAngebot, sendLead } from "./api.js";

const TYP_FILTER = [["alle", "Alle"], ["haus", "Haus"], ["wohnung", "Wohnung"],
  ["grundstueck", "Grundstück"], ["gewerbe", "Gewerbe"]];
const SORT_OPTS = [["preis_auf", "Preis aufsteigend"], ["preis_ab", "Preis absteigend"],
  ["rendite_ab", "Rendite (beste zuerst)"], ["flaeche_ab", "Fläche größte zuerst"],
  ["neueste", "Neueste zuerst"]];
const TYP_LABEL = { haus: "Haus", wohnung: "Wohnung", mehrfamilienhaus: "Mehrfamilienhaus",
  grundstueck: "Grundstück", gewerbe: "Gewerbe", stellplatz: "Stellplatz" };
// Einstufung -> Farbton (grün = renditestark, petrol = solide, grau = neutral)
const KAT_TON = { top: "gut", stark: "gut", solide: "ok", moderat: "ok", eigennutzer: "neutral" };

const eur = (x) => (x == null ? "–" : Number(x).toLocaleString("de-DE") + " €");
const num = (x, s = "") => (x == null ? "–" : Number(x).toLocaleString("de-DE") + s);
const proz = (x) => (x == null ? "–" : `${Number(x).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 2 })} %`);
const fak = (x) => (x == null ? "–" : Number(x).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

function RenditeBadge({ r, klein }) {
  if (!r) return null;
  return (
    <span className={`kf-rbadge ${KAT_TON[r.kategorie] || "neutral"}${klein ? " klein" : ""}`}>
      {r.kategorie_label}{klein ? "" : ` · ${proz(r.nettorendite)} netto`}
    </span>
  );
}

function Fakt({ label, wert }) {
  if (wert == null) return null;
  return <div className="kf-fakt"><span>{label}</span><b>{wert}</b></div>;
}

function Karte({ o, onOeffnen }) {
  const ppm = o.kaufpreis && o.wohnflaeche ? Math.round(o.kaufpreis / o.wohnflaeche) : null;
  return (
    <button className="kf-karte" onClick={() => onOeffnen(o)}>
      <div className="kf-karte-bild">
        {o.bild ? <img src={o.bild} alt="" loading="lazy" />
          : <span className="kf-platzhalter">{TYP_LABEL[o.typ] || "Objekt"}</span>}
        <span className="kf-badge">{TYP_LABEL[o.typ] || o.objektart}</span>
      </div>
      <div className="kf-karte-txt">
        <div className="kf-preis">{eur(o.kaufpreis)}</div>
        <div className="kf-titel">{o.titel}</div>
        <div className="kf-meta">
          {o.wohnflaeche ? `${num(o.wohnflaeche)} m²` : ""}
          {o.zimmer ? ` · ${num(o.zimmer)} Zi.` : ""}
          {o.baujahr ? ` · Bj. ${o.baujahr}` : ""}
        </div>
        <div className="kf-ort">{[o.plz, o.ort].filter(Boolean).join(" ")}
          {ppm ? <span className="kf-ppm">{num(ppm)} €/m²</span> : null}</div>
        {o.rendite && (
          <div className="kf-rendite-zeile">
            <RenditeBadge r={o.rendite} />
            <span className="kf-rendite-faktor">Faktor {fak(o.rendite.mietfaktor)}</span>
          </div>
        )}
      </div>
    </button>
  );
}

function Kontaktformular({ objekt, onFertig }) {
  const [f, setF] = useState({ name: "", email: "", telefon: "", nachricht: "", einwilligung: false });
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const [fehler, setFehler] = useState(null);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  async function senden() {
    if (f.name.trim().length < 2) { setFehler("Bitte Namen angeben."); return; }
    if (!f.email && !f.telefon) { setFehler("Bitte E-Mail oder Telefon angeben."); return; }
    if (!f.einwilligung) { setFehler("Bitte der Datenverarbeitung zustimmen."); return; }
    setBusy(true); setFehler(null);
    try {
      await sendLead({
        name: f.name.trim(), email: f.email || null, telefon: f.telefon || null,
        nachricht: f.nachricht || null, einwilligung: true,
        objekt: { id: objekt.id, titel: objekt.titel, typ: objekt.typ,
          kaufpreis: objekt.kaufpreis, plz: objekt.plz, ort: objekt.ort, anfrage: "kauf" },
      });
      setOk(true); onFertig?.();
    } catch (e) { setFehler(e.message); } finally { setBusy(false); }
  }

  if (ok) return (
    <div className="kf-ok">
      <div className="kf-ok-icon">✓</div>
      <h4>Anfrage gesendet</h4>
      <p>Vielen Dank. Wir melden uns zeitnah mit allen Unterlagen zu diesem Objekt.</p>
    </div>
  );

  return (
    <div className="kf-form">
      <h4>Objekt anfragen</h4>
      <p className="kf-form-sub">Unverbindlich Exposé und Details anfordern.</p>
      <input placeholder="Name" value={f.name} onChange={(e) => set("name", e.target.value)} />
      <div className="kf-form-row">
        <input placeholder="E-Mail" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} />
        <input placeholder="Telefon" value={f.telefon} onChange={(e) => set("telefon", e.target.value)} />
      </div>
      <textarea rows={3} placeholder="Nachricht (optional)" value={f.nachricht}
        onChange={(e) => set("nachricht", e.target.value)} />
      <label className="kf-check">
        <input type="checkbox" checked={f.einwilligung} onChange={(e) => set("einwilligung", e.target.checked)} />
        <span>Ich bin mit der Verarbeitung meiner Daten zur Bearbeitung der Anfrage einverstanden.</span>
      </label>
      {fehler && <div className="kf-fehler">{fehler}</div>}
      <button className="kf-btn" disabled={busy} onClick={senden}>{busy ? "Senden …" : "Anfrage senden"}</button>
    </div>
  );
}

function RenditeBlock({ r }) {
  if (!r) return null;
  return (
    <div className={`kf-rendite-box ${KAT_TON[r.kategorie] || "neutral"}`}>
      <div className="kf-rendite-kopf">
        <span className="kf-rendite-titel">Kapitalanlage</span>
        <RenditeBadge r={r} klein />
      </div>
      <div className="kf-rendite-grid">
        <div><span>Bruttomietrendite</span><b>{proz(r.bruttorendite)}</b></div>
        <div><span>Nettomietrendite</span><b>{proz(r.nettorendite)}</b></div>
        <div><span>Kaufpreisfaktor</span><b>{fak(r.mietfaktor)}×</b></div>
        <div><span>Geschätzte Kaltmiete</span><b>{eur(r.monatsmiete)}/Monat</b></div>
      </div>
      <p className="kf-rendite-text">
        {r.kategorie_text} {r.ueber_benchmark
          ? `Liegt über dem Richtwert von ${proz(r.benchmark_netto)} Nettorendite.`
          : `Richtwert für eine Kapitalanlage: ${proz(r.benchmark_netto)} Nettorendite.`}
      </p>
      <p className="kf-rendite-fuss">Miete regional geschätzt, Nettorendite nach Bewirtschaftungskosten.
        Richtwert, keine Anlageberatung.</p>
    </div>
  );
}

function Detail({ id, onClose }) {
  const [o, setO] = useState(null);
  const [fehler, setFehler] = useState(null);
  useEffect(() => {
    getAngebot(id).then(setO).catch((e) => setFehler(e.message));
  }, [id]);

  const ppm = o?.kaufpreis && o?.wohnflaeche ? Math.round(o.kaufpreis / o.wohnflaeche) : null;

  return (
    <div className="kf-overlay" onClick={onClose}>
      <div className="kf-modal" onClick={(e) => e.stopPropagation()}>
        <button className="kf-close" onClick={onClose} aria-label="Schließen">✕</button>
        {fehler && <div className="kf-fehler">{fehler}</div>}
        {!o && !fehler && <div className="kf-laden">Laden …</div>}
        {o && (
          <div className="kf-modal-grid">
            <div className="kf-modal-haupt">
              <div className="kf-badge dunkel">{TYP_LABEL[o.typ] || o.objektart}</div>
              <h3>{o.titel}</h3>
              <div className="kf-modal-preis">{eur(o.kaufpreis)}
                {ppm ? <span className="kf-ppm">{num(ppm)} €/m²</span> : null}</div>
              <div className="kf-fakten">
                <Fakt label="Wohnfläche" wert={o.wohnflaeche ? num(o.wohnflaeche, " m²") : null} />
                <Fakt label="Grundstück" wert={o.grundstuecksflaeche ? num(o.grundstuecksflaeche, " m²") : null} />
                <Fakt label="Zimmer" wert={o.zimmer ? num(o.zimmer) : null} />
                <Fakt label="Schlafzimmer" wert={o.schlafzimmer ? num(o.schlafzimmer) : null} />
                <Fakt label="Badezimmer" wert={o.badezimmer ? num(o.badezimmer) : null} />
                <Fakt label="Baujahr" wert={o.baujahr} />
                <Fakt label="Zustand" wert={o.zustand} />
                <Fakt label="Lage" wert={o.lage} />
                <Fakt label="Heizung" wert={o.heizungsart} />
                <Fakt label="Energie" wert={o.energie_kennwert ? num(o.energie_kennwert, " kWh/(m²·a)") : o.energieausweis} />
                <Fakt label="Ort" wert={[o.plz, o.ort].filter(Boolean).join(" ") || null} />
                <Fakt label="Courtage" wert={o.courtage} />
              </div>
              {o.beschreibung && <p className="kf-beschreibung">{o.beschreibung}</p>}
              <p className="kf-adresshinweis">Die genaue Adresse erhalten Sie mit dem Exposé auf Anfrage.</p>
            </div>
            <div className="kf-modal-form">
              <RenditeBlock r={o.rendite} />
              <Kontaktformular objekt={o} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const LEER_FILTER = { typ: "alle", preis_max: "", zimmer_min: "", flaeche_min: "", ort: "", rendite_min: "", sort: "preis_auf" };

// Käufer-Suche. `embedded` blendet die eigene Markenzeile/Footer aus (die zeigt
// dann die übergeordnete Tab-Leiste im kombinierten Tool).
export function Kaufen({ embedded = false }) {
  const [filter, setFilter] = useState(LEER_FILTER);
  const [seite, setSeite] = useState(1);
  const [daten, setDaten] = useState({ treffer: [], anzahl: 0, seiten: 1, seite: 1 });
  const [busy, setBusy] = useState(false);
  const [offen, setOffen] = useState(null);
  const set = (k, v) => { setFilter((p) => ({ ...p, [k]: v })); setSeite(1); };

  async function laden() {
    setBusy(true);
    try {
      const p = {
        typ: filter.typ, sort: filter.sort, seite, pro_seite: 12,
        preis_max: filter.preis_max ? parseInt(filter.preis_max.replace(/\D/g, ""), 10) : "",
        zimmer_min: filter.zimmer_min || "",
        flaeche_min: filter.flaeche_min || "",
        ort: filter.ort.trim() || "",
        rendite_min: filter.rendite_min ? parseFloat(filter.rendite_min.replace(",", ".")) : "",
      };
      setDaten(await sucheAngebote(p));
    } catch (e) {
      setDaten({ treffer: [], anzahl: 0, seiten: 1, seite: 1, fehler: e.message });
    } finally { setBusy(false); }
  }
  useEffect(() => { laden(); /* eslint-disable-next-line */ }, [filter, seite]);

  const filterAktiv = filter.typ !== "alle" || filter.preis_max || filter.zimmer_min
    || filter.flaeche_min || filter.ort || filter.rendite_min;

  return (
    <div className="kf-wrap">
      <header className="kf-head">
        {!embedded && <div className="kf-brand">Schellmann Immobilien</div>}
        <h1>Immobilien kaufen</h1>
        <p>Aktuelle Angebote in Ravensburg, Wangen und Bodensee-Oberschwaben –
          jedes Wohnobjekt mit geschätzter Mietrendite und Einstufung für Kapitalanleger.</p>
      </header>

      <div className="kf-filter">
        <label><span>Objektart</span>
          <select value={filter.typ} onChange={(e) => set("typ", e.target.value)}>
            {TYP_FILTER.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select></label>
        <label><span>Preis bis</span>
          <input inputMode="numeric" placeholder="z. B. 500000" value={filter.preis_max}
            onChange={(e) => set("preis_max", e.target.value)} /></label>
        <label><span>Zimmer ab</span>
          <input inputMode="decimal" placeholder="z. B. 3" value={filter.zimmer_min}
            onChange={(e) => set("zimmer_min", e.target.value)} /></label>
        <label><span>Fläche ab (m²)</span>
          <input inputMode="numeric" placeholder="z. B. 80" value={filter.flaeche_min}
            onChange={(e) => set("flaeche_min", e.target.value)} /></label>
        <label><span>Ort oder PLZ</span>
          <input placeholder="z. B. Ravensburg" value={filter.ort}
            onChange={(e) => set("ort", e.target.value)} /></label>
        <label><span>Mind. Rendite (% netto)</span>
          <input inputMode="decimal" placeholder="z. B. 3,5" value={filter.rendite_min}
            onChange={(e) => set("rendite_min", e.target.value)} /></label>
        <label><span>Sortierung</span>
          <select value={filter.sort} onChange={(e) => set("sort", e.target.value)}>
            {SORT_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select></label>
      </div>

      <div className="kf-anzahl">
        {busy ? "Suche läuft …" : `${daten.anzahl} Objekt${daten.anzahl === 1 ? "" : "e"} gefunden`}
        {filterAktiv &&
          <button className="kf-reset" onClick={() => { setFilter(LEER_FILTER); setSeite(1); }}>Filter zurücksetzen</button>}
      </div>

      {daten.treffer.length > 0 ? (
        <div className="kf-grid">
          {daten.treffer.map((o) => <Karte key={o.id} o={o} onOeffnen={(x) => setOffen(x.id)} />)}
        </div>
      ) : !busy && (
        <div className="kf-leer">
          <p>Aktuell keine passenden Objekte. Hinterlassen Sie uns gern Ihre Suchkriterien –
            wir melden uns, sobald etwas Passendes hereinkommt.</p>
        </div>
      )}

      {daten.seiten > 1 && (
        <div className="kf-paginierung">
          <button disabled={daten.seite <= 1} onClick={() => setSeite((s) => s - 1)}>← Zurück</button>
          <span>Seite {daten.seite} von {daten.seiten}</span>
          <button disabled={daten.seite >= daten.seiten} onClick={() => setSeite((s) => s + 1)}>Weiter →</button>
        </div>
      )}

      {!embedded && <footer className="kf-foot">Schellmann Immobilien · Ravensburg · Bodensee-Oberschwaben</footer>}

      {offen && <Detail id={offen} onClose={() => setOffen(null)} />}
    </div>
  );
}
