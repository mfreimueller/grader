# Grader

Eine lokale Notenverwaltung für das österreichische Schulsystem. Grader unterstützt Lehrerinnen
und Lehrer bei der Leistungsbeurteilung gemäß der **Leistungsbeurteilungsverordnung (LBVO)** –
komplett offline, alle Daten bleiben auf dem eigenen Rechner.

## Funktionen

- **Schüler, Klassen und Kurse verwalten** – über mehrere Schuljahre hinweg, inklusive Zusatzinformationen
  pro Schüler und dem Klonen von Kursprofilen für ein neues Schuljahr.
- **Kurs-Workspace** – Sitzungen anlegen, Leistungen pro Schüler erfassen und Beurteilungsarten
  (z. B. „Mitarbeit", „Schularbeit") mit eigener Gewichtung konfigurieren.
- **Sitzungsraster** – eine aufgeklappte Sitzung zeigt ein Excel-ähnliches Raster (Schüler × Leistungen).
  Bedienung per Tastatur: Pfeiltasten navigieren, `Enter` bearbeitet (Punkte direkt, Mitarbeit per Auswahl),
  `+` `~` `-` setzen das Symbol, `Entf` setzt zurück, `Shift+F10` oder Rechtsklick öffnet das Menü (Notiz,
  Ergebnis zurücksetzen, spontane Leistung löschen mit „Rückgängig“). Das `+` im Spaltenkopf legt eine
  Leistung für alle an, das `+` am Zeilenende eine spontane Leistung für einen Schüler. Über die Checkbox
  „Anw.“ lassen sich Schüler als abwesend markieren (Zellen werden gesperrt; die Berechnung bleibt unverändert).
  Mit dem Notiz-Symbol neben dem Namen lässt sich zu jedem Schüler eine allgemeine Notiz zur Sitzung festhalten
  (z. B. „beteiligt sich nicht“), ohne dafür eine Leistung anzulegen; sie fließt nicht in die Berechnung ein.
- **Beurteilungslogik nach LBVO** – gewichtete, rezenzbasierte Berechnung der Gesamtnote je Kurs.
  Die berechnete Note dient als Orientierung; die Endnote wird von der Lehrperson manuell vergeben.
- **Berichte** – PDF-Berichte (Voll- oder Kurzversion), AsciiDoc-Ausgabe sowie CSV-Export.
- **Papierkorb** – Soft-Delete statt hartem Löschen: versehentlich gelöschte Einträge sind
  wiederherstellbar.
- **CSV-Import** – Schülerlisten lassen sich bequem aus CSV-Dateien importieren.
- **Kurs-Teilnehmer** – Wird eine Klasse in Gruppen geteilt, legt der Tab „Schüler“ fest, wen die Lehrperson im
  Kurs unterrichtet. Nicht ausgewählte Schüler verschwinden aus Beurteilung, Sitzungen und
  Berichten; bereits erfasste Leistungen bleiben erhalten.
- **Schüler-Export** – Der Tab „Schüler“ exportiert die unterrichteten Schüler eines Kurses als CSV (z. B. für das
  Glücksrad „Wheel of Fortune“).
- **Schuljahreswechsel** – alle Klassen auf einmal ins neue Schuljahr übernehmen (z. B. 4EHIF → 5EHIF),
  Abgänger entfernen und auf Wunsch alle Kurse archivieren.
- **Plugins** – kleine Werkzeuge, die sich aus einem Kurs heraus starten lassen und in einer Sandbox laufen. Mitgeliefert
  wird die **Zufallsauswahl**, die Schüler am Spielautomaten oder Glücksrad aufruft und die Mitarbeit direkt als
  spontane Leistung einträgt. Eigene Plugins lassen sich in einen Ordner legen und nach Zustimmung einschalten, siehe
  [docs/plugins.md](docs/plugins.md).
- **Gradeflow** – KI-gestützte Beurteilung von Abgaben (Moodle-Ordner) mit Claude Code. Namen werden vorher
  pseudonymisiert, das Ergebnis wird in einer Übersicht geprüft, bevor etwas gespeichert wird. Eigene Bewertungs-Skills
  sind möglich, siehe [docs/gradeflow.md](docs/gradeflow.md).
- **MCP-Server** – optionaler, lokaler Server, der KI-Agenten einen gelesenen Zugriff auf die
  Notendaten ermöglicht.

## Technologien

