import type { Meta, StoryObj } from '@storybook/react';
import { TextField } from './TextField';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof TextField> = { title: 'Base/TextField', component: TextField, decorators: [matrixDecorator] };
export default meta;
type Story = StoryObj<typeof TextField>;

export const Matriz: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 12, maxWidth: 360 }}>
      <TextField label="Nome" placeholder="Seu nome" hint="Como prefere ser chamado" />
      <TextField label="Email" defaultValue="valor" error="Revise este campo" />
    </div>
  ),
};
