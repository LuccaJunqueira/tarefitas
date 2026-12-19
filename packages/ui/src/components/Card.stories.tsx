import type { Meta, StoryObj } from '@storybook/react';
import { Card } from './Card';
import { matrixDecorator } from './_matrix';

const meta: Meta<typeof Card> = { title: 'Base/Card', component: Card, decorators: [matrixDecorator] };
export default meta;
type Story = StoryObj<typeof Card>;
export const Matriz: Story = { render: () => <Card elevated><strong>Card</strong><p style={{margin:0}}>Conteudo com elevacao (vira borda no alto contraste).</p></Card> };
