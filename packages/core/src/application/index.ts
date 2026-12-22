export * from './ports';
export * from './fakes';
export * from './util';
export * from './occurrence-commands';
export * from './tasks';
export * from './generation';
export * from './queries';

import { createGenerationUseCases } from './generation';
import { createOccurrenceCommands } from './occurrence-commands';
import type { ApplicationDeps } from './ports';
import { createQueriesUseCases } from './queries';
import { createTaskUseCases } from './tasks';

/**
 * Monta todos os casos de uso com as portas injetadas.
 *
 * Os nomes seguem o runbook para facilitar o pareamento com o contrato JSON.
 */
export function createApplication(deps: ApplicationDeps) {
  const occurrence = createOccurrenceCommands(deps);
  const tasks = createTaskUseCases(deps);
  const generation = createGenerationUseCases(deps);
  const queries = createQueriesUseCases(deps);

  return {
    CreateTask: tasks.createTask,
    EditTask: tasks.editTask,
    PreviewTaskEdit: tasks.previewTaskEdit,
    CreateChoiceGroup: tasks.createChoiceGroup,
    GenerateOccurrences: generation.generateOccurrences,
    StartOccurrence: occurrence.start,
    AnswerStep: occurrence.answer,
    UseShield: occurrence.useShield,
    ChooseOption: occurrence.chooseOption,
    ReorderSteps: occurrence.reorderSteps,
    PauseTimer: occurrence.pauseTimer,
    ResumeTimer: occurrence.resumeTimer,
    SubmitOccurrence: occurrence.submit,
    RequestHelp: occurrence.requestHelp,
    RespondToHelp: occurrence.respondToHelp,
    Relaunch: occurrence.relaunch,
    Approve: occurrence.approve,
    Cancel: occurrence.cancel,
    RequestMoreTime: occurrence.requestMoreTime,
    GrantMoreTime: occurrence.grantMoreTime,
    DenyMoreTime: occurrence.denyMoreTime,
    GetWeeklyPanel: queries.getWeeklyPanel,
    GetMyDay: queries.getMyDay,
    ComputeRanking: queries.ranking,
    ComputeBalance: queries.balance,
  };
}

export type Application = ReturnType<typeof createApplication>;
