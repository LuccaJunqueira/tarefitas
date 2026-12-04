export * from './ports.js';
export * from './fakes.js';
export * from './util.js';
export * from './occurrence-commands.js';
export * from './tasks.js';
export * from './generation.js';
export * from './queries.js';

import { createGenerationUseCases } from './generation.js';
import { createOccurrenceCommands } from './occurrence-commands.js';
import type { ApplicationDeps } from './ports.js';
import { createQueriesUseCases } from './queries.js';
import { createTaskUseCases } from './tasks.js';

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
