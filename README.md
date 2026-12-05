# AEROLAB WK–01 — Funktions-, Ansichten- und Einstellungsübersicht

> **Stand:** 5. Dezember 2026 · Branch `develop` · letzter Funktions-Commit `c31b518`
> **Build:** `build/index.html` · 1.326,0 KiB (1.357.820 Byte) · minifiziert · vollständig eigenständig
> **Tests:** 39 von 39 grün (`npm test`)
> **Quellen:** `src/template.html` · `src/main.js` · `src/config.js` · `src/params.js` · `src/physics.js` · `src/scene.js` · `src/flowfield.js` · `src/smoke.js` · `server.mjs`

Diese Übersicht beschreibt **jede sichtbare Ansicht**, **jede Funktion** und **jede Einstellung** der Windkanal-App inklusive Wertebereichen und Voreinstellungen. Sie dient als Nachschlagewerk für Bedienung, Abnahme und Weiterentwicklung.

---

## 1. Überblick

Die App ist eine **interaktive Echtzeit-Windkanalsimulation** im Browser: ein frei kombinierbares Werkstück in einem wahlweise geschlossenen Kanal oder freien Gelände, mit beweglichen Drucksensoren, Druck-/Kraft-/Auftriebsdarstellung, Rauchfahnen, einem berechneten Strömungsfeld, einer Arbeitsfläche mit mehreren Fenstern und JSON-Import/Export.

**Technische Eckdaten**

| Merkmal | Wert |
|---|---|
| Renderer | Three.js r169 (WebGL2), gebündelt mit esbuild |
| Auslieferung | **eine** HTML-Datei mit Inline-CSS, Inline-Schriftarten und Inline-JavaScript |
| Netzwerk | keine Laufzeit-Anfragen, kein CDN, kein Server nötig – funktioniert auch per `file://` |
| Datenhaltung | `localStorage` Schlüssel `aerolab.wt01.settings.v1` (Schreibverzögerung 320 ms) |
| Sprachen | Deutsch / Englisch (Bedienelemente, Dialoge, Statusleiste und Zahlenformat de-DE/en-US; Hilfe-Fließtexte deutsch) |
| Grenzen | 4 Bauteile, 12 Sensoren, 4 Rauchfahnen |
| Barrierefreiheit | ARIA-Rollen für Tabs, Schalter (`aria-pressed`, `aria-checked`), Dialoge (`aria-modal`), Fokus-Rückgabe, Tastaturbedienung |

**Module und ihre Aufgabe**

| Datei | Aufgabe |
|---|---|
| `src/template.html` | Grundgerüst: TopBar, Bühne, Workspace, Dialoge, Statusleiste |
| `src/styles.css` | Design, Panels, Fenster, Responsive, Schriftgrößen |
| `src/main.js` | Zustand, Bedienlogik, Panels/Fenster, Messwerte, Einstellungen, Import/Export |
| `src/scene.js` | 3D-Szene: Kanal, Werkstück, Sensoren, Farben, Kraft-/Auftriebspfeile, Kamera |
| `src/physics.js` | Luftdaten, Cp, Sensoren, Reynolds, Blockage, Widerstand, Auftrieb |
| `src/flowfield.js` | Hindernis-auflösendes Strömungsfeld (Potentialströmung + Nachlauf), GPU-Textur |
| `src/flow.js` | Stromlinien und Partikel (CPU/GPU) auf Basis des Feldes |
| `src/smoke.js` | Rauchfahnen: Advektion, Diffusion, Darstellung |
| `src/parts.js` | Bauteile, Hüllboxen, Rotationen, Verbund (Zusammenführen/Trennen) |
| `src/modelImport.js` | 3D-Modellimport (STL, OBJ, PLY, AMF, VRML, X3D, Collada) |
| `src/shape.js` | Kanalquerschnitte und -flächen |
| `src/snap.js` | Snap-In für Werkstücke und Sensoren |
| `src/params.js` | Parameterkatalog für Panel-Zuordnungen |
| `src/i18n.js` | Übersetzungsdatenbank Deutsch → Englisch |
| `src/format.js` | Zahlen-, Einheiten- und Volumenstromformatierung |
| `server.mjs` | Statischer Server für Dokploy mit CSP und `/healthz` |

