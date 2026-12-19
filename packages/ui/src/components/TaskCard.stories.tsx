import type { Meta, StoryObj } from '@storybook/react';
import { TaskCard } from './TaskCard';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof TaskCard> = { title: 'Base/TaskCard', component: TaskCard, decorators: [matrixDecorator] };
export default meta;
export const Matriz: StoryObj<typeof TaskCard> = {
  render: () => (
    <div style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
      <TaskCard title="Arrumar a cama" status="pending" categoryColor="var(--color-primary)" meta="Manha ? 5 min" />
      <TaskCard title="Ler um livro" status="returned" categoryColor="var(--color-accent)" meta="Tarde" />
    </div>
  ),
};
