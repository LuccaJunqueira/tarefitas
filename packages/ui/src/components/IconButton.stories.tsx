import type { Meta, StoryObj } from '@storybook/react';
import { X, Plus, Bell } from 'lucide-react';
import { IconButton } from './IconButton';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof IconButton> = {
  title: 'Base/IconButton',
  component: IconButton,
  decorators: [matrixDecorator],
};
export default meta;
type Story = StoryObj<typeof IconButton>;

export const Matriz: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
      <IconButton label="Fechar" icon={<X size={20} />} variant="secondary" />
      <IconButton label="Adicionar" icon={<Plus size={20} />} variant="primary" />
      <IconButton label="Avisos" icon={<Bell size={20} />} variant="ghost" />
      <IconButton label="Fechar (desabilitado)" icon={<X size={20} />} disabled />
    </div>
  ),
};