---

## 2. Ansichten (UI-Landkarte)

Die Oberfläche besteht aus sechs Ebenen: **TopBar**, **3D-Bühne**, **Workspace (Panels/Fenster)**, **Dialoge**, **Statusleiste** und **Overlays**.

### 2.1 TopBar

| Element | Funktion | Details |
|---|---|---|
| Marke | `AEROLAB / WK–01 · Virtueller Windkanal` | reine Identität |
| **Ansicht** | Kameraansichten umschalten | `3/4`, `Seite`, `Front`, `Oben`, `Heck`, `Unten` · Tasten `1`–`6` |
| Live-Pille | `Simulation läuft` / `Simulation pausiert` | Statusanzeige mit Punkt |
| Umgebungs-Meta | Kanalmodus, Temperatur, Luftdruck, Beschleuniger-Badge | z. B. `Geschlossener Kanal · 20 °C · 1013 hPa · GPU` |
| **Pause / Fortsetzen** | Simulation anhalten/fortsetzen | Taste `Leertaste`, Knopftext wechselt |
| **Reset** | alle Parameter auf Voreinstellungen | Taste `R`, Laufzustand bleibt erhalten |
| **Einstellungen** | Dialog öffnen | Zahnrad |
| **Hilfe** | Hilfe-Dialog öffnen | Fragezeichen |

### 2.2 3D-Bühne

| Element | Inhalt / Funktion |
|---|---|
| Canvas | Three.js-Szene: Kanal, Werkstück, Sensoren, Strömung, Rauch, Pfeile |
| **HUD links** | `Prüfstand · WT–01 / <Kanalform>` · `Luftströmung →` |
| **HUD rechts** | `Messeebene · M–01 / <Geschwindigkeit>` |
| Objektlabel | `Werkstück` + Hüllmaß `L × B × T` |
| Abstandslabel | `Abstand` + tatsächliche Vorderkante in m |
| Quellenlabel | `Windquelle` + Düsen-Ø |
| Sensorlabels | Name **oder** Messwert; bei Platzmangel außen mit Führungslinie |
| Auswahl-HUD | `Ausgewählt B1/S1` + Bedienhinweis |
| **Farblegende** | Druck-Cp-Skala (min/max in Pa) + Kraftskala 0–100 % |
| **Ebenen-Dock** unten | 6 Schnellschalter: Strömung, Messmarken, Sensoren, Kanalhülle, Druckfarben, Kraftvektoren |
| Hinweis | `Ziehen dreht · Scrollen zoomt` |
| Ladeoverlay | `Aerodynamik wird initialisiert` + Statuszeile, Fortschrittsbalken |
| WebGL-Fehler | Overlay „3D-Darstellung nicht verfügbar“ mit Hinweis |
| Toast | kurze Statusmeldungen (ARIA `role=status`) |

### 2.3 Workspace, Panels und Fenster

| Element | Funktion |
|---|---|
| Workspace-Kopf | `Workspace / 01`, Titel des aktiven Panels, `Echtzeit`, Zahnrad, Minimieren |
| **Panel-Tabs** | umschalten zwischen Panels; horizontal scrollbar; Drag-out auf Desktop |
| Panel-Körper | scrollbar mit „Weitere Parameter ↓“-Hinweis |
| **Fenster** | ziehen am Kopf, skalieren am Eckgriff, minimieren, schließen, Z-Reihenfolge beim Anklicken |
| **Abgedockte Fenster** | eigene Tabs, eigener Titel, eigene Position/Größe, eigene Minimierung |
| Abschnitts-Überschriften | ein-/ausklappbar (je Sitzung) |
| Mobile/Tablet (≤ 1180 px) | gestapeltes Layout, Fenster nicht frei verschiebbar, Statusleiste kompakt |

