import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { DayToggle, type DayValue } from './DayToggle';
import { matrixDecorator } from './_matrix';

function Demo() {
  const [v, setV] = useState<DayValue[]>(['mon', 'wed']);
  return <DayToggle value={v} onChange={setV} />;
}

const meta: Meta<typeof DayToggle> = { title: 'Base/DayToggle', component: DayToggle, decorators: [matrixDecorator] };
export default meta;
export const Matriz: StoryObj<typeof DayToggle> = { render: () => <Demo /> };
