import type { Props } from "./DocxModel";
import { attr, child, XmlElement } from "./xmlTree";

const round = (value: number): string => String(Math.round(value * 100) / 100);

/** Parses a number attribute; undefined when it is missing or not numeric. */
export function numberOf(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

export const twipsToCm = (twips: number): number => Math.round(((twips * 2.54) / 1440) * 100) / 100;
export const emuToCm = (emu: number): number => Math.round((emu / 360000) * 100) / 100;

/** Toggle properties: no value or an "on" value switches on, "false"/"0"/"off" switches off. */
export function toggleOf(raw: string | undefined): boolean {
  return raw === undefined || !["false", "0", "off"].includes(raw);
}

type Convert = (raw: string | undefined) => string | undefined;

const text: Convert = (raw) => raw;
const unit =
  (factor: number): Convert =>
  (raw) => {
    const value = numberOf(raw);
    return value === undefined ? undefined : round(value * factor);
  };
const cm: Convert = (raw) => {
  const value = numberOf(raw);
  return value === undefined ? undefined : String(twipsToCm(value));
};
const toggle: Convert = (raw) => String(toggleOf(raw));

interface Spec {
  readonly key: string;
  readonly element: string;
  /** Attribute holding the value; toggles without one read as "on". */
  readonly attribute: string;
  readonly convert: Convert;
}

const spec = (key: string, element: string, attribute: string, convert: Convert): Spec => ({
  key,
  element,
  attribute,
  convert,
});

const RUN_SPECS: readonly Spec[] = [
  spec("font", "w:rFonts", "w:ascii", text),
  spec("size", "w:sz", "w:val", unit(0.5)),
  spec("bold", "w:b", "w:val", toggle),
  spec("italic", "w:i", "w:val", toggle),
  spec("underline", "w:u", "w:val", text),
  spec("strike", "w:strike", "w:val", toggle),
  spec("color", "w:color", "w:val", text),
  spec("highlight", "w:highlight", "w:val", text),
  spec("caps", "w:caps", "w:val", toggle),
  spec("smallCaps", "w:smallCaps", "w:val", toggle),
  spec("vertAlign", "w:vertAlign", "w:val", text),
];

const PARAGRAPH_SPECS: readonly Spec[] = [
  spec("align", "w:jc", "w:val", text),
  spec("spaceBefore", "w:spacing", "w:before", unit(1 / 20)),
  spec("spaceAfter", "w:spacing", "w:after", unit(1 / 20)),
  spec("indentLeft", "w:ind", "w:left", cm),
  spec("indentFirst", "w:ind", "w:firstLine", cm),
  spec("hanging", "w:ind", "w:hanging", cm),
  spec("keepNext", "w:keepNext", "w:val", toggle),
  spec("pageBreakBefore", "w:pageBreakBefore", "w:val", toggle),
  spec("shading", "w:shd", "w:fill", text),
];

function readSpecs(container: XmlElement | undefined, specs: readonly Spec[]): Map<string, string> {
  const props = new Map<string, string>();
  for (const { key, element, attribute, convert } of specs) {
    const found = child(container, element);
    if (found === undefined) continue;
    const converted = convert(attr(found, attribute));
    if (converted !== undefined) props.set(key, converted);
  }
  return props;
}

/** Direct character formatting from a `w:rPr`. */
export function readRunProps(rPr: XmlElement | undefined): Map<string, string> {
  return readSpecs(rPr, RUN_SPECS);
}

export interface NumRef {
  readonly numId: string;
  readonly level: number;
}

export interface ParagraphFacts {
  readonly props: Map<string, string>;
  /** 1-based, or null. */
  readonly outlineLevel: number | null;
  readonly numPr: NumRef | null;
}

/** Everything a `w:pPr` says that the report cares about. */
export function readParagraphFacts(pPr: XmlElement | undefined): ParagraphFacts {
  const props = readSpecs(pPr, PARAGRAPH_SPECS);
  const spacing = child(pPr, "w:spacing");
  const line = numberOf(attr(spacing, "w:line"));
  if (line !== undefined) {
    const rule = attr(spacing, "w:lineRule") ?? "auto";
    props.set("line", round(rule === "auto" ? line / 240 : line / 20));
    props.set("lineRule", rule);
  }
  if (child(pPr, "w:pBdr") !== undefined) props.set("border", "true");
  const outline = numberOf(attr(child(pPr, "w:outlineLvl"), "w:val"));
  const numPr = child(pPr, "w:numPr");
  const numId = attr(child(numPr, "w:numId"), "w:val");
  return {
    props,
    outlineLevel: outline === undefined ? null : outline + 1,
    numPr:
      numId === undefined
        ? null
        : { numId, level: numberOf(attr(child(numPr, "w:ilvl"), "w:val")) ?? 0 },
  };
}

/** Later maps win. */
export function mergeProps(...layers: readonly Props[]): Map<string, string> {
  const merged = new Map<string, string>();
  for (const layer of layers) for (const [key, value] of layer) merged.set(key, value);
  return merged;
}