### 2.4 Kameraansichten

| Taste | Ansicht | Beschreibung |
|---|---|---|
| `1` | 3/4 (hero) | perspektivische Übersicht von vorn links |
| `2` | Seite | Blick quer zur Strömung |
| `3` | Front | Blick gegen die Strömung |
| `4` | Oben | Draufsicht |
| `5` | Heck | Blick von hinten |
| `6` | Unten | Blick von unten (Kamera unter Werkstückbasis erlaubt) |

Zusätzlich freies Orbiten (Ziehen), Zoom (Scrollen), Grenzen: Abstand 2,0–18 m, Polarwinkel 0,12 π–0,88 π, kein Verschieben (Pan deaktiviert). Ansichtswechsel sind animiert (820 ms, ease-in-out).

### 2.5 Dialoge und Overlays

| Dialog | Inhalt |
|---|---|
| **Einstellungen** | 5 Bereiche: Allgemein, Panels, Fenster, Sensoren, Import/Export (Details in § 4.8) |
| **Hilfe** | 11 Erklärkarten, 8 Formeln, 6 Tastenkürzel, Modellhinweis |
| Ladeoverlay | Startphase, Statusmeldungen |
| WebGL-Fehler | falls kein Kontext erzeugt werden kann |
| Toast | kurzlebige Rückmeldungen (Import, Snap, Grenzen) |
| Noscript | Hinweis bei deaktiviertem JavaScript |

### 2.6 Statusleiste

| Bereich | Inhalt |
|---|---|
| links | Laufzustand (`Simulation läuft` / `Pausiert`), `WebGL · Three.js` |
| Mitte rechts | Tastenkürzel: Pause, Reset, Kamera, Bewegen, Drehen |
| **Messwerte** | `Staudruck` (groß), `Auftrieb` (mit ↑/↓ und Farbe), danach **Sensor 1 bis n** als Chips mit Pa-Werten (horizontal scrollbar) |

### 2.7 Responsive Verhalten

- **≤ 1180 px:** kompaktes Layout, Workspace und Bühne gestapelt, Fensterverwaltung eingeschränkt, Statusleiste 76 px hoch.
- **≤ 700 px:** mobile Feinabstimmung, größere Touch-Ziele, Tabs und Statuswerte horizontal scrollbar, Fenster gestapelt.
- Die Statusleiste bleibt in beiden Fällen sichtbar; Sensorwerte sind scrollbar, nie abgeschnitten.

---

## 3. Panels im Detail

Sieben eingebaute Panels (umbenennbar, positionierbar, ausblendbar, **nicht** löschbar) plus beliebig viele eigene Panels.

### 3.1 Windkanal (01)

| Bedienelement | Funktion | Bereich |
|---|---|---|
| Form | Rund, Quadrat, Sechseck, **Freies Gelände** | 4 Optionen |
| Durchmesser / Kanalweite D | lichte Weite bzw. Testbereich | 0,80–5,00 m, Schritt 0,01 |
| Statuszeile | aktuelle Form | – |

„Freies Gelände“ entfernt Kanalwände, Blockage-Korrektur und Wandinterferenz.

### 3.2 Simulation (02) — Strömung + Umgebung & Takt

| Bedienelement | Funktion | Bereich / Voreinstellung |
|---|---|---|
| Durchflussgeschwindigkeit v∞ | Anströmung | 0–70 m/s, Schritt 0,1 (Voreinstellung 22) |
| Entspricht | km/h-Anzeige | berechnet |
| Volumenstrom | v · Kanalfläche | berechnet |
| Temperatur | Lufttemperatur | −10 bis 50 °C, Voreinstellung 20 |
| Luftdruck | statischer Druck | 850–1100 hPa, Voreinstellung 1013 |
| **Zeitfaktor** | Simulationsgeschwindigkeit | 0,10–4,00 ×, Schritt 0,05, Voreinstellung 1,00 |
| Quick-Set | 0,25 / 0,50 / 1,00 / 2,00 × | Buttons |
| Luftdichte | aus Temperatur/Druck | Readout |
| Kinematische Zähigkeit | Sutherland | Readout |
| **Abtastrate** | Sensoren & Diagramm | 1–60 Hz, Voreinstellung 20 |
| Statuszeile | Temperatur | – |

