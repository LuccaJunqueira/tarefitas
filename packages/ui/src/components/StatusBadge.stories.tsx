import type { Meta, StoryObj } from '@storybook/react';
import { StatusBadge } from './StatusBadge';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof StatusBadge> = { title: 'Base/StatusBadge', component: StatusBadge, decorators: [matrixDecorator] };
export default meta;
type Story = StoryObj<typeof StatusBadge>;

export const Matriz: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <StatusBadge status="pending" />
      <StatusBadge status="in_progress" />
      <StatusBadge status="submitted" />
      <StatusBadge status="approved" />
      <StatusBadge status="missed" />
      <StatusBadge status="returned" />
    </div>
  ),
};
