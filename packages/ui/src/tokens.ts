/**
 * Tokens semanticos do Tarefitas - fonte unica.
 * Direcao visual: "Acolhedor" (teal principal, rosa acento). Formas macias.
 *
 * Eixos de atributo (data-* no <html>):
 * - data-theme: "light" | "dark"           (cor)
 * - data-contrast: "default" | "high"        (alto contraste: texto 7:1)
 * - data-audience: "parent" | "child"        (densidade/alvos/linguagem; NAO muda cor)
 * - data-scale: "100" | "115" | "130" | "150" (escala rem; corpo >= 16px)
 * - data-font: "default" | "dyslexia"        (fonte; dislexia hospeda no projeto)
 * - data-motion: "system" | "reduced" | "full"
 * - data-complexity: "standard" | "simple"
 *
 * Regras: componentes usam nomes semanticos (nunca hex solto). Troca futura de
 * personalidade = trocar a rampa primary. Sem vermelho/punicao na audiencia child.
 */
export const THEME_ATTRIBUTE = 'data-theme';
export const CONTRAST_ATTRIBUTE = 'data-contrast';
export const AUDIENCE_ATTRIBUTE = 'data-audience';
export const SCALE_ATTRIBUTE = 'data-scale';
export const FONT_ATTRIBUTE = 'data-font';
export const MOTION_ATTRIBUTE = 'data-motion';
export const COMPLEXITY_ATTRIBUTE = 'data-complexity';

export const themes = ['light', 'dark'] as const;
export type ColorTheme = (typeof themes)[number];
export type ContrastMode = 'default' | 'high';
export type Audience = 'parent' | 'child';
export type Scale = 100 | 115 | 130 | 150;
export type FontChoice = 'default' | 'dyslexia';
export type MotionChoice = 'system' | 'reduced' | 'full';
export type ComplexityChoice = 'standard' | 'simple';

// Rampas (ponto de partida; degraus ajustados se o script de contraste reprovar).
export const ramp = {
  primary: {
    5: '#E6F7F5',
    10: '#C2EEE9',
    20: '#8EDDD4',
    30: '#55C7BB',
    40: '#1FAE9F',
    50: '#0E8F83',
    60: '#0A7168',
    70: '#075750',
    80: '#053F3A',
    90: '#032A27',
  },
  accent: {
    10: '#FCE1EF',
    30: '#F08CBD',
    50: '#D81B7E',
    70: '#8F0F52',
  },
  neutral: {
    0: '#FFFFFF',
    5: '#F7F8FA',
    10: '#EEF0F4',
    20: '#DCE0E8',
    40: '#8A93A3',
    60: '#4A5262',
    70: '#2B3140',
    80: '#181C27',
    90: '#0D1017',
  },
  danger: {
    10: '#FDECEA',
    50: '#B42318',
  },
  attention: {
    10: '#FFF4D6',
    60: '#8A5A00',
  },
} as const;

export type CategoryName = 'orange' | 'purple' | 'blue' | 'teal' | 'green' | 'yellow';
export type CategoryTokens = { tint: string; icon: string; text: string; label: string };

// Categorias: tint-10 (fundo suave), faixa/icone 40-50, texto 70-80. Nunca branco sobre cor viva.
export const categories: Record<CategoryName, CategoryTokens> = {
  orange: { tint: '#FFF1E6', icon: '#D97706', text: '#7C2D12', label: 'Laranja' },
  purple: { tint: '#F3EEFF', icon: '#7C5CDB', text: '#4C1D95', label: 'Roxo' },
  blue:   { tint: '#EAF2FF', icon: '#3B82C4', text: '#1E3A5F', label: 'Azul' },
  teal:   { tint: '#E6F7F5', icon: '#1FAE9F', text: '#075750', label: 'Verde-agua' },
  green:  { tint: '#ECF8EF', icon: '#3D9A5A', text: '#1F5C34', label: 'Verde' },
  yellow: { tint: '#FFF9DB', icon: '#B08900', text: '#6B4F00', label: 'Amarelo' },
};

export type SemanticColorTokens = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  accent: string;
  onAccent: string;
  focus: string;
  danger: string;
  dangerBg: string;
  onDanger: string;
  attention: string;
  attentionBg: string;
  success: string;
  successBg: string;
  onSuccess: string;
  illustrationBg: string;
};

