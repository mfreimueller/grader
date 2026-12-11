import { GradingType } from '../domain/grade/GradingType';
import type { CurrentResultDto, NoHandinHold, ReviewRowDto } from '../shared/gradeflow-api';
import type { RunState } from './GradeflowRunState';
import type { GradeflowDeps } from './GradeflowTypes';

export const NO_HANDIN_COMMENT = 'Keine Abgabe.';

type NoHandinRun = Pick<RunState, 'assessment' | 'input' | 'match' | 'students' | 'unrecognised'> & {
  pseudonyms: { size: number; tokenOf(studentId: string): string | null };
};

/** Only symbol columns get these rows; a points column has no "no hand-in" result. */
const proposesNoHandin = (run: Pick<RunState, 'assessment'>): boolean =>
  run.assessment.gradingType === GradingType.TERTIARY;

/** The students a save may write: those with a hand-in, and for symbol columns the course's other students too. */
export function savableStudentIds(run: Pick<RunState, 'assessment' | 'students'>, graded: string[]): string[] {
  return proposesNoHandin(run) ? run.students.map((s) => s.id) : graded;
}

/** The students of the session the assessment belongs to who are marked absent, read fresh. */
async function absentStudents(deps: Pick<GradeflowDeps, 'sessionService'>, run: NoHandinRun): Promise<Set<string>> {
  const sessions = await deps.sessionService.listByCourse(run.input.courseId);
  return new Set(sessions.filter((s) => s.id === run.assessment.sessionId).flatMap((s) => s.absentStudentIds));
}

/** First match wins: a result, an absence, then hand-ins that belong to nobody (the work may be among them). */
function holdOf(
  studentId: string,
  run: NoHandinRun,
  current: ReadonlyMap<string, CurrentResultDto>,
  absent: ReadonlySet<string>,
): NoHandinHold {
  if (current.has(studentId)) return 'has-result';
  if (absent.has(studentId)) return 'absent';
  if (run.pseudonyms.size < run.match.entries.length || run.unrecognised > 0) return 'unassigned-handins';
  return null;
}

/**
 * Review rows proposing MINUS for the course students who have no hand-in in the (confirmed) run. They are built
 * after the agent ran and never reach the workspace, the prompt or the agent.
 */
export async function noHandinRows(
  deps: Pick<GradeflowDeps, 'sessionService'>,
  run: NoHandinRun,
  results: ReadonlyMap<string, CurrentResultDto>,
): Promise<ReviewRowDto[]> {
  if (!proposesNoHandin(run)) return [];
  const absent = await absentStudents(deps, run);
  return run.students
    .filter((student) => run.pseudonyms.tokenOf(student.id) === null)
    .map((student) => ({
      studentId: student.id,
      proposal: { symbol: 'MINUS', score: null },
      comment: NO_HANDIN_COMMENT,
      flags: [],
      current: results.get(student.id) ?? null,
      noHandin: { hold: holdOf(student.id, run, results, absent) },
    }));
}
