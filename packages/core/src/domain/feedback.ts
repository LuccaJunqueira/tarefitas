import { DomainError } from './errors';
import type { MemberId } from './ids';
import type { Instant } from './time';

/** Recado do responsavel, guardado no evento do lancamento. */
export type Feedback = {
  readonly message: string;
  readonly at: Instant;
  readonly authorId: MemberId;
};

export function feedback(input: Feedback): Feedback {
  if (input.message.trim() === '') {
    throw new DomainError('INVALID_STEP', 'Feedback nao pode ficar vazio.');
  }

  return Object.freeze({ ...input });
}