export const colors: Record<ColorTheme, Record<ContrastMode, SemanticColorTokens>> = {
  light: {
    default: {
      bg: ramp.neutral[5],
      surface: ramp.neutral[0],
      surfaceAlt: ramp.neutral[10],
      text: ramp.neutral[70],
      textMuted: ramp.neutral[60],
      border: '#7B8494', // neutral-40 ajustado p/ >=3:1 em bg/surface (AA nao-texto)
      primary: ramp.primary[60],
      onPrimary: ramp.neutral[0],
      primarySoft: ramp.primary[5],
      accent: ramp.accent[50],
      onAccent: ramp.neutral[0],
      focus: ramp.primary[70],
      danger: ramp.danger[50],
      dangerBg: ramp.danger[10],
      onDanger: ramp.neutral[0],
      attention: ramp.attention[60],
      attentionBg: ramp.attention[10],
      success: ramp.primary[60],
      successBg: ramp.primary[5],
      onSuccess: ramp.primary[70],
      illustrationBg: '#FFF6EA',
    },
    high: {
      bg: ramp.neutral[0],
      surface: ramp.neutral[0],
      surfaceAlt: ramp.neutral[5],
      text: ramp.neutral[90],
      textMuted: ramp.neutral[80],
      border: ramp.neutral[60],
      primary: ramp.primary[70],
      onPrimary: ramp.neutral[0],
      primarySoft: ramp.primary[10],
      accent: ramp.accent[70],
      onAccent: ramp.neutral[0],
      focus: ramp.primary[80],
      danger: '#8F1D14',
      dangerBg: ramp.danger[10],
      onDanger: ramp.neutral[0],
      attention: '#5C3A00',
      attentionBg: ramp.attention[10],
      success: ramp.primary[80],
      successBg: ramp.primary[10],
      onSuccess: ramp.primary[90],
      illustrationBg: '#FFF6EA',
    },
  },
  dark: {
    default: {
      bg: ramp.neutral[90],
      surface: ramp.neutral[80],
      surfaceAlt: ramp.neutral[70],
      text: ramp.neutral[5],
      textMuted: ramp.neutral[20],
      border: '#7F8897', // ajustado p/ >=3:1 em bg/surface escuros (AA nao-texto)
      primary: ramp.primary[30],
      onPrimary: ramp.neutral[90],
      primarySoft: ramp.primary[90],
      accent: ramp.accent[30],
      onAccent: ramp.neutral[90],
      focus: ramp.primary[20],
      danger: '#F28B82',
      dangerBg: '#3A1210',
      onDanger: '#1A0504',
      attention: '#F5D36A',
      attentionBg: '#3A2A00',
      success: ramp.primary[30],
      successBg: ramp.primary[90],
      onSuccess: ramp.primary[10],
      illustrationBg: '#FFF6EA',
    },
    high: {
      bg: '#000000',
      surface: '#000000',
      surfaceAlt: ramp.neutral[90],
      text: ramp.neutral[0],
      textMuted: ramp.neutral[10],
      border: ramp.neutral[20],
      primary: ramp.primary[20],
      onPrimary: '#000000',
      primarySoft: ramp.primary[90],
      accent: ramp.accent[10],
      onAccent: '#000000',
      focus: ramp.primary[10],
      danger: '#FFB4AB',
      dangerBg: '#3A1210',
      onDanger: '#000000',
      attention: '#FFE28A',
      attentionBg: '#2A1E00',
      success: ramp.primary[20],
      successBg: ramp.primary[90],
      onSuccess: ramp.primary[5],
      illustrationBg: '#F7F8FA',
    },
  },
};

export type DensityTokens = {
  radiusInput: string;
  radiusCard: string;
  radiusPanel: string;
  radiusPill: string;
  space1: string; // 4
  space2: string; // 8
  space3: string; // 12
  space4: string; // 16
  space6: string; // 24
  space8: string; // 32
  space12: string; // 48
  space16: string; // 64
  textBody: string;
  textLabel: string;
  lineHeight: string;
  targetMin: string;
};

export const density: Record<Audience, DensityTokens> = {
  parent: {
    radiusInput: '12px',
    radiusCard: '16px',
    radiusPanel: '24px',
    radiusPill: '999px',
    space1: '0.25rem',
    space2: '0.5rem',
    space3: '0.75rem',
    space4: '1rem',
    space6: '1.5rem',
    space8: '2rem',
    space12: '3rem',
    space16: '4rem',
    textBody: '1rem',   // 16px
    textLabel: '0.875rem', // 14px
    lineHeight: '1.5',
    targetMin: '2.75rem', // 44px
  },
  child: {
    radiusInput: '16px',
    radiusCard: '20px',
    radiusPanel: '28px',
    radiusPill: '999px',
    space1: '0.25rem',
    space2: '0.5rem',
    space3: '0.875rem',
    space4: '1.25rem',
    space6: '1.75rem',
    space8: '2.25rem',
    space12: '3.25rem',
    space16: '4.25rem',
    textBody: '1.125rem', // 18px
    textLabel: '1rem',    // 16px
    lineHeight: '1.5',
    targetMin: '3.5rem', // 56px
  },
};

