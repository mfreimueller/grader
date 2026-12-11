import { parseDocx } from "../../../../../src/domain/gradeflow/docx/parseDocx";
import {
  asObject,
  first,
  numberingXml,
  para,
  paragraphsOf,
  parsed,
  partXml,
  run,
  stylesXml,
} from "./docxFixtures";

describe("parseDocx", () => {
  describe("failure", () => {
    it("fails without word/document.xml", () => {
      expect(parseDocx(new Map()).ok).toBe(false);
    });

    it("fails on malformed document.xml", () => {
      expect(parseDocx(new Map([["word/document.xml", "<w:document>"]])).ok).toBe(false);
    });

    it("fails when the root is not a document with a body", () => {
      expect(parseDocx(new Map([["word/document.xml", "<w:foo/>"]])).ok).toBe(false);
      expect(parseDocx(new Map([["word/document.xml", "<w:document/>"]])).ok).toBe(false);
    });

    it("ignores optional parts that are not well-formed", () => {
      const doc = parsed(para(run("Hallo")), {
        "word/styles.xml": "<broken",
        "word/numbering.xml": "<broken",
        "word/_rels/document.xml.rels": "<broken",
        "word/footnotes.xml": "<broken",
      });

      expect(first(paragraphsOf(doc)).text).toBe("Hallo");
    });

    it("reads the paragraphs of block-level content controls", () => {
      const doc = parsed(`<w:sdt><w:sdtContent>${para(run("im Steuerelement"))}</w:sdtContent></w:sdt><w:sdt/>`);

      expect(first(paragraphsOf(doc)).text).toBe("im Steuerelement");
    });

    it("ignores unknown elements", () => {
      const doc = parsed(`<w:foo><w:bar/></w:foo>${para(run("x"))}<w:unknown/>`);

      expect(doc.blocks).toHaveLength(1);
    });
  });

  describe("text and runs", () => {
    it("joins runs, tabs and breaks into the paragraph text", () => {
      const doc = parsed(
        para(
          `<w:r><w:t/></w:r>${run("a")}<w:r><w:tab/><w:t>b</w:t><w:br/><w:t>c</w:t><w:cr/><w:noBreakHyphen/></w:r>`,
        ),
      );

      expect(first(paragraphsOf(doc)).text).toBe("a\tb\nc\n-");
    });

    it("merges neighbouring runs with equal direct properties", () => {
      const doc = parsed(para(run("a", "<w:b/>") + run("b", "<w:b/>") + run("c") + run("d", "<w:i/>")));
      const runs = first(paragraphsOf(doc)).runs;

      expect(runs.map((r) => [r.text, asObject(r.props)])).toEqual([
        ["ab", { bold: "true" }],
        ["c", {}],
        ["d", { italic: "true" }],
      ]);
    });

    it("reads all direct run properties", () => {
      const doc = parsed(
        para(
          run(
            "x",
            '<w:rFonts w:ascii="Arial" w:hAnsi="Calibri"/><w:sz w:val="23"/><w:b/><w:i w:val="1"/>' +
              '<w:u w:val="single"/><w:strike w:val="true"/><w:color w:val="FF0000"/>' +
              '<w:highlight w:val="yellow"/><w:caps w:val="on"/><w:smallCaps/><w:vertAlign w:val="superscript"/>',
          ),
        ),
      );

      expect(asObject(first(first(paragraphsOf(doc)).runs).props)).toEqual({
        font: "Arial",
        size: "11.5",
        bold: "true",
        italic: "true",
        underline: "single",
        strike: "true",
        color: "FF0000",
        highlight: "yellow",
        caps: "true",
        smallCaps: "true",
        vertAlign: "superscript",
      });
    });

    it("reads switched-off toggles and ignores unusable values", () => {
      const doc = parsed(
        para(
          run(
            "x",
            '<w:b w:val="false"/><w:i w:val="0"/><w:caps w:val="off"/><w:sz w:val="abc"/><w:color/>',
          ),
        ),
      );

      expect(asObject(first(first(paragraphsOf(doc)).runs).props)).toEqual({
        bold: "false",
        italic: "false",
        caps: "false",
      });
    });

    it("reads all direct paragraph properties", () => {
      const doc = parsed(
        para(
          run("x"),
          '<w:jc w:val="center"/><w:spacing w:before="240" w:after="120" w:line="360" w:lineRule="auto"/>' +
            '<w:ind w:left="1134" w:firstLine="567" w:hanging="283"/><w:keepNext/><w:pageBreakBefore w:val="0"/>' +
            '<w:pBdr><w:top w:val="single"/></w:pBdr><w:shd w:fill="D9D9D9" w:val="clear"/>',
        ),
      );

      expect(asObject(first(paragraphsOf(doc)).direct)).toEqual({
        align: "center",
        spaceBefore: "12",
        spaceAfter: "6",
        line: "1.5",
        lineRule: "auto",
        indentLeft: "2",
        indentFirst: "1",
        hanging: "0.5",
        keepNext: "true",
        pageBreakBefore: "false",
        border: "true",
        shading: "D9D9D9",
      });
    });

    it("ignores empty measurements", () => {
      const doc = parsed(para("", '<w:ind w:left=""/>'));

      expect(asObject(first(paragraphsOf(doc)).direct)).toEqual({});
    });

    it("reads an exact line spacing in points and a default line rule", () => {
      const doc = parsed(
        para("", '<w:spacing w:line="280" w:lineRule="exact"/>') +
          para("", '<w:spacing w:line="240"/>') +
          para("", "<w:spacing/>"),
      );
      const [exact, auto, none] = paragraphsOf(doc).map((p) => asObject(p.direct));

      expect(exact).toEqual({ line: "14", lineRule: "exact" });
      expect(auto).toEqual({ line: "1", lineRule: "auto" });
      expect(none).toEqual({});
    });

    it("records page and column breaks", () => {
      const doc = parsed(
        para('<w:r><w:br w:type="page"/></w:r><w:r><w:br w:type="column"/></w:r><w:r><w:br w:type="textWrapping"/></w:r>'),
      );

      expect(first(paragraphsOf(doc)).breaks).toEqual(["page", "column"]);
    });

    it("reads text of smart tags, content controls and insertions but not deletions", () => {
      const doc = parsed(
        para(
          `<w:smartTag>${run("a")}</w:smartTag>` +
            `<w:sdt><w:sdtContent>${run("b")}</w:sdtContent></w:sdt>` +
            `<w:ins>${run("c")}</w:ins>` +
            '<w:del><w:r><w:delText>gone</w:delText></w:r></w:del>',
        ),
      );

      expect(first(paragraphsOf(doc)).text).toBe("abc");
    });
  });

  describe("styles", () => {
    const styles = stylesXml(
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault>' +
        '<w:pPrDefault><w:pPr><w:spacing w:after="160"/></w:pPr></w:pPrDefault></w:docDefaults>' +
        '<w:style w:type="paragraph" w:default="1" w:styleId="Standard"><w:name w:val="Normal"/></w:style>' +
        '<w:style w:type="paragraph" w:styleId="berschrift1"><w:name w:val="heading 1"/><w:basedOn w:val="Standard"/>' +
        '<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="0"/><w:outlineLvl w:val="0"/></w:pPr>' +
        '<w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="2F5496"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Haupt"><w:name w:val="Haupt"/><w:basedOn w:val="berschrift1"/>' +
        '<w:rPr><w:i/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="A"><w:name w:val="A"/><w:basedOn w:val="B"/><w:rPr><w:b/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="B"><w:name w:val="B"/><w:basedOn w:val="A"/><w:rPr><w:i/></w:rPr></w:style>' +
        '<w:style w:type="paragraph"/>' +
        '<w:style w:type="paragraph" w:styleId="Ohne"/>' +
        '<w:style w:type="paragraph" w:styleId="Liste"><w:name w:val="List Bullet"/><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="7"/></w:numPr></w:pPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Liste0"><w:name w:val="List 0"/><w:pPr><w:numPr><w:numId w:val="7"/></w:numPr></w:pPr></w:style>',
    );

    it("resolves style ids to Word style names; the default style applies without pStyle", () => {
      const doc = parsed(
        para(run("a"), '<w:pStyle w:val="berschrift1"/>') + para(run("b")),
        { "word/styles.xml": styles },
      );

      expect(paragraphsOf(doc).map((p) => p.styleName)).toEqual(["heading 1", "Normal"]);
    });

    it("falls back to the id for unknown styles and to Normal without styles.xml", () => {
      const unknown = parsed(para(run("a"), '<w:pStyle w:val="Fremd"/>'), { "word/styles.xml": styles });
      const noStyles = parsed(para(run("a")));
      const noDefault = parsed(para(run("a")), {
        "word/styles.xml": stylesXml('<w:style w:type="paragraph" w:styleId="X"><w:name w:val="X"/></w:style>'),
      });

      expect(first(paragraphsOf(unknown)).styleName).toBe("Fremd");
      expect(first(paragraphsOf(noStyles)).styleName).toBe("Normal");
      expect(first(paragraphsOf(noDefault)).styleName).toBe("Normal");
    });

    it("uses the style id when the style has no name", () => {
      const doc = parsed(para(run("a"), '<w:pStyle w:val="Ohne"/>'), { "word/styles.xml": styles });

      expect(first(paragraphsOf(doc)).styleName).toBe("Ohne");
    });

    it("lists the used styles once, in order of first use, with effective properties", () => {
      const doc = parsed(
        para(run("a"), '<w:pStyle w:val="Haupt"/>') +
          para(run("b")) +
          para(run("c"), '<w:pStyle w:val="Haupt"/>') +
          para(run("d"), '<w:pStyle w:val="berschrift1"/>'),
        { "word/styles.xml": styles },
      );

      expect(doc.styles.map((s) => s.name)).toEqual(["Haupt", "Normal", "heading 1"]);
      expect(asObject(first(doc.styles).props)).toEqual({
        font: "Calibri",
        size: "16",
        bold: "true",
        italic: "true",
        color: "2F5496",
        keepNext: "true",
        spaceBefore: "12",
        spaceAfter: "0",
      });
      expect(asObject(doc.styles[1]?.props ?? new Map())).toEqual({
        font: "Calibri",
        size: "11",
        spaceAfter: "8",
      });
    });

    it("survives circular basedOn chains", () => {
      const doc = parsed(para(run("a"), '<w:pStyle w:val="A"/>'), { "word/styles.xml": styles });

      expect(asObject(first(doc.styles).props)).toEqual({
        font: "Calibri",
        size: "11",
        spaceAfter: "8",
        bold: "true",
        italic: "true",
      });
    });

    it("reads the outline level from the style chain or directly", () => {
      const doc = parsed(
        para(run("a"), '<w:pStyle w:val="Haupt"/>') +
          para(run("b"), '<w:outlineLvl w:val="2"/>') +
          para(run("c")),
        { "word/styles.xml": styles },
      );

      expect(paragraphsOf(doc).map((p) => p.outlineLevel)).toEqual([1, 3, null]);
    });
  });

  describe("numbering", () => {
    const numbering = numberingXml(
      '<w:abstractNum w:abstractNumId="0">' +
        '<w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val=""/></w:lvl>' +
        '<w:lvl w:ilvl="1"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1.%2"/></w:lvl>' +
        '<w:lvl w:ilvl="2"/>' +
        "</w:abstractNum>" +
        '<w:abstractNum/>' +
        '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
        '<w:num w:numId="2"><w:abstractNumId w:val="9"/></w:num>' +
        '<w:num w:numId="3"/><w:num/>',
    );
    const styles = stylesXml(
      '<w:style w:type="paragraph" w:styleId="Liste"><w:name w:val="List Bullet"/><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr></w:pPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Liste0"><w:name w:val="List 0"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style>',
    );
    const extra = { "word/numbering.xml": numbering, "word/styles.xml": styles };
    const list = (numPr: string, style = ""): string =>
      para(run("x"), `${style}<w:numPr>${numPr}</w:numPr>`);

    it("resolves bullets, numbered levels and the paragraph's own numPr", () => {
      const doc = parsed(
        list('<w:ilvl w:val="0"/><w:numId w:val="1"/>') + list('<w:ilvl w:val="1"/><w:numId w:val="1"/>'),
        extra,
      );

      expect(paragraphsOf(doc).map((p) => p.numbering)).toEqual([
        { format: "bullet", text: "•", level: 0 },
        { format: "decimal", text: "%1.%2", level: 1 },
      ]);
    });

    it("defaults to level 0 and takes numPr from the style when the paragraph has none", () => {
      const doc = parsed(
        list('<w:numId w:val="1"/>') +
          para(run("s"), '<w:pStyle w:val="Liste"/>') +
          para(run("t"), '<w:pStyle w:val="Liste0"/>'),
        extra,
      );

      expect(paragraphsOf(doc).map((p) => p.numbering?.level)).toEqual([0, 1, 0]);
    });

    it("has no numbering for numId 0, unknown numbers, missing levels, or without numbering.xml", () => {
      const doc = parsed(
        list('<w:numId w:val="0"/>') +
          list('<w:numId w:val="5"/>') +
          list('<w:numId w:val="2"/>') +
          list('<w:numId w:val="3"/>') +
          list('<w:ilvl w:val="4"/><w:numId w:val="1"/>') +
          list('<w:ilvl w:val="2"/><w:numId w:val="1"/>') +
          list("<w:ilvl w:val=\"0\"/>") +
          para(run("plain")),
        extra,
      );
      const noNumbering = parsed(list('<w:numId w:val="1"/>'));

      expect(paragraphsOf(doc).map((p) => p.numbering)).toEqual([
        null,
        null,
        null,
        null,
        null,
        { format: "decimal", text: "", level: 2 },
        null,
        null,
      ]);
      expect(first(paragraphsOf(noNumbering)).numbering).toBeNull();
    });
  });

  describe("document parts", () => {
    it("counts footnotes, endnotes and comments", () => {
      const doc = parsed(para(run("x")), {
        "word/footnotes.xml": partXml(
          "footnotes",
          '<w:footnote w:type="separator" w:id="-1"/><w:footnote w:type="continuationSeparator" w:id="0"/><w:footnote w:id="1"/><w:footnote w:type="normal" w:id="2"/>',
        ),
        "word/endnotes.xml": partXml("endnotes", '<w:endnote w:type="separator"/><w:endnote w:id="1"/>'),
        "word/comments.xml": partXml("comments", '<w:comment w:id="0"/><w:comment w:id="1"/><w:comment w:id="2"/>'),
      });

      expect(doc.notes).toEqual({ footnotes: 2, endnotes: 1, comments: 3, trackedChanges: false });
    });

    it("notes tracked changes", () => {
      expect(parsed(`<w:p><w:ins>${run("a")}</w:ins></w:p>`).notes.trackedChanges).toBe(true);
      expect(parsed('<w:p><w:del><w:r><w:delText>a</w:delText></w:r></w:del></w:p>').notes.trackedChanges).toBe(true);
    });
  });
});
