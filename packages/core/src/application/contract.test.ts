import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { durationMs } from '../domain/duration.js';
import type { DomainErrorCode } from '../domain/errors.js';
import { id } from '../domain/ids.js';
import {
  applyChosenVersion,
  isLate,
  isUntouched,
  occurrenceFromChoiceGroup,
  occurrenceFromTemplate,
  occurrenceStepOf,
  type Occurrence,
  type OccurrenceStatus,
  type OccurrenceStep,
  type WaitReason,
} from '../domain/occurrence.js';
import {
  computeBalance,
  parentPointsFor,
  computeRanking,
  type ParentPointAction,
} from '../domain/points.js';
import {
  everyNDaysRecurrence,
  occurrenceDates,
  weeklyRecurrence,
  type Recurrence,
  type Weekday,
} from '../domain/recurrence.js';
import {
  createTimer,
  isExpired,
  pauseTimer,
  remainingMs,
  resumeTimer,
  startTimer,
  type TimerState,
} from '../domain/timer.js';
import { addMs, instantFromIso, localDate } from '../domain/time.js';
import { quizStep } from '../domain/steps.js';
import {
  transition,
  type ActorRole,
  type CommandContext,
  type OccurrenceCommand,
} from '../domain/transition.js';
import {
  AT,
  TODAY,
  childId,
  childMemberId,
  familyId,
  group,
  groupOccurrence,
  otherChildId,
  otherFamilyId,
  parentId,
  quizStepId,
  template,
  version,
} from '../domain/__fixtures__.js';

type FixtureName =
  | 'pending'
  | 'running'
  | 'runningNoTimer'
  | 'runningNoShield'
  | 'runningComplete'
  | 'paused'
  | 'group'
  | 'groupChosen'
  | 'approved'
  | 'cancelled'
  | 'fixed'
  | 'waitingEssay'
  | 'waitingExigida'
  | 'waitingExigidaMulti'
  | 'waitingExigidaFeedback'
  | 'waitingWrong'
  | 'waitingWrongMulti'
  | 'waitingHelp'
  | 'waitingTime';

type ActorName = 'parent' | 'child' | 'otherParent' | 'otherChild';

type SqlCoverage = 'mandatory' | 'retry' | 'n/a';

type SqlMarker = {
  readonly sql?: SqlCoverage;
  readonly sqlNote?: string;
};

type ContractCase = SqlMarker & {
  readonly id: string;
  readonly given: { readonly fixture: FixtureName; readonly actor: ActorName };
  readonly when: {
    readonly type: OccurrenceCommand['type'];
    readonly answer?: string;
    readonly isCorrect?: boolean;
    readonly stockAvailable?: boolean;
    readonly template?: 'chosen' | 'outside';
    readonly extraMs?: number;
    readonly reason?: 'appExit' | 'help' | 'timeRequest';
    readonly feedback?: string;
    readonly stepIdsToRedo?: readonly string[];
  };
  readonly then: {
    readonly ok: boolean;
    readonly status?: OccurrenceStatus;
    readonly waitReason?: WaitReason;
    readonly stepCompleted?: boolean;
    readonly completedSteps?: readonly boolean[];
    readonly shieldRemaining?: number;
    readonly lastResult?: 'correct' | 'wrong';
    readonly lastResults?: readonly ('correct' | 'wrong' | null)[];
    readonly round?: number;
    readonly feedback?: string | null;
    readonly timerState?: TimerState;
    readonly pointsGranted?: number;
    readonly versionNumber?: number;
    readonly code?: DomainErrorCode;
  };
};

type Rule = SqlMarker & {
  readonly id: string;
  readonly kind: string;
  readonly action?: ParentPointAction;
  readonly base?: number;
  readonly granted?: number;
  readonly spent?: number;
  readonly expected?: number | boolean;
  readonly expectedBalance?: number;
  readonly expectedRanking?: number;
  readonly expectedRemainingMs?: number;
  readonly fixture?: FixtureName;
  readonly recurrence?: Recurrence;
  readonly startsOn?: string;
  readonly from?: string;
  readonly to?: string;
  readonly status?: string;
  readonly date?: string;
  readonly today?: string;
  readonly limitMs?: number;
  readonly pauseAtMs?: number;
  readonly resumeAtMs?: number;
  readonly nowMs?: number;
  readonly entries?: readonly {
    readonly status: string;
    readonly pointsBase: number;
    readonly pointsGranted: number;
  }[];
};