// Tipografia (Lexend via next/font no web; fallback de sistema). Escala 1.125 sobre 16px.
export const typography = {
  fontBody: "var(--font-lexend, 'Lexend', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif)",
  fontDyslexia: "'OpenDyslexic', var(--font-lexend, 'Lexend', system-ui, sans-serif)",
  size: {
    xs: '0.875rem',  // 14
    sm: '1rem',      // 16
    md: '1.125rem',  // 18
    lg: '1.25rem',   // 20
    xl: '1.40625rem',// 22.5
    '2xl': '1.5625rem', // 25
    '3xl': '1.75rem',   // 28
  },
  lineBody: '1.5',
  lineDyslexia: '1.7',
  letterSpacingDyslexia: '0.04em',
} as const;

// Escala de acessibilidade (multiplica a escala do sistema; 100% = base do navegador).
export const scales = [100, 115, 130, 150] as const;
export const scalePercent: Record<Scale, string> = { 100: '100%', 115: '115%', 130: '130%', 150: '150%' };

export const motion = {
  instant: '0ms',
  fast: '120ms',
  base: '200ms',
  slow: '320ms',
} as const;

export const space = { 1: '0.25rem', 2: '0.5rem', 3: '0.75rem', 4: '1rem', 6: '1.5rem', 8: '2rem', 12: '3rem', 16: '4rem' } as const;

export type ColorCombo = { theme: ColorTheme; contrast: ContrastMode };
export const colorCombos: ColorCombo[] = [
  { theme: 'light', contrast: 'default' },
  { theme: 'light', contrast: 'high' },
  { theme: 'dark', contrast: 'default' },
  { theme: 'dark', contrast: 'high' },
];

export const colorTokenKeys = [
  'bg', 'surface', 'surfaceAlt', 'text', 'textMuted', 'border',
  'primary', 'onPrimary', 'primarySoft', 'accent', 'onAccent', 'focus',
  'danger', 'dangerBg', 'onDanger', 'attention', 'attentionBg',
  'success', 'successBg', 'onSuccess', 'illustrationBg',
] as const;
export type ColorTokenKey = (typeof colorTokenKeys)[number];

export type ContrastPair = {
  theme: ColorTheme;
  contrast: ContrastMode;
  fg: ColorTokenKey;
  bg: ColorTokenKey;
  label: string;
  large?: boolean;
  nonText?: boolean;
};

function pairsFor(theme: ColorTheme, contrast: ContrastMode): ContrastPair[] {
  return [
    { theme, contrast, fg: 'text', bg: 'bg', label: 'text/bg' },
    { theme, contrast, fg: 'text', bg: 'surface', label: 'text/surface' },
    { theme, contrast, fg: 'text', bg: 'surfaceAlt', label: 'text/surfaceAlt' },
    { theme, contrast, fg: 'textMuted', bg: 'bg', label: 'textMuted/bg' },
    { theme, contrast, fg: 'textMuted', bg: 'surface', label: 'textMuted/surface' },
    { theme, contrast, fg: 'onPrimary', bg: 'primary', label: 'onPrimary/primary' },
    { theme, contrast, fg: 'onAccent', bg: 'accent', label: 'onAccent/accent' },
    { theme, contrast, fg: 'onDanger', bg: 'danger', label: 'onDanger/danger' },
    { theme, contrast, fg: 'attention', bg: 'attentionBg', label: 'attention/attentionBg' },
    { theme, contrast, fg: 'text', bg: 'attentionBg', label: 'text/attentionBg' },
    { theme, contrast, fg: 'danger', bg: 'dangerBg', label: 'danger/dangerBg' },
    { theme, contrast, fg: 'primary', bg: 'surface', label: 'primary/surface (link/acao)' },
    { theme, contrast, fg: 'focus', bg: 'bg', label: 'focus/bg', nonText: true },
    { theme, contrast, fg: 'focus', bg: 'surface', label: 'focus/surface', nonText: true },
    { theme, contrast, fg: 'border', bg: 'surface', label: 'border/surface', nonText: true },
    { theme, contrast, fg: 'border', bg: 'bg', label: 'border/bg', nonText: true },
  ];
}

export const contrastPairs: ContrastPair[] = colorCombos.flatMap((c) => pairsFor(c.theme, c.contrast));

export function resolveColor(theme: ColorTheme, contrast: ContrastMode, key: ColorTokenKey): string {
  return colors[theme][contrast][key];
}

// compat legado (nomes do recorte 1 anterior)
export type ThemeName = ColorTheme;
