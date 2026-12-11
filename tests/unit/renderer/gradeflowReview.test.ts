import type { ProposalsDto, ReviewRowDto } from '../../../src/shared/gradeflow-api';
import {
  applySaveResult,
  hasOpenJideProblems,
  jideSendSummary,
  buildReviewRows,
  currentLabel,
  noHandinHint,
  NO_HANDIN_JIDE_HINT,
  overwriteCount,
  rowProblem,
  toSaveRows,
  type ReviewRow,
} from '../../../src/renderer/utils/gradeflowReview';

const dtoRow = (o: Partial<ReviewRowDto> = {}): ReviewRowDto => ({
  studentId: 's1',
  proposal: { symbol: 'WELLE', score: null },
  comment: 'Gut',
  flags: [],
  current: null,
  ...o,
});

const proposals = (rows: ReviewRowDto[]): ProposalsDto => ({ rows, missingStudentIds: [], costUsd: 0.5, durationMs: 1000 });

describe('buildReviewRows', () => {
  it('includes rows that have a proposal and not the ones without', () => {
    const rows = buildReviewRows(proposals([dtoRow(), dtoRow({ studentId: 's2', proposal: null, comment: '' })]), 'TERTIARY');

    expect(rows.map((r) => [r.studentId, r.include])).toEqual([
      ['s1', true],
      ['s2', false],
    ]);
  });

  it('starts from the proposal for a TERTIARY and a NUMERIC assessment', () => {
    const [ter] = buildReviewRows(proposals([dtoRow()]), 'TERTIARY');
    const [num] = buildReviewRows(proposals([dtoRow({ proposal: { symbol: null, score: 7.5 } })]), 'NUMERIC');

    expect(ter).toMatchObject({ symbol: 'WELLE', score: null, comment: 'Gut', hasProposal: true });
    expect(num).toMatchObject({ symbol: null, score: 7.5 });
  });

  it('marks the rows that would replace a result and keeps flags and the current result', () => {
    const [row] = buildReviewRows(
      proposals([dtoRow({ flags: ['TOKEN_IN_COMMENT'], current: { symbol: 'PLUS', score: null, note: 'alt' } })]),
      'TERTIARY',
    );

    expect(row).toMatchObject({ replaces: true, flags: ['TOKEN_IN_COMMENT'], current: { symbol: 'PLUS', note: 'alt' } });
  });

  it('copies the data so later edits never touch the answer of the backend', () => {
    const dto = dtoRow({ flags: ['COMMENT_TRUNCATED'] });
    const [row] = buildReviewRows(proposals([dto]), 'TERTIARY');

    row!.comment = 'geändert';
    row!.flags.push('TOKEN_IN_COMMENT');

    expect(dto.comment).toBe('Gut');
    expect(dto.flags).toEqual(['COMMENT_TRUNCATED']);
  });
});

describe('currentLabel', () => {
  it('describes the existing result and note', () => {
    expect(currentLabel(null)).toBe('–');
    expect(currentLabel({ symbol: 'PLUS_WELLE', score: null, note: null })).toBe('+~');
    expect(currentLabel({ symbol: null, score: 12.5, note: null })).toBe('12,5');
    expect(currentLabel({ symbol: null, score: null, note: null })).toBe('–');
  });
});

