import fs from "node:fs/promises";
import path from "node:path";
import { FsHandinWorkspaceBuilder } from "../../../../src/infrastructure/gradeflow/FsHandinWorkspaceBuilder";
import { buildDocx } from "./docxFixture";
import { entryOf, Harness, STUDENTS, walk } from "./workspaceHarness";
import { buildZip } from "./zipFixture";

describe("FsHandinWorkspaceBuilder: Word files in J;DE runs", () => {
  let h: Harness;
  let builder: FsHandinWorkspaceBuilder;

  beforeEach(async () => {
    h = new Harness();
    await h.setup();
    builder = new FsHandinWorkspaceBuilder();
  });
  afterEach(async () => {
    await h.teardown(builder);
  });

  it("writes a report for a docx of the package and notes for docx and doc hand-ins", async () => {
    const result = await builder.buildJide({
      packageZip: buildZip([
        { name: "aufgabe.md", data: "# A\n" },
        { name: "files/Vorlage.docx", data: buildDocx({ bodyText: "Vorlage" }), deflate: true },
      ]),
      handins: [
        {
          studentId: "s1",
          files: [
            { path: "Arbeit.docx", content: "text that is not a zip" },
            { path: "alt.doc", content: "x" },
          ],
        },
      ],
      pseudonyms: h.map,
      students: STUDENTS.map(({ firstName, lastName }) => ({ firstName, lastName })),
      outputInstructions: "# Output\n",
      skill: { id: "word-formatierung", dir: path.join(h.src, "skill") },
    });
    if (!result.ok) throw result.error;
    h.built.push(result.value.root);

    const files = await walk(result.value.root);
    expect(files).toEqual(
      expect.arrayContaining([
        "assignment/files/Vorlage.docx",
        "assignment/files/Vorlage.docx.format.md",
        `handins/${h.tokenOf("s1")}/Arbeit.docx.format.md`,
        `handins/${h.tokenOf("s1")}/alt.doc.format.md`,
      ]),
    );
    expect(
      await fs.readFile(path.join(result.value.root, "assignment", "files", "Vorlage.docx.format.md"), "utf8"),
    ).toContain('"Vorlage"');
    expect(entryOf(result.value.report, "Arbeit.docx.format.md").kind).toBe("unreadable-docx");
    expect(entryOf(result.value.report, "alt.doc.format.md").kind).toBe("unsupported-format");
    // The line numbers of a J;DE file are only trusted for text.
    expect(result.value.files.map((f) => f.lineCount)).toEqual([0, 0]);
  });
});