### 3.3 Auswertung

| Element | Funktion | Details |
|---|---|---|
| Staudruck-Kachel | q∞ groß + Bogenzeiger | ½ ρ v_eff² |
| Korrigiert v_eff | effektive Anströmung | nach Blockage |
| Blockage-Korrektur | prozentualer Zuschlag | 1/(1−β) |
| **Drucksensoren** | Liste aller Sensoren | Druck in Pa, Cp, lokale Geschwindigkeit |
| Diagramm | Druckverlauf | 12-s-Fenster, min/max-Skala, farbige Linien |
| **Abgeleitete Größen** | 5 Kacheln | Reynolds-Zahl, Blockage, Widerstand (c_D), Volumenstrom, **Auftrieb/Abtrieb** mit Balken (c_L, α) |
| Blockage-Warnung | Hinweis ab β > 10 % | „Hohe Wandinterferenz“ |

### 3.4 Werkstücke

| Bedienelement | Funktion | Details |
|---|---|---|
| Bauteil-Tabs B1–B4 | Auswahl | Verbund zeigt „Verbund aus n Bauteilen“ |
| + Bauteil | neues Bauteil (max. 4) | im Verbund gesperrt |
| **Zusammenführen** | alle Bauteile → Werkstück 1 | ab 2 Bauteilen |
| **Trennen** | Verbund auflösen, Originalteile zurück | nur im Verbund |
| Hüllmaß L × B × T | umschließende Hüllbox | aus allen Bauteilen berechnet |
| Position (Abschnitt 04) | Abstand, Höhe, Querlage, Zentrieren, Vorderkante | siehe § 4.2 |
| Bauteil aktiv | in Aerodynamik berücksichtigen | Schalter |
| Form | Quader, Kugel, Zylinder, Kegel | 3D-Modell separat importierbar |
| 3D-Modell importieren | Datei-Dialog | STL, OBJ, PLY, AMF, VRML, X3D, Collada |
| Länge / Breite / Tiefe | Abmessungen | 0,05–2,00 m, Schritt 0,01 |
| Position X / Y / Z | Lage im Werkstück | −2,50 bis +2,50 m, Schritt 0,01 |
| Rotation X / Y / Z (aufklappbar) | Lagewinkel | −180° bis +180°, Schritt 1° |
| Bauteil entfernen | löscht das gewählte Bauteil | ab 2 Bauteilen |

### 3.5 Messpunkte

| Bedienelement | Funktion | Details |
|---|---|---|
| Sensor-Tabs S1–Sn | Auswahl | farbige Punkte |
| + Sensor / Entfernen | 1–12 Sensoren | – |
| Aktiv / Ausblenden | Messung bzw. Sichtbarkeit | mindestens ein aktiver Sensor |
| **Anzeige Name / Wert** | Beschriftungsmodus der 3D-Labels | Wert rutscht bei Platzmangel mit Führungslinie nach außen |
| Name | frei wählbar | max. 40 Zeichen |
| Farbe / Form / Schriftgröße | Darstellung | Kugel, Würfel, Diamant, Ring · 7–18 px |
| Rotation X/Y/Z | Ausrichtung des Sensorsymbols | −180° bis +180° |
| Sensor X/Y/Z | Position, lokal zum Werkstück | −2,50 bis +2,50 m |
| Sensoren auf Stirnfläche setzen | alle Sensoren vor die Frontfläche | – |
| Sensorliste | Live-Werte aller Sensoren | Pa + Cp + lokale Geschwindigkeit |

### 3.6 Anzeige

