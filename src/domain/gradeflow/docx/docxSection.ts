import type {
  DocxHeaderFooter,
  DocxSection,
  HeaderFooterVariant,
} from "./DocxModel";
import { allParagraphs, parseBlocks } from "./docxBlocks";
import { newState, ParseContext } from "./docxContext";
import { optionalPart, relationships } from "./docxParts";
import { numberOf, toggleOf, twipsToCm } from "./docxProps";
import { attr, child, childElements, parseXml, XmlElement } from "./xmlTree";

const MARGINS = ["top", "bottom", "left", "right", "header", "footer", "gutter"] as const;
const VARIANTS: ReadonlySet<string> = new Set<HeaderFooterVariant>(["default", "first", "even"]);
const SEPARATOR = " / ";

const isVariant = (value: string): value is HeaderFooterVariant => VARIANTS.has(value);

/** Relationship targets are relative to `word/` unless they start with a slash. */
const partName = (target: string): string =>
  target.startsWith("/") ? target.slice(1) : `word/${target}`;

/** `word/header1.xml` has its relationships in `word/_rels/header1.xml.rels`. */
const relsNameOf = (name: string): string => name.replace(/([^/]*)$/, "_rels/$1.rels");

function readHeaderFooter(
  reference: XmlElement,
  context: ParseContext,
  parts: ReadonlyMap<string, string>,
): DocxHeaderFooter | null {
  const variant = attr(reference, "w:type") ?? "default";
  const id = attr(reference, "r:id");
  const target = id === undefined ? undefined : context.rels.get(id);
  const name = target === undefined ? undefined : partName(target);
  const raw = name === undefined ? undefined : parts.get(name);
  const parsed = raw === undefined ? undefined : parseXml(raw);
  if (!isVariant(variant) || name === undefined || parsed === undefined || !parsed.ok) return null;
  // A header has its own field state, and its hyperlinks are resolved through its own relationships.
  const rels = relationships(optionalPart(parts, relsNameOf(name)));
  const blocks = parseBlocks(parsed.value, { ...context, rels, state: newState() });
  const paragraphs = allParagraphs(blocks);
  return {
    variant,
    text: paragraphs
      .map((p) => p.text.trim())
      .filter((text) => text !== "")
      .join(SEPARATOR),
    fields: paragraphs.flatMap((p) => p.fields),
    hyperlinks: paragraphs.flatMap((p) => p.hyperlinks),
    drawings: paragraphs.flatMap((p) => p.drawings),
  };
}

export function readSection(
  sectPr: XmlElement,
  context: ParseContext,
  parts: ReadonlyMap<string, string>,
): DocxSection {
  const pgSz = child(sectPr, "w:pgSz");
  const width = numberOf(attr(pgSz, "w:w"));
  const height = numberOf(attr(pgSz, "w:h"));
  const known = width !== undefined && height !== undefined;
  const margins = new Map<string, number>();
  for (const key of MARGINS) {
    const value = numberOf(attr(child(sectPr, "w:pgMar"), `w:${key}`));
    if (value !== undefined) margins.set(key, twipsToCm(value));
  }
  const titlePg = child(sectPr, "w:titlePg");
  const headersAndFooters = (name: string): DocxHeaderFooter[] =>
    childElements(sectPr, name)
      .map((reference) => readHeaderFooter(reference, context, parts))
      .filter((found): found is DocxHeaderFooter => found !== null);
  return {
    pageSize: known ? { widthCm: twipsToCm(width), heightCm: twipsToCm(height) } : null,
    orientation:
      attr(pgSz, "w:orient") === "landscape" || (known && width > height)
        ? "landscape"
        : "portrait",
    margins,
    columns: numberOf(attr(child(sectPr, "w:cols"), "w:num")) ?? 1,
    breakType: attr(child(sectPr, "w:type"), "w:val") ?? "nextPage",
    titlePage: titlePg !== undefined && toggleOf(attr(titlePg, "w:val")),
    headers: headersAndFooters("w:headerReference"),
    footers: headersAndFooters("w:footerReference"),
  };
}
