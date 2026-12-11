import {
  first,
  para,
  paragraphsOf,
  parsed,
  partXml,
  relsXml,
  run,
  stylesXml,
  tablesOf,
} from "./docxFixtures";

const fld = (type: "begin" | "separate" | "end"): string =>
  `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
const instr = (text: string): string => `<w:r><w:instrText xml:space="preserve">${text}</w:instrText></w:r>`;

describe("parseDocx content", () => {
  describe("fields", () => {
    it("reads simple fields", () => {
      const doc = parsed(para('<w:fldSimple w:instr=" PAGE \\* MERGEFORMAT "><w:r><w:t>1</w:t></w:r></w:fldSimple><w:fldSimple/>'));

      expect(first(paragraphsOf(doc)).fields).toEqual([
        { type: "PAGE", instruction: "PAGE \\* MERGEFORMAT" },
        { type: "", instruction: "" },
      ]);
      expect(first(paragraphsOf(doc)).text).toBe("1");
    });

    it("reads complex fields across runs and keeps the result text", () => {
      const doc = parsed(
        para(`${fld("begin")}${instr(" DATE \\@ ")}${instr('"dd.MM.yyyy" ')}${fld("separate")}${run("27.11.2026")}${fld("end")}`),
      );

      expect(first(paragraphsOf(doc)).fields).toEqual([
        { type: "DATE", instruction: 'DATE \\@ "dd.MM.yyyy"' },
      ]);
      expect(first(paragraphsOf(doc)).text).toBe("27.11.2026");
    });

    it("attaches a field that spans paragraphs (a table of contents) to the paragraph it starts in", () => {
      const doc = parsed(
        para(`${fld("begin")}${instr(' toc \\o "1-3" \\h ')}${fld("separate")}${run("Inhalt")}`) +
          para(run("Kapitel 1"), '<w:pStyle w:val="Verz1"/>') +
          para(`${run("Kapitel 2")}${fld("end")}`),
      );
      const [a, b, c] = paragraphsOf(doc);

      expect(a?.fields).toEqual([{ type: "TOC", instruction: 'toc \\o "1-3" \\h' }]);
      expect(b?.fields).toEqual([]);
      expect(c?.fields).toEqual([]);
    });

    it("handles nested fields and ignores field characters that do not belong to a field", () => {
      const doc = parsed(
        para(
          `${instr("STRAY")}${fld("separate")}${fld("end")}` +
            `${fld("begin")}${instr("IF ")}${fld("begin")}${instr("PAGE")}${fld("end")}${instr(" > 1")}${fld("end")}` +
            '<w:r><w:fldChar w:fldCharType="weird"/></w:r>',
        ),
      );

      expect(first(paragraphsOf(doc)).fields.map((f) => f.type)).toEqual(["IF", "PAGE"]);
    });

    it("collects fields of table cells too", () => {
      const doc = parsed(
        '<w:tbl><w:tr><w:tc><w:p><w:fldSimple w:instr="SEQ Abbildung"/></w:p></w:tc></w:tr></w:tbl>',
      );
      const cell = first(first(first(tablesOf(doc)).rows));

      expect(paragraphsOf({ ...doc, blocks: cell.blocks }).flatMap((p) => p.fields)).toEqual([
        { type: "SEQ", instruction: "SEQ Abbildung" },
      ]);
    });
  });

  describe("hyperlinks", () => {
    const rels = relsXml({ rId5: "https://example.org/" }, ["rId5"]);

    it("resolves external targets and anchors", () => {
      const doc = parsed(
        para(
          `<w:hyperlink r:id="rId5">${run("Beispiel")}</w:hyperlink>` +
            `<w:hyperlink w:anchor="Kap1">${run("Kapitel")}</w:hyperlink>` +
            `<w:hyperlink r:id="rId9">${run("kaputt")}</w:hyperlink>` +
            `<w:hyperlink>${run("nirgends")}</w:hyperlink>`,
        ),
        { "word/_rels/document.xml.rels": rels },
      );

      expect(first(paragraphsOf(doc)).hyperlinks).toEqual([
        { text: "Beispiel", target: "https://example.org/" },
        { text: "Kapitel", target: "#Kap1" },
        { text: "kaputt", target: "" },
        { text: "nirgends", target: "" },
      ]);
      expect(first(paragraphsOf(doc)).text).toBe("BeispielKapitelkaputtnirgends");
    });

    it("works without a relationships part", () => {
      const doc = parsed(para(`<w:hyperlink r:id="rId5">${run("x")}</w:hyperlink>`));

      expect(first(first(paragraphsOf(doc)).hyperlinks).target).toBe("");
    });
  });

  describe("drawings", () => {
    const drawing = (inner: string): string => `<w:r><w:drawing>${inner}</w:drawing></w:r>`;

    it("reads inline pictures with size and alt text", () => {
      const doc = parsed(
        para(
          drawing(
            '<wp:inline><wp:extent cx="3600000" cy="1800000"/><wp:docPr id="1" name="Bild 1" descr="Ein Hund"/></wp:inline>',
          ),
        ),
      );

      expect(first(paragraphsOf(doc)).drawings).toEqual([
        { placement: "inline", widthCm: 10, heightCm: 5, wrap: null, altText: "Ein Hund", textBoxText: null },
      ]);
    });

    it("reads anchored objects with their wrapping", () => {
      const wraps = ["wrapSquare", "wrapTopAndBottom", "wrapNone"];
      const doc = parsed(
        para(
          wraps
            .map((w) =>
              drawing(`<wp:anchor><wp:extent cx="360000" cy="720000"/><wp:${w}/><wp:docPr id="1" name="x"/></wp:anchor>`),
            )
            .join("") + drawing("<wp:anchor><wp:docPr/></wp:anchor>"),
        ),
      );

      expect(first(paragraphsOf(doc)).drawings.map((d) => [d.placement, d.wrap, d.widthCm, d.altText])).toEqual([
        ["anchored", "square", 1, null],
        ["anchored", "topAndBottom", 1, null],
        ["anchored", "none", 1, null],
        ["anchored", null, null, null],
      ]);
    });

    it("reads the text of text boxes, using only the first alternative", () => {
      const doc = parsed(
        para(
          '<mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:anchor><wp:extent cx="360000" cy="360000"/>' +
            "<w:txbxContent><w:p><w:r><w:t>Kasten</w:t></w:r></w:p><w:p><w:r><w:t>Zwei</w:t></w:r></w:p></w:txbxContent>" +
            "</wp:anchor></w:drawing></mc:Choice><mc:Fallback><w:pict><v:textbox/></w:pict></mc:Fallback></mc:AlternateContent>",
        ),
      );
      const drawings = first(paragraphsOf(doc)).drawings;

      expect(drawings).toHaveLength(1);
      expect(first(drawings).textBoxText).toBe("Kasten / Zwei");
    });

    it("ignores an alternative without a choice and drawings without a known container", () => {
      const doc = parsed(para("<mc:AlternateContent/>" + drawing("<foo/>")));

      expect(first(paragraphsOf(doc)).drawings).toEqual([]);
    });
  });

  describe("tables", () => {
    const styles = stylesXml('<w:style w:type="table" w:styleId="Gitter"><w:name w:val="Table Grid"/></w:style>');
    const cell = (text: string, tcPr = ""): string =>
      `<w:tc>${tcPr === "" ? "" : `<w:tcPr>${tcPr}</w:tcPr>`}${para(run(text))}</w:tc>`;

    it("reads size, style, header row, texts, merges, borders and shading", () => {
      const doc = parsed(
        '<w:tbl><w:tblPr><w:tblStyle w:val="Gitter"/><w:tblBorders><w:top w:val="single"/></w:tblBorders></w:tblPr>' +
          `<w:tr><w:trPr><w:tblHeader/></w:trPr>${cell("A")}${cell("B", '<w:shd w:fill="FFFF00" w:val="clear"/>')}</w:tr>` +
          `<w:tr>${cell("C", '<w:gridSpan w:val="2"/>')}</w:tr>` +
          `<w:tr>${cell("D", '<w:vMerge w:val="restart"/>')}${cell("E", '<w:tcBorders><w:top w:val="single"/></w:tcBorders>')}</w:tr>` +
          "</w:tbl>",
        { "word/styles.xml": styles },
      );
      const table = first(tablesOf(doc));

      expect(table).toMatchObject({
        styleName: "Table Grid",
        columnCount: 2,
        headerRowRepeats: true,
        hasMergedCells: true,
        hasBorders: true,
        hasShading: true,
      });
      expect(table.rows.map((r) => r.map((c) => c.text))).toEqual([["A", "B"], ["C"], ["D", "E"]]);
    });

    it("reports plain tables as plain", () => {
      const doc = parsed(`<w:tbl><w:tr>${cell("A", '<w:shd w:fill="auto"/>')}</w:tr></w:tbl>`);

      expect(first(tablesOf(doc))).toMatchObject({
        styleName: null,
        columnCount: 1,
        headerRowRepeats: false,
        hasMergedCells: false,
        hasBorders: false,
        hasShading: false,
      });
    });

    it("keeps nested tables and joins the paragraphs of a cell", () => {
      const doc = parsed(
        `<w:tbl><w:tr><w:tc>${para(run("eins"))}${para(run("zwei"))}<w:tbl><w:tr>${cell("innen")}</w:tr></w:tbl></w:tc></w:tr></w:tbl>`,
      );
      const outer = first(first(tablesOf(doc)).rows)[0];

      expect(outer?.text).toBe("eins / zwei");
      expect(outer?.blocks.map((b) => b.type)).toEqual(["paragraph", "paragraph", "table"]);
    });

    it("uses the style id of a table whose style is unknown, and no name without style", () => {
      const doc = parsed(`<w:tbl><w:tblPr><w:tblStyle w:val="Fremd"/></w:tblPr><w:tr>${cell("A")}</w:tr></w:tbl>`);

      expect(first(tablesOf(doc)).styleName).toBe("Fremd");
    });
  });

  describe("sections", () => {
    const rels = relsXml({ rId1: "header1.xml", rId2: "footer1.xml", rId3: "/word/header2.xml", rId4: "missing.xml" });
    const parts = {
      "word/_rels/document.xml.rels": rels,
      "word/header1.xml": partXml("hdr", para(run("Kopf Text"))),
      "word/footer1.xml": partXml("ftr", para(`${run("Seite ")}<w:fldSimple w:instr="PAGE"/>`)),
      "word/header2.xml": partXml("hdr", para(run("Erste")) + para(run("Zeile 2"))),
    };

    it("reads page size, margins, columns, break type and title page", () => {
      const doc = parsed(
        para(run("a"), '<w:sectPr><w:type w:val="continuous"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/><w:cols w:num="2"/><w:titlePg/></w:sectPr>') +
          '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/></w:sectPr>',
      );

      expect(doc.sections).toHaveLength(2);
      expect(doc.sections[0]).toMatchObject({
        pageSize: { widthCm: 21, heightCm: 29.7 },
        orientation: "portrait",
        columns: 2,
        breakType: "continuous",
        titlePage: true,
      });
      expect(Object.fromEntries(doc.sections[0]?.margins ?? new Map())).toEqual({
        top: 2.5,
        right: 2.5,
        bottom: 2,
        left: 2.5,
        header: 1.25,
        footer: 1.25,
        gutter: 0,
      });
      expect(doc.sections[1]).toMatchObject({
        orientation: "landscape",
        columns: 1,
        breakType: "nextPage",
        titlePage: false,
      });
    });

    it("derives the orientation from the size, and copes with missing page settings", () => {
      const doc = parsed(
        '<w:sectPr><w:pgSz w:w="16838" w:h="11906"/><w:titlePg w:val="0"/></w:sectPr>',
      );
      const bare = parsed("<w:sectPr/>");
      const odd = parsed('<w:sectPr><w:pgSz w:w="x"/><w:pgMar w:top="y"/><w:cols/></w:sectPr>');

      expect(doc.sections[0]).toMatchObject({ orientation: "landscape", titlePage: false });
      expect(bare.sections[0]).toMatchObject({ pageSize: null, orientation: "portrait", columns: 1 });
      expect(odd.sections[0]).toMatchObject({ pageSize: null, columns: 1 });
      expect(odd.sections[0]?.margins.size).toBe(0);
      expect(parsed(para(run("x"))).sections).toEqual([]);
    });

    it("resolves headers and footers through the relationships", () => {
      const doc = parsed(
        '<w:sectPr><w:headerReference w:type="default" r:id="rId1"/><w:footerReference w:type="default" r:id="rId2"/>' +
          '<w:headerReference w:type="first" r:id="rId3"/><w:headerReference w:type="even" r:id="rId4"/>' +
          '<w:headerReference w:type="odd" r:id="rId1"/><w:footerReference r:id="rId2"/><w:headerReference w:type="default"/></w:sectPr>',
        parts,
      );
      const [section] = doc.sections;

      expect(section?.headers).toEqual([
        { variant: "default", text: "Kopf Text", fields: [], hyperlinks: [], drawings: [] },
        { variant: "first", text: "Erste / Zeile 2", fields: [], hyperlinks: [], drawings: [] },
      ]);
      expect(section?.footers).toEqual([
        { variant: "default", text: "Seite", fields: [{ type: "PAGE", instruction: "PAGE" }], hyperlinks: [], drawings: [] },
        { variant: "default", text: "Seite", fields: [{ type: "PAGE", instruction: "PAGE" }], hyperlinks: [], drawings: [] },
      ]);
    });

    it("resolves hyperlinks and drawings of a footer through the footer's own relationships", () => {
      const doc = parsed('<w:sectPr><w:footerReference w:type="default" r:id="rId2"/></w:sectPr>', {
        ...parts,
        "word/footer1.xml": partXml(
          "ftr",
          para(
            `<w:hyperlink r:id="rId1">${run("WKO")}</w:hyperlink>` +
              '<w:r><w:drawing><wp:inline><wp:extent cx="360000" cy="360000"/></wp:inline></w:drawing></w:r>',
          ),
        ),
        "word/_rels/footer1.xml.rels": relsXml({ rId1: "http://www.wko.at" }, ["rId1"]),
      });
      const footer = first(doc.sections[0]?.footers ?? []);

      expect(footer.hyperlinks).toEqual([{ text: "WKO", target: "http://www.wko.at" }]);
      expect(footer.drawings).toHaveLength(1);
    });

    it("does not resolve header links through the document relationships", () => {
      const doc = parsed('<w:sectPr><w:footerReference w:type="default" r:id="rId2"/></w:sectPr>', {
        ...parts,
        "word/footer1.xml": partXml("ftr", para(`<w:hyperlink r:id="rId1">${run("x")}</w:hyperlink>`)),
      });

      expect(doc.sections[0]?.footers[0]?.hyperlinks).toEqual([{ text: "x", target: "" }]);
    });

    it("reads even page headers", () => {
      const doc = parsed('<w:sectPr><w:headerReference w:type="even" r:id="rId1"/></w:sectPr>', parts);

      expect(doc.sections[0]?.headers.map((h) => h.variant)).toEqual(["even"]);
    });

    it("skips header references without a part, a relationship, or well-formed xml", () => {
      const doc = parsed(
        '<w:sectPr><w:headerReference w:type="default" r:id="rId4"/><w:headerReference w:type="first" r:id="rId9"/><w:headerReference w:type="even" r:id="rId1"/></w:sectPr>',
        { ...parts, "word/header1.xml": "<broken" },
      );
      const noRels = parsed('<w:sectPr><w:headerReference w:type="default" r:id="rId1"/></w:sectPr>');

      expect(doc.sections[0]?.headers).toEqual([]);
      expect(noRels.sections[0]?.headers).toEqual([]);
    });

    it("gives header paragraphs their own field state", () => {
      const doc = parsed(
        para(run("body")) + '<w:sectPr><w:headerReference w:type="default" r:id="rId1"/></w:sectPr>',
        { ...parts, "word/header1.xml": partXml("hdr", para(`${run("a")}<w:r><w:fldChar w:fldCharType="begin"/></w:r>`)) },
      );

      expect(doc.sections[0]?.headers[0]?.text).toBe("a");
    });
  });
});
