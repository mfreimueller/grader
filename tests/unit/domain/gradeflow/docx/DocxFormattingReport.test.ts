import { renderFormattingReport } from "../../../../../src/domain/gradeflow/docx/DocxFormattingReport";
import {
  numberingXml,
  para,
  parsed,
  partXml,
  relsXml,
  run,
  stylesXml,
} from "./docxFixtures";

const report = (body: string, extra: Record<string, string> = {}): string =>
  renderFormattingReport(parsed(body, extra));

const style = (id: string, name: string, inner = ""): string =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${inner}</w:style>`;

describe("renderFormattingReport", () => {
  it("starts with a German header that says metadata is deliberately omitted", () => {
    const text = report(para(run("x")));

    expect(text.startsWith("# Formatierungsbericht")).toBe(true);
    expect(text).toContain("von Grader automatisch aus der Word-Datei (.docx) erzeugt");
    expect(text).toContain("Metadaten wie Autor/in oder Dokumenteigenschaften sind bewusst nicht enthalten");
  });

  it("lists the sections in a stable order", () => {
    const text = report(para(run("x")));
    const headings = text.split("\n").filter((l) => l.startsWith("## "));

    expect(headings).toEqual([
      "## Seite",
      "## Kopf- und Fußzeilen",
      "## Formatvorlagen (verwendet)",
      "## Absätze",
      "## Tabellen",
      "## Bilder und Objekte",
      "## Felder und Verweise",
      "## Sonstiges",
    ]);
  });

  it("says so when there is nothing to list", () => {
    const text = renderFormattingReport({
      sections: [],
      blocks: [],
      styles: [],
      notes: { footnotes: 0, endnotes: 0, comments: 0, trackedChanges: false },
    });

    expect(text).toContain("Keine Seiteneinstellungen gefunden.");
    expect(text).toContain("Keine Kopf- oder Fußzeilen.");
    expect(text).toContain("Keine Formatvorlagen.");
    expect(text).toContain("Keine Absätze.");
    expect(text).toContain("Keine Tabellen.");
    expect(text).toContain("Keine Bilder oder Objekte.");
    expect(text).toContain("Keine Felder oder Verweise.");
  });

  describe("Seite", () => {
    it("shows paper, margins with decimal comma, columns and title page", () => {
      const text = report(
        '<w:sectPr><w:type w:val="continuous"/><w:pgSz w:w="11906" w:h="16838"/>' +
          '<w:pgMar w:top="1417" w:right="1417" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/>' +
          '<w:cols w:num="2"/><w:titlePg/></w:sectPr>',
      );

      expect(text).toContain("### Abschnitt 1");
      expect(text).toContain("- Beginn: fortlaufend");
      expect(text).toContain("- Papier: 21 × 29,7 cm, Hochformat");
      expect(text).toContain(
        "- Seitenränder: oben 2,5 cm, unten 2 cm, links 2,5 cm, rechts 2,5 cm, Kopfzeile 1,25 cm, Fußzeile 1,25 cm, Bundsteg 0 cm",
      );
      expect(text).toContain("- Spalten: 2");
      expect(text).toContain("- Erste Seite anders: ja");
    });

    it("shows landscape, other break types, and omits unknown paper and margins", () => {
      const text = report(
        '<w:sectPr><w:type w:val="oddPage"/><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/></w:sectPr>' +
          '<w:sectPr><w:type w:val="nextPage"/></w:sectPr>' +
          '<w:sectPr><w:type w:val="evenPage"/></w:sectPr>' +
          '<w:sectPr><w:type w:val="seltsam"/></w:sectPr>',
      );

      expect(text).toContain("Querformat");
      expect(text).toContain("- Beginn: ungerade Seite");
      expect(text).toContain("- Beginn: neue Seite");
      expect(text).toContain("- Beginn: gerade Seite");
      expect(text).toContain("- Beginn: seltsam");
      expect(text).toContain("- Erste Seite anders: nein");
      expect(text.match(/- Papier:/g)).toHaveLength(1);
      expect(text.match(/- Seitenränder:/g)).toBeNull();
    });
  });

  describe("Kopf- und Fußzeilen", () => {
    it("lists headers and footers with their fields", () => {
      const text = report(
        '<w:sectPr><w:headerReference w:type="default" r:id="rId1"/><w:footerReference w:type="first" r:id="rId2"/>' +
          '<w:footerReference w:type="even" r:id="rId3"/></w:sectPr>',
        {
          "word/_rels/document.xml.rels": relsXml({ rId1: "header1.xml", rId2: "footer1.xml", rId3: "footer2.xml" }),
          "word/header1.xml": partXml("hdr", para(run("Kopf"))),
          "word/footer1.xml": partXml("ftr", para(`${run("Seite ")}<w:fldSimple w:instr="PAGE"/><w:hyperlink r:id="rId1">${run("WKO")}</w:hyperlink>`)),
          "word/footer2.xml": partXml("ftr", para("")),
          "word/_rels/footer1.xml.rels": relsXml({ rId1: "http://www.wko.at" }, ["rId1"]),
        },
      );

      expect(text).toContain('- Abschnitt 1, Kopfzeile (Standard): "Kopf"');
      expect(text).toContain(
        '- Abschnitt 1, Fußzeile (erste Seite): "Seite WKO" – Felder: PAGE – Links: "WKO" → http://www.wko.at',
      );
      expect(text).not.toContain("gerade Seiten");
      expect(text).toContain('- Fußzeile (erste Seite), Abschnitt 1: Link "WKO" → http://www.wko.at');
    });

    it("keeps a header that only has a picture, and says so when all are empty", () => {
      const picture = report(
        '<w:sectPr><w:headerReference w:type="default" r:id="rId1"/></w:sectPr>',
        {
          "word/_rels/document.xml.rels": relsXml({ rId1: "header1.xml" }),
          "word/header1.xml": partXml(
            "hdr",
            para('<w:r><w:drawing><wp:inline><wp:extent cx="360000" cy="360000"/></wp:inline></w:drawing></w:r>'),
          ),
        },
      );
      const empty = report('<w:sectPr><w:headerReference w:type="default" r:id="rId1"/></w:sectPr>', {
        "word/_rels/document.xml.rels": relsXml({ rId1: "header1.xml" }),
        "word/header1.xml": partXml("hdr", para("")),
      });

      expect(picture).toContain('Kopfzeile (Standard): ""');
      expect(empty).toContain("Keine Kopf- oder Fußzeilen.");
    });
  });

  describe("Formatvorlagen", () => {
    const styles = stylesXml(
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>' +
        style("Standard", "Normal").replace("<w:style ", '<w:style w:default="1" ') +
        style("h1", "heading 1", '<w:pPr><w:jc w:val="left"/></w:pPr><w:rPr><w:b/><w:color w:val="auto"/></w:rPr>') +
        style("h2", "heading 2", '<w:pPr><w:jc w:val="start"/></w:pPr><w:rPr><w:i w:val="0"/></w:rPr>') +
        style("t", "Title") +
        style("s", "Subtitle") +
        style("lp", "List Paragraph") +
        style("c", "caption") +
        style("t1", "toc 1") +
        style("t9", "toc 9") +
        style("hd", "header") +
        style("ft", "footer") +
        style("custom", "Meine Vorlage"),
    );
    const use = (id: string): string => para(run("x"), `<w:pStyle w:val="${id}"/>`);

    it("shows German display names for built-in styles and keeps custom names", () => {
      const text = report(
        ["h1", "h2", "t", "s", "lp", "c", "t1", "t9", "hd", "ft", "custom"].map(use).join("") + para(run("n")),
        { "word/styles.xml": styles },
      );

      for (const name of [
        "Überschrift 1",
        "Überschrift 2",
        "Titel",
        "Untertitel",
        "Listenabsatz",
        "Beschriftung",
        "Verzeichnis 1",
        "Verzeichnis 9",
        "Kopfzeile",
        "Fußzeile",
        "Meine Vorlage",
        "Standard",
      ]) {
        expect(text).toContain(`- ${name}`);
      }
    });

    it("describes the effective properties of a style", () => {
      const text = report(use("h1") + use("h2"), { "word/styles.xml": styles });

      expect(text).toContain(
        "- Überschrift 1: Schriftart Calibri, 11 pt, fett, Farbe automatisch, linksbündig",
      );
      expect(text).toContain("- Überschrift 2: Schriftart Calibri, 11 pt, nicht kursiv, linksbündig");
    });

    it("lists a style without properties by name only", () => {
      const text = report(use("t"));

      expect(text).toContain("- t\n");
    });
  });

  describe("Absätze", () => {
    it("numbers paragraphs and shows style, outline level and text", () => {
      const styles = stylesXml(
        style("h1", "heading 1", '<w:pPr><w:outlineLvl w:val="0"/></w:pPr>') + style("n", "Normal").replace("<w:style ", '<w:style w:default="1" '),
      );
      const text = report(
        para(run("Überschrift"), '<w:pStyle w:val="h1"/>') + para(run("Text")) + para(""),
        { "word/styles.xml": styles },
      );

      expect(text).toContain('1. [Überschrift 1; Gliederungsebene 1] "Überschrift"');
      expect(text).toContain('2. [Standard] "Text"');
      expect(text).toContain("3. [Standard] (leer)");
    });

    it("marks direct paragraph formatting, with decimal commas", () => {
      const text = report(
        para(
          run("x"),
          '<w:jc w:val="both"/><w:spacing w:before="120" w:after="60" w:line="276" w:lineRule="auto"/><w:ind w:left="567" w:firstLine="283" w:hanging="113"/>' +
            '<w:keepNext w:val="0"/><w:pageBreakBefore/><w:pBdr><w:top/></w:pBdr><w:shd w:fill="FFFF00"/>',
        ),
      );

      expect(text).toContain(
        '[Standard | direkt: Blocksatz, Abstand vor 6 pt, Abstand nach 3 pt, Zeilenabstand 1,15-fach, Einzug links 1 cm, Erstzeileneinzug 0,5 cm, hängender Einzug 0,2 cm, nicht mit nächstem Absatz zusammenhalten, Seitenumbruch davor, Rahmenlinien, Schattierung FFFF00]',
      );
    });

    it("describes the other alignments and line rules", () => {
      const text = report(
        para(run("a"), '<w:jc w:val="center"/><w:spacing w:line="280" w:lineRule="exact"/>') +
          para(run("b"), '<w:jc w:val="right"/><w:spacing w:line="300" w:lineRule="atLeast"/>') +
          para(run("c"), '<w:jc w:val="end"/>') +
          para(run("d"), '<w:jc w:val="distribute"/>') +
          para(run("e"), '<w:jc w:val="thaiDistribute"/>'),
      );

      expect(text).toContain("zentriert, Zeilenabstand genau 14 pt");
      expect(text).toContain("rechtsbündig, Zeilenabstand mindestens 15 pt");
      expect(text.match(/rechtsbündig/g)).toHaveLength(2);
      expect(text.match(/Blocksatz/g)).toHaveLength(1);
      expect(text).toContain("thaiDistribute");
    });

    it("shows bullets and numbered lists", () => {
      const text = report(
        para(run("a"), '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>') +
          para(run("b"), '<w:numPr><w:ilvl w:val="1"/><w:numId w:val="2"/></w:numPr>') +
          para(run("c"), '<w:numPr><w:numId w:val="3"/></w:numPr>') +
          para(run("d"), '<w:numPr><w:numId w:val="4"/></w:numPr>') +
          para(run("e"), '<w:numPr><w:numId w:val="5"/></w:numPr>') +
          para(run("f"), '<w:numPr><w:numId w:val="6"/></w:numPr>') +
          para(run("g"), '<w:numPr><w:numId w:val="7"/></w:numPr>'),
        {
          "word/numbering.xml": numberingXml(
            '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val=""/></w:lvl></w:abstractNum>' +
              '<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="1"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1.%2"/></w:lvl></w:abstractNum>' +
              '<w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%1)"/></w:lvl></w:abstractNum>' +
              '<w:abstractNum w:abstractNumId="3"><w:lvl w:ilvl="0"><w:numFmt w:val="upperLetter"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>' +
              '<w:abstractNum w:abstractNumId="4"><w:lvl w:ilvl="0"><w:numFmt w:val="lowerRoman"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>' +
              '<w:abstractNum w:abstractNumId="5"><w:lvl w:ilvl="0"><w:numFmt w:val="upperRoman"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>' +
              '<w:abstractNum w:abstractNumId="6"><w:lvl w:ilvl="0"><w:numFmt w:val="ordinal"/><w:lvlText w:val="%1"/></w:lvl></w:abstractNum>' +
              '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>' +
              '<w:num w:numId="3"><w:abstractNumId w:val="2"/></w:num><w:num w:numId="4"><w:abstractNumId w:val="3"/></w:num>' +
              '<w:num w:numId="5"><w:abstractNumId w:val="4"/></w:num><w:num w:numId="6"><w:abstractNumId w:val="5"/></w:num>' +
              '<w:num w:numId="7"><w:abstractNumId w:val="6"/></w:num>',
          ),
        },
      );

      expect(text).toContain('Aufzählung "•" (Ebene 1)');
      expect(text).toContain('Nummerierung 1, 2, 3 "%1.%2" (Ebene 2)');
      expect(text).toContain('Nummerierung a, b, c "%1)" (Ebene 1)');
      expect(text).toContain('Nummerierung A, B, C "%1." (Ebene 1)');
      expect(text).toContain('Nummerierung i, ii, iii "%1." (Ebene 1)');
      expect(text).toContain('Nummerierung I, II, III "%1." (Ebene 1)');
      expect(text).toContain('Nummerierung ordinal "%1" (Ebene 1)');
    });

    it("shows direct character formatting per text segment", () => {
      const text = report(
        para(
          run("Normal ") +
            run("fett", '<w:rFonts w:ascii="Arial"/><w:sz w:val="28"/><w:b/><w:u w:val="single"/><w:color w:val="FF0000"/>') +
            run("x", '<w:u w:val="none"/><w:highlight w:val="yellow"/><w:vertAlign w:val="superscript"/>') +
            run("y", '<w:u w:val="wave"/><w:strike/><w:caps/><w:smallCaps/><w:vertAlign w:val="subscript"/>') +
            run("z", '<w:vertAlign w:val="baseline"/><w:i w:val="0"/><w:b w:val="0"/>'),
        ),
      );

      expect(text).toContain(
        '"Normal " "fett" [Schriftart Arial, 14 pt, fett, unterstrichen, Farbe FF0000] "x" [nicht unterstrichen, Hervorhebung yellow, hochgestellt] "y" [unterstrichen (wave), durchgestrichen, Großbuchstaben, Kapitälchen, tiefgestellt] "z" [nicht fett, nicht kursiv, Grundlinie]',
      );
    });

    it("shows tabs, line breaks, page breaks, fields, links and pictures inside the paragraph", () => {
      const text = report(
        para(
          `${run("a")}<w:r><w:tab/><w:br/><w:br w:type="page"/><w:br w:type="column"/></w:r>` +
            '<w:fldSimple w:instr="PAGE"/>' +
            `<w:hyperlink w:anchor="k">${run("l")}</w:hyperlink>` +
            '<w:r><w:drawing><wp:inline><wp:extent cx="360000" cy="360000"/></wp:inline></w:drawing></w:r>',
        ),
      );

      expect(text).toContain('"a→↵l" {Seitenumbruch} {Spaltenumbruch} {Feld PAGE} {Link} {Bild}');
    });

    it("cuts long text at about 300 characters", () => {
      const text = report(para(run("a".repeat(400))) + para(run("b".repeat(300))));

      expect(text).toContain(`"${"a".repeat(300)}…"`);
      expect(text).toContain(`"${"b".repeat(300)}"`);
    });

    it("cuts formatted text across segments", () => {
      const text = report(
        para(run("a".repeat(200), "<w:b/>") + run("b".repeat(200)) + run("c".repeat(10), "<w:i/>")),
      );

      expect(text).toContain(`"${"a".repeat(200)}" [fett] "${"b".repeat(100)}…" …`);
      expect(text).not.toContain("ccc");
    });
  });

  describe("Zeichenformatvorlagen", () => {
    const charStyle = (id: string, name: string, inner = "", extra = ""): string =>
      `<w:style w:type="character"${extra} w:styleId="${id}"><w:name w:val="${name}"/>${inner}</w:style>`;
    const styles = stylesXml(
      charStyle("Absatz-Standardschriftart", "Default Paragraph Font", "", ' w:default="1"') +
        charStyle(
          "IntensiveHervorhebung",
          "Intense Emphasis",
          '<w:basedOn w:val="Absatz-Standardschriftart"/><w:rPr><w:b/><w:i/><w:color w:val="4F81BD"/></w:rPr>',
        ) +
        charStyle("Hervorhebung", "Emphasis", "<w:rPr><w:i/></w:rPr>") +
        style("h1", "heading 1", '<w:pPr><w:outlineLvl w:val="0"/></w:pPr>'),
    );
    const styled = (id: string, text: string, rPr = ""): string =>
      run(text, `<w:rStyle w:val="${id}"/>${rPr}`);

    it("marks a run with a character style on its segment", () => {
      const text = report(para(styled("IntensiveHervorhebung", "Amazonien"), '<w:pStyle w:val="h1"/>'), {
        "word/styles.xml": styles,
      });

      expect(text).toContain(
        '1. [Überschrift 1; Gliederungsebene 1] "Amazonien" [Zeichenformatvorlage Intensive Hervorhebung]',
      );
    });

    it("puts the character style before direct formatting", () => {
      const text = report(para(styled("Hervorhebung", "x", "<w:b/>")), { "word/styles.xml": styles });

      expect(text).toContain('"x" [Zeichenformatvorlage Hervorhebung, fett]');
    });

    it("keeps adjacent runs with different character styles apart and merges equal ones", () => {
      const text = report(
        para(
          styled("Hervorhebung", "a") +
            styled("Hervorhebung", "b") +
            styled("IntensiveHervorhebung", "c"),
        ),
        { "word/styles.xml": styles },
      );

      expect(text).toContain(
        '"ab" [Zeichenformatvorlage Hervorhebung] "c" [Zeichenformatvorlage Intensive Hervorhebung]',
      );
    });

    it("lists the character style once with its own properties only", () => {
      const text = report(
        para(styled("IntensiveHervorhebung", "a")) + para(styled("IntensiveHervorhebung", "b")),
        { "word/styles.xml": styles },
      );

      expect(text).toContain("- Intensive Hervorhebung: fett, kursiv, Farbe 4F81BD\n");
      expect(text.match(/- Intensive Hervorhebung:/g)).toHaveLength(1);
    });

    it("ignores the default character style", () => {
      const text = report(para(styled("Absatz-Standardschriftart", "x")), { "word/styles.xml": styles });

      expect(text).toContain('[Standard] "x"');
      expect(text).not.toContain("Zeichenformatvorlage");
      expect(text).not.toContain("Default Paragraph Font");
    });

    it("shows an unknown style id verbatim", () => {
      const text = report(para(styled("Unbekannt", "x")), { "word/styles.xml": styles });

      expect(text).toContain('"x" [Zeichenformatvorlage Unbekannt]');
      expect(text).toContain("- Unbekannt\n");
    });

    it("falls back to the id of a character style without a name", () => {
      const text = report(para(styled("Namenlos", "x")), {
        "word/styles.xml": stylesXml('<w:style w:type="character" w:styleId="Namenlos"/>'),
      });

      expect(text).toContain('"x" [Zeichenformatvorlage Namenlos]');
    });

    it("works without a styles part", () => {
      const text = report(para(styled("Fremd", "x")));

      expect(text).toContain('"x" [Zeichenformatvorlage Fremd]');
    });

    it("translates the built-in character style names", () => {
      const names: [string, string][] = [
        ["Emphasis", "Hervorhebung"],
        ["Intense Emphasis", "Intensive Hervorhebung"],
        ["Strong", "Fett"],
        ["Subtle Emphasis", "Schwache Hervorhebung"],
        ["Subtle Reference", "Schwacher Verweis"],
        ["Intense Reference", "Intensiver Verweis"],
        ["Book Title", "Buchtitel"],
        ["Intense Quote", "Intensives Zitat"],
        ["Placeholder Text", "Platzhaltertext"],
        ["FollowedHyperlink", "Besuchter Link"],
      ];
      const text = report(
        para(names.map(([, , ], i) => styled(`c${i}`, `t${i}`)).join("")),
        { "word/styles.xml": stylesXml(names.map(([en], i) => charStyle(`c${i}`, en)).join("")) },
      );

      for (const [, de] of names) expect(text).toContain(`Zeichenformatvorlage ${de}`);
    });
  });

  describe("Tabellen", () => {
    it("describes tables and their rows", () => {
      const cell = (t: string, pr = ""): string =>
        `<w:tc>${pr === "" ? "" : `<w:tcPr>${pr}</w:tcPr>`}${para(run(t))}</w:tc>`;
      const text = report(
        '<w:tbl><w:tblPr><w:tblStyle w:val="g"/><w:tblBorders/></w:tblPr>' +
          `<w:tr><w:trPr><w:tblHeader/></w:trPr>${cell("Name")}${cell("B".repeat(100), '<w:shd w:fill="FFFF00"/>')}</w:tr>` +
          `<w:tr>${cell("x", '<w:gridSpan w:val="2"/>')}</w:tr></w:tbl>`,
        { "word/styles.xml": stylesXml('<w:style w:type="table" w:styleId="g"><w:name w:val="Table Grid"/></w:style>') },
      );

      expect(text).toContain(
        "- Tabelle 1: 2 Zeilen × 2 Spalten, Tabellenformatvorlage Tabellenraster, Kopfzeile wiederholt, verbundene Zellen, Rahmenlinien, Schattierung",
      );
      expect(text).toContain('  - Zeile 1: "Name" | "' + "B".repeat(60) + '…"');
      expect(text).toContain('  - Zeile 2: "x"');
    });

    it("describes a plain table without extras", () => {
      const text = report(`<w:tbl><w:tr><w:tc>${para("")}</w:tc></w:tr></w:tbl>`);

      expect(text).toContain("- Tabelle 1: 1 Zeile × 1 Spalte\n");
      expect(text).toContain('  - Zeile 1: ""');
    });
  });

  describe("Bilder und Objekte", () => {
    it("lists inline pictures, anchored objects and text boxes with their location", () => {
      const text = report(
        para(run("t")) +
          para(
            '<w:r><w:drawing><wp:inline><wp:extent cx="3600000" cy="1800000"/><wp:docPr descr="Ein Hund"/></wp:inline></w:drawing></w:r>',
          ) +
          para(
            '<w:r><w:drawing><wp:anchor><wp:extent cx="360000" cy="360000"/><wp:wrapSquare/><w:txbxContent><w:p><w:r><w:t>Kasten</w:t></w:r></w:p></w:txbxContent></wp:anchor></w:drawing></w:r>' +
              '<w:r><w:drawing><wp:anchor><wp:wrapTight/></wp:anchor></w:drawing></w:r>' +
              '<w:r><w:drawing><wp:anchor><wp:wrapThrough/></wp:anchor></w:drawing></w:r>' +
              '<w:r><w:drawing><wp:anchor><wp:wrapTopAndBottom/></wp:anchor></w:drawing></w:r>' +
              '<w:r><w:drawing><wp:anchor><wp:wrapNone/></wp:anchor></w:drawing></w:r>' +
              '<w:r><w:drawing><wp:anchor><wp:wrapOdd/></wp:anchor></w:drawing></w:r>',
          ) +
          '<w:tbl><w:tr><w:tc><w:p><w:r><w:drawing><wp:inline><wp:extent cx="360000" cy="360000"/></wp:inline></w:drawing></w:r></w:p></w:tc></w:tr></w:tbl>',
      );

      expect(text).toContain('- Absatz 2: Bild im Text, 10 × 5 cm, Alternativtext "Ein Hund"');
      expect(text).toContain('- Absatz 3: Objekt frei positioniert (Umbruch: Quadrat), 1 × 1 cm, Textfeld "Kasten"');
      expect(text).toContain("- Absatz 3: Objekt frei positioniert (Umbruch: eng)\n");
      expect(text).toContain("(Umbruch: Durchlauf)");
      expect(text).toContain("(Umbruch: oben und unten)");
      expect(text).toContain("(Umbruch: keiner)");
      expect(text).toContain("(Umbruch: odd)");
      expect(text).toContain("- Tabelle 1: Bild im Text, 1 × 1 cm");
    });
  });

  describe("Felder und Verweise", () => {
    it("lists fields and links by location", () => {
      const text = report(
        para('<w:fldSimple w:instr=\' TOC \\o "1-3" \'/>') +
          para(`<w:hyperlink w:anchor="k">${run("Kap")}</w:hyperlink><w:hyperlink r:id="rId1">${run("Web")}</w:hyperlink><w:hyperlink>${run("x")}</w:hyperlink>`) +
          '<w:tbl><w:tr><w:tc><w:p><w:fldSimple w:instr="SEQ Abb"/><w:fldSimple/></w:p></w:tc></w:tr></w:tbl>',
        { "word/_rels/document.xml.rels": relsXml({ rId1: "https://example.org/" }, ["rId1"]) },
      );

      expect(text).toContain('- Absatz 1: Feld TOC (TOC \\o "1-3")');
      expect(text).toContain('- Absatz 2: Link "Kap" → #k');
      expect(text).toContain('- Absatz 2: Link "Web" → https://example.org/');
      expect(text).toContain('- Absatz 2: Link "x" → (kein Ziel)');
      expect(text).toContain("- Tabelle 1: Feld SEQ (SEQ Abb)");
      expect(text).toContain("- Tabelle 1: Feld (leer)");
    });
  });

  describe("Sonstiges", () => {
    it("counts footnotes, endnotes, comments and tracked changes", () => {
      const text = report(`<w:p><w:ins>${run("a")}</w:ins></w:p>`, {
        "word/footnotes.xml": partXml("footnotes", '<w:footnote w:id="1"/><w:footnote w:id="2"/>'),
        "word/comments.xml": partXml("comments", '<w:comment w:id="1"/>'),
      });

      expect(text).toContain("- Fußnoten: 2");
      expect(text).toContain("- Endnoten: 0");
      expect(text).toContain("- Kommentare: 1");
      expect(text).toContain("- Änderungen nachverfolgt: ja");
    });

    it("says no tracked changes", () => {
      expect(report(para(run("a")))).toContain("- Änderungen nachverfolgt: nein");
    });
  });

  it("never contains document properties", () => {
    const text = report(para(run("x")), {
      "docProps/core.xml": "<cp:coreProperties><dc:creator>Hannes Gruber</dc:creator></cp:coreProperties>",
    });

    expect(text).not.toContain("Gruber");
  });
});
