import { DomainError } from './errors.js';

/**
 * Identificador opaco, com o tipo do dono no nome.
 *
 * O `brand` impede trocar `ChildId` por `TemplateId` por engano.
 */
export type Id<Kind extends string> = string & { readonly __idKind: Kind };

export type FamilyId = Id<'FamilyId'>;
export type MemberId = Id<'MemberId'>;
export type ChildId = Id<'ChildId'>;
export type TemplateId = Id<'TemplateId'>;
export type TaskVersionId = Id<'TaskVersionId'>;
export type ChoiceGroupId = Id<'ChoiceGroupId'>;
export type OccurrenceId = Id<'OccurrenceId'>;
export type StepId = Id<'StepId'>;
export type SubmissionId = Id<'SubmissionId'>;
export type EventId = Id<'EventId'>;

export function id<Kind extends string>(value: string): Id<Kind> {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DomainError('INVALID_ID', 'Identificador nao pode ficar vazio.');
  }

  return value as Id<Kind>;
}
