import type { Props } from "./DocxModel";
import type { NumberingTable } from "./docxNumbering";
import type { StyleTable } from "./docxStyles";
import type { XmlElement } from "./xmlTree";

/** A complex field that has begun but not ended; fields may span paragraphs (a table of contents does). */
export interface OpenField {
  field: { type: string; instruction: string };
  raw: string;
}

/** What parsing one part collects on the way. */
export interface ParseState {
  readonly openFields: OpenField[];
  readonly sectionProperties: XmlElement[];
  /** Style name to effective properties, in order of first use. */
  readonly usedStyles: Map<string, Props>;
}

export const newState = (): ParseState => ({
  openFields: [],
  sectionProperties: [],
  usedStyles: new Map(),
});

export interface ParseContext {
  readonly styles: StyleTable;
  readonly numbering: NumberingTable;
  /** Relationship id to target of `word/_rels/document.xml.rels`. */
  readonly rels: ReadonlyMap<string, string>;
  readonly state: ParseState;
}
