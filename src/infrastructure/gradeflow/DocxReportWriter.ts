import fs from "node:fs/promises";
import { renderFormattingReport } from "../../domain/gradeflow/docx/DocxFormattingReport";
import { unreadableDocxNote } from "../../domain/gradeflow/docx/docxNotes";
import { parseDocx } from "../../domain/gradeflow/docx/parseDocx";
import { isDocxPartNeeded } from "../../domain/gradeflow/handinFileRules";
import { Result } from "../../domain/shared/Result";
import { ValidationError } from "../../shared/errors";
import { WorkspaceLimits } from "./WorkspaceLimits";
import { readZipBuffer } from "./ZipReader";

export const REPORT_SUFFIX = ".format.md";

/**
 * The formatting report of a .docx. Only the XML parts the report needs are inflated: pictures,
 * document properties (author, last editor) and everything else stay unread.
 */
export async function docxReport(
  data: Buffer,
  limits: WorkspaceLimits,
): Promise<Result<string>> {
  const archive = await readZipBuffer(data, limits, (name) => !isDocxPartNeeded(name));
  if (!archive.ok) return Result.fail(archive.error);
  const parts = new Map<string, string>();
  for (const item of archive.value) {
    if (item.kind === "file") parts.set(item.name, item.data.toString("utf8"));
  }
  const document = parseDocx(parts);
  if (!document.ok) return Result.fail(new ValidationError("Not a Word document"));
  return Result.ok(renderFormattingReport(document.value));
}

/**
 * Writes `<destination>.format.md` for a teacher's .docx: the report, or a one-line note when it
 * cannot be read. Teacher material is not scrubbed.
 */
export async function writeMaterialReport(
  data: Buffer,
  destination: string,
  displayName: string,
  limits: WorkspaceLimits,
): Promise<void> {
  const report = await docxReport(data, limits);
  await fs.writeFile(
    `${destination}${REPORT_SUFFIX}`,
    report.ok ? report.value : unreadableDocxNote(displayName),
    "utf8",
  );
}