type Contract = {
  readonly version: number;
  /** Metadado da divida: o script de cobertura nasce no B3. Leitores do contrato devem ignorar. */
  readonly sqlCoverage?: {
    readonly values: readonly string[];
    readonly default: string;
    readonly script: string;
    readonly scriptCreatedIn: string;
  };
  readonly cases: readonly ContractCase[];
  readonly rules: readonly Rule[];
};

const contract = JSON.parse(
  readFileSync(
    join(process.cwd(), 'packages/core/contracts/occurrence-transitions.v1.json'),
    'utf8',
  ),
) as Contract;

function sqlCoverageOf(item: SqlMarker): SqlCoverage {
  const mode = item.sql ?? 'mandatory';

  if (mode !== 'mandatory' && mode !== 'retry' && mode !== 'n/a') {
    throw new Error(`Marcador sql invalido: ${String(item.sql)}`);
  }

  if (mode !== 'mandatory' && (item.sqlNote ?? '').trim() === '') {
    throw new Error(`Marcador sql ${mode} sem justificativa`);
  }

  return mode;
}

const timerFixture = (state: 'running' | 'paused') => {
  const timer = createTimer(durationMs(60_000));
  return state === 'running'
    ? startTimer(timer, AT)
    : pauseTimer(startTimer(timer, AT), AT);
};

const secondStepId = id<'StepId'>('step-second');
const thirdStepId = id<'StepId'>('step-third');

function firstStepOf(occurrence: Occurrence): OccurrenceStep {
  const [step] = occurrence.steps;
  if (step === undefined) {
    throw new Error('Fixture sem etapa.');
  }
  return step;
}

function fixtureFor(name: FixtureName): Occurrence {
  const base = occurrenceFromTemplate({
    id: id<'OccurrenceId'>('occ-contract'),
    template: template(),
    version: version(),
    localDate: TODAY,
    createdAt: AT,
  });

  switch (name) {
    case 'pending':
      return base;
    case 'running':
      return freeze(base, { status: 'emAndamento', timer: timerFixture('running') });
    case 'runningNoTimer':
      return freeze(base, { status: 'emAndamento' });
    case 'runningNoShield':
      return freeze(base, {
        status: 'emAndamento',
        timer: timerFixture('running'),
        steps: [{ ...base.steps[0]!, shieldUsesRemaining: 0 }],
      });
    case 'runningComplete':
      return freeze(base, {
        status: 'emAndamento',
        timer: timerFixture('running'),
        steps: [{ ...base.steps[0]!, completed: true }],
      });
    case 'paused':
      return freeze(base, { status: 'emAndamento', timer: timerFixture('paused') });
    case 'group':
      return occurrenceFromChoiceGroup({
        id: id<'OccurrenceId'>('occ-contract'),
        group: group(),
        localDate: TODAY,
        createdAt: AT,
      });
    case 'groupChosen':
      return applyChosenVersion(groupOccurrence(), version());
    case 'approved':
      return freeze(base, { status: 'aprovada', pointsGranted: 10 });
    case 'cancelled':
      return freeze(base, { status: 'cancelada' });
    case 'fixed':
      return freeze(base, {
        status: 'emAndamento',
        stepOrderMode: 'fixed',
        timer: timerFixture('running'),
      });
    case 'waitingEssay':
      return freeze(base, { status: 'aguardandoResponsavel', waitReason: 'dissertativa' });
    case 'waitingExigida':
      return freeze(base, {
        status: 'aguardandoResponsavel',
        waitReason: 'exigida',
        steps: [{ ...firstStepOf(base), completed: true, attempts: 1 }],
      });
    case 'waitingExigidaMulti':
      return freeze(base, {
        status: 'aguardandoResponsavel',
        waitReason: 'exigida',
        timer: timerFixture('paused'),
        steps: [
          { ...firstStepOf(base), completed: true, attempts: 1, lastResult: 'correct' },
          {
            stepId: secondStepId,
            kind: 'quiz',
            autoCorrected: true,
            attempts: 1,
            shieldUsesRemaining: 0,
            completed: true,
            lastResult: 'correct',
          },
        ],
        stepOrder: [quizStepId, secondStepId],
      });
    case 'waitingExigidaFeedback':
      return freeze(base, {
        status: 'aguardandoResponsavel',
        waitReason: 'exigida',
        feedback: 'Recado antigo.',
        steps: [{ ...firstStepOf(base), completed: true }],
      });
    case 'waitingWrong':
      return freeze(base, {
        status: 'aguardandoResponsavel',
        waitReason: 'respostaIncorreta',
        timer: timerFixture('paused'),
        steps: [
          {
            ...firstStepOf(base),
            attempts: 1,
            shieldUsesRemaining: 0,
            lastAnswer: '5',
            lastResult: 'wrong',
          },
        ],
      });
    case 'waitingWrongMulti':
      return freeze(base, {
        status: 'aguardandoResponsavel',
        waitReason: 'respostaIncorreta',
        timer: timerFixture('paused'),
        steps: [
          {
            ...firstStepOf(base),
            attempts: 2,
            shieldUsesRemaining: 0,
            lastAnswer: '5',
            lastResult: 'wrong',
          },
          {
            stepId: secondStepId,
            kind: 'quiz',
            autoCorrected: true,
            attempts: 1,
            shieldUsesRemaining: 0,
            completed: true,
            lastAnswer: '4',
            lastResult: 'correct',
          },
          {
            stepId: thirdStepId,
            kind: 'essay',
            attempts: 0,
            shieldUsesRemaining: 0,
            completed: false,
          },
        ],
        stepOrder: [quizStepId, secondStepId, thirdStepId],
      });
    case 'waitingHelp':
      return freeze(base, {
        status: 'aguardandoResponsavel',
        waitReason: 'pedidoDeAjuda',
        timer: timerFixture('paused'),
        steps: [{ ...firstStepOf(base), completed: true, attempts: 1 }],
      });
    case 'waitingTime':
      return freeze(base, {
        status: 'aguardandoResponsavel',
        waitReason: 'pedidoDeTempo',
        timer: timerFixture('paused'),
      });
  }
}

