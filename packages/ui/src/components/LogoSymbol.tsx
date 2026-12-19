import { useId, type SVGProps } from 'react';

export type LogoSymbolProps = SVGProps<SVGSVGElement> & {
  /** Tamanho em px (largura = altura). */
  size?: number;
  /** T?tulo acess?vel. Quando omitido, o s?mbolo ? decorativo (aria-hidden). */
  title?: string;
};

/**
 * S?mbolo Tarefitas (coelho) em SVG inline.
 * - Usa currentColor (herda cor do texto/tokens), ent?o funciona em claro/escuro/alto contraste.
 * - IDs internos (mask) s?o ?nicos por inst?ncia para evitar colis?o quando h? mais de um na p?gina.
 */
export function LogoSymbol({ size = 32, title, className, style, ...props }: LogoSymbolProps) {
  const maskId = useId().replace(/:/g, '');
  const decorative = !title;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className}
      style={{ display: 'block', flex: '0 0 auto', ...style }}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={title}
      focusable="false"
      {...props}
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse">
          <rect width="64" height="64" fill="#fff" />
          <path d="M16 19C20 20 24 23 27 27C23 26 19 23 16 19Z" fill="#000" />
          <path d="M48 19C44 20 40 23 37 27C41 26 45 23 48 19Z" fill="#000" />
          <circle cx="27" cy="31" r="2.2" fill="#000" />
          <circle cx="37" cy="31" r="2.2" fill="#000" />
          <path d="M29.5 34.5C30.8 36.2 33.2 36.2 34.5 34.5" stroke="#000" strokeWidth="2" strokeLinecap="round" fill="none" />
        </mask>
      </defs>
      <g fill="currentColor" mask={`url(#${maskId})`}>
        <path d="M32 28C22 28 11 26 9 13C20 11 29 16 32 28Z" />
        <path d="M32 28C42 28 53 26 55 13C44 11 35 16 32 28Z" />
        <rect x="23" y="25" width="18" height="31" rx="9" />
      </g>
    </svg>
  );
}
