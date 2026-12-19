import type { Meta, StoryObj } from '@storybook/react';
import { ToastRegion } from './Toast';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof ToastRegion> = { title: 'Base/Toast', component: ToastRegion, decorators: [matrixDecorator] };
export default meta;
export const Matriz: StoryObj<typeof ToastRegion> = {
  render: () => (
    <div style={{ minHeight: 180, position: 'relative' }}>
      <ToastRegion
        items={[
          { id: '1', tone: 'success', message: 'Tarefa salva.' },
          { id: '2', tone: 'info', message: 'Lembrete enviado.' },
          { id: '3', tone: 'error', message: 'Nao foi possivel concluir.' },
        ]}
        onDismiss={() => {}}
      />
    </div>
  ),
};
