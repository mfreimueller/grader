import type {
  DocxBlock,
  DocxDocument,
  DocxDrawing,
  DocxHeaderFooter,
  DocxParagraph,
  DocxSection,
  DocxTable,
  RunSegment,
} from "./DocxModel";
import { allParagraphs } from "./docxBlocks";
import { describeProps } from "./describeProps";
import {
  BREAK_TYPES,
  decimalComma,
  labelOr,
  MARGIN_NAMES,
  NUMBER_FORMATS,
  styleDisplayName,
  VARIANT_NAMES,
  WRAP_NAMES,
} from "./docxLabels";

const MAX_PARAGRAPH_TEXT = 300;
const MAX_CELL_TEXT = 60;

const quote = (text: string): string => `"${text}"`;
const visible = (text: string): string => text.replace(/\t/g, "→").replace(/\n/g, "↵");

/** The first `limit` characters; an ellipsis marks what was cut. */
function truncate(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

const yesNo = (value: boolean): string => (value ? "ja" : "nein");
const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

// ---- Seite --------------------------------------------------------------------------------------

function sectionLines(section: DocxSection, index: number): string[] {
  const lines = [`### Abschnitt ${index + 1}`, `- Beginn: ${labelOr(BREAK_TYPES, section.breakType)}`];
  if (section.pageSize !== null) {
    const { widthCm, heightCm } = section.pageSize;
    const orientation = section.orientation === "landscape" ? "Querformat" : "Hochformat";
    lines.push(`- Papier: ${decimalComma(widthCm)} × ${decimalComma(heightCm)} cm, ${orientation}`);
  }
  if (section.margins.size > 0) {
    const margins = [...section.margins].map(
      ([key, value]) => `${labelOr(MARGIN_NAMES, key)} ${decimalComma(value)} cm`,
    );
    lines.push(`- Seitenränder: ${margins.join(", ")}`);
  }
  lines.push(`- Spalten: ${section.columns}`, `- Erste Seite anders: ${yesNo(section.titlePage)}`);
  return lines;
}

function pageLines(doc: DocxDocument): string[] {
  return doc.sections.length === 0
    ? ["Keine Seiteneinstellungen gefunden."]
    : doc.sections.flatMap(sectionLines);
}

// ---- Kopf- und Fußzeilen ----------------------------------------------------------------------

const targetText = (target: string): string => (target === "" ? "(kein Ziel)" : target);
const linkText = (text: string, target: string): string =>
  `Link ${quote(truncate(text, MAX_CELL_TEXT))} → ${targetText(target)}`;

/** Word writes empty first/even headers; they say nothing. */
const hasContent = (entry: DocxHeaderFooter): boolean =>
  entry.text !== "" ||
  entry.fields.length > 0 ||
  entry.hyperlinks.length > 0 ||
  entry.drawings.length > 0;

function headerFooterLine(
  sectionNumber: number,
  kind: string,
  entry: DocxHeaderFooter,
): string {
  const where = `- Abschnitt ${sectionNumber}, ${kind} (${labelOr(VARIANT_NAMES, entry.variant)}): `;
  const fields =
    entry.fields.length === 0 ? "" : ` – Felder: ${entry.fields.map((f) => f.type).join(", ")}`;
  const links =
    entry.hyperlinks.length === 0
      ? ""
      : ` – Links: ${entry.hyperlinks.map((l) => `${quote(l.text)} → ${targetText(l.target)}`).join(", ")}`;
  return `${where}${quote(entry.text)}${fields}${links}`;
}

function headerFooterEntries(doc: DocxDocument): { kind: string; section: number; entry: DocxHeaderFooter }[] {
  return doc.sections.flatMap((section, index) => [
    ...section.headers.map((entry) => ({ kind: "Kopfzeile", section: index + 1, entry })),
    ...section.footers.map((entry) => ({ kind: "Fußzeile", section: index + 1, entry })),
  ]).filter(({ entry }) => hasContent(entry));
}

function headerFooterLines(doc: DocxDocument): string[] {
  const lines = headerFooterEntries(doc).map(({ kind, section, entry }) =>
    headerFooterLine(section, kind, entry),
  );
  return lines.length === 0 ? ["Keine Kopf- oder Fußzeilen."] : lines;
}

// ---- Formatvorlagen -----------------------------------------------------------------------------

function styleLines(doc: DocxDocument): string[] {
  const lines = doc.styles.map((style) => {
    const described = describeProps(style.props);
    const name = styleDisplayName(style.name);
    return described.length === 0 ? `- ${name}` : `- ${name}: ${described.join(", ")}`;
  });
  return lines.length === 0 ? ["Keine Formatvorlagen."] : lines;
}

// ---- Absätze ------------------------------------------------------------------------------------

function numberingText(paragraph: DocxParagraph): string[] {
  const numbering = paragraph.numbering;
  if (numbering === null) return [];
  const level = `(Ebene ${numbering.level + 1})`;
  return [
    numbering.format === "bullet"
      ? `Aufzählung ${quote(numbering.text)} ${level}`
      : `Nummerierung ${labelOr(NUMBER_FORMATS, numbering.format)} ${quote(numbering.text)} ${level}`,
  ];
}

/** `"plain" "formatted" [fett] …`, cut off at the budget. */
function segmentsText(segments: readonly RunSegment[]): string {
  const parts: string[] = [];
  let remaining = MAX_PARAGRAPH_TEXT;
  for (const segment of segments) {
    if (remaining <= 0) {
      parts.push("…");
      break;
    }
    const shown = quote(truncate(visible(segment.text), remaining));
    const described = describeProps(segment.props);
    parts.push(described.length === 0 ? shown : `${shown} [${described.join(", ")}]`);
    remaining -= segment.text.length;
  }
  return parts.join(" ");
}

function drawingMarker(drawing: DocxDrawing): string {
  return drawing.placement === "inline" ? "{Bild}" : "{Objekt}";
}

function paragraphLine(paragraph: DocxParagraph, number: number): string {
  const direct = describeProps(paragraph.direct);
  const parts = [
    styleDisplayName(paragraph.styleName),
    ...(paragraph.outlineLevel === null ? [] : [`Gliederungsebene ${paragraph.outlineLevel}`]),
    ...numberingText(paragraph),
  ];
  const bracket =
    direct.length === 0 ? parts.join("; ") : `${parts.join("; ")} | direkt: ${direct.join(", ")}`;
  const plain = paragraph.runs.every((run) => run.props.size === 0);
  const body = paragraph.text === ""
    ? "(leer)"
    : plain
      ? quote(truncate(visible(paragraph.text), MAX_PARAGRAPH_TEXT))
      : segmentsText(paragraph.runs);
  const markers = [
    ...paragraph.breaks.map((kind) => (kind === "page" ? "{Seitenumbruch}" : "{Spaltenumbruch}")),
    ...paragraph.fields.map((field) => `{${`Feld ${field.type}`.trim()}}`),
    ...paragraph.hyperlinks.map(() => "{Link}"),
    ...paragraph.drawings.map(drawingMarker),
  ];
  return [`${number}. [${bracket}]`, body, ...markers].join(" ");
}

function paragraphLines(doc: DocxDocument): string[] {
  const paragraphs = doc.blocks.filter((b): b is DocxParagraph => b.type === "paragraph");
  return paragraphs.length === 0
    ? ["Keine Absätze."]
    : paragraphs.map((paragraph, index) => paragraphLine(paragraph, index + 1));
}

// ---- Tabellen -----------------------------------------------------------------------------------

function tableLines(table: DocxTable, number: number): string[] {
  const extras = [
    ...(table.styleName === null ? [] : [`Tabellenformatvorlage ${styleDisplayName(table.styleName)}`]),
    ...(table.headerRowRepeats ? ["Kopfzeile wiederholt"] : []),
    ...(table.hasMergedCells ? ["verbundene Zellen"] : []),
    ...(table.hasBorders ? ["Rahmenlinien"] : []),
    ...(table.hasShading ? ["Schattierung"] : []),
  ];
  const size = `${plural(table.rows.length, "Zeile", "Zeilen")} × ${plural(table.columnCount, "Spalte", "Spalten")}`;
  return [
    `- Tabelle ${number}: ${[size, ...extras].join(", ")}`,
    ...table.rows.map(
      (row, index) =>
        `  - Zeile ${index + 1}: ${row.map((cell) => quote(truncate(visible(cell.text), MAX_CELL_TEXT))).join(" | ")}`,
    ),
  ];
}

function tablesOf(doc: DocxDocument): DocxTable[] {
  return doc.blocks.filter((b): b is DocxTable => b.type === "table");
}

// ---- Bilder, Felder (by location) ---------------------------------------------------------------

interface Located {
  readonly label: string;
  readonly paragraphs: readonly DocxParagraph[];
}

/** Top-level paragraphs as "Absatz n", the content of top-level tables as "Tabelle m". */
function locate(blocks: readonly DocxBlock[]): Located[] {
  let paragraphs = 0;
  let tables = 0;
  return blocks.map((block) =>
    block.type === "paragraph"
      ? { label: `Absatz ${++paragraphs}`, paragraphs: [block] }
      : { label: `Tabelle ${++tables}`, paragraphs: allParagraphs([block]) },
  );
}

function drawingLine(label: string, drawing: DocxDrawing): string {
  const kind = drawing.placement === "inline" ? "Bild im Text" : "Objekt frei positioniert";
  const wrap = drawing.wrap === null ? "" : ` (Umbruch: ${labelOr(WRAP_NAMES, drawing.wrap)})`;
  const size =
    drawing.widthCm !== null && drawing.heightCm !== null
      ? `, ${decimalComma(drawing.widthCm)} × ${decimalComma(drawing.heightCm)} cm`
      : "";
  const alt = drawing.altText === null ? "" : `, Alternativtext ${quote(drawing.altText)}`;
  const box = drawing.textBoxText === null ? "" : `, Textfeld ${quote(drawing.textBoxText)}`;
  return `- ${label}: ${kind}${wrap}${size}${alt}${box}`;
}

function drawingLines(located: readonly Located[]): string[] {
  const lines = located.flatMap(({ label, paragraphs }) =>
    paragraphs.flatMap((p) => p.drawings.map((d) => drawingLine(label, d))),
  );
  return lines.length === 0 ? ["Keine Bilder oder Objekte."] : lines;
}

function referenceLines(doc: DocxDocument, located: readonly Located[]): string[] {
  const inHeadersAndFooters = headerFooterEntries(doc).flatMap(({ kind, section, entry }) =>
    entry.hyperlinks.map(
      (l) => `- ${kind} (${labelOr(VARIANT_NAMES, entry.variant)}), Abschnitt ${section}: ${linkText(l.text, l.target)}`,
    ),
  );
  const lines = located.flatMap(({ label, paragraphs }) =>
    paragraphs.flatMap((p) => [
      ...p.fields.map(
        (f) => `- ${label}: ${f.type === "" ? "Feld (leer)" : `Feld ${f.type} (${f.instruction})`}`,
      ),
      ...p.hyperlinks.map((l) => `- ${label}: ${linkText(l.text, l.target)}`),
    ]),
  );
  lines.push(...inHeadersAndFooters);
  return lines.length === 0 ? ["Keine Felder oder Verweise."] : lines;
}

// ---- report -------------------------------------------------------------------------------------

/**
 * German Markdown description of a Word document's formatting, in a stable order. Document
 * properties (author, last editor …) are deliberately not part of the model and never appear.
 */
export function renderFormattingReport(doc: DocxDocument): string {
  const located = locate(doc.blocks);
  const tables = tablesOf(doc);
  const sections: [string, string[]][] = [
    ["Seite", pageLines(doc)],
    ["Kopf- und Fußzeilen", headerFooterLines(doc)],
    ["Formatvorlagen (verwendet)", styleLines(doc)],
    ["Absätze", paragraphLines(doc)],
    [
      "Tabellen",
      tables.length === 0 ? ["Keine Tabellen."] : tables.flatMap((t, i) => tableLines(t, i + 1)),
    ],
    ["Bilder und Objekte", drawingLines(located)],
    ["Felder und Verweise", referenceLines(doc, located)],
    [
      "Sonstiges",
      [
        `- Fußnoten: ${doc.notes.footnotes}`,
        `- Endnoten: ${doc.notes.endnotes}`,
        `- Kommentare: ${doc.notes.comments}`,
        `- Änderungen nachverfolgt: ${yesNo(doc.notes.trackedChanges)}`,
      ],
    ],
  ];
  return [
    "# Formatierungsbericht",
    "",
    "Dieser Bericht wurde von Grader automatisch aus der Word-Datei (.docx) erzeugt. " +
      "Metadaten wie Autor/in oder Dokumenteigenschaften sind bewusst nicht enthalten.",
    "",
    ...sections.flatMap(([title, lines]) => [`## ${title}`, "", ...lines, ""]),
  ].join("\n");
}
