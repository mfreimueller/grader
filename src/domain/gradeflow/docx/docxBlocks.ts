import type { DocxBlock, DocxCell, DocxParagraph, DocxTable } from "./DocxModel";
import type { ParseContext } from "./docxContext";
import { parseParagraph } from "./docxParagraph";
import { numberOf } from "./docxProps";
import { attr, child, childElements, XmlElement } from "./xmlTree";

const SEPARATOR = " / ";

const isParagraph = (block: DocxBlock): block is DocxParagraph => block.type === "paragraph";

/** Paragraphs and tables below `parent` (a body, a table cell, a header …), in document order. */
export function parseBlocks(parent: XmlElement, context: ParseContext): DocxBlock[] {
  const blocks: DocxBlock[] = [];
  for (const element of childElements(parent)) {
    if (element.name === "w:p") blocks.push(parseParagraph(element, context));
    else if (element.name === "w:tbl") blocks.push(parseTable(element, context));
    else if (element.name === "w:sectPr") context.state.sectionProperties.push(element);
    else if (element.name === "w:sdt") {
      const content = child(element, "w:sdtContent");
      if (content !== undefined) blocks.push(...parseBlocks(content, context));
    }
  }
  return blocks;
}

function parseCell(cell: XmlElement, context: ParseContext): DocxCell {
  const blocks = parseBlocks(cell, context);
  return { text: blocks.filter(isParagraph).map((p) => p.text).join(SEPARATOR), blocks };
}

function parseTable(table: XmlElement, context: ParseContext): DocxTable {
  const rowElements = childElements(table, "w:tr");
  const cellElements = rowElements.map((row) => childElements(row, "w:tc"));
  const cellProperties = cellElements.flat().map((cell) => child(cell, "w:tcPr"));
  const spanOf = (cell: XmlElement): number =>
    numberOf(attr(child(child(cell, "w:tcPr"), "w:gridSpan"), "w:val")) ?? 1;
  const shadings = cellProperties.map((pr) => attr(child(pr, "w:shd"), "w:fill"));
  return {
    type: "table",
    styleName: context.styles.nameOf(attr(child(child(table, "w:tblPr"), "w:tblStyle"), "w:val")),
    columnCount: Math.max(
      0,
      ...cellElements.map((cells) => cells.reduce((sum, cell) => sum + spanOf(cell), 0)),
    ),
    headerRowRepeats: rowElements.some(
      (row) => child(child(row, "w:trPr"), "w:tblHeader") !== undefined,
    ),
    hasMergedCells:
      cellElements.flat().some((cell) => spanOf(cell) > 1) ||
      cellProperties.some((pr) => child(pr, "w:vMerge") !== undefined),
    hasBorders:
      child(child(table, "w:tblPr"), "w:tblBorders") !== undefined ||
      cellProperties.some((pr) => child(pr, "w:tcBorders") !== undefined),
    hasShading: shadings.some((fill) => fill !== undefined && fill !== "auto"),
    rows: cellElements.map((cells) => cells.map((cell) => parseCell(cell, context))),
  };
}

/** Every paragraph below `blocks`, including those of table cells. */
export function allParagraphs(blocks: readonly DocxBlock[]): DocxParagraph[] {
  return blocks.flatMap((block) =>
    block.type === "paragraph"
      ? [block]
      : block.rows.flatMap((row) => row.flatMap((cell) => allParagraphs(cell.blocks))),
  );
}