| Schalter | Wirkung |
|---|---|
| Strömung | Partikel, Stromlinien, Rauch ein/aus |
| Messmarken | Beschriftungen und Maßlinie |
| Sensoren | Messpunkte im 3D-Fenster |
| Kanalhülle | transparente Kanalwand |
| Verwirbelungen | Scherkraft-Einfärbung (qualitativ) |
| **Verwirbelungsfarbe** | Farbwähler für die Einfärbung |
| **Auftriebspfeil** | vertikaler Kraftpfeil am Werkstück |
| Druckfarben | Cp-Färbung der Oberfläche |
| Kraftvektoren | lokale Drucklastpfeile |
| Farblegende | Skalen-Overlay ein/aus |
| GPU-Beschleunigung | Partikel/Feld im Shader; bei Software-Renderern automatisch aus |

Zusätzlich: Statuszeile „GPU aktiv“ / „CPU-Modus“ mit Renderer-Name.

### 3.7 Visualisierungshilfen

| Bedienelement | Funktion | Details |
|---|---|---|
| Rauchfahnen-Tabs | Auswahl | max. 4 |
| + Rauchfahne / Entfernen | 1–4 Fahnen | – |
| Betriebsmodus | **Partikel** oder **Rauch** | Dichte Darstellung |
| Rauchfahne aktiv | ein/aus | – |
| Name | frei wählbar | – |
| Position X | Kanalrichtung | 0–8 m |
| Position Y / Z | vertikal / quer | ±2,50 m |
| Düsen-Durchmesser | Auslass | 0,5–20 cm, Schritt 0,1 |
| Intensität | Sichtbarkeit | 0–100 % |
| Farbe | Rauchfarbe | Farbwähler |
| Partikel-Länge (pro Fahne) | Länge der Fahne | 0,10–8,00 m, Schritt 0,10 |
| **Strömungslänge (global)** | Länge der Luftströmungsfahnen | 1–20 cm, Schritt 1 |

Hinweis im Panel: Rauch folgt dem berechneten Strömungsfeld um das Werkstück.

---

## 4. Funktionen im Detail

### 4.1 Kanal und Umgebung

- Vier Kanalformen; Durchmesser 0,8–5,0 m; freies Gelände ohne Wände.
- Kanalfläche, Volumenstrom und Blockage werden aus Form und Durchmesser berechnet.
- Luftdaten aus Temperatur und Druck (ideales Gas, Sutherland-Zähigkeit).
- Überschreitet das Werkstück den Querschnitt, erscheint ein Kollisionshinweis; Positionen werden begrenzt.

### 4.2 Werkstück-Editor

- Bis zu vier Bauteile: Quader, Kugel, Zylinder, Kegel, importiertes Modell.
- Jedes Bauteil: Größe, lokale Position, Rotation, Aktiv-Status, eigene Stirnfläche und aerodynamische Beiwerte.
- Hüllmaß und tatsächliche Vorderkante werden laufend ausgewiesen.
- **Zusammenführen** verschmilzt alle Bauteile zu **Werkstück 1** (ein Eintrag, ein Auswahlobjekt, gemeinsame Position/Rotation); die Kinder bleiben intern erhalten, damit Strömung, Widerstand und Auftrieb weiter je Körper berechnet werden. Größen- und Formauswahl sind im Verbund gesperrt.
- **Trennen** stellt die ursprünglichen Bauteile mit Form, Größe, Lage, Rotation und Aktiv-Status wieder her; ein zwischenzeitlich verschobener oder gedrehter Verbund wird in die Einzelteile übernommen.
- Der Verbund überlebt Speichern, Neuladen und JSON-Export/Import.

**Werkstückposition (Abschnitt „Position“ im Panel)**

