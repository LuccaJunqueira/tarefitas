import { render, screen } from '@testing-library/react';
import { dayValueFor, WeekColumns } from './week-columns';
import type { PanelOccurrence } from './types';

const item: PanelOccurrence = {
  id: 'o1',
  localDate: '2026-12-14',
  status: 'pendente',
  waitReason: null,
  title: 'Arrumar a cama',
  scheduledTime: '08:00:00',
  pointsBase: 10,
  pointsGranted: null,
  sourceType: 'template',
  requiresConfirmation: true,
};

describe('WeekColumns', () => {
  it('converte data ISO para o dia da semana', () => {
    expect(dayValueFor('2026-12-14')).toBe('mon');
    expect(dayValueFor('2026-12-20')).toBe('sun');
  });

  it('tem sete colunas no desktop e um seletor de dia no mobile', () => {
    const { container } = render(
      <WeekColumns weekStart="2026-12-14" occurrences={[item]} selectedDay="mon" onSelectDay={jest.fn()} />,
    );
    expect(container.querySelectorAll('.tf-week-desktop > section[aria-label^="Dia "]')).toHaveLength(7);
    expect(screen.getByRole('group', { name: 'Escolha o dia' })).toBeTruthy();
    expect(screen.getAllByText('Arrumar a cama').length).toBeGreaterThan(0);
    expect(container.querySelector('.tf-week-mobile')).not.toBeNull();
  });
});