describe('rowProblem', () => {
  const row = (o: Partial<ReviewRow> = {}): ReviewRow => ({
    ...buildReviewRows(proposals([dtoRow()]), 'TERTIARY')[0]!,
    ...o,
  });

  it('is null for a valid row', () => {
    expect(rowProblem(row(), 'TERTIARY', null)).toBeNull();
  });

  it('is null for a row that is not included, whatever it holds', () => {
    expect(rowProblem(row({ include: false, symbol: null }), 'TERTIARY', null)).toBeNull();
  });

  it('asks for a result when an included row has none', () => {
    expect(rowProblem(row({ symbol: null }), 'TERTIARY', null)).toBe('Bitte eine Beurteilung wählen.');
    expect(rowProblem(row({ score: null }), 'NUMERIC', 10)).toBe('Bitte Punkte eingeben.');
  });

  it('keeps the points between 0 and the maximum', () => {
    expect(rowProblem(row({ score: 11 }), 'NUMERIC', 10)).toBe('Punkte zwischen 0 und 10 eingeben.');
    expect(rowProblem(row({ score: -1 }), 'NUMERIC', 10)).toBe('Punkte zwischen 0 und 10 eingeben.');
    expect(rowProblem(row({ score: 10 }), 'NUMERIC', 10)).toBeNull();
    expect(rowProblem(row({ score: 0 }), 'NUMERIC', 10)).toBeNull();
    expect(rowProblem(row({ score: Number.NaN }), 'NUMERIC', 10)).toBe('Bitte Punkte eingeben.');
    // An emptied number input yields an empty string, not null.
    expect(rowProblem(row({ score: '' as unknown as number }), 'NUMERIC', 10)).toBe('Bitte Punkte eingeben.');
  });

  it('limits the comment to 2000 characters', () => {
    expect(rowProblem(row({ comment: 'x'.repeat(2001) }), 'TERTIARY', null)).toBe('Der Kommentar darf höchstens 2000 Zeichen haben.');
    expect(rowProblem(row({ comment: 'x'.repeat(2000) }), 'TERTIARY', null)).toBeNull();
  });
});

describe('toSaveRows', () => {
  it('sends the symbol for TERTIARY and the score for NUMERIC, as plain objects', () => {
    const [ter] = buildReviewRows(proposals([dtoRow()]), 'TERTIARY');
    const [num] = buildReviewRows(proposals([dtoRow({ proposal: { symbol: null, score: 4 } })]), 'NUMERIC');

    expect(toSaveRows([ter!], 'TERTIARY')).toEqual([{ studentId: 's1', symbol: 'WELLE', comment: 'Gut', include: true }]);
    expect(toSaveRows([num!], 'NUMERIC')).toEqual([{ studentId: 's1', score: 4, comment: 'Gut', include: true }]);
  });

  it('leaves the result out of a row that has none', () => {
    const [row] = buildReviewRows(proposals([dtoRow({ proposal: null })]), 'TERTIARY');

    expect(toSaveRows([row!], 'TERTIARY')).toEqual([{ studentId: 's1', comment: 'Gut', include: false }]);
  });

  it('does not carry reactive wrappers: the result survives a structured clone', () => {
    const [row] = buildReviewRows(proposals([dtoRow()]), 'TERTIARY');

    expect(() => structuredClone(toSaveRows([row!], 'TERTIARY'))).not.toThrow();
  });
});

describe('overwriteCount', () => {
  it('counts the included rows that replace a result', () => {
    const rows = buildReviewRows(
      proposals([
        dtoRow({ current: { symbol: 'PLUS', score: null, note: null } }),
        dtoRow({ studentId: 's2', current: { symbol: 'PLUS', score: null, note: null } }),
        dtoRow({ studentId: 's3' }),
      ]),
      'TERTIARY',
    );
    rows[1]!.include = false;

    expect(overwriteCount(rows)).toBe(1);
  });
});

describe('applySaveResult for a Moodle run', () => {
  it('unticks what was saved and keeps the failed rows ticked with their message', () => {
    const rows = buildReviewRows(proposals([dtoRow(), dtoRow({ studentId: 's2' }), dtoRow({ studentId: 's3', proposal: null })]), 'TERTIARY');

    applySaveResult(rows, { saved: 1, failed: [{ studentId: 's2', message: 'kaputt' }] });

    expect(rows.map((r) => [r.studentId, r.include, r.saved, r.failure])).toEqual([
      ['s1', false, true, null],
      ['s2', true, false, 'kaputt'],
      ['s3', false, false, null],
    ]);
  });
});