| Bedienelement | Funktion | Bereich |
|---|---|---|
| Zentrieren | setzt Höhe und Querlage auf 0 | Schaltfläche |
| Abstand zur Windquelle | Werkstück-Ursprung → Düse | 0,15 m bis Kanalende − 0,35 m − Hülllänge, Schritt 0,01 (Standard 2,80 m) |
| Vorderkante tatsächlich | reale Anströmkante des Werkstücks | Readout |
| Höhe Y | vertikale Lage der Bezugsebene | ±(Kanalradius − 0,04 m − Hüllausdehnung), Schritt 0,01 (Standard +0,10 m) |
| Querlage Z | horizontale Lage quer zur Strömung | wie Höhe (Standard 0,00 m) |

### 4.3 Objektmanipulation, Auswahl und Snap-In

| Aktion | Bedienung |
|---|---|
| Auswählen | Klick auf Werkstück oder Sensor (auch einzelnes Kind eines Verbunds wählt Werkstück 1) |
| Bewegen | linke Maustaste ziehen; Pfeiltasten 0,01 m, mit Shift 0,05 m |
| Drehen | linke + rechte Maustaste bzw. rechte Maustaste ziehen; W/S/A/D/Q/E in 5°-Schritten (Shift 15°) |
| Kamera | Ziehen auf freier Fläche dreht, Scrollen zoomt |
| Abwählen | Klick ins Leere |
| Snap-In | rastet bis 5 cm an Werkstückoberflächen bzw. Sensoren ein; Abstand einstellbar, abschaltbar |

### 4.4 Sensoren und Messwerte

- Bis zu 12 frei positionierbare Sensoren mit Name, Farbe, Form, Schriftgröße und Rotation.
- Messgrößen je Sensor: **Druck Δp in Pa**, **Cp**, **lokale Geschwindigkeit**; Statusleiste zeigt alle Sensoren live.
- Druckfeld: geglättete Cp-Hüllkurve um das Werkstück, überlagert mit blockabhängiger Anströmung und dynamischer Turbulenz.
- Diagramm: 12-Sekunden-Fenster, Abtastrate 1–60 Hz, automatische Skalierung mit Min/Max-Beschriftung.
- Beschriftungsmodus Name/Wert mit Führungslinien; „Sensoren auf Stirnfläche setzen“ als Schnellaktion.

### 4.5 Aerodynamik und Auswertung

- **Staudruck** q = ½ ρ v_eff², **Druckbeiwert** Cp = Δp/q, **Reynolds** Re = v L / ν.
- **Blockage** β = projizierte Stirnfläche / Kanalfläche; Korrektur v_eff = v/(1−β), gedeckelt bei β = 45 %; Warnung ab 10 %.
- **Widerstand** F = q · Σ c_D,i · A_i, Beiwerte: Quader 1,05 · Kugel 0,47 · Zylinder 1,00 · Kegel 0,50 · Import 0,90.
- **Auftrieb/Abtrieb** L = q · c_L · A mit c_L = c_L,max · sin 2α; c_L,max: Quader 0,62 · Kugel 0 · Zylinder 0,30 · Kegel 0,28 · Import 0,66. Positiv = Auftrieb (Pfeil grün), negativ = Abtrieb (Pfeil orange).
- **Volumenstrom** v · Kanalfläche.
- Alle Kacheln live in der Auswertung, der Statusleiste und als Panel-Parameter verfügbar.

### 4.6 Strömungsvisualisierung und Rauchfahnen

- Hindernis-auflösendes Strömungsfeld: Laplace-Gleichung für das Störpotential um die tatsächliche Geometrie (Undurchdringlichkeitsbedingung, Wandhaftung), überlagert mit Rezirkulation, Impulsdefizit und instationärer Querströmung im Nachlauf.
- Luftströmung und Rauch nutzen **dasselbe** Feld; Rauch umströmt das Werkstück und mischt sich im Nachlauf turbulent durch.
- Rauchfahnen: Partikel- oder Rauchmodus, Position, Düsendurchmesser, Intensität, Farbe, Länge pro Fahne.
- Globale Strömungslänge 1–20 cm; Verwirbelungsfärbung als qualitativer Scherkraft-Indikator.
- GPU-Pfad integriert das Feld als Volumentextur im Vertex-Shader; auf Software-Renderern automatisch CPU-Fallback.

