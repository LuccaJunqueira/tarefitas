import { isLateInFamilyZone, statusInfo } from './occurrence-row';
import type { PanelOccurrence } from './types';

function occurrence(patch: Partial<PanelOccurrence> = {}): PanelOccurrence {
  return {
    id: 'o1',
    localDate: '2026-12-14',
    status: 'pendente',
    waitReason: null,
    title: 'Ler livro',
    scheduledTime: null,
    pointsBase: 5,
    pointsGranted: null,
    sourceType: 'template',
    requiresConfirmation: false,
    ...patch,
  };
}

describe('occurrence-row', () => {
  it('traduz estados para rotulos sem punicao', () => {
    expect(statusInfo('aprovada').label).toBe('Feita');
    expect(statusInfo('aguardandoResponsavel').label).toBe('Aguardando');
    expect(statusInfo('late').label).toBe('Ficou para trás');
    expect(statusInfo('desconhecido').label).toBe('Pendente');
  });

  it('ficou para tras compara datas no fuso da familia', () => {
    expect(isLateInFamilyZone(occurrence(), '2026-12-20')).toBe(true);
    expect(isLateInFamilyZone(occurrence({ status: 'aprovada' }), '2026-12-20')).toBe(false);
    expect(isLateInFamilyZone(occurrence({ status: 'cancelada' }), '2026-12-20')).toBe(false);
    expect(isLateInFamilyZone(occurrence({ localDate: '2026-12-21' }), '2026-12-20')).toBe(false);
    expect(isLateInFamilyZone(occurrence(), '2026-12-14')).toBe(false);
    expect(isLateInFamilyZone(occurrence(), null)).toBe(false);
  });
});
