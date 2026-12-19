import type { Meta, StoryObj } from '@storybook/react';
import { Button } from './Button';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof Button> = {
  title: 'Base/Button',
  component: Button,
  decorators: [matrixDecorator],
};
export default meta;
type Story = StoryObj<typeof Button>;

export const Matriz: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
      <Button variant="primary">Primario</Button>
      <Button variant="secondary">Secundario</Button>
      <Button variant="ghost">Fantasma</Button>
      <Button variant="primary" disabled>Desabilitado</Button>
    </div>
  ),
};
