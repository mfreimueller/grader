import type { Props } from "./DocxModel";
import {
  mergeProps,
  NumRef,
  readParagraphFacts,
  readRunProps,
} from "./docxProps";
import { attr, child, childElements, XmlElement } from "./xmlTree";

export interface StyleInfo {
  readonly name: string;
  readonly props: Props;
  readonly outlineLevel: number | null;
  readonly numPr: NumRef | null;
}

interface RawStyle {
  readonly id: string;
  readonly name: string | null;
  readonly basedOn: string | null;
  readonly own: Props;
  readonly outlineLevel: number | null;
  readonly numPr: NumRef | null;
}

const FALLBACK_NAME = "Normal";

/** The styles of `word/styles.xml`, resolved through their `basedOn` chains on demand. */
export class StyleTable {
  private constructor(
    private readonly styles: ReadonlyMap<string, RawStyle>,
    private readonly defaults: Props,
    private readonly defaultId: string | null,
    private readonly defaultCharacterId: string | null,
  ) {}

  /** `root` is undefined when the part is missing or unreadable: everything then falls back to Normal. */
  static from(root: XmlElement | undefined): StyleTable {
    const styles = new Map<string, RawStyle>();
    let defaultId: string | null = null;
    let defaultCharacterId: string | null = null;
    for (const element of root === undefined ? [] : childElements(root, "w:style")) {
      const id = attr(element, "w:styleId");
      if (id === undefined) continue;
      const facts = readParagraphFacts(child(element, "w:pPr"));
      styles.set(id, {
        id,
        name: attr(child(element, "w:name"), "w:val") ?? null,
        basedOn: attr(child(element, "w:basedOn"), "w:val") ?? null,
        own: mergeProps(facts.props, readRunProps(child(element, "w:rPr"))),
        outlineLevel: facts.outlineLevel,
        numPr: facts.numPr,
      });
      const isDefault =
        attr(element, "w:type") === "paragraph" && attr(element, "w:default") === "1";
      if (isDefault && defaultId === null) defaultId = id;
      const isDefaultCharacter =
        attr(element, "w:type") === "character" && attr(element, "w:default") === "1";
      if (isDefaultCharacter && defaultCharacterId === null) defaultCharacterId = id;
    }
    const defaultsRoot = child(root, "w:docDefaults");
    const defaults = mergeProps(
      readParagraphFacts(child(child(defaultsRoot, "w:pPrDefault"), "w:pPr")).props,
      readRunProps(child(child(defaultsRoot, "w:rPrDefault"), "w:rPr")),
    );
    return new StyleTable(styles, defaults, defaultId, defaultCharacterId);
  }

  /** `id` undefined means the default paragraph style. */
  resolve(id: string | undefined): StyleInfo {
    const effectiveId = id ?? this.defaultId;
    const raw = effectiveId === null ? undefined : this.styles.get(effectiveId);
    if (raw === undefined) {
      return {
        name: effectiveId ?? FALLBACK_NAME,
        props: this.defaults,
        outlineLevel: null,
        numPr: null,
      };
    }
    const chain = this.chainOf(raw);
    return {
      name: raw.name ?? raw.id,
      props: mergeProps(this.defaults, ...chain.map((style) => style.own).reverse()),
      outlineLevel: chain.find((style) => style.outlineLevel !== null)?.outlineLevel ?? null,
      numPr: chain.find((style) => style.numPr !== null)?.numPr ?? null,
    };
  }

  /**
   * A run's character style with the properties of its own `basedOn` chain (no document defaults);
   * null without a style id or for the default character style. Unknown ids keep the id as name.
   */
  characterStyle(id: string | undefined): { name: string; props: Props } | null {
    if (id === undefined || id === this.defaultCharacterId) return null;
    const raw = this.styles.get(id);
    if (raw === undefined) return { name: id, props: new Map() };
    const chain = this.chainOf(raw);
    return {
      name: raw.name ?? raw.id,
      props: mergeProps(...chain.map((style) => style.own).reverse()),
    };
  }

  /** Display name of any style (also table styles); null when `id` is undefined. */
  nameOf(id: string | undefined): string | null {
    return id === undefined ? null : this.resolve(id).name;
  }

  /** The style first, then what it is based on; stops at unknown styles and cycles. */
  private chainOf(first: RawStyle): RawStyle[] {
    const chain: RawStyle[] = [];
    const seen = new Set<string>();
    for (
      let current: RawStyle | undefined = first;
      current !== undefined && !seen.has(current.id);
      current = current.basedOn === null ? undefined : this.styles.get(current.basedOn)
    ) {
      seen.add(current.id);
      chain.push(current);
    }
    return chain;
  }
}
