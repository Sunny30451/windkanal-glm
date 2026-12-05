# AEROLAB WK–01 — Virtueller Windkanal

Interaktive Echtzeit-Windkanalsimulation mit **Three.js r169**: frei kombinierbares Werkstück (bis zu 4 Bauteile, Verbund), geschlossener Kanal in drei Formen oder freies Gelände, bis zu 12 bewegliche Drucksensoren, berechnetes Strömungsfeld, Rauchfahnen, Arbeitsfläche mit Panels und Fenstern sowie JSON-Import/Export. Die fertige App ist **eine** eigenständige HTML-Datei – ohne Server, CDN oder Netzwerkanfragen; sie funktioniert auch per `file://`.

![Desktop-Ansicht](preview-desktop.png)

![Frontansicht mit Druckfarben, Kraftvektoren und Sensoren](preview-sensors.png)

![Rauchfahnen im Rauchmodus umströmen ein zusammengesetztes Werkstück](preview-composite.png)

![Freies Gelände](preview-freefield.png)

![Mobiles Layout (≤ 700 px)](preview-mobile.png)

> **Hinweis zu den Screenshots:** Sie entstanden in einer Headless-Testumgebung mit SwiftShader. Dort greift automatisch der CPU-Modus (Renderer-Erkennung); auf einem System mit Hardware-GPU läuft der GPU-Pfad (Feld als Volumentextur im Vertex-Shader).

## Direkt starten

`build/index.html` im Browser öffnen – fertig (auch per Doppelklick).

```bash
npm install          # three@0.169, esbuild (devDependencies)
npm run build        # → build/index.html (minifiziert, ~760 KiB inkl. Three.js, Schriftarten, CSS)
npm run build:dev    # unminifizierte Fassung
npm test             # Node-Tests (node:test), 54 Tests
npm start            # server.mjs: statischer Server mit CSP und /healthz (PORT, APP_BASE_PATH)
```

## Funktionsumfang

### Windkanal
- **Form**: Rund, Quadrat, Sechseck oder **Freies Gelände** (ohne Wände, ohne Blockage-Korrektur)
- **Durchmesser / Kanalweite D**: 0,80 – 5,00 m; Kanalfläche, Volumenstrom und Blockage werden aus der Geometrie berechnet
- Geschlossener Kanal mit transparenter Hülle, Strömungsgleichrichter, Traverse und animiertem Axialventilator; Windquelle mit Düsen-Ø
- Kollisionshinweis, wenn das Werkstück den Querschnitt überschreitet; Positionen werden begrenzt

### Simulation
- **v∞** 0 – 70 m/s (km/h-Anzeige), **Temperatur** −10 – 50 °C, **Luftdruck** 850 – 1100 hPa
- Luftdichte (ideales Gas) und kinematische Zähigkeit (Sutherland) als Readouts
- **Zeitfaktor** 0,10 – 4,00 × mit Quick-Set; **Abtastrate** 1 – 60 Hz

### Auswertung
- Staudruck-Kachel q = ½ ρ v_eff² mit Bogenzeiger; korrigierte Anströmung v_eff = v/(1−β), Blockage-Zuschlag
- Sensorliste (Δp in Pa, Cp, lokale Geschwindigkeit) und Druckverlauf-Diagramm (12-s-Fenster, automatische Skalierung)
- Abgeleitete Größen: Reynolds-Zahl, Blockage, Widerstand (c_D und F), Volumenstrom, Auftrieb/Abtrieb mit Balken
- Blockage-Warnung „Hohe Wandinterferenz“ ab β > 10 %

### Werkstücke
- Bis zu 4 Bauteile: Quader, Kugel, Zylinder, Kegel oder importiertes 3D-Modell (STL, OBJ, PLY, AMF, VRML, X3D, Collada)
- Je Bauteil: Aktiv-Status, Länge/Breite/Tiefe (0,05 – 2,00 m), Position (±2,50 m), Rotation (±180°)
- **Zusammenführen** → Werkstück 1 (Verbund; Kinder bleiben aerodynamisch wirksam) und **Trennen** (übernimmt die Verbundlage); der Verbund überlebt Speichern, Neuladen und JSON-Export/Import
- Werkstückposition: Zentrieren, Abstand zur Windquelle, Höhe Y, Querlage Z, tatsächliche Vorderkante und Hüllmaß L × B × T

### Messpunkte
- 1 – 12 Sensoren mit Name (max. 40 Zeichen), Farbe, Form (Kugel, Würfel, Diamant, Ring), Schriftgröße (7 – 18 px), Position und Rotation
- Anzeige **Name / Wert**, „Sensoren auf Stirnfläche setzen“, Aktiv/Ausblenden
- Messwerte je Sensor: Δp = Cp·q mit deterministischer Turbulenz; Cp aus dem lokalen Feld über Bernoulli

### Anzeige und Visualisierungshilfen
- Ebenen: Strömung, Messmarken, Sensoren, Kanalhülle, Verwirbelungen (+ Farbwähler), Auftriebspfeil, Druckfarben (Cp), Kraftvektoren, Farblegende, GPU-Beschleunigung; Ebenen-Dock mit sechs Schnellschaltern
- Bis zu 4 Rauchfahnen: Partikel- oder Rauchmodus, Position, Düsendurchmesser (0,5 – 20 cm), Intensität, Farbe, Länge; globale Strömungslänge 1 – 20 cm
- Rauch und Luftströmung nutzen dasselbe Strömungsfeld

