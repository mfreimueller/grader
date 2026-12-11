import type { ParagraphNumbering } from "./DocxModel";
import { NumRef } from "./docxProps";
import { attr, child, childElements, XmlElement } from "./xmlTree";

interface LevelDefinition {
  readonly format: string;
  readonly text: string;
}

// Word writes bullets as characters of a symbol font (private use area).
const SYMBOL_FONT_CHARS = /[-]/g;

/** The list definitions of `word/numbering.xml`. */
export class NumberingTable {
  private constructor(
    private readonly abstracts: ReadonlyMap<string, ReadonlyMap<number, LevelDefinition>>,
    private readonly numbers: ReadonlyMap<string, string>,
  ) {}

  static from(root: XmlElement | undefined): NumberingTable {
    const abstracts = new Map<string, Map<number, LevelDefinition>>();
    const numbers = new Map<string, string>();
    for (const element of root === undefined ? [] : childElements(root)) {
      if (element.name === "w:abstractNum") {
        const id = attr(element, "w:abstractNumId");
        if (id !== undefined) abstracts.set(id, NumberingTable.levelsOf(element));
      } else if (element.name === "w:num") {
        const id = attr(element, "w:numId");
        const abstractId = attr(child(element, "w:abstractNumId"), "w:val");
        if (id !== undefined && abstractId !== undefined) numbers.set(id, abstractId);
      }
    }
    return new NumberingTable(abstracts, numbers);
  }

  private static levelsOf(abstract: XmlElement): Map<number, LevelDefinition> {
    const levels = new Map<number, LevelDefinition>();
    for (const level of childElements(abstract, "w:lvl")) {
      const index = Number(attr(level, "w:ilvl"));
      const format = attr(child(level, "w:numFmt"), "w:val") ?? "decimal";
      const text = attr(child(level, "w:lvlText"), "w:val") ?? "";
      levels.set(index, {
        format,
        text: format === "bullet" ? text.replace(SYMBOL_FONT_CHARS, "•") : text,
      });
    }
    return levels;
  }

  /** Null for no list, `numId` 0, and numbers or levels the part does not define. */
  lookup(ref: NumRef | null): ParagraphNumbering | null {
    if (ref === null) return null;
    const abstractId = this.numbers.get(ref.numId);
    const definition =
      abstractId === undefined ? undefined : this.abstracts.get(abstractId)?.get(ref.level);
    return definition === undefined ? null : { ...definition, level: ref.level };
  }
}
