// Meldet die Inhaltshöhe an die einbettende Seite, damit ein iframe mit dem
// Inhalt mitwächst (ohne eigenen Scrollbalken). Nur aktiv, wenn tatsächlich
// eingebettet. Die Höhe ist nicht sensibel, daher Ziel "*".
export function hoeheMelden() {
  if (window.parent === window) return;   // nicht in einem iframe -> nichts tun

  let letzte = 0;
  const melden = () => {
    const h = Math.ceil(document.documentElement.scrollHeight);
    if (h && Math.abs(h - letzte) > 1) {
      letzte = h;
      window.parent.postMessage({ type: "immowert-hoehe", hoehe: h }, "*");
    }
  };

  if (window.ResizeObserver) {
    const ro = new ResizeObserver(melden);
    ro.observe(document.body);
  }
  window.addEventListener("load", melden);
  window.addEventListener("resize", melden);
  // Sicherheitsnetz für dynamische Inhalte (Reiterwechsel, Detailfenster, Bilder)
  setInterval(melden, 800);
  melden();
}
