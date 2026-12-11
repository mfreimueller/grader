import { parseDocx } from "../../../../../src/domain/gradeflow/docx/parseDocx";
import type {
  DocxBlock,
  DocxDocument,
  DocxParagraph,
  DocxTable,
} from "../../../../../src/domain/gradeflow/docx/DocxModel";

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"';

export const documentXml = (body: string): string =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}</w:body></w:document>`;

export const stylesXml = (inner: string): string =>
  `<?xml version="1.0"?><w:styles ${NS}>${inner}</w:styles>`;

export const numberingXml = (inner: string): string =>
  `<w:numbering ${NS}>${inner}</w:numbering>`;

export const relsXml = (rels: Record<string, string>, external: string[] = []): string =>
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  Object.entries(rels)
    .map(
      ([id, target]) =>
        `<Relationship Id="${id}" Type="t" Target="${target}"${external.includes(id) ? ' TargetMode="External"' : ""}/>`,
    )
    .join("") +
  "</Relationships>";

export const partXml = (root: string, inner: string): string =>
  `<w:${root} ${NS}>${inner}</w:${root}>`;

/** Run with text and optional run properties. */
export const run = (text: string, rPr = ""): string =>
  `<w:r>${rPr === "" ? "" : `<w:rPr>${rPr}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;

export const para = (inner: string, pPr = ""): string =>
  `<w:p>${pPr === "" ? "" : `<w:pPr>${pPr}</w:pPr>`}${inner}</w:p>`;

export function parsed(
  body: string,
  extra: Record<string, string> = {},
): DocxDocument {
  const parts = new Map<string, string>([
    ["word/document.xml", documentXml(body)],
    ...Object.entries(extra),
  ]);
  const result = parseDocx(parts);
  if (!result.ok) throw result.error;
  return result.value;
}

export const paragraphsOf = (doc: DocxDocument): DocxParagraph[] =>
  doc.blocks.filter((b: DocxBlock): b is DocxParagraph => b.type === "paragraph");

export const tablesOf = (doc: DocxDocument): DocxTable[] =>
  doc.blocks.filter((b: DocxBlock): b is DocxTable => b.type === "table");

export const asObject = (props: ReadonlyMap<string, string>): Record<string, string> =>
  Object.fromEntries(props);

export const first = <T>(items: readonly T[]): T => {
  const item = items[0];
  if (item === undefined) throw new Error("empty");
  return item;
};