describe('J;DE rows', () => {
  const jideDto = (o: Partial<ReviewRowDto> = {}): ReviewRowDto =>
    dtoRow({
      jide: {
        files: [{ path: 'Main.java', content: 'a\nb\n' }],
        lineComments: [{ path: 'Main.java', line: 2, text: 'Gut.' }],
        submittedAt: '2026-11-10T09:00:00Z',
        late: false,
        testsPassed: 1,
        testsTotal: 2,
        graded: false,
      },
      ...o,
    });
  const rowsOf = (...dtos: ReviewRowDto[]): ReviewRow[] => buildReviewRows(proposals(dtos), 'TERTIARY');

  it('copies code and line comments, so edits never touch the answer of the backend', () => {
    const dto = jideDto();
    const [row] = rowsOf(dto);
    expect(row?.jide).toMatchObject({ status: 'pending', message: null, files: [{ path: 'Main.java' }] });
    row!.jide!.lineComments[0]!.text = 'geändert';
    row!.jide!.lineComments.pop();
    expect(dto.jide!.lineComments).toEqual([{ path: 'Main.java', line: 2, text: 'Gut.' }]);
  });

  it('has no J;DE part for a Moodle row', () => {
    expect(rowsOf(dtoRow())[0]?.jide).toBeNull();
    expect(toSaveRows(rowsOf(dtoRow()), 'TERTIARY')[0]).not.toHaveProperty('lineComments');
  });

  it('sends the line comments and, at first, both targets', () => {
    expect(toSaveRows(rowsOf(jideDto()), 'TERTIARY')[0]).toEqual({
      studentId: 's1',
      symbol: 'WELLE',
      comment: 'Gut',
      include: true,
      lineComments: [{ path: 'Main.java', line: 2, text: 'Gut.' }],
      skipGrader: false,
      skipJide: false,
    });
  });

  it('refuses a line comment that is too long', () => {
    const [row] = rowsOf(jideDto());
    row!.jide!.lineComments[0]!.text = 'x'.repeat(1001);
    expect(rowProblem(row!, 'TERTIARY', null)).toContain('Zeilenkommentar');
  });

  it('after a save keeps a row ticked only while something can be retried', () => {
    const rows = rowsOf(jideDto(), jideDto({ studentId: 's2' }), jideDto({ studentId: 's3' }), jideDto({ studentId: 's4' }));
    applySaveResult(rows, {
      saved: 3,
      failed: [{ studentId: 's4', message: 'Grader sagt nein' }],
      jide: [
        { studentId: 's1', status: 'sent', message: null },
        { studentId: 's2', status: 'newer-handin', message: 'neue Abgabe seit dem Laden' },
        { studentId: 's3', status: 'error', message: 'Gesperrt' },
        { studentId: 's4', status: 'sent', message: null },
      ],
    });
    expect(rows.map((r) => [r.studentId, r.saved, r.include, r.jide?.status])).toEqual([
      ['s1', true, false, 'sent'],
      ['s2', true, false, 'newer-handin'],
      ['s3', true, true, 'error'],
      ['s4', false, true, 'sent'],
    ]);
    expect(rows[3]?.failure).toBe('Grader sagt nein');
    expect(jideSendSummary(rows)).toEqual({ sent: 2, newerHandin: 1, failed: 1 });
    expect(hasOpenJideProblems(rows)).toBe(true);
  });

  it('retries only what is open', () => {
    const rows = rowsOf(jideDto(), jideDto({ studentId: 's2' }));
    applySaveResult(rows, {
      saved: 2,
      failed: [],
      jide: [
        { studentId: 's1', status: 'error', message: 'Gesperrt' },
        { studentId: 's2', status: 'sent', message: null },
      ],
    });
    expect(toSaveRows(rows, 'TERTIARY').map((r) => [r.studentId, r.include, r.skipGrader, r.skipJide])).toEqual([
      ['s1', true, true, false],
      ['s2', false, true, true],
    ]);
  });

  it('treats a Moodle save like before', () => {
    const rows = rowsOf(dtoRow(), dtoRow({ studentId: 's2' }));
    applySaveResult(rows, { saved: 1, failed: [{ studentId: 's2', message: 'kaputt' }] });
    expect(rows.map((r) => [r.studentId, r.saved, r.include, r.failure])).toEqual([
      ['s1', true, false, null],
      ['s2', false, true, 'kaputt'],
    ]);
    expect(hasOpenJideProblems(rows)).toBe(false);
  });
});

