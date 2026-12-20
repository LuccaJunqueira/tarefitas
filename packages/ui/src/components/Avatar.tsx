import type { HTMLAttributes } from 'react';

export type AvatarProps = HTMLAttributes<HTMLSpanElement> & {
  name: string;
  label?: string;
  size?: number;
};

const TONES = [
  'var(--color-primary)',
  'var(--color-accent)',
  'var(--color-primary)',
] as const;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.charAt(0) ?? '';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? '') : '';
  return `${first}${second}`.toLocaleUpperCase('pt-BR');
}

function toneFor(name: string): string {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % 997;
  }
  return TONES[hash % TONES.length] ?? TONES[0];
}

/** Avatar textual: sem upload, sem imagem e sem dado pessoal alem do nome exibido. */
export function Avatar({ name, label, size = 40, className, style, ...props }: AvatarProps) {
  return (
    <span
      className={['tf-avatar', className].filter(Boolean).join(' ')}
      style={{ width: size, height: size, background: toneFor(name), color: 'var(--color-on-primary)', ...style }}
      role="img"
      aria-label={label ?? `Avatar de ${name}`}
      {...props}
    >
      <span aria-hidden="true">{initials(name)}</span>
    </span>
  );
}
