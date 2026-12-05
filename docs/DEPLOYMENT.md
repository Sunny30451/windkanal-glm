# Deployment (Dokploy)

- **Quelle:** Repository-Branch `main`; Build `npm ci && npm run build` erzeugt `build/index.html`.
- **Server:** `node server.mjs`, Container-Port `3000` (`PORT`). Statischer Server ohne Runtime-Abhängigkeiten; der Build braucht `esbuild` (devDependency) – alternativ wird `build/` mit ins Repo übernommen.
- **Healthcheck:** `/healthz` (präfixfrei, JSON).
- **Subpath:** `APP_BASE_PATH=/aerolab` (wird pro Request abgezogen; Pfadänderung = Neustart, kein Rebuild). Dokploy: Domain Path `/aerolab`, Internal Path leer, Strip Path OFF, HTTPS an.
- **Sicherheits-Header:** CSP (`script-src 'self' 'unsafe-inline'` wegen Inline-Bundle), `nosniff`, Referrer-Policy.
- **Persistenz:** keine Server-Persistenz nötig; der Testaufbau liegt im `localStorage` des Browsers. Kein Volume, keine DB.
- **Rollback:** vorheriges Image/Commit in Dokploy redeployen.
