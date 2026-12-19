import { describe, expect, it } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';

function Harness() {
  const [open, setOpen] = useState(true);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>abrir</button>
      <ConfirmDialog
        open={open}
        title="Excluir tarefa?"
        description="Essa acao nao pode ser desfeita."
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}

describe('ConfirmDialog', () => {
  it('expoe nome acessivel e botoes de acao', () => {
    // jsdom nao implementa showModal/close; mock minimo
    const proto = (window as unknown as { HTMLDialogElement?: { prototype: HTMLDialogElement } }).HTMLDialogElement?.prototype;
    if (proto) {
      proto.showModal = proto.showModal || function (this: HTMLDialogElement) { this.open = true; };
      proto.close = proto.close || function (this: HTMLDialogElement) { this.open = false; };
    }
    render(<Harness />);
    expect(screen.getByRole('dialog', { name: 'Excluir tarefa?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Excluir' })).toBeTruthy();
  });

  it('fecha por cancelar (teclado/acao)', () => {
    const proto = (window as unknown as { HTMLDialogElement?: { prototype: HTMLDialogElement } }).HTMLDialogElement?.prototype;
    if (proto) {
      proto.showModal = proto.showModal || function (this: HTMLDialogElement) { this.open = true; };
      proto.close = proto.close || function (this: HTMLDialogElement) { this.open = false; };
    }
    render(<Harness />);
    const cancel = screen.getByRole('button', { name: 'Cancelar' });
    fireEvent.click(cancel);
    // apos cancelar, dialogo nao deve estar aberto
    const dialog = screen.getByRole('dialog', { hidden: true }) as HTMLDialogElement;
    expect(dialog.open).toBe(false);
  });
});