describe('rows of students without a hand-in', () => {
  const noHandinDto = (hold: 'has-result' | 'absent' | 'unassigned-handins' | null, o: Partial<ReviewRowDto> = {}): ReviewRowDto =>
    dtoRow({
      studentId: 'z',
      proposal: { symbol: 'MINUS', score: null },
      comment: 'Keine Abgabe.',
      noHandin: { hold },
      ...o,
    });
  const rowsOf = (...dtos: ReviewRowDto[]): ReviewRow[] => buildReviewRows(proposals(dtos), 'TERTIARY');

  it('ticks the row only when nothing holds it', () => {
    const rows = rowsOf(
      noHandinDto(null),
      noHandinDto('has-result', { studentId: 'a' }),
      noHandinDto('absent', { studentId: 'b' }),
      noHandinDto('unassigned-handins', { studentId: 'c' }),
    );

    expect(rows.map((r) => [r.studentId, r.include, r.hasProposal, r.noHandin])).toEqual([
      ['z', true, true, { hold: null }],
      ['a', false, true, { hold: 'has-result' }],
      ['b', false, true, { hold: 'absent' }],
      ['c', false, true, { hold: 'unassigned-handins' }],
    ]);
    expect(rows.map((r) => r.symbol)).toEqual(['MINUS', 'MINUS', 'MINUS', 'MINUS']);
  });

  it('has no no-handin part for a graded row, and copies the hold', () => {
    const dto = noHandinDto('absent');
    const [graded, row] = rowsOf(dtoRow(), dto);

    expect(graded?.noHandin).toBeNull();
    row!.noHandin!.hold = null;
    expect(dto.noHandin).toEqual({ hold: 'absent' });
  });

  it('maps every hold to its hint, and nothing for a free row or a graded row', () => {
    expect(noHandinHint({ hold: 'has-result' })).toBe('Nicht angehakt: Es gibt schon ein Ergebnis.');
    expect(noHandinHint({ hold: 'absent' })).toBe('Nicht angehakt: in dieser Stunde als abwesend eingetragen.');
    expect(noHandinHint({ hold: 'unassigned-handins' })).toBe(
      'Nicht angehakt: Es gibt Abgaben, die niemandem zugeordnet sind.',
    );
    expect(noHandinHint({ hold: null })).toBeNull();
    expect(noHandinHint(null)).toBeNull();
    expect(NO_HANDIN_JIDE_HINT).toBe('Zeilen ohne Abgabe werden nur in Grader gespeichert.');
  });

  it('saves a ticked row as MINUS with the note, and counts it when it replaces a result', () => {
    const rows = rowsOf(noHandinDto(null, { current: { symbol: 'PLUS', score: null, note: null } }));

    expect(toSaveRows(rows, 'TERTIARY')).toEqual([{ studentId: 'z', symbol: 'MINUS', comment: 'Keine Abgabe.', include: true }]);
    expect(overwriteCount(rows)).toBe(1);
  });

  it('sends a held row only after the teacher ticked it', () => {
    const rows = rowsOf(noHandinDto('absent'));
    expect(toSaveRows(rows, 'TERTIARY')[0]?.include).toBe(false);
    rows[0]!.include = true;
    expect(toSaveRows(rows, 'TERTIARY')[0]?.include).toBe(true);
  });

  it('after a partial J;DE failure a retry only sends the failed row and leaves the saved no-handin row out', () => {
    const jide = {
      files: [{ path: 'Main.java', content: 'a\n' }],
      lineComments: [],
      submittedAt: null,
      late: false,
      testsPassed: null,
      testsTotal: null,
      graded: false,
    };
    const rows = rowsOf(dtoRow({ jide }), noHandinDto(null));

    applySaveResult(rows, { saved: 2, failed: [], jide: [{ studentId: 's1', status: 'error', message: 'Gesperrt' }] });

    expect(rows.map((r) => [r.studentId, r.saved, r.include])).toEqual([
      ['s1', true, true],
      ['z', true, false],
    ]);
    expect(toSaveRows(rows, 'TERTIARY')).toEqual([
      {
        studentId: 's1', symbol: 'WELLE', comment: 'Gut', include: true, lineComments: [], skipGrader: true, skipJide: false,
      },
      { studentId: 'z', symbol: 'MINUS', comment: 'Keine Abgabe.', include: false },
    ]);
    expect(jideSendSummary(rows)).toEqual({ sent: 0, newerHandin: 0, failed: 1 });
  });
});
