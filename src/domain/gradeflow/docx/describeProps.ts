import type { Props } from "./DocxModel";
import { ALIGNMENTS, decimalComma, labelOr, styleDisplayName, VERTICAL_ALIGNMENTS } from "./docxLabels";

type Describe = (value: string, props: Props) => string;

const toggle =
  (label: string): Describe =>
  (value) =>
    value === "true" ? label : `nicht ${label}`;
const fixed =
  (label: string): Describe =>
  () =>
    label;
const withValue =
  (prefix: string, suffix: string): Describe =>
  (value) =>
    `${prefix} ${decimalComma(value)}${suffix}`;

const LINE_RULES: Readonly<Record<string, string>> = { exact: "genau", atLeast: "mindestens" };

const describeLine: Describe = (value, props) => {
  const rule = LINE_RULES[String(props.get("lineRule"))];
  return rule === undefined
    ? `Zeilenabstand ${decimalComma(value)}-fach`
    : `Zeilenabstand ${rule} ${decimalComma(value)} pt`;
};

const describeUnderline: Describe = (value) =>
  value === "none" ? "nicht unterstrichen" : value === "single" ? "unterstrichen" : `unterstrichen (${value})`;

/** In the order they are shown. */
const DESCRIBERS: readonly (readonly [string, Describe])[] = [
  ["characterStyle", (value) => `Zeichenformatvorlage ${styleDisplayName(value)}`],
  ["font", (value) => `Schriftart ${value}`],
  ["size", (value) => `${decimalComma(value)} pt`],
  ["bold", toggle("fett")],
  ["italic", toggle("kursiv")],
  ["underline", describeUnderline],
  ["strike", toggle("durchgestrichen")],
  ["color", (value) => (value === "auto" ? "Farbe automatisch" : `Farbe ${value}`)],
  ["highlight", (value) => `Hervorhebung ${value}`],
  ["caps", toggle("Großbuchstaben")],
  ["smallCaps", toggle("Kapitälchen")],
  ["vertAlign", (value) => labelOr(VERTICAL_ALIGNMENTS, value)],
  ["align", (value) => labelOr(ALIGNMENTS, value)],
  ["spaceBefore", withValue("Abstand vor", " pt")],
  ["spaceAfter", withValue("Abstand nach", " pt")],
  ["line", describeLine],
  ["indentLeft", withValue("Einzug links", " cm")],
  ["indentFirst", withValue("Erstzeileneinzug", " cm")],
  ["hanging", withValue("hängender Einzug", " cm")],
  ["keepNext", toggle("mit nächstem Absatz zusammenhalten")],
  ["pageBreakBefore", toggle("Seitenumbruch davor")],
  ["border", fixed("Rahmenlinien")],
  ["shading", (value) => `Schattierung ${value}`],
];

/** German phrases for the properties in `props`, in a fixed order. */
export function describeProps(props: Props): string[] {
  return DESCRIBERS.flatMap(([key, describe]) => {
    const value = props.get(key);
    return value === undefined ? [] : [describe(value, props)];
  });
}
