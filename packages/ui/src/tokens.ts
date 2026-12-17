/**
 * Tokens semanticos (fonte unica). Valores em hex para permitir checagem de
 * contraste deterministica (script check-contrast). O CSS (tokens.css) espelha
 * estes valores como custom properties.
 *
 * Tema "family" = default (area dos pais). "child" = alta legibilidade.
 */
export type ThemeName = 'family' | 'child';

export const THEME_ATTRIBUTE = 'data-theme';

export const themes = {
  family: {
    color: {
      bg: '#F7F8FA',
      surface: '#FFFFFF',
      surfaceAlt: '#EEF2F7',
      text: '#1A1F2B',
      textMuted: '#4B5565',
      primary: '#2F6B4F',
      primaryText: '#FFFFFF',
      border: '#7B8794',
      danger: '#B42318',
      dangerText: '#FFFFFF',
      success: '#1F7A45',
      successText: '#FFFFFF',
      focus: '#1D4ED8',
    },
    radius: { sm: '6px', md: '10px', lg: '16px' },
    space: { xs: '4px', sm: '8px', md: '16px', lg: '24px', xl: '32px' },
    font: { body: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif' },
    text: { base: '16px', lg: '18px', xl: '22px', line: '1.5' },
  },
  child: {
    color: {
      bg: '#FFFDF5',
      surface: '#FFFFFF',
      surfaceAlt: '#FFF3BF',
      text: '#1A1A1A',
      textMuted: '#3D3D3D',
      primary: '#1E5B3A', // verde escuro: contraste alto com branco e com fundo claro
      primaryText: '#FFFFFF',
      border: '#5C5C5C',
      danger: '#A61B12',
      dangerText: '#FFFFFF',
      success: '#166534',
      successText: '#FFFFFF',
      focus: '#0B3D91',
    },
    radius: { sm: '8px', md: '14px', lg: '20px' },
    space: { xs: '6px', sm: '10px', md: '18px', lg: '28px', xl: '36px' },
    font: { body: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif' },
    text: { base: '18px', lg: '22px', xl: '28px', line: '1.6' },
  },
} as const;

export type Tokens = typeof themes.family;

/** Pares [fg, bg, contexto, tamanhoGrande?] verificados para WCAG AA. */
export const contrastPairs: Array<{
  theme: ThemeName;
  fg: string;
  bg: string;
  label: string;
  large?: boolean;
  nonText?: boolean;
}> = [
  // family
  { theme: 'family', fg: themes.family.color.text, bg: themes.family.color.bg, label: 'text/bg' },
  { theme: 'family', fg: themes.family.color.text, bg: themes.family.color.surface, label: 'text/surface' },
  { theme: 'family', fg: themes.family.color.textMuted, bg: themes.family.color.bg, label: 'muted/bg' },
  { theme: 'family', fg: themes.family.color.textMuted, bg: themes.family.color.surface, label: 'muted/surface' },
  { theme: 'family', fg: themes.family.color.primaryText, bg: themes.family.color.primary, label: 'primaryText/primary' },
  { theme: 'family', fg: themes.family.color.dangerText, bg: themes.family.color.danger, label: 'dangerText/danger' },
  { theme: 'family', fg: themes.family.color.successText, bg: themes.family.color.success, label: 'successText/success' },
  { theme: 'family', fg: themes.family.color.focus, bg: themes.family.color.bg, label: 'focus/bg', nonText: true },
  { theme: 'family', fg: themes.family.color.border, bg: themes.family.color.surface, label: 'border/surface', nonText: true },
  // child (alta legibilidade)
  { theme: 'child', fg: themes.child.color.text, bg: themes.child.color.bg, label: 'text/bg' },
  { theme: 'child', fg: themes.child.color.text, bg: themes.child.color.surface, label: 'text/surface' },
  { theme: 'child', fg: themes.child.color.textMuted, bg: themes.child.color.bg, label: 'muted/bg' },
  { theme: 'child', fg: themes.child.color.textMuted, bg: themes.child.color.surface, label: 'muted/surface' },
  { theme: 'child', fg: themes.child.color.primaryText, bg: themes.child.color.primary, label: 'primaryText/primary' },
  { theme: 'child', fg: themes.child.color.dangerText, bg: themes.child.color.danger, label: 'dangerText/danger' },
  { theme: 'child', fg: themes.child.color.successText, bg: themes.child.color.success, label: 'successText/success' },
  { theme: 'child', fg: themes.child.color.focus, bg: themes.child.color.bg, label: 'focus/bg', nonText: true },
  { theme: 'child', fg: themes.child.color.border, bg: themes.child.color.surface, label: 'border/surface', nonText: true },
];
