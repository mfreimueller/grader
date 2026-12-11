import {
  legacyDocNote,
  unreadableDocxNote,
} from "../../../../../src/domain/gradeflow/docx/docxNotes";

describe("docxNotes", () => {
  it("says in one line that a Word file could not be read", () => {
    expect(unreadableDocxNote("Abgabe.docx")).toBe(
      "Die Datei Abgabe.docx konnte nicht gelesen werden (beschädigt oder kein Word-Dokument).\n",
    );
  });

  it("says in one line that the old .doc format is not supported", () => {
    expect(legacyDocNote("Abgabe.doc")).toBe(
      "Die Datei Abgabe.doc ist im alten Word-Format (.doc) und kann nicht gelesen werden.\n",
    );
  });
});