function freeze(occurrence: Occurrence, patch: Partial<Occurrence>): Occurrence {
  return Object.freeze({ ...occurrence, ...patch });
}

function contextFor(actor: ActorName): CommandContext {
  switch (actor) {
    case 'parent':
      return { actor: { role: 'parent', memberId: parentId, familyId }, at: AT };
    case 'child':
      return {
        actor: { role: 'child', memberId: childMemberId, familyId, childId },
        at: AT,
      };
    case 'otherParent':
      return {
        actor: { role: 'parent', memberId: parentId, familyId: otherFamilyId },
        at: AT,
      };
    case 'otherChild':
      return {
        actor: { role: 'child', memberId: childMemberId, familyId, childId: otherChildId },
        at: AT,
      };
  }
}

function commandFor(input: ContractCase['when']): OccurrenceCommand {
  const answer = input.answer ?? '4';
  const isCorrect = input.isCorrect ?? false;

  switch (input.type) {
    case 'StartOccurrence':
      return { type: input.type };
    case 'AnswerStep':
      return { type: input.type, stepId: quizStepId, answer, isCorrect };
    case 'UseShield':
      return {
        type: input.type,
        stepId: quizStepId,
        stockAvailable: input.stockAvailable ?? false,
      };
    case 'ChooseOption':
      return {
        type: input.type,
        version:
          input.template === 'outside'
            ? version({ templateId: id<'TemplateId'>('tpl-outside') })
            : version(),
      };
    case 'ReorderSteps':
      return { type: input.type, stepOrder: [quizStepId] };
    case 'PauseTimer':
      return { type: input.type, reason: input.reason ?? 'appExit' };
    case 'ResumeTimer':
      return { type: input.type };
    case 'SubmitOccurrence':
      return { type: input.type };
    case 'RequestHelp':
      return { type: input.type };
    case 'RespondToHelp':
      return {
        type: input.type,
        ...(input.feedback === undefined
          ? {}
          : {
              feedback: { message: input.feedback, at: AT, authorId: parentId },
            }),
      };
    case 'Relaunch':
      return {
        type: input.type,
        ...(input.feedback === undefined
          ? {}
          : {
              feedback: { message: input.feedback, at: AT, authorId: parentId },
            }),
        ...(input.stepIdsToRedo === undefined
          ? {}
          : { stepIdsToRedo: input.stepIdsToRedo.map((stepId) => id<'StepId'>(stepId)) }),
      };
    case 'Approve':
      return { type: input.type };
    case 'Cancel':
      return { type: input.type };
    case 'RequestMoreTime':
      return { type: input.type };
    case 'GrantMoreTime':
      return { type: input.type, extraMs: input.extraMs ?? 5_000 };
    case 'DenyMoreTime':
      return { type: input.type };
  }
}

