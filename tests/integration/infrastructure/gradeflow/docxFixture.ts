import { buildZip } from "./zipFixture";

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

export interface DocxFixture {
  /** Text of the single body paragraph. */
  bodyText: string;
  /** Text of the default header. */
  headerText?: string;
  /** Written to `docProps/core.xml` as creator and last editor. */
  creator?: string;
  /** A footer with a link to this URL (target in `word/_rels/footer1.xml.rels`). */
  footerLink?: string;
  /** Size of a `word/media/image1.png` that must never be read. */
  mediaBytes?: number;
}

/** A small but real .docx: styles, a header, document properties, an optional big picture. */
export function buildDocx(fixture: DocxFixture): Buffer {
  const header = fixture.headerText ?? "Kopf";
  return buildZip([
    { name: "[Content_Types].xml", data: "<Types/>" },
    { name: "_rels/.rels", data: "<Relationships/>" },
    {
      name: "word/document.xml",
      deflate: true,
      data:
        `<w:document ${NS}><w:body>` +
        '<w:p><w:pPr><w:pStyle w:val="berschrift1"/></w:pPr><w:r><w:t>' +
        `${fixture.bodyText}</w:t></w:r></w:p>` +
        '<w:sectPr><w:headerReference w:type="default" r:id="rId1"/>' +
        (fixture.footerLink === undefined ? "" : '<w:footerReference w:type="default" r:id="rId2"/>') +
        '<w:pgSz w:w="11906" w:h="16838"/>' +
        '<w:pgMar w:top="1417" w:right="1417" w:bottom="1134" w:left="1417" w:header="708" w:footer="708"/></w:sectPr>' +
        "</w:body></w:document>",
    },
    {
      name: "word/styles.xml",
      deflate: true,
      data:
        `<w:styles ${NS}><w:style w:type="paragraph" w:styleId="berschrift1"><w:name w:val="heading 1"/>` +
        '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style></w:styles>',
    },
    {
      name: "word/_rels/document.xml.rels",
      data:
        '<Relationships><Relationship Id="rId1" Type="t" Target="header1.xml"/>' +
        '<Relationship Id="rId2" Type="t" Target="footer1.xml"/></Relationships>',
    },
    ...(fixture.footerLink === undefined
      ? []
      : [
          {
            name: "word/footer1.xml",
            data: `<w:ftr ${NS}><w:p><w:hyperlink r:id="rId1"><w:r><w:t>Link</w:t></w:r></w:hyperlink></w:p></w:ftr>`,
          },
          {
            name: "word/_rels/footer1.xml.rels",
            data: `<Relationships><Relationship Id="rId1" Type="t" Target="${fixture.footerLink}" TargetMode="External"/></Relationships>`,
          },
        ]),
    {
      name: "word/header1.xml",
      deflate: true,
      data: `<w:hdr ${NS}><w:p><w:r><w:t>${header}</w:t></w:r></w:p></w:hdr>`,
    },
    {
      name: "docProps/core.xml",
      data:
        "<cp:coreProperties><dc:creator>" +
        `${fixture.creator ?? "Unbekannt"}</dc:creator><cp:lastModifiedBy>${fixture.creator ?? "Unbekannt"}</cp:lastModifiedBy></cp:coreProperties>`,
    },
    ...(fixture.mediaBytes === undefined
      ? []
      : [{ name: "word/media/image1.png", data: Buffer.alloc(fixture.mediaBytes, 7) }]),
  ]);
}
