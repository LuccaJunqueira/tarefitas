import { describe, expect, it } from '@jest/globals';
import {
  colorCombos,
  colorTokenKeys,
  colors,
  contrastPairs,
  density,
  categories,
  ramp,
  resolveColor,
  scales,
  typography,
  motion,
} from '@tarefitas/ui';

describe('tokens (Etapa 5 - completude)', () => {
  it('tem 4 combinacoes de cor (light/dark x default/high)', () => {
    expect(colorCombos).toEqual([
      { theme: 'light', contrast: 'default' },
      { theme: 'light', contrast: 'high' },
      { theme: 'dark', contrast: 'default' },
      { theme: 'dark', contrast: 'high' },
    ]);
  });

  it('todo token de cor existe e e hex valido nas 4 combinacoes', () => {
    for (const combo of colorCombos) {
      for (const key of colorTokenKeys) {
        const value = resolveColor(combo.theme, combo.contrast, key);
        expect(value).toMatch(/^#[0-9A-Fa-f]{6}$/);
        expect(colors[combo.theme][combo.contrast][key]).toBe(value);
      }
    }
  });

  it('gera pares de contraste para as 4 combinacoes', () => {
    expect(contrastPairs.length).toBe(colorCombos.length * 16);
    for (const combo of colorCombos) {
      expect(contrastPairs.some((p) => p.theme === combo.theme && p.contrast === combo.contrast)).toBe(true);
    }
  });

  it('densidade parent/child tem corpo >=16px e rotulo >=14px e alvos minimos', () => {
    expect(density.parent.textBody).toBe('1rem');
    expect(density.parent.textLabel).toBe('0.875rem');
    expect(density.parent.targetMin).toBe('2.75rem');
    expect(density.child.textBody).toBe('1.125rem');
    expect(density.child.textLabel).toBe('1rem');
    expect(density.child.targetMin).toBe('3.5rem');
  });

  it('escala em 4 degraus (100-150%)', () => {
    expect(scales).toEqual([100, 115, 130, 150]);
  });

  it('rampas e categorias existem (acolhedor: teal primary, rosa accent)', () => {
    expect(ramp.primary[60]).toBe('#0A7168');
    expect(ramp.accent[50]).toBe('#D81B7E');
    expect(Object.keys(categories).sort()).toEqual(['blue', 'green', 'orange', 'purple', 'teal', 'yellow']);
    for (const cat of Object.values(categories)) {
      expect(cat.tint).toMatch(/^#/);
      expect(cat.icon).toMatch(/^#/);
      expect(cat.text).toMatch(/^#/);
    }
  });

  it('tipografia expoe Lexend e ajuste de dislexia', () => {
    expect(typography.fontBody).toContain('Lexend');
    expect(typography.letterSpacingDyslexia).toBe('0.04em');
    expect(typography.lineDyslexia).toBe('1.7');
  });

  it('motion tem tokens nomeados', () => {
    expect(motion.fast).toBe('120ms');
    expect(motion.base).toBe('200ms');
  });
});
