import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { PinInput } from './PinInput';
import { matrixDecorator } from './_matrix';

function Demo() {
  const [v, setV] = useState('12');
  return <PinInput label="PIN" value={v} onChange={setV} />;
}

const meta: Meta<typeof PinInput> = { title: 'Base/PinInput', component: PinInput, decorators: [matrixDecorator] };
export default meta;
type Story = StoryObj<typeof PinInput>;

export const Matriz: Story = { render: () => <Demo /> };