function checkRule(rule: Rule): void {
  switch (rule.kind) {
    case 'parentPoints':
      expect(parentPointsFor(rule.base ?? 0, rule.action ?? 'create')).toBe(rule.expected);
      return;
    case 'recurrence': {
      const source = rule.recurrence;
      const recurrence =
        source?.kind === 'weekly'
          ? weeklyRecurrence(source.days as readonly Weekday[])
          : everyNDaysRecurrence(
              (source?.kind === 'everyNDays' ? source.days : 15) as 15 | 30,
            );
      expect(
        occurrenceDates(
          recurrence,
          localDate(rule.startsOn ?? '2026-03-02'),
          localDate(rule.from ?? '2026-03-02'),
          localDate(rule.to ?? '2026-03-02'),
        ),
      ).toEqual(rule.expected);
      return;
    }
    case 'late':
      expect(
        isLate(
          freeze(occurrenceFromTemplate({
            id: id<'OccurrenceId'>('occ-rule'),
            template: template(),
            version: version(),
            localDate: localDate(rule.date ?? '2026-03-02'),
            createdAt: AT,
          }), { status: rule.status as OccurrenceStatus }),
          localDate(rule.today ?? '2026-03-02'),
        ),
      ).toBe(rule.expected);
      return;
    case 'untouched':
      expect(isUntouched(fixtureFor(rule.fixture ?? 'pending'))).toBe(rule.expected);
      return;
    case 'timer': {
      const base = instantFromIso('2026-03-02T12:00:00.000Z');
      const timer = resumeTimer(
        pauseTimer(
          startTimer(createTimer(durationMs(rule.limitMs ?? 60_000)), base),
          addMs(base, rule.pauseAtMs ?? 0),
        ),
        addMs(base, rule.resumeAtMs ?? 0),
      );
      expect(remainingMs(timer, addMs(base, rule.nowMs ?? 0))).toBe(rule.expectedRemainingMs);
      expect(isExpired(timer, addMs(base, 10_000_000))).toBe(true);
      return;
    }
    case 'shield': {
      const step = quizStep({
        id: quizStepId,
        question: 'Quanto e 2 + 2?',
        correctAnswer: '4',
        shieldEnabled: true,
      });
      expect(occurrenceStepOf(step).shieldUsesRemaining).toBe(rule.expected);
      return;
    }
    case 'ranking': {
      const entries = (rule.entries ?? []).map((entry) => ({
        childId,
        status: entry.status,
        pointsBase: entry.pointsBase,
        pointsGranted: entry.pointsGranted,
      }));
      const ranking = computeRanking(entries);
      expect(ranking[0]?.points).toBe(rule.expected);
      return;
    }
    case 'pointsAdjustment': {
      const entry = {
        childId,
        status: 'aprovada' as const,
        pointsBase: rule.base ?? 0,
        pointsGranted: rule.granted ?? 0,
      };
      expect(computeBalance([entry], rule.spent ?? 0)).toBe(rule.expectedBalance);
      expect(computeRanking([entry])[0]?.points).toBe(rule.expectedRanking);
      return;
    }
    default:
      throw new Error(`Regra desconhecida: ${rule.kind}`);
  }
}

