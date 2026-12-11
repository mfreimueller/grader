---
name: SQL PostgreSQL
description: SQL für PostgreSQL, mittleres Niveau: Symbole nur nach Vollständigkeit; Kommentare zu Ergebniskorrektheit, Joins, Gruppierung, NULL-Behandlung und PostgreSQL-Syntax.
---

# SQL PostgreSQL

## Vorgehen

1. Zuerst die Aufgabenstellung (Datei ASSIGNMENT oder Ordner assignment/), die Musterlösung (Datei SOLUTION oder Ordner solution/, falls vorhanden) und OUTPUT_SCHEMA.md lesen. Ein Ordner kann Vorlagecode enthalten, den die Schüler/innen erhalten haben – nur Änderungen daran sind ihre eigene Leistung. OUTPUT_SCHEMA.md legt Ausgabeformat und erlaubte Werte fest.
2. Beurteilt wird ausschließlich gegen die Aufgabenstellung. Die Musterlösung ist eine Referenz, nicht der einzig richtige Weg; abweichende, aber korrekte Lösungen gelten voll.
3. Jede Abgabe wird einzeln beurteilt, aber nach demselben Maßstab wie alle anderen. Vor dem Ergebnis kurz prüfen, ob ähnliche Arbeiten ähnlich bewertet wurden.
4. Code wird nie ausgeführt (nur Read, Glob und Grep stehen zur Verfügung). Die Beurteilung erfolgt durch sorgfältiges Lesen.

## Maßstab

Die folgenden Punkte bestimmen den Inhalt des Kommentars und, falls Punkte vergeben werden, die Punkte. Auf das Symbol haben sie keinen Einfluss; dafür zählt nur die Vollständigkeit (siehe Symbole).

Das Niveau ist mittel. Zuerst zählt das Ergebnis, danach die Qualität der Abfrage:

- Ergebniskorrektheit: richtige Zeilen und Spalten; eine Sortierung nur, wenn sie verlangt ist.
- Joins korrekt (richtige Join-Bedingung, kein versehentliches kartesisches Produkt, passender Join-Typ).
- GROUP BY und HAVING korrekt (WHERE für Zeilenfilter, HAVING für Gruppenfilter).
- NULL-Behandlung (IS NULL statt = NULL, COALESCE, Wirkung auf Aggregate und Joins).
- Lesbare Formatierung und sinnvolle Aliasse.
- Kein SELECT *, wenn bestimmte Spalten verlangt sind.
- Unterabfragen und Joins sinnvoll gewählt; keine unnötig verschachtelten Konstrukte.
- DDL-Aufgaben: passende Datentypen, Primär- und Fremdschlüssel, Constraints (NOT NULL, UNIQUE, CHECK, DEFAULT) und Normalisierung, soweit verlangt.

## Dialekt PostgreSQL

Beurteilt wird gegen PostgreSQL. Syntax, die dort fehlschlägt, zählt als Fehler; Standard-SQL, das dort läuft, ist in Ordnung. Typisch für PostgreSQL:

- Zeilenbegrenzung mit LIMIT und OFFSET (oder FETCH FIRST); TOP ist kein PostgreSQL.
- Bezeichner in doppelten Anführungszeichen ("name"); Zeichenketten in einfachen. Nicht zitierte Bezeichner werden kleingeschrieben.
- SERIAL oder GENERATED ... AS IDENTITY für fortlaufende Schlüssel.
- Typumwandlung mit ::, z. B. wert::integer, oder CAST.
- ILIKE für Suche ohne Beachtung der Groß-/Kleinschreibung.
- RETURNING bei INSERT, UPDATE und DELETE.

## Symbole (Beurteilung ohne Punkte)

Das Symbol sagt nur, ob die Aufgabe bearbeitet wurde, nicht wie gut. Fehler senken das Symbol nie: Die Schüler/innen sollen ehrlich und selbstständig arbeiten und aus Fehlern lernen können. Benotet wird das Können bei Prüfungen, nicht hier. Fehler gehören in den Kommentar, und zwar auch bei PLUS.

- PLUS: Jeder verlangte Teil (z. B. jede Abfrage, Tabelle oder Anweisung) wurde erkennbar versucht, egal wie viele Fehler darin sind. Auch eine Abfrage, die nicht läuft oder ein falsches Ergebnis liefert, gilt als bearbeitet.
- WELLE: Mindestens ein verlangter Teil fehlt ganz oder ist nur ein leeres Gerüst (z. B. nur die Nummer oder der Text der Aufgabe, nur das Wort SELECT). Im Kommentar nennen, was fehlt.
- MINUS: Keine Abgabe, leere Abgabe oder nur die unveränderte Vorlage.

PLUS_WELLE und MINUS_WELLE werden nie vergeben, auch wenn OUTPUT_SCHEMA.md sie erlaubt.

Zusatz- und Bonusaufgaben zählen nicht zu den verlangten Teilen. Ist unklar, ob ein Teil versucht wurde oder fehlt, gilt er als versucht. Vorgehen: die verlangten Teile der Aufgabenstellung auflisten, für jeden prüfen, ob ein eigener Versuch vorhanden ist, daraus das Symbol ableiten und erst danach die Qualität für den Kommentar ansehen.

## Punkte (Beurteilung mit Punkten)

- Punkte werden proportional zu den erfüllten Anforderungen der Aufgabenstellung vergeben.
- Nennt die Aufgabenstellung ein Punkteschema, gilt dieses.
- Teilweise erfüllte Anforderungen ergeben anteilige Punkte; Dezimalwerte sind erlaubt.
- Nie mehr als die maximale Punktezahl aus OUTPUT_SCHEMA.md.

## Sonderfälle

- Leere Abgabe: MINUS bzw. 0 Punkte. Unvollständige Abgabe: WELLE bzw. Punkte für das Vorhandene.
- Abgabe ohne Bezug zur Aufgabe: zählt als fehlende Abgabe, also MINUS bzw. 0 Punkte; im Kommentar sachlich festhalten, dass die Aufgabe nicht bearbeitet wurde.
- Syntaktisch ungültige oder auf PostgreSQL nicht lauffähige Anweisung: gilt beim Symbol als bearbeitet; den Fehler im Kommentar erklären. Bei Punkten als Fehler werten, nicht als ungelöste Aufgabe. Ist die Absicht klar erkennbar (z. B. fehlendes Semikolon, Tippfehler, vertauschte Schlüsselwörter), zählt es als kleiner Fehler.
- Offensichtliche Kopie der Musterlösung: die Arbeit wie jede andere beurteilen und im Kommentar neutral vermerken, dass sie der Musterlösung stark entspricht. Keine Vorwürfe, keine Mutmaßungen über Herkunft.

## Kommentar

- Deutsch und unpersönlich: keine direkte Anrede, kurze sachliche Aussagen über die Arbeit.
- 1 bis 4 kurze Sätze, konkret, das Wichtigste zuerst.
- Eine Stärke nennen, sofern es eine gibt.
- Nie Namen, Tokens oder den Platzhalter STUDENT erwähnen.
- Beispiel: "Eingabeprüfung fehlt; Schleife endet einen Schritt zu früh. Methodenaufteilung ist übersichtlich."
