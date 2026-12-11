import { Result } from "../../shared/Result";
import { ValidationError } from "../../../shared/errors";

// A minimal XML reader for OOXML parts. It never expands entities declared in a DOCTYPE (the DOCTYPE is
// skipped as a whole), so neither XXE nor "billion laughs" are possible, and it caps the nesting depth.

export interface XmlElement {
  readonly type: "element";
  /** Qualified name as written, e.g. `w:p`. */
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly children: readonly XmlNode[];
}

export interface XmlText {
  readonly type: "text";
  readonly text: string;
}

export type XmlNode = XmlElement | XmlText;

const MAX_DEPTH = 200;
const ENTITY = /&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g;
const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

class XmlSyntaxError extends Error {}

function fail(message: string): never {
  throw new XmlSyntaxError(message);
}

function isValidCodePoint(code: number): boolean {
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
}

function decodeEntities(raw: string): string {
  if (!raw.includes("&")) return raw;
  if (raw.replace(ENTITY, "").includes("&")) return fail("unknown entity");
  return raw.replace(ENTITY, (_match, body: string) => {
    const named = NAMED[body];
    if (named !== undefined) return named;
    const code = body.startsWith("#x")
      ? parseInt(body.slice(2), 16)
      : parseInt(body.slice(1), 10);
    return isValidCodePoint(code) ? String.fromCodePoint(code) : fail("invalid character reference");
  });
}

interface OpenElement {
  name: string;
  attributes: Map<string, string>;
  children: XmlNode[];
}

class Reader {
  private pos = 0;
  private readonly stack: OpenElement[] = [];
  private root: XmlElement | null = null;

  constructor(private readonly source: string) {
    if (source.startsWith("﻿")) this.pos = 1;
  }

  read(): XmlElement {
    while (this.pos < this.source.length) {
      if (this.source[this.pos] === "<") this.markup();
      else this.text();
    }
    if (this.stack.length > 0) fail("unclosed element");
    return this.root ?? fail("no root element");
  }

  private skipPast(terminator: string, from: number): void {
    const end = this.source.indexOf(terminator, from);
    if (end < 0) fail(`missing ${terminator}`);
    this.pos = end + terminator.length;
  }

  private text(): void {
    const next = this.source.indexOf("<", this.pos);
    const end = next < 0 ? this.source.length : next;
    const raw = this.source.slice(this.pos, end);
    this.pos = end;
    this.addText(decodeEntities(raw));
  }

  /** Text is only allowed inside the root element (whitespace between top-level items is ignored). */
  private addText(text: string): void {
    const open = this.stack[this.stack.length - 1];
    if (open !== undefined) open.children.push({ type: "text", text });
    else if (text.trim() !== "") fail("text outside the root element");
  }

  private markup(): void {
    const source = this.source;
    if (source.startsWith("<?", this.pos)) return this.skipPast("?>", this.pos + 2);
    if (source.startsWith("<!--", this.pos)) return this.skipPast("-->", this.pos + 4);
    if (source.startsWith("<![CDATA[", this.pos)) return this.cdata();
    if (source.startsWith("<!", this.pos)) return this.doctype();
    if (source.startsWith("</", this.pos)) return this.endTag();
    this.startTag();
  }

  private cdata(): void {
    const start = this.pos + "<![CDATA[".length;
    const end = this.source.indexOf("]]>", start);
    if (end < 0) fail("unterminated CDATA section");
    this.addText(this.source.slice(start, end));
    this.pos = end + 3;
  }

  /** `<!DOCTYPE …>` including an internal subset in brackets; never interpreted. */
  private doctype(): void {
    let depth = 0;
    for (let i = this.pos + 2; i < this.source.length; i++) {
      const char = this.source[i];
      if (char === "[") depth++;
      else if (char === "]") depth--;
      else if (char === ">" && depth <= 0) {
        this.pos = i + 1;
        return;
      }
    }
    fail("unterminated DOCTYPE");
  }

  private endTag(): void {
    const close = this.source.indexOf(">", this.pos);
    if (close < 0) fail("unterminated end tag");
    const name = this.source.slice(this.pos + 2, close).trim();
    const open = this.stack.pop();
    if (open === undefined || open.name !== name) fail("mismatched end tag");
    this.finish(open);
    this.pos = close + 1;
  }

  private finish(open: OpenElement): void {
    const element: XmlElement = {
      type: "element",
      name: open.name,
      attributes: open.attributes,
      children: open.children,
    };
    const parent = this.stack[this.stack.length - 1];
    if (parent !== undefined) parent.children.push(element);
    else if (this.root === null) this.root = element;
    else fail("more than one root element");
  }

  private startTag(): void {
    const source = this.source;
    let i = this.pos + 1;
    const nameStart = i;
    while (i < source.length && !/[\s/>]/.test(source.charAt(i))) i++;
    const name = source.slice(nameStart, i);
    if (name === "") fail("tag without name");
    const attributes = new Map<string, string>();
    for (;;) {
      while (i < source.length && /\s/.test(source.charAt(i))) i++;
      if (i >= source.length) fail("unterminated tag");
      if (source[i] === ">" || source.startsWith("/>", i)) break;
      i = this.attribute(i, attributes);
    }
    const selfClosing = source[i] === "/";
    this.pos = i + (selfClosing ? 2 : 1);
    const open: OpenElement = { name, attributes, children: [] };
    if (selfClosing) return this.finish(open);
    if (this.stack.length >= MAX_DEPTH) fail("nesting too deep");
    this.stack.push(open);
  }

  /** Reads `name="value"` at `start`; returns the index after the value. */
  private attribute(start: number, into: Map<string, string>): number {
    const source = this.source;
    const equals = source.indexOf("=", start);
    const name = equals < 0 ? "" : source.slice(start, equals).trim();
    if (name === "" || /[\s/>]/.test(name)) return fail("attribute without value");
    let i = equals + 1;
    while (i < source.length && /\s/.test(source.charAt(i))) i++;
    const quote = source[i];
    if (quote !== '"' && quote !== "'") return fail("attribute value not quoted");
    const end = source.indexOf(quote, i + 1);
    if (end < 0) return fail("unterminated attribute value");
    into.set(name, decodeEntities(source.slice(i + 1, end)));
    return end + 1;
  }
}

export function parseXml(source: string): Result<XmlElement> {
  try {
    return Result.ok(new Reader(source).read());
  } catch (error) {
    // The reader only throws XmlSyntaxError: every other failure mode is checked before it can occur.
    return Result.fail(new ValidationError(`Malformed XML: ${String(error)}`));
  }
}

// ---- navigation helpers -----------------------------------------------------------------------

export const isElement = (node: XmlNode): node is XmlElement => node.type === "element";

export function childElements(parent: XmlElement, name?: string): XmlElement[] {
  return parent.children.filter(
    (node): node is XmlElement => isElement(node) && (name === undefined || node.name === name),
  );
}

export function child(parent: XmlElement | undefined, name: string): XmlElement | undefined {
  return parent === undefined ? undefined : childElements(parent, name)[0];
}

export function attr(element: XmlElement | undefined, name: string): string | undefined {
  return element?.attributes.get(name);
}

export function descendants(parent: XmlElement, name: string): XmlElement[] {
  const found: XmlElement[] = [];
  const stack: XmlNode[] = [...parent.children].reverse();
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (!isElement(node)) continue;
    if (node.name === name) found.push(node);
    stack.push(...[...node.children].reverse());
  }
  return found;
}

/** All text below `element`, concatenated. */
export function textOf(element: XmlElement): string {
  return element.children
    .map((node) => (isElement(node) ? textOf(node) : node.text))
    .join("");
}
