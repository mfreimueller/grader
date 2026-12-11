import fs from "node:fs/promises";
import path from "node:path";
import { FsHandinWorkspaceBuilder } from "../../../../src/infrastructure/gradeflow/FsHandinWorkspaceBuilder";
import { entryOf, FOLDER_FILE, Harness, walk } from "./workspaceHarness";
import { buildDocx } from "./docxFixture";
import { buildZip } from "./zipFixture";

describe("FsHandinWorkspaceBuilder: Word hand-ins", () => {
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

  const buildOne = async (b: FsHandinWorkspaceBuilder = builder) =>
    h.build(b, h.input([h.handin("s1", [FOLDER_FILE])]));

  const handinFiles = async (root: string): Promise<string[]> => {
    const all = await walk(path.join(root, "handins", h.tokenOf("s1")));
    return all.filter((f) => !f.endsWith("/"));
  };

  const read = (root: string, relative: string): Promise<string> =>
    fs.readFile(path.join(root, "handins", h.tokenOf("s1"), relative), "utf8");

  describe("a .docx file in the hand-in folder", () => {
    it("writes the formatting report instead of the binary", async () => {
      await h.write(
        FOLDER_FILE,
        "Arbeit.docx",
        buildDocx({ bodyText: "Hallo Welt", headerText: "Seitenkopf" }),
      );

      const { root, report } = await buildOne();

      expect(await handinFiles(root)).toEqual(["Arbeit.docx.format.md"]);
      const text = await read(root, "Arbeit.docx.format.md");
      expect(text).toContain("# Formatierungsbericht");
      expect(text).toContain('[Überschrift 1] "Hallo Welt"');
      expect(text).toContain('Kopfzeile (Standard): "Seitenkopf"');
      expect(text).toContain("- Papier: 21 × 29,7 cm, Hochformat");
      expect(entryOf(report, "Arbeit.docx.format.md")).toMatchObject({ kind: "docx-report" });
    });

    it("keeps a link of the footer", async () => {
      await h.write(FOLDER_FILE, "Arbeit.docx", buildDocx({ bodyText: "x", footerLink: "http://www.wko.at" }));

      const { root } = await buildOne();

      const text = await read(root, "Arbeit.docx.format.md");
      expect(text).toContain('Fußzeile (Standard): "Link" – Links: "Link" → http://www.wko.at');
    });

    it("scrubs names in the body, the header and the file name, and reports the replacements", async () => {
      await h.write(
        FOLDER_FILE,
        "Max Mustermann Abgabe.docx",
        buildDocx({ bodyText: "Von Max Mustermann", headerText: "Erika Musterfrau" }),
      );

      const { root, report } = await buildOne();

      const [file] = await handinFiles(root);
      expect(file).toBe("STUDENT Abgabe.docx.format.md");
      const text = await read(root, file ?? "");
      expect(text).toContain('"Von STUDENT"');
      expect(text).not.toMatch(/Mustermann|Musterfrau/);
      const entry = entryOf(report, "STUDENT Abgabe.docx.format.md");
      expect(entry.kind).toBe("docx-report");
      expect(entry.replacements).toBeGreaterThanOrEqual(3);
      expect(JSON.stringify(report)).not.toMatch(/Mustermann|Musterfrau/);
    });

    it("never lets document properties reach the workspace", async () => {
      await h.write(
        FOLDER_FILE,
        "Arbeit.docx",
        buildDocx({ bodyText: "x", creator: "Zacharias Nebenfigur" }),
      );

      const { root } = await buildOne();

      for (const file of await handinFiles(root)) {
        expect(await read(root, file)).not.toContain("Nebenfigur");
      }
    });

    it("does not read the pictures: a big image and a docx above the single-file limit are fine", async () => {
      await h.write(FOLDER_FILE, "Mit Bild.docx", buildDocx({ bodyText: "x", mediaBytes: 3 * 1024 * 1024 }));

      const { root, report } = await buildOne();

      expect(entryOf(report, "Mit Bild.docx.format.md").kind).toBe("docx-report");
      expect((await fs.stat(path.join(root, "handins", h.tokenOf("s1"), "Mit Bild.docx.format.md"))).size).toBeLessThan(4000);
    });

    it("reports a docx above the archive limit as too large", async () => {
      await h.write(FOLDER_FILE, "Riesig.docx", buildDocx({ bodyText: "x", mediaBytes: 5000 }));
      const small = new FsHandinWorkspaceBuilder({ maxArchiveBytes: 4000 });

      const { root, report } = await buildOne(small);

      expect(entryOf(report, "Riesig.docx").kind).toBe("too-large");
      expect(await handinFiles(root)).toEqual([]);
    });

    it("keeps a .docm and an upper-case extension as Word documents", async () => {
      await h.write(FOLDER_FILE, "a.docm", buildDocx({ bodyText: "x" }));
      await h.write(FOLDER_FILE, "B.DOCX", buildDocx({ bodyText: "y" }));

      const { report } = await buildOne();

      expect(entryOf(report, "a.docm.format.md").kind).toBe("docx-report");
      expect(entryOf(report, "B.DOCX.format.md").kind).toBe("docx-report");
    });

    it("writes a one-line note for a corrupt file, so it is graded as a problem", async () => {
      await h.write(FOLDER_FILE, "Kaputt.docx", Buffer.from("das ist kein zip"));
      await h.write(FOLDER_FILE, "Leer.docx", buildZip([{ name: "foo.txt", data: "x" }]));

      const { root, report } = await buildOne();

      expect(await read(root, "Kaputt.docx.format.md")).toBe(
        "Die Datei Kaputt.docx konnte nicht gelesen werden (beschädigt oder kein Word-Dokument).\n",
      );
      expect(entryOf(report, "Kaputt.docx.format.md").kind).toBe("unreadable-docx");
      expect(entryOf(report, "Leer.docx.format.md").kind).toBe("unreadable-docx");
    });

    it("writes a note for the legacy .doc format", async () => {
      await h.write(FOLDER_FILE, "Alt Max Mustermann.doc", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0]));

      const { root, report } = await buildOne();

      expect(await read(root, "Alt STUDENT.doc.format.md")).toBe(
        "Die Datei Alt STUDENT.doc ist im alten Word-Format (.doc) und kann nicht gelesen werden.\n",
      );
      expect(entryOf(report, "Alt STUDENT.doc.format.md").kind).toBe("unsupported-format");
    });
  });

  describe("a .docx file inside a hand-in zip", () => {
    it("is turned into a report, even if it is bigger than the single-file limit", async () => {
      await h.write(
        FOLDER_FILE,
        "Abgabe.zip",
        buildZip([
          { name: "Arbeit.docx", data: buildDocx({ bodyText: "Im Zip", mediaBytes: 3 * 1024 * 1024 }), deflate: true },
          { name: "gross.bin", data: Buffer.alloc(3 * 1024 * 1024) },
        ]),
      );

      const { root, report } = await buildOne();

      expect(await handinFiles(root)).toEqual(["Abgabe/Arbeit.docx.format.md"]);
      expect(await read(root, "Abgabe/Arbeit.docx.format.md")).toContain('"Im Zip"');
      expect(entryOf(report, "Abgabe/Arbeit.docx.format.md").kind).toBe("docx-report");
      expect(entryOf(report, "Abgabe/gross.bin").kind).toBe("too-large");
    });
  });

  describe("teacher material", () => {
    beforeEach(async () => {
      await fs.mkdir(path.join(h.handinsDir, FOLDER_FILE));
    });

    it("keeps the assignment docx and writes its report next to it, without scrubbing", async () => {
      const assignment = path.join(h.src, "Anleitung.docx");
      await fs.writeFile(assignment, buildDocx({ bodyText: "Anleitung für Max Mustermann" }));

      const { root } = await h.build(
        builder,
        h.input([h.handin("s1", [FOLDER_FILE])], { assignmentPath: assignment }),
      );

      const files = await walk(root);
      expect(files).toEqual(expect.arrayContaining(["ASSIGNMENT.docx", "ASSIGNMENT.docx.format.md"]));
      expect(await fs.readFile(path.join(root, "ASSIGNMENT.docx.format.md"), "utf8")).toContain(
        "Anleitung für Max Mustermann",
      );
      expect((await fs.readFile(path.join(root, "ASSIGNMENT.docx"))).subarray(0, 2).toString()).toBe("PK");
    });

    it("writes a note next to a corrupt material docx", async () => {
      const solution = path.join(h.src, "Loesung.docx");
      await fs.writeFile(solution, "kein zip");

      const { root } = await h.build(
        builder,
        h.input([h.handin("s1", [FOLDER_FILE])], { solutionPath: solution }),
      );

      expect(await fs.readFile(path.join(root, "SOLUTION.docx.format.md"), "utf8")).toBe(
        "Die Datei SOLUTION.docx konnte nicht gelesen werden (beschädigt oder kein Word-Dokument).\n",
      );
    });

    it("writes reports for docx files inside an assignment folder, also above the single-file limit", async () => {
      const dir = path.join(h.src, "aufgabe");
      await fs.mkdir(path.join(dir, "vorlage"), { recursive: true });
      await fs.writeFile(path.join(dir, "vorlage", "Vorlage.docx"), buildDocx({ bodyText: "Vorlage", mediaBytes: 3 * 1024 * 1024 }));
      await fs.writeFile(path.join(dir, "Notiz.txt"), "n");

      const { root } = await h.build(
        builder,
        h.input([h.handin("s1", [FOLDER_FILE])], { assignmentPath: dir, assignmentKind: "directory" }),
      );

      const files = await walk(root);
      expect(files).toEqual(
        expect.arrayContaining(["assignment/Notiz.txt", "assignment/vorlage/Vorlage.docx", "assignment/vorlage/Vorlage.docx.format.md"]),
      );
    });
  });
});
