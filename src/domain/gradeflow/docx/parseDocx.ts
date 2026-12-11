import { Result } from "../../shared/Result";
import { ValidationError } from "../../../shared/errors";
import type { DocxDocument, DocxNotes, DocxStyleUse } from "./DocxModel";
import { parseBlocks } from "./docxBlocks";
import { newState, ParseContext } from "./docxContext";
import { optionalPart, relationships } from "./docxParts";
import { NumberingTable } from "./docxNumbering";
import { readSection } from "./docxSection";
import { StyleTable } from "./docxStyles";
import { attr, child, childElements, descendants, parseXml, XmlElement } from "./xmlTree";

/** Footnotes, endnotes and comments; footnotes and endnotes without the separators Word always writes. */
function countEntries(root: XmlElement | undefined, name: string): number {
  return (root === undefined ? [] : childElements(root, name)).filter((note) => {
    const type = attr(note, "w:type");
    return type === undefined || type === "normal";
  }).length;
}

/**
 * Builds the model from the XML parts of a .docx (`word/document.xml` is required, everything else
 * optional). Elements it does not know are ignored; only a missing or malformed main part fails.
 */
export function parseDocx(parts: ReadonlyMap<string, string>): Result<DocxDocument> {
  const raw = parts.get("word/document.xml");
  if (raw === undefined) return Result.fail(new ValidationError("word/document.xml is missing"));
  const parsed = parseXml(raw);
  if (!parsed.ok) return Result.fail(parsed.error);
  const body = child(parsed.value, "w:body");
  if (parsed.value.name !== "w:document" || body === undefined) {
    return Result.fail(new ValidationError("word/document.xml is not a Word document"));
  }

  const context: ParseContext = {
    styles: StyleTable.from(optionalPart(parts, "word/styles.xml")),
    numbering: NumberingTable.from(optionalPart(parts, "word/numbering.xml")),
    rels: relationships(optionalPart(parts, "word/_rels/document.xml.rels")),
    state: newState(),
  };
  const blocks = parseBlocks(body, context);
  const styles: DocxStyleUse[] = [...context.state.usedStyles].map(([name, props]) => ({
    name,
    props,
  }));
  const notes: DocxNotes = {
    footnotes: countEntries(optionalPart(parts, "word/footnotes.xml"), "w:footnote"),
    endnotes: countEntries(optionalPart(parts, "word/endnotes.xml"), "w:endnote"),
    comments: countEntries(optionalPart(parts, "word/comments.xml"), "w:comment"),
    trackedChanges:
      descendants(body, "w:ins").length + descendants(body, "w:del").length > 0,
  };
  return Result.ok({
    sections: context.state.sectionProperties.map((sectPr) => readSection(sectPr, context, parts)),
    blocks,
    styles,
    notes,
  });
}
