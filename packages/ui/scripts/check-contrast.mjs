#!/usr/bin/env node
/**
 * Verifica contraste WCAG AA dos pares de tokens (fonte: src/tokens.ts).
 * Sem dependencia externa. Falha (exit 1) se algum par ficar abaixo do minimo.
 *
 * Regras: texto normal >= 4.5:1; texto grande (large) >= 3:1; nao-texto (borda/foco) >= 3:1.
 */
import { contrastPairs } from '../src/tokens.ts';

function hexToRgb(hex) {
  const h = hex.replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) throw new Error('cor invalida: ' + hex);
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance({ r, g, b }) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function ratio(fg, bg) {
  const L1 = luminance(hexToRgb(fg));
  const L2 = luminance(hexToRgb(bg));
  const lighter = Math.max(L1, L2);
  const darker = Math.min(L1, L2);
  return (lighter + 0.05) / (darker + 0.05);
}

function minFor(pair) {
  if (pair.nonText) return 3;
  if (pair.large) return 3;
  return 4.5;
}

let failed = 0;
for (const pair of contrastPairs) {
  const r = ratio(pair.fg, pair.bg);
  const min = minFor(pair);
  const ok = r + 1e-9 >= min;
  const status = ok ? 'OK' : 'FAIL';
  const line = `[${status}] [${pair.theme}] ${pair.label}  ${r.toFixed(2)}:1  (min ${min}:1)  fg=${pair.fg} bg=${pair.bg}`;
  console.log(line);
  if (!ok) failed++;
}

if (failed > 0) {
  console.error(`\ncontraste: ${failed} par(es) abaixo do minimo WCAG AA.`);
  process.exit(1);
}
console.log(`\ncontraste: OK (${contrastPairs.length} pares verificados).`);