### Bedienung
| Aktion | Bedienung |
|---|---|
| Auswählen | Klick auf Werkstück oder Sensor (ein Kind des Verbunds wählt Werkstück 1) |
| Bewegen | linke Maustaste ziehen; Pfeiltasten 0,01 m (Shift 0,05 m) |
| Drehen | rechte Maustaste ziehen; W/S/A/D/Q/E in 5°-Schritten (Shift 15°) |
| Kamera | Ziehen auf freier Fläche dreht, Scrollen zoomt (2 – 18 m, Polarwinkel 0,12π – 0,88π, kein Pan) |
| Ansichten | 3/4, Seite, Front, Oben, Heck, Unten – Tasten 1 – 6, animiert (820 ms) |
| Snap-In | rastet bis 5 cm an Werkstückoberflächen/Sensoren ein (Abstand einstellbar, abschaltbar) |
| Pause / Reset | Leertaste / R |

### Einstellungen, Panels und Fenster
- Allgemein: Sprache Deutsch/English, Zahlensystem (Zoll „folgt“), Detaillevel (nur Medium aktiv), drei getrennte Schriftgrößen (80 – 160 %), Snap-In
- Panels: 7 eingebaute Panels (umbenennbar, positionierbar, ausblendbar) plus eigene Panels mit Zuordnung aus dem Parameterkatalog (~150 Werte in 9 Gruppen)
- Fenster: eigene Fenster mit Position/Größe (min. 280 × 180, max. 1200 × 2000), exklusive Panel-Zuordnung, Z-Reihenfolge; Tab-Drag-out erzeugt ein neues Fenster (Desktop)
- Import/Export: JSON-Testaufbau `aerolab.windkanal.testaufbau` Version 3, vier wählbare Bereiche, Download `aerolab-testaufbau-JJJJ-MM-TT.json`, Import aus Textfeld oder Datei
- Persistenz: `localStorage`-Schlüssel `aerolab.wt01.settings.v1`, Schreibverzögerung 320 ms

## Architektur

| Datei | Aufgabe |
|---|---|
| `src/template.html` | Grundgerüst: TopBar, Bühne, Workspace, Dialoge (Einstellungen, Hilfe mit Formeln), Statusleiste |
| `src/styles.css` | Design, Panels, Fenster, Responsive (≤ 1180 px gestapelt, ≤ 700 px mobil) |
| `src/main.js` | Zustand, Bedienlogik, Panels/Fenster, Messwerte, Einstellungen, Import/Export, Persistenz |
| `src/ui.js` | Bedienelemente aus dem Parameterkatalog, Widgets (Kacheln, Diagramm, Tabs), Dialoginhalte |
| `src/params.js` | Parameterkatalog (get/set je Wert) und Panel-Definitionen |
| `src/physics.js` | Luftdaten (ideales Gas, Sutherland), Kanalflächen, Blockage, Reynolds, Widerstand, Auftrieb |
| `src/flowfield.js` | Hindernis-auflösendes Strömungsfeld (Laplace/Stromfunktion, Nachlaufmodell, GPU-Textur) |
| `src/flow.js` | Stromlinien-Partikel (CPU-Advektion; GPU-Pfad liest das Feld im Vertex-Shader) |
| `src/smoke.js` | Rauchfahnen (Advektion, Diffusion, Darstellung) |
| `src/scene.js` | 3D-Szene: Kanal, Werkstück, Sensoren, Druckfarben, Kraft-/Auftriebspfeile, Kamera-Rig, Picking, Labels |
| `src/parts.js` | Bauteile, Hüllboxen, Rotationen, Verbund, Sensoren, Rauchfahnen, Standardzustand |
| `src/shape.js`, `src/colors.js` | Geometrien und Cp-Farbskala |
| `src/modelImport.js` | 3D-Modellimport (STL, OBJ, PLY, AMF, VRML, X3D, Collada) |
| `src/snap.js` | Snap-In für Sensoren und Bauteile |
| `src/i18n.js`, `src/format.js`, `src/io.js` | Übersetzungen, Zahlen-/Einheitenformat, JSON-Testaufbau |
| `server.mjs` | Statischer Server mit CSP, `/healthz` und `APP_BASE_PATH` |
| `tools/screenshot.mjs` | Headless-Screenshots (Playwright/SwiftShader) |

## Strömungsmodell (Kurzfassung)

Das Feld löst die Laplace-Gleichung für die Stromfunktion auf einem 160 × 64-Gitter (Gauß–Seidel) mit Dirichlet-Randwerten (Ein-/Auslass, Wände = Stromlinien) und dem Körper als Stromlinie (ψ = const, Undurchdringlichkeit). Da die Potenzialströmung linear in U ist, wird einmal mit U = 1 gelöst und beim Abtasten skaliert. Überlagert werden Impulsdefizit, ein gegenläufiges Wirbelpaar (Rezirkulation) und eine instationäre Querströmung (Wirbelablösung, St ≈ 0,2) im Nachlauf; seitlich wird das 2D-Feld zur dritten Dimension hin abgeblendet. Das Modell ist qualitativ (Veranschaulichung/Ausbildung), nicht für zertifizierte Auslegungen.

## Tests

`npm test` führt 54 Node-Tests aus: Luftzustand, Kanalflächen, Blockage, Beiwerte, Widerstand/Auftrieb, Hüllboxen, Rotationen, Verbund-Roundtrip, Positionsgrenzen, Formatierung, Übersetzungsdatenbank, Parameterkatalog, Strömungsfeld (Staupunkt, Beschleunigung, Divergenz, Nachlauf), Geometrie, Modellimport, Snap-In, JSON-Import/Export.

## Lizenz

MIT (siehe `LICENSE`). Third-Party: Three.js (MIT), Space Grotesk und IBM Plex Mono (SIL OFL 1.1) – siehe `THIRD_PARTY_NOTICES.md`.
