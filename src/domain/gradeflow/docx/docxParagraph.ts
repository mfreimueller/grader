import type {
  DocxDrawing,
  DocxField,
  DocxHyperlink,
  DocxParagraph,
  Props,
  RunSegment,
} from "./DocxModel";
import type { ParseContext } from "./docxContext";
import { emuToCm, numberOf, readParagraphFacts, readRunProps } from "./docxProps";
import { attr, child, childElements, descendants, textOf, XmlElement } from "./xmlTree";

const SEPARATOR = " / ";
/** Elements whose children are ordinary paragraph content. */
const TRANSPARENT: ReadonlySet<string> = new Set([
  "w:ins",
  "w:smartTag",
  "w:sdt",
  "w:sdtContent",
  "w:customXml",
  "w:moveTo",
]);

const fieldType = (instruction: string): string => instruction.replace(/\s.*$/s, "").toUpperCase();

function samePropsMap(a: Props, b: Props): boolean {
  return a.size === b.size && [...a].every(([key, value]) => b.get(key) === value);
}

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** Collects what one paragraph contains while its content is walked. */
class ParagraphBuilder {
  text = "";
  readonly segments: { text: string; props: Props }[] = [];
  readonly breaks: ("page" | "column")[] = [];
  readonly fields: DocxField[] = [];
  readonly drawings: DocxDrawing[] = [];
  readonly hyperlinks: DocxHyperlink[] = [];

  constructor(private readonly context: ParseContext) {}

  addText(text: string, props: Props): void {
    if (text === "") return;
    this.text += text;
    const last = this.segments[this.segments.length - 1];
    if (last !== undefined && samePropsMap(last.props, props)) last.text += text;
    else this.segments.push({ text, props });
  }

  visit(element: XmlElement, props: Props): void {
    switch (element.name) {
      case "w:r":
        return this.run(element);
      case "w:t":
        return this.addText(textOf(element), props);
      case "w:tab":
        return this.addText("\t", props);
      case "w:cr":
        return this.addText("\n", props);
      case "w:noBreakHyphen":
        return this.addText("-", props);
      case "w:br":
        return this.lineBreak(element, props);
      case "w:instrText":
        return this.instruction(textOf(element));
      case "w:fldChar":
        return this.fieldCharacter(attr(element, "w:fldCharType"));
      case "w:fldSimple":
        return this.simpleField(element, props);
      case "w:hyperlink":
        return this.hyperlink(element, props);
      case "w:drawing":
        return this.drawing(element);
      case "mc:AlternateContent":
        return this.children(child(element, "mc:Choice"), props);
      default:
        if (TRANSPARENT.has(element.name)) this.children(element, props);
    }
  }

  private children(parent: XmlElement | undefined, props: Props): void {
    for (const element of parent === undefined ? [] : childElements(parent)) {
      this.visit(element, props);
    }
  }

  private run(element: XmlElement): void {
    const rPr = child(element, "w:rPr");
    const props = readRunProps(rPr);
    const style = this.context.styles.characterStyle(attr(child(rPr, "w:rStyle"), "w:val"));
    if (style !== null) {
      props.set("characterStyle", style.name);
      const used = this.context.state.usedStyles;
      if (!used.has(style.name)) used.set(style.name, style.props);
    }
    for (const content of childElements(element)) {
      if (content.name !== "w:rPr") this.visit(content, props);
    }
  }

  private lineBreak(element: XmlElement, props: Props): void {
    const type = attr(element, "w:type");
    if (type === "page" || type === "column") this.breaks.push(type);
    else this.addText("\n", props);
  }

  // ---- fields ------------------------------------------------------------------------------

  private fieldCharacter(type: string | undefined): void {
    const open = this.context.state.openFields;
    if (type === "begin") {
      const field = { type: "", instruction: "" };
      this.fields.push(field);
      open.push({ field, raw: "" });
    } else if (type === "end") {
      open.pop();
    }
  }

  private instruction(text: string): void {
    const top = this.context.state.openFields[this.context.state.openFields.length - 1];
    if (top === undefined) return;
    top.raw += text;
    top.field.instruction = top.raw.trim();
    top.field.type = fieldType(top.field.instruction);
  }

  private simpleField(element: XmlElement, props: Props): void {
    const instruction = (attr(element, "w:instr") ?? "").trim();
    this.fields.push({ type: fieldType(instruction), instruction });
    this.children(element, props);
  }

  private hyperlink(element: XmlElement, props: Props): void {
    const start = this.text.length;
    this.children(element, props);
    const id = attr(element, "r:id");
    const anchor = attr(element, "w:anchor");
    const target =
      (id === undefined ? undefined : this.context.rels.get(id)) ??
      (anchor === undefined ? "" : `#${anchor}`);
    this.hyperlinks.push({ text: this.text.slice(start), target });
  }

  // ---- drawings ----------------------------------------------------------------------------

  private drawing(element: XmlElement): void {
    const container = child(element, "wp:inline") ?? child(element, "wp:anchor");
    if (container === undefined) return;
    const anchored = container.name === "wp:anchor";
    const extent = child(container, "wp:extent");
    const width = numberOf(attr(extent, "cx"));
    const height = numberOf(attr(extent, "cy"));
    const wrap = anchored
      ? childElements(container).find((c) => c.name.startsWith("wp:wrap"))
      : undefined;
    const box = descendants(container, "w:txbxContent")[0];
    const boxText =
      box === undefined
        ? ""
        : childElements(box, "w:p")
            .map((p) => descendants(p, "w:t").map(textOf).join(""))
            .join(SEPARATOR);
    this.drawings.push({
      placement: anchored ? "anchored" : "inline",
      widthCm: width === undefined ? null : emuToCm(width),
      heightCm: height === undefined ? null : emuToCm(height),
      wrap: wrap === undefined ? null : lowerFirst(wrap.name.slice("wp:wrap".length)),
      altText: attr(child(container, "wp:docPr"), "descr") ?? null,
      textBoxText: boxText === "" ? null : boxText,
    });
  }
}

export function parseParagraph(element: XmlElement, context: ParseContext): DocxParagraph {
  const pPr = child(element, "w:pPr");
  const facts = readParagraphFacts(pPr);
  const style = context.styles.resolve(attr(child(pPr, "w:pStyle"), "w:val"));
  if (!context.state.usedStyles.has(style.name)) {
    context.state.usedStyles.set(style.name, style.props);
  }
  const sectPr = child(pPr, "w:sectPr");
  if (sectPr !== undefined) context.state.sectionProperties.push(sectPr);

  const builder = new ParagraphBuilder(context);
  const empty: Props = new Map();
  for (const content of childElements(element)) {
    if (content.name !== "w:pPr") builder.visit(content, empty);
  }
  const runs: RunSegment[] = builder.segments;
  return {
    type: "paragraph",
    styleName: style.name,
    outlineLevel: facts.outlineLevel ?? style.outlineLevel,
    numbering: context.numbering.lookup(facts.numPr ?? style.numPr),
    direct: facts.props,
    runs,
    text: builder.text,
    breaks: builder.breaks,
    fields: builder.fields,
    drawings: builder.drawings,
    hyperlinks: builder.hyperlinks,
  };
}