describe('contrato occurrence-transitions.v1.json', () => {
  it('tem versao 1 e ids unicos', () => {
    expect(contract.version).toBe(1);
    const ids = [...contract.cases, ...contract.rules].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('marcadores sql usam vocabulario fechado e exigem justificativa', () => {
    expect(sqlCoverageOf({})).toBe('mandatory');
    expect(sqlCoverageOf({ sql: 'mandatory' })).toBe('mandatory');
    expect(sqlCoverageOf({ sql: 'retry', sqlNote: 'x' })).toBe('retry');
    expect(sqlCoverageOf({ sql: 'n/a', sqlNote: 'x' })).toBe('n/a');
    expect(() => sqlCoverageOf({ sql: 'mandatroy' } as unknown as SqlMarker)).toThrow(
      /invalido/,
    );
    expect(() => sqlCoverageOf({ sql: 'retry' })).toThrow(/justificativa/);
    expect(() => sqlCoverageOf({ sql: 'n/a', sqlNote: '  ' })).toThrow(/justificativa/);
  });

  it('conta casos e regras por marcador sql', () => {
    const count = (items: readonly SqlMarker[]): Record<SqlCoverage, number> => {
      const result: Record<SqlCoverage, number> = { mandatory: 0, retry: 0, 'n/a': 0 };

      for (const item of items) {
        const mode = sqlCoverageOf(item);
        result[mode] += 1;
      }

      return result;
    };

    const cases = count(contract.cases);

    expect(contract.cases).toHaveLength(40);
    expect(cases).toEqual({ mandatory: 37, retry: 2, 'n/a': 1 });
    expect(cases.mandatory + cases.retry).toBe(39);
    expect(contract.rules).toHaveLength(15);
    expect(count(contract.rules)).toEqual({ mandatory: 12, retry: 0, 'n/a': 3 });
  });

  it('marca os ids que dependem de comportamento SQL', () => {
    const markers = new Map(
      [...contract.cases, ...contract.rules].map((item) => [item.id, item.sql] as const),
    );

    expect(markers.get('transicao/timer/pausar')).toBe('retry');
    expect(markers.get('transicao/timer/retomar')).toBe('retry');
    expect(markers.get('transicao/escudo/com-estoque')).toBe('n/a');
    expect(markers.get('recorrencia/semanal')).toBe('n/a');
    expect(markers.get('recorrencia/a-cada-15')).toBe('n/a');
    expect(markers.get('ranking/so-base-de-aprovadas')).toBe('n/a');
  });

  it('justifica a diferenca de codigo entre dominio e SQL', () => {
    const otherFamily = contract.cases.find(
      (item) => item.id === 'transicao/comecar/outra-familia',
    );

    expect(otherFamily?.sqlNote).toMatch(/FAMILY_MISMATCH/);
    expect(otherFamily?.sqlNote).toMatch(/OCCURRENCE_NOT_FOUND/);
  });

  it.each(contract.cases.map((item) => [item.id, item] as const))(
    'caso %s',
    (_id, contractCase) => {
      const result = transition(
        fixtureFor(contractCase.given.fixture),
        commandFor(contractCase.when),
        contextFor(contractCase.given.actor),
      );

      expect(result.ok).toBe(contractCase.then.ok);

      if (!result.ok) {
        expect(result.error.code).toBe(contractCase.then.code);
        return;
      }

      const occurrence = result.value.occurrence;
      if (contractCase.then.status !== undefined) {
        expect(occurrence.status).toBe(contractCase.then.status);
      }
      if (contractCase.then.waitReason !== undefined) {
        expect(occurrence.waitReason).toBe(contractCase.then.waitReason);
      }
      if (contractCase.then.stepCompleted !== undefined) {
        expect(occurrence.steps[0]?.completed).toBe(contractCase.then.stepCompleted);
      }
      if (contractCase.then.completedSteps !== undefined) {
        expect(occurrence.steps.map((step) => step.completed)).toEqual(
          contractCase.then.completedSteps,
        );
      }
      if (contractCase.then.lastResults !== undefined) {
        expect(occurrence.steps.map((step) => step.lastResult ?? null)).toEqual(
          contractCase.then.lastResults,
        );
      }
      if (contractCase.then.feedback !== undefined) {
        expect(occurrence.feedback).toBe(contractCase.then.feedback ?? undefined);
      }
      if (contractCase.then.shieldRemaining !== undefined) {
        expect(occurrence.steps[0]?.shieldUsesRemaining).toBe(
          contractCase.then.shieldRemaining,
        );
      }
      if (contractCase.then.lastResult !== undefined) {
        expect(occurrence.steps[0]?.lastResult).toBe(contractCase.then.lastResult);
      }
      if (contractCase.then.round !== undefined) {
        expect(occurrence.round).toBe(contractCase.then.round);
      }
      if (contractCase.then.timerState !== undefined) {
        expect(occurrence.timer?.state).toBe(contractCase.then.timerState);
      }
      if (contractCase.then.pointsGranted !== undefined) {
        expect(occurrence.pointsGranted).toBe(contractCase.then.pointsGranted);
      }
      if (contractCase.then.versionNumber !== undefined) {
        expect(occurrence.versionNumber).toBe(contractCase.then.versionNumber);
      }
    },
  );

  it.each(contract.rules.map((item) => [item.id, item] as const))('regra %s', (_id, rule) => {
    expect(() => checkRule(rule)).not.toThrow();
  });
});

// Mantem os imports de papel usados na tipagem do contrato.
const _roles: readonly ActorRole[] = ['parent', 'child'];
void _roles;
