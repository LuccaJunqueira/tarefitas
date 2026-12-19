import type { Meta, StoryObj } from '@storybook/react';
import { EmptyState } from './EmptyState';
import { Button } from './Button';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof EmptyState> = {
  title: 'Base/EmptyState',
  component: EmptyState,
  decorators: [matrixDecorator],
};
export default meta;
type Story = StoryObj<typeof EmptyState>;

export const Matriz: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 16, maxWidth: 520 }}>
      <EmptyState
        imageSrc="/brand/empty-store.svg"
        imageAlt=""
        title="Loja vazia"
        description="Quando houver recompensas, elas aparecem aqui."
        action={<Button>Adicionar recompensa</Button>}
      />
      <EmptyState
        imageSrc="/brand/empty-404.svg"
        imageAlt=""
        title="Nada por aqui"
        description="Esse caminho nao existe."
        action={<Button variant="secondary">Voltar ao inicio</Button>}
      />
    </div>
  ),
};
