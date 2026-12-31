#!/usr/bin/env bash
# ImmoWert Pro - Frontend-Start. Egal aus welchem Ordner aufgerufen.
set -e
cd "$(dirname "$0")"            # immer ins frontend-Verzeichnis

echo "==> ImmoWert Pro · Frontend"

if ! command -v node >/dev/null 2>&1; then
  echo "FEHLER: node nicht gefunden. Node.js (18+) installieren: https://nodejs.org"; exit 1
fi

if [ ! -d node_modules ]; then
  echo "==> Installiere npm-Pakete (einmalig)..."
  npm install
fi

echo "==> Oberfläche läuft auf http://localhost:5173"
echo "==> Beenden mit Strg+C  (Backend muss im anderen Terminal laufen)"
exec npm run dev
