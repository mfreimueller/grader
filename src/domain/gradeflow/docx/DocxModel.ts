// What the formatting report knows about a Word document. Plain data, no behaviour.

/** Formatting properties by key (see docxProps.ts); values are normalised strings (pt, cm, "true"/"false"). */
export type Props = ReadonlyMap<string, string>;

/** Neighbouring runs with equal direct formatting. */
export interface RunSegment {
  readonly text: string;
  readonly props: Props;
}

export interface DocxField {
  /** First word of the instruction, upper case (`PAGE`, `TOC`, `SEQ` …); empty without instruction. */
  readonly type: string;
  readonly instruction: string;
}

export interface DocxHyperlink {
  readonly text: string;
  /** External URL, `#anchor`, or empty when the link has no target. */
  readonly target: string;
}

export interface DocxDrawing {
  readonly placement: "inline" | "anchored";
  readonly widthCm: number | null;
  readonly heightCm: number | null;
  /** `square`, `tight`, `through`, `topAndBottom`, `none` … for anchored objects with text wrapping. */
  readonly wrap: string | null;
  readonly altText: string | null;
  readonly textBoxText: string | null;
}

export interface ParagraphNumbering {
  /** `bullet`, `decimal`, `lowerLetter` … */
  readonly format: string;
  /** Level text such as `%1.`; bullets are normalised to `•` where Word uses a symbol font. */
  readonly text: string;
  readonly level: number;
}

export interface DocxParagraph {
  readonly type: "paragraph";
  /** Word's own style name (`heading 1`, `Normal`, custom names verbatim). */
  readonly styleName: string;
  /** 1-based outline level (heading level) or null. */
  readonly outlineLevel: number | null;
  readonly numbering: ParagraphNumbering | null;
  readonly direct: Props;
  readonly runs: readonly RunSegment[];
  readonly text: string;
  readonly breaks: readonly ("page" | "column")[];
  readonly fields: readonly DocxField[];
  readonly drawings: readonly DocxDrawing[];
  readonly hyperlinks: readonly DocxHyperlink[];
}

export interface DocxCell {
  readonly text: string;
  readonly blocks: readonly DocxBlock[];
}

export interface DocxTable {
  readonly type: "table";
  readonly styleName: string | null;
  readonly columnCount: number;
  readonly headerRowRepeats: boolean;
  readonly hasMergedCells: boolean;
  readonly hasBorders: boolean;
  readonly hasShading: boolean;
  readonly rows: readonly (readonly DocxCell[])[];
}

export type DocxBlock = DocxParagraph | DocxTable;

export type HeaderFooterVariant = "default" | "first" | "even";

export interface DocxHeaderFooter {
  readonly variant: HeaderFooterVariant;
  readonly text: string;
  readonly fields: readonly DocxField[];
  readonly hyperlinks: readonly DocxHyperlink[];
  readonly drawings: readonly DocxDrawing[];
}

export interface DocxSection {
  readonly pageSize: { readonly widthCm: number; readonly heightCm: number } | null;
  readonly orientation: "portrait" | "landscape";
  /** `top`, `bottom`, `left`, `right`, `header`, `footer`, `gutter` in cm, where present. */
  readonly margins: ReadonlyMap<string, number>;
  readonly columns: number;
  /** How the section starts: `nextPage`, `continuous`, `evenPage`, `oddPage`. */
  readonly breakType: string;
  readonly titlePage: boolean;
  readonly headers: readonly DocxHeaderFooter[];
  readonly footers: readonly DocxHeaderFooter[];
}

export interface DocxStyleUse {
  readonly name: string;
  /** Effective properties: document defaults plus the style and everything it is based on. */
  readonly props: Props;
}

export interface DocxNotes {
  readonly footnotes: number;
  readonly endnotes: number;
  readonly comments: number;
  readonly trackedChanges: boolean;
}

export interface DocxDocument {
  readonly sections: readonly DocxSection[];
  readonly blocks: readonly DocxBlock[];
  readonly styles: readonly DocxStyleUse[];
  readonly notes: DocxNotes;
}
