// German display names for what Word calls things in its XML.

const STYLE_NAMES: Readonly<Record<string, string>> = {
  normal: "Standard",
  title: "Titel",
  subtitle: "Untertitel",
  "list paragraph": "Listenabsatz",
  caption: "Beschriftung",
  header: "Kopfzeile",
  footer: "Fußzeile",
  "table grid": "Tabellenraster",
  "toc heading": "Inhaltsverzeichnisüberschrift",
  "footnote text": "Fußnotentext",
  "body text": "Textkörper",
  "list bullet": "Aufzählungszeichen",
  "list number": "Listennummer",
  "no spacing": "Kein Leerraum",
  quote: "Zitat",
  hyperlink: "Link",
  "table of figures": "Abbildungsverzeichnis",
  emphasis: "Hervorhebung",
  "intense emphasis": "Intensive Hervorhebung",
  strong: "Fett",
  "subtle emphasis": "Schwache Hervorhebung",
  "subtle reference": "Schwacher Verweis",
  "intense reference": "Intensiver Verweis",
  "book title": "Buchtitel",
  "intense quote": "Intensives Zitat",
  "placeholder text": "Platzhaltertext",
  followedhyperlink: "Besuchter Link",
};

/** Built-in styles in the German Word display name; custom names verbatim. */
export function styleDisplayName(name: string): string {
  const lower = name.toLowerCase();
  const known = STYLE_NAMES[lower];
  if (known !== undefined) return known;
  const heading = /^heading (\d)$/.exec(lower);
  if (heading !== null) return `Überschrift ${heading[1]}`;
  const toc = /^toc (\d)$/.exec(lower);
  return toc === null ? name : `Verzeichnis ${toc[1]}`;
}

/** `labelOr(map, key)`: the label for a known key, the key itself otherwise. */
export const labelOr = (labels: Readonly<Record<string, string>>, key: string): string =>
  labels[key] ?? key;

/** 2.5 → "2,5". */
export const decimalComma = (value: number | string): string => String(value).replace(".", ",");

export const BREAK_TYPES: Readonly<Record<string, string>> = {
  nextPage: "neue Seite",
  continuous: "fortlaufend",
  evenPage: "gerade Seite",
  oddPage: "ungerade Seite",
};

export const MARGIN_NAMES: Readonly<Record<string, string>> = {
  top: "oben",
  bottom: "unten",
  left: "links",
  right: "rechts",
  header: "Kopfzeile",
  footer: "Fußzeile",
  gutter: "Bundsteg",
};

export const VARIANT_NAMES: Readonly<Record<string, string>> = {
  default: "Standard",
  first: "erste Seite",
  even: "gerade Seiten",
};

export const WRAP_NAMES: Readonly<Record<string, string>> = {
  square: "Quadrat",
  tight: "eng",
  through: "Durchlauf",
  topAndBottom: "oben und unten",
  none: "keiner",
};

export const NUMBER_FORMATS: Readonly<Record<string, string>> = {
  decimal: "1, 2, 3",
  lowerLetter: "a, b, c",
  upperLetter: "A, B, C",
  lowerRoman: "i, ii, iii",
  upperRoman: "I, II, III",
};

export const ALIGNMENTS: Readonly<Record<string, string>> = {
  left: "linksbündig",
  start: "linksbündig",
  center: "zentriert",
  right: "rechtsbündig",
  end: "rechtsbündig",
  both: "Blocksatz",
  distribute: "Blocksatz",
};

export const VERTICAL_ALIGNMENTS: Readonly<Record<string, string>> = {
  superscript: "hochgestellt",
  subscript: "tiefgestellt",
  baseline: "Grundlinie",
};
