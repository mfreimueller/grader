import { attr, childElements, parseXml, XmlElement } from "./xmlTree";

/** An optional part: undefined when it is missing or not well-formed (it then counts as absent). */
export function optionalPart(parts: ReadonlyMap<string, string>, name: string): XmlElement | undefined {
  const raw = parts.get(name);
  const parsed = raw === undefined ? undefined : parseXml(raw);
  return parsed?.ok === true ? parsed.value : undefined;
}

/** Relationship id to target of a `.rels` part. */
export function relationships(root: XmlElement | undefined): Map<string, string> {
  const rels = new Map<string, string>();
  for (const rel of root === undefined ? [] : childElements(root, "Relationship")) {
    const id = attr(rel, "Id");
    const target = attr(rel, "Target");
    if (id !== undefined && target !== undefined) rels.set(id, target);
  }
  return rels;
}
