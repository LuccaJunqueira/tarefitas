import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { matrixDecorator } from './_matrix';

function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button onClick={() => setOpen(true)}>Abrir dialogo</Button>
      <ConfirmDialog
        open={open}
        title="Excluir tarefa?"
        description="Essa acao nao pode ser desfeita."
        confirmLabel="Excluir"
        tone="danger"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}

const meta: Meta<typeof ConfirmDialog> = { title: 'Base/ConfirmDialog', component: ConfirmDialog, decorators: [matrixDecorator] };
export default meta;
export const Matriz: StoryObj<typeof ConfirmDialog> = { render: () => <Demo /> };
