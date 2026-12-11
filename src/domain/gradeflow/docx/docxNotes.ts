// One-line notes written instead of a report when a Word hand-in cannot be turned into one.

export function unreadableDocxNote(fileName: string): string {
  return `Die Datei ${fileName} konnte nicht gelesen werden (beschädigt oder kein Word-Dokument).\n`;
}

export function legacyDocNote(fileName: string): string {
  return `Die Datei ${fileName} ist im alten Word-Format (.doc) und kann nicht gelesen werden.\n`;
}
