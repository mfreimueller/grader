import {
  docxKind,
  isDocxPartNeeded,
} from "../../../../../src/domain/gradeflow/handinFileRules";

describe("handinFileRules (docx)", () => {
  describe("docxKind", () => {
    it.each(["a.docx", "A.DOCX", "x/y.docm", "Abgabe.Docm"])("sees %s as docx", (name) => {
      expect(docxKind(name)).toBe("docx");
    });

    it.each(["a.doc", "A.DOC"])("sees %s as legacy doc", (name) => {
      expect(docxKind(name)).toBe("legacy-doc");
    });

    it.each(["a.pdf", "a.docx.txt", "docx", "a.dotx", "a.odt"])("ignores %s", (name) => {
      expect(docxKind(name)).toBeNull();
    });
  });

  describe("isDocxPartNeeded", () => {
    it.each([
      "word/document.xml",
      "word/styles.xml",
      "word/numbering.xml",
      "word/_rels/document.xml.rels",
      "word/header1.xml",
      "word/header.xml",
      "word/footer12.xml",
      "word/footnotes.xml",
      "word/endnotes.xml",
      "word/comments.xml",
      "word/_rels/header1.xml.rels",
      "word/_rels/footer12.xml.rels",
      "word/_rels/footer.xml.rels",
    ])("needs %s", (name) => {
      expect(isDocxPartNeeded(name)).toBe(true);
    });

    it.each([
      "word/media/image1.png",
      "docProps/core.xml",
      "docProps/app.xml",
      "customXml/item1.xml",
      "word/embeddings/oleObject1.bin",
      "word/theme/theme1.xml",
      "word/settings.xml",
      "[Content_Types].xml",
      "word/headerX.xml",
      "word/_rels/headerX.xml.rels",
      "word/_rels/styles.xml.rels",
      "xword/document.xml",
    ])("never reads %s", (name) => {
      expect(isDocxPartNeeded(name)).toBe(false);
    });
  });
});
