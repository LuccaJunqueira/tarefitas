import type { Meta, StoryObj } from '@storybook/react';
import { SkipLink } from './SkipLink';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof SkipLink> = { title: 'Base/SkipLink', component: SkipLink, decorators: [matrixDecorator] };
export default meta;
type Story = StoryObj<typeof SkipLink>;
export const Matriz: Story = { render: () => <div><SkipLink href="#conteudo" /><p id="conteudo">Conteudo (use Tab para ver o skip link)</p></div> };