| Bereich | Technologie |
|---|---|
| Desktop-Framework | [Electron](https://www.electronjs.org/) |
| UI | [Vue 3](https://vuejs.org/), [Vue Router](https://router.vuejs.org/), [Vite](https://vitejs.dev/) |
| Sprache | TypeScript (strenger Modus) |
| Datenbank | SQLite ([better-sqlite3](https://github.com/WiseLibs/better-sqlite3)), lokal & offline |
| Berichte | [PDFKit](https://pdfkit.org/), AsciiDoc |
| Updates | electron-updater |

## Lokale Daten & Datenschutz

Grader ist eine **Local-First**-Anwendung: Alle Schüler-, Noten- und Kursdaten liegen ausschließlich
in einer lokalen SQLite-Datenbank auf Ihrem Rechner. Es gibt keine Konten, keine Cloud-Synchronisation
und keine Serverkommunikation (ausgenommen die optionale Update-Prüfung). Damit eignet sich Grader
auch für personenbezogene Schülerdaten ohne Abhängigkeit von Drittanbietern.

## Datenbank & Schuljahr

**Datenbank öffnen:** Unter *Datei → Datenbank öffnen…* (Cmd/Strg+O) oder in den Einstellungen lässt sich
eine vorhandene Datenbankdatei auswählen. Grader prüft die Datei, merkt sich den Pfad und startet neu.
„Neue Datenbank…“ in den Einstellungen legt an einem frei wählbaren Ort eine neue Datei an.
Die Reihenfolge, in der der Datenbankpfad ermittelt wird: Einstellungen (`settings.json`) →
`--db-path=…` → Umgebungsvariable `GRDR_DB_PATH` → Standardpfad im Benutzerdatenordner. Sobald in den
Einstellungen ein Pfad gespeichert ist, hat er Vorrang vor Kommandozeile und Umgebungsvariable.

**Empfohlener Ablauf zum Schuljahresbeginn:** Datenbankdatei des alten Jahres kopieren, die Kopie in Grader
öffnen und unter *Klassen → Schuljahreswechsel* die Klassen umbenennen bzw. Abgänger entfernen. Mit der
Option „Alle Kurse archivieren“ beginnt das neue Jahr ohne Kurse und Noten, die Schüler bleiben erhalten.
Das alte Jahr bleibt unverändert in der ursprünglichen Datei (z. B. für Einsprüche).

**Klassen löschen:** Eine gelöschte Klasse wandert samt ihrer Schüler und Kurse in den Papierkorb und wird
von dort auch gemeinsam wiederhergestellt.

## Entwicklung

### Voraussetzungen

- [Node.js](https://nodejs.org/) 20 oder neuer
- npm

### Erste Schritte

```bash
npm install     # installiert Abhängigkeiten (führt patch-package aus)
npm run dev     # baut und startet Grader im Entwicklungsmodus
```

Optional können Sie die Datenbank mit Beispieldaten füllen:

```bash
npm run seed
```

### Skripte

| Befehl | Beschreibung |
|---|---|
| `npm run dev` | Anwendung bauen und im Entwicklungsmodus starten |
| `npm run build` | TypeScript, Renderer und mitgelieferte Plugins bauen |
| `npm run build:plugins` | Nur die mitgelieferten Plugins nach `build/plugins` bauen |
| `npm run start` | Gebauten Build starten |
| `npm test` | Unit- und Integrationstests (Jest) ausführen |
| `npm run test:watch` | Tests im Watch-Modus |
| `npm run test:e2e` | End-to-End-Tests (Playwright) |
| `npm run lint` | ESLint ausführen |
| `npm run typecheck` | TypeScript-Typen für Main-, Renderer-Prozess und Plugins prüfen |
| `npm run package` | Installierbares Paket bauen (electron-builder) |
| `npm run build:win` | Windows-Installer (NSIS) via Docker bauen (kein Wine nötig) |
| `npm run deploy` | Versionierung und Veröffentlichung (siehe `scripts/deploy.sh`) |

### Tests

Das Projekt folgt Test-Driven-Development. Die Testsuite deckt ab:

- **Unit-Tests** für die Domänenlogik (Notenberechnung, Wertobjekte, Entitäten)
- **Integrationstests** für die Infrastruktur (SQLite-Repositories) und Anwendungsdienste
- **E2E-Tests** für zentrale Benutzerabläufe, darunter das Plugin-System und die Zufallsauswahl. Sie starten die echte
  Anwendung und brauchen dafür die Electron-Variante von `better-sqlite3`
  (`npx electron-rebuild -f -w better-sqlite3 && npm run build && npm run test:e2e`); die Jest-Tests brauchen die
  Node-Variante (`npm rebuild better-sqlite3`).

## MCP-Server

Grader kann einen lokalen [Model Context Protocol (MCP)](https://modelcontextprotocol.io/)-Server
starten, über den KI-Assistenten auf die Notendaten zugreifen können. Der Server ist standardmäßig
deaktiviert und wird über die Einstellungen aktiviert (Port konfigurierbar). Er läuft ausschließlich
lokal und gewährt schreibgeschützten Zugriff.

## Lizenz

Grader steht unter der [PolyForm Noncommercial License 1.0.0](LICENSE). Nicht-kommerzielle Nutzung ist erlaubt, auch durch Schulen und Lehrkräfte. Für kommerzielle Nutzung braucht es eine Erlaubnis: Kontakt über das GitHub-Profil des Repository-Inhabers. Ältere Versionen bleiben unter der Lizenz, unter der sie veröffentlicht wurden (vor diesem Lizenzwechsel: MIT).

## Rechtlicher Hinweis

Grader unterstützt die Leistungsbeurteilung gemäß LBVO, ersetzt jedoch nicht die fachliche und
rechtliche Verantwortung der Lehrperson. Berechnete Noten sind als Orientierung zu verstehen; die
Endbeurteilung liegt in der Verantwortung der unterrichtenden Lehrperson.
