import type { Meta, StoryObj } from '@storybook/react';
import { Page, Stack } from './Stack';
import { Button } from './Button';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof Stack> = { title: 'Base/StackPage', component: Stack, decorators: [matrixDecorator] };
export default meta;
type Story = StoryObj<typeof Stack>;

export const Matriz: Story = {
  render: () => (
    <Page>
      <Stack gap={4}>
        <strong>Stack/Page</strong>
        <Stack direction="row" gap={2}>
          <Button variant="primary">Acao</Button>
          <Button variant="secondary">Outra</Button>
        </Stack>
      </Stack>
    </Page>
  ),
};
