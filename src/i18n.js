// Übersetzungsdatenbank Deutsch → Englisch. Schlüssel sind die deutschen Bezugszeichen.
const DE = {
  "Windkanal": "Wind tunnel", "Simulation": "Simulation", "Auswertung": "Analysis", "Werkstücke": "Workpieces", "Messpunkte": "Measuring points",
  "Anzeige": "Display", "Visualisierungshilfen": "Visualization aids", "Position": "Position", "Form": "Shape",
  "Durchmesser / Kanalweite D": "Diameter / tunnel width D", "Status": "Status", "Durchflussgeschwindigkeit v∞": "Free-stream velocity v∞",
  "Entspricht": "Equivalent to", "Volumenstrom": "Volume flow", "Temperatur": "Temperature", "Luftdruck": "Air pressure",
  "Zeitfaktor": "Time factor", "Luftdichte": "Air density", "Kinematische Zähigkeit": "Kinematic viscosity", "Abtastrate": "Sample rate",
  "Staudruck": "Dynamic pressure", "Korrigiert v_eff": "Corrected v_eff", "Blockage-Korrektur": "Blockage correction",
  "Drucksensoren": "Pressure sensors", "Diagramm": "Chart", "Abgeleitete Größen": "Derived quantities", "Reynolds-Zahl": "Reynolds number",
  "Blockage": "Blockage", "Widerstand": "Drag", "Auftrieb / Abtrieb": "Lift / Downforce", "Bauteil": "Part", "Bauteil aktiv": "Part active",
  "Länge": "Length", "Breite": "Width", "Tiefe": "Depth", "Höhe": "Height", "Quelle": "Source", "Quader": "Box", "Kugel": "Sphere",
  "Zylinder": "Cylinder", "Kegel": "Cone", "Import": "Import", "Verbund": "Compound", "Werkstück": "Workpiece", "Werkstück 1": "Workpiece 1",
  "Sensor": "Sensor", "Rauchfahne": "Smoke plume", "Aktiv": "Active", "Ausblenden": "Hide", "Name": "Name", "Farbe": "Colour",
  "Schriftgröße": "Font size", "Rotation X": "Rotation X", "Rotation Y": "Rotation Y", "Rotation Z": "Rotation Z", "Sensor X": "Sensor X",
  "Sensor Y": "Sensor Y", "Sensor Z": "Sensor Z", "Position X": "Position X", "Position Y": "Position Y", "Position Z": "Position Z",
  "Position X / Y / Z": "Position X / Y / Z", "Sensoren auf Stirnfläche setzen": "Place sensors on front face",
  "Anzeige Name / Wert": "Label name / value", "Sensorliste": "Sensor list", "Druck Δp": "Pressure Δp", "Lokale Geschwindigkeit": "Local velocity",
  "Strömung": "Flow", "Messmarken": "Measurement marks", "Sensoren": "Sensors", "Kanalhülle": "Tunnel shell", "Verwirbelungen": "Vortices",
  "Verwirbelungsfarbe": "Vortex colour", "Auftriebspfeil": "Lift arrow", "Druckfarben": "Pressure colours", "Kraftvektoren": "Force vectors",
  "Farblegende": "Colour legend", "GPU-Beschleunigung": "GPU acceleration", "Betriebsmodus": "Operating mode", "Rauchfahne aktiv": "Plume active",
  "Düsen-Durchmesser": "Nozzle diameter", "Intensität": "Intensity", "Partikel-Länge": "Particle length", "Strömungslänge": "Flow length",
  "Allgemein": "General", "Sprache": "Language", "Deutsch": "German", "English": "English", "Zahlensystem": "Unit system", "Metrisch": "Metric",
  "Detaillevel": "Detail level", "Niedrig": "Low", "Mittel": "Medium", "Hoch": "High", "Ultra": "Ultra",
  "Schriftgröße Überschriften": "Heading font size", "Schriftgröße Text": "Text font size", "Schriftgröße Werte": "Value font size",
  "Snap-In": "Snap-in", "Snap-Entfernung": "Snap distance", "Panels": "Panels", "Fenster": "Windows", "Import / Export": "Import / export",
  "Einstellungen": "Settings", "Hilfe": "Help", "Ansicht": "View", "Seite": "Side", "Front": "Front", "Oben": "Top", "Heck": "Rear",
  "Unten": "Bottom", "Simulation läuft": "Simulation running", "Simulation pausiert": "Simulation paused", "Pause": "Pause", "Fortsetzen": "Resume",
  "Reset": "Reset", "Geschlossener Kanal": "Closed tunnel", "Freies Gelände": "Free field", "Rund": "Round", "Quadrat": "Square",
  "Sechseck": "Hexagon", "Windquelle": "Wind source", "Abstand": "Distance", "Ausgewählt": "Selected", "Zentrieren": "Centre",
  "Zusammenführen": "Merge", "Trennen": "Split", "Entfernen": "Remove", "+ Bauteil": "+ Part", "+ Sensor": "+ Sensor", "+ Rauchfahne": "+ Plume",
  "+ Panel": "+ Panel", "+ Fenster": "+ Window", "Sichtbar": "Visible", "Panel löschen": "Delete panel", "Fenster schließen": "Close window",
  "Exportieren": "Export", "Importieren": "Import", "Datei wählen": "Choose file", "Alles (Testaufbau)": "Everything (test setup)",
  "Objekte": "Objects", "Einstellungen / Panels & Fenster / Objekte / Sensoren": "Settings / panels & windows / objects / sensors",
  "Workspace": "Workspace", "Echtzeit": "Real time", "Minimieren": "Minimise", "Schließen": "Close", "Weitere Parameter ↓": "More parameters ↓",
  "Ziehen dreht · Scrollen zoomt": "Drag rotates · Scroll zooms", "Aerodynamik wird initialisiert": "Initialising aerodynamics",
  "3D-Darstellung nicht verfügbar": "3D view not available", "Staudruck (q∞)": "Dynamic pressure (q∞)", "Kraft 0–100 %": "Force 0–100 %",
  "Luftströmung": "Air flow", "Prüfstand": "Test rig", "Messeebene": "Measuring plane", "Geschwindigkeit": "Velocity", "GPU aktiv": "GPU active",
  "CPU-Modus": "CPU mode", "WebGL · Three.js": "WebGL · Three.js", "Pausiert": "Paused", "Tastenkürzel": "Keyboard shortcuts", "Kamera": "Camera",
  "Bewegen": "Move", "Drehen": "Rotate", "Druckverlauf": "Pressure history", "Re": "Re", "c_D": "c_D", "c_L": "c_L", "α": "α",
  "Hohe Wandinterferenz": "High wall interference",
  "Kollision: Werkstück überschreitet den Kanalquerschnitt": "Collision: workpiece exceeds tunnel cross-section", "Verbund aus": "Compound of",
  "Bauteilen": "parts", "Werkstück-Editor": "Workpiece editor", "Messwert": "Reading", "Name / Wert": "Name / value", "Partikel": "Particles",
  "Rauch": "Smoke", "Modell importieren": "Import model", "Modell": "Model", "Bauteil entfernen": "Remove part", "Sensor entfernen": "Remove sensor",
  "Rauchfahne entfernen": "Remove plume", "Snap": "Snap", "Grenzen erreicht": "Limit reached", "Einstellungen zurückgesetzt": "Settings reset",
  "Importiert": "Imported", "Exportiert": "Exported", "Ungültiges Format": "Invalid format", "Umgebung & Takt": "Environment & timing",
  "Druck": "Pressure", "Geschwindigkeit (lokal)": "Velocity (local)", "Cp": "Cp", "Pa": "Pa", "m/s": "m/s", "m": "m", "s": "s", "Hz": "Hz", "%": "%",
  "°": "°", "hPa": "hPa", "°C": "°C", "cm": "cm", "×": "×", "m²": "m²", "m³/s": "m³/s", "N": "N", "px": "px", "kg/m³": "kg/m³", "m²/s": "m²/s",
  "Mio.": "M", "Maßstab": "Scale", "Blockage-Korrektur (Zuschlag)": "Blockage correction (surcharge)", "Sensorliste leer": "No sensors",
  "Hinzufügen": "Add", "Ja": "Yes", "Nein": "No", "Ein": "On", "Aus": "Off", "Folgt": "Follows", "folgt": "follows", "Auto": "Auto",
  "Breite / Höhe": "Width / height", "Links / Oben": "Left / top", "Panels in diesem Fenster": "Panels in this window",
  "Alle Objekte": "All objects", "Testobjekt": "Test object", "Sensor-Tabs": "Sensor tabs", "Fenster-Tabs": "Window tabs",
  "Panel-Tabs": "Panel tabs", "Werkstückposition": "Workpiece position", "Abstand zur Windquelle": "Distance to wind source",
  "Vorderkante tatsächlich": "Actual leading edge", "Höhe Y": "Height Y", "Querlage Z": "Lateral position Z", "Hüllmaß": "Bounding size",
  "Simulation starten": "Start simulation", "Simulation anhalten": "Pause simulation", "Alle Parameter auf Voreinstellungen": "Reset all parameters",
  "Dialog schließen": "Close dialog", "Kanalende": "Tunnel end", "Düse": "Nozzle", "Düsen-Ø": "Nozzle Ø", "Werkstückfläche": "Workpiece surface",
  "Sensoren (0–12)": "Sensors (0–12)", "Sensoren auf Stirnfläche": "Sensors on front face", "Hinweis": "Note",
  "Rauch folgt dem berechneten Strömungsfeld um das Werkstück.": "Smoke follows the computed flow field around the workpiece.", "Formen": "Shapes",
  "Kugel, Würfel, Diamant, Ring": "Sphere, cube, diamond, ring", "Simulationstakt": "Simulation timing", "Kanalform": "Tunnel shape",
  "Messmarken und Maßlinie": "Measurement marks and scale", "Druckfarben (Cp)": "Pressure colours (Cp)",
  "Kraftvektoren (Drucklast)": "Force vectors (pressure load)", "Strömung (Partikel, Stromlinien, Rauch)": "Flow (particles, streamlines, smoke)",
  "Hilfe & Formeln": "Help & formulas", "Über AEROLAB": "About AEROLAB", "Tastatur": "Keyboard", "Maus": "Mouse", "Formel": "Formula",
  "Formeln": "Formulas", "Werkstück (Bauteile)": "Workpiece (parts)", "Bauteile (max. 4)": "Parts (max. 4)",
  "Sensoren (max. 12)": "Sensors (max. 12)", "Rauchfahnen (max. 4)": "Smoke plumes (max. 4)", "Kanalformen": "Tunnel shapes", "Reynolds": "Reynolds",
  "Auftrieb": "Lift", "Abtrieb": "Downforce", "Druckbeiwert": "Pressure coefficient", "Strömungsfeld": "Flow field",
  "Grenzschicht": "Boundary layer", "Nachlauf": "Wake", "Turbulenz": "Turbulence", "Modellhinweis": "Model note", "Näherung": "Approximation",
  "Näherungen": "Approximations", "Gültigkeit": "Validity", "Luft als ideales Gas": "Air as ideal gas", "Sutherland": "Sutherland",
  "Unsicherheit": "Uncertainty", "Sensoren messen": "Sensors measure", "Strömung um das Werkstück": "Flow around the workpiece",
  "Werkstück 1 ist die Bezeichnung für den Verbund": "Workpiece 1 is the name of the compound", "Anzeige-Optionen": "Display options",
  "Export-Format": "Export format", "JSON": "JSON", "Formatkennung": "Format identifier", "Version": "Version", "Zeitstempel": "Timestamp",
  "Einstellungen (optional)": "Settings (optional)", "Layout": "Layout", "Z-Reihenfolge": "Z-order", "Rauchfahnen": "Smoke plumes",
  "Einstellungen übernommen": "Settings applied", "Snap-In (Werkstücke/Sensoren)": "Snap-in (workpieces/sensors)", "GPU-Pfad": "GPU path",
  "CPU-Fallback": "CPU fallback", "Software-Renderer": "Software renderer", "Renderer": "Renderer", "Stromlinien": "Streamlines",
  "Strömungslänge (global)": "Flow length (global)", "Partikel-Länge (pro Fahne)": "Particle length (per plume)",
  "Düsen-Durchmesser (Auslass)": "Nozzle diameter (outlet)", "Sichtbarkeit": "Visibility", "Rauchfarbe": "Smoke colour",
  "Verbund": "Compound", "Werkstück 1 ist die Bezeichnung für den Verbund": "Workpiece 1 is the name of the compound", "Sensoren auf Stirnfläche": "Sensors placed on the front face", "Ziehen bewegt · rechte Maustaste dreht · Pfeiltasten 0,01 m": "Drag moves · right mouse button rotates · arrow keys 0.01 m", "Modell importiert": "Model imported", "Import fehlgeschlagen": "Import failed", "Zellmaske": "mask"
};

const dict = new Map(Object.entries(DE));

export function translate(text, lang) {
  if (lang === "en") return dict.get(text) ?? text;
  return text;
}

export function hasTranslation(text) {
  return dict.has(text);
}

export function tNumber(value, lang, digits) {
  return value;
}

export const I18N_KEYS = Object.freeze(Object.keys(DE));
