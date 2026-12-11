import {
  attr,
  child,
  childElements,
  descendants,
  parseXml,
  textOf,
  XmlElement,
} from "../../../../../src/domain/gradeflow/docx/xmlTree";

const parse = (xml: string): XmlElement => {
  const result = parseXml(xml);
  if (!result.ok) throw result.error;
  return result.value;
};

const fails = (xml: string): void => {
  expect(parseXml(xml).ok).toBe(false);
};

describe("xmlTree", () => {
  describe("parseXml", () => {
    it("parses elements, attributes and text", () => {
      const root = parse('<a x="1" y=\'two\'><b>hi</b><c/></a>');

      expect(root.name).toBe("a");
      expect(root.attributes.get("x")).toBe("1");
      expect(root.attributes.get("y")).toBe("two");
      expect(childElements(root).map((e) => e.name)).toEqual(["b", "c"]);
      expect(textOf(root)).toBe("hi");
    });

    it("decodes the predefined entities and numeric character references", () => {
      const root = parse('<a t="&lt;&amp;&quot;">&gt; &apos; &#65;&#x42; &amp;lt;</a>');

      expect(root.attributes.get("t")).toBe('<&"');
      expect(textOf(root)).toBe("> ' AB &lt;");
    });

    it("reads CDATA sections as plain text", () => {
      expect(textOf(parse("<a><![CDATA[<x> & y]]></a>"))).toBe("<x> & y");
    });

    it("skips the XML declaration, comments and processing instructions", () => {
      const root = parse('﻿<?xml version="1.0"?>\n<!-- c --><?pi x?><a><!-- inner -->t<?pi?></a>\n<!-- end -->');

      expect(textOf(root)).toBe("t");
    });

    it("ignores a DOCTYPE without expanding entities", () => {
      const root = parse(
        '<!DOCTYPE a [<!ENTITY lol "lol"><!ELEMENT a (#PCDATA)>]><a>x</a>',
      );

      expect(textOf(root)).toBe("x");
      expect(parseXml('<!DOCTYPE a [<!ENTITY e "boom">]><a>&e;</a>').ok).toBe(false);
    });

    it("tolerates whitespace around attributes and tags", () => {
      const root = parse('<a  x = "1"\n y="2" ></a >');

      expect(root.attributes.get("y")).toBe("2");
    });

    it.each([
      ["empty input", ""],
      ["only whitespace", "  "],
      ["text outside the root", "x<a/>"],
      ["a second root", "<a/><b/>"],
      ["an unclosed element", "<a><b></a>"],
      ["a missing end tag", "<a>"],
      ["a stray end tag", "</a>"],
      ["mismatched tags", "<a></b>"],
      ["an unterminated comment", "<a><!-- x</a>"],
      ["an unterminated processing instruction", "<a><? x</a>"],
      ["an unterminated CDATA section", "<a><![CDATA[x</a>"],
      ["an unterminated DOCTYPE", "<!DOCTYPE a [<a/>"],
      ["an unterminated tag", "<a"],
      ["an unterminated end tag", "<a></a"],
      ["an attribute without value", "<a x></a>"],
      ["an attribute without quotes", "<a x=1></a>"],
      ["an unterminated attribute value", '<a x="1></a>'],
      ["an unknown entity", "<a>&foo;</a>"],
      ["a bare ampersand", "<a>a & b</a>"],
      ["an invalid code point", "<a>&#x110000;</a>"],
      ["a null character reference", "<a>&#0;</a>"],
      ["a surrogate character reference", "<a>&#xD800;</a>"],
      ["an invalid entity in an attribute", '<a x="&foo;"/>'],
      ["a tag without name", "<>"],
    ])("fails on %s", (_label, xml) => {
      fails(xml);
    });

    it("fails on nesting that is too deep", () => {
      fails("<a>".repeat(300) + "</a>".repeat(300));
    });

    it("accepts nesting up to a sane depth", () => {
      expect(parseXml("<a>".repeat(100) + "</a>".repeat(100)).ok).toBe(true);
    });
  });

  describe("helpers", () => {
    const root = parse('<a k="v"><b id="1"/><b id="2"><c>x</c></b>t<d/></a>');

    it("finds the first child by name", () => {
      expect(attr(child(root, "b"), "id")).toBe("1");
      expect(child(root, "zzz")).toBeUndefined();
    });

    it("reads attributes of a missing element as undefined", () => {
      expect(attr(undefined, "id")).toBeUndefined();
      expect(attr(root, "k")).toBe("v");
    });

    it("lists child elements, optionally by name", () => {
      expect(childElements(root, "b")).toHaveLength(2);
      expect(childElements(root)).toHaveLength(3);
    });

    it("collects descendants by name", () => {
      expect(descendants(root, "c")).toHaveLength(1);
      expect(descendants(root, "b")).toHaveLength(2);
    });

    it("concatenates text of nested elements", () => {
      expect(textOf(root)).toBe("xt");
    });
  });
});
