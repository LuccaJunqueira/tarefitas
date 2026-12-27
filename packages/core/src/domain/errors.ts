/**
 * Erros de regra do dominio.
 *
 * O `code` e o contrato estavel: ele atravessa pacotes duplicados pelo bundler,
 * onde `instanceof` pode falhar. Use sempre `isDomainError` para distinguir.
 */
export type DomainErrorCode =
  | 'INVALID_ID'
  | 'INVALID_DATE'
  | 'INVALID_TIME'
  | 'INVALID_TIME_ZONE'
  | 'INVALID_POINTS'
  | 'INVALID_DURATION'
  | 'INVALID_RECURRENCE'
  | 'INVALID_STEP'
  | 'INVALID_STEP_SELECTION'
  | 'INVALID_CHOICE_GROUP'
  | 'INVALID_STEP_ORDER'
  | 'INVALID_COMMAND'
  | 'INVALID_TRANSITION'
  | 'INVALID_ACTOR'
  | 'INVALID_PREFERENCE'
  | 'INVALID_TIMER_LIMIT'
  | 'INVALID_EXTRA_TIME'
  | 'ROLE_NOT_ALLOWED'
  | 'FAMILY_MISMATCH'
  | 'ESSAY_REQUIRES_CONFIRMATION'
  | 'SHIELD_WITHOUT_ANSWER'
  | 'SHIELD_NOT_AVAILABLE'
  | 'STEP_NOT_FOUND'
  | 'TASK_NOT_FOUND'
  | 'VERSION_NOT_FOUND'
  | 'OCCURRENCE_NOT_FOUND'
  | 'INCOMPLETE_STEPS'
  | 'TIMER_NOT_RUNNING'
  | 'TIMER_NOT_PAUSED'
  | 'TIMER_ALREADY_RUNNING';

export class DomainError extends Error {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
  }
}

/**
 * Guard por `code`, nao por `instanceof`.
 *
 * Aceita um `code` esperado ou apenas confirma que o valor e um erro de dominio.
 */
export function isDomainError(value: unknown, code?: DomainErrorCode): value is DomainError {
  if (!(value instanceof Error) || !('code' in value)) {
    return false;
  }

  const candidate = value as { code: unknown };
  if (typeof candidate.code !== 'string') {
    return false;
  }

  return code === undefined ? true : candidate.code === code;
}

export function domainError(code: DomainErrorCode, message: string): DomainError {
  return new DomainError(code, message);
}