### 4.7 Anzeigeebenen

Zehn unabhängige Schalter (Strömung, Messmarken, Sensoren, Kanalhülle, Verwirbelungen, Auftriebspfeil, Druckfarben, Kraftvektoren, Farblegende, GPU) plus Farbwähler für die Verwirbelungsfarbe. Die Ebenen-Dockleiste bietet sechs Schnellzugriffe.

### 4.8 Einstellungen (Dialog)

**Allgemein**

| Feld | Werte | Voreinstellung |
|---|---|---|
| Sprache | Deutsch / English | Deutsch |
| Zahlensystem | Metrisch (m, cm); Zoll deaktiviert („folgt“) | Metrisch |
| Detaillevel | Low / Medium / High / Ultra | Medium (nur Medium aktiv) |
| Schriftgröße Überschriften | 80–160 %, Schritt 5 | 100 % |
| Schriftgröße Text | 80–160 %, Schritt 5 | 100 % |
| Schriftgröße Werte | 80–160 %, Schritt 5 | 100 % |
| Snap-In | Schalter | an |
| Snap-Entfernung | 0–5 cm, Schritt 0,1 | 2,5 cm |

Hinweis: Die drei Schriftgrößen wirken getrennt auf Überschriften, Fließtexte und Messwerte in Panels, Tabs, Dialogen und Statusleiste.

**Panels**

| Feld | Wirkung |
|---|---|
| + Panel | neues eigenes Panel |
| Panel-Tabs | Auswahl |
| Name | frei wählbar |
| Sichtbar | ein/aus |
| Fensterposition X/Y | Position des zugehörigen Fensters |
| Alle Objekte | Parameterkatalog mit ~140 zuordenbaren Werten in Gruppen (Einstellungen, Windkanal, Simulation, Visualisierungshilfen, Testobjekt, Werkstück B1–B4, Sensoren) |
| Panel löschen | nur eigene Panels |

**Fenster**

| Feld | Wirkung |
|---|---|
| + Fenster | neues eigenes Fenster |
| Fenster-Tabs | Auswahl (Hauptfenster nicht löschbar) |
| Name | frei wählbar (Hauptfenster fest) |
| Sichtbar | ein/aus |
| Links / Oben | Position in px |
| Breite / Höhe | px (min. 280 × 180, max. 1200 × 2000; „auto“ möglich) |
| Panels in diesem Fenster | exklusive Zuordnung per Checkbox |
| Fenster schließen | nur eigene Fenster; Panels wandern ins Hauptfenster |

**Sensoren**

| Feld | Wirkung |
|---|---|
| + Sensor | neuer Sensor (max. 12) |
| Sensor-Tabs | Auswahl |
| Name | frei wählbar |
| Aktiv / Ausgeblendet | Messung / Sichtbarkeit |
| Farbe | Farbwähler |
| Form | Kugel, Würfel, Diamant, Ring |
| Schriftgröße | 7–18 px |
| Position X/Y/Z | lokal zum Werkstück |
| Rotation X/Y/Z | Ausrichtung |
| Sensor löschen | ab 2 Sensoren |

**Import / Export**

| Element | Wirkung |
|---|---|
| Alles (Testaufbau) | alle vier Bereiche |
| Einstellungen / Panels & Fenster / Objekte / Sensoren | einzelne Bereiche |
| Exportieren | JSON in Textfeld + Download `aerolab-testaufbau-JJJJ-MM-TT.json` |
| Importieren | liest Textfeld, prüft Format `aerolab.windkanal.testaufbau` |
| Datei wählen | JSON-Datei laden |
| Statuszeile | Rückmeldung zu Export/Import |

### 4.9 Import und Export

- **JSON-Testaufbau:** Formatkennung, Version 3, Zeitstempel, optional Einstellungen, Panels + Fensterlayout + Z-Reihenfolge, Objekte (Bauteile inkl. Verbund, Werkstückposition, Rauchfahnen), Sensoren. Import übernimmt nur die ausgewähl