#!/usr/bin/env node
/**
 * Verifica contraste WCAG AA/AAA dos pares de tokens (fonte: src/tokens.ts).
 * Sem dependencia externa. Falha (exit 1) se algum par ficar abaixo do minimo.
 *
 * Regras (decisao visual Etapa 5):
 * - texto normal >= 4.5:1 (>= 7:1 quando contrast=high)
 * - texto grande (large) >= 3:1 (>= 4.5:1 quando contrast=high)
 * - nao-texto (borda/foco) >= 3:1
 * Tambem valida completude: toda chave de cor existe nas 4 combinacoes.
 */
import { contrastPairs, colors, colorCombos, colorTokenKeys, density, categories, ramp } from '../src/tokens.ts';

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
  if (pair.contrast === 'high') return pair.large ? 4.5 : 7;
  return pair.large ? 3 : 4.5;
}

let failed = 0;

// completude: toda chave de cor existe nas 4 combinacoes
for (const combo of colorCombos) {
  for (const key of colorTokenKeys) {
    const val = colors[combo.theme][combo.contrast][key];
    if (typeof val !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(val)) {
      console.error(`[FAIL] token ausente/invalido: ${combo.theme}/${combo.contrast} ${key} = ${String(val)}`);
      failed++;
    }
  }
}
// densidade: campos obrigatorios
for (const [name, d] of Object.entries(density)) {
  for (const k of ['textBody', 'textLabel', 'targetMin', 'lineHeight']) {
    if (!d[k]) { console.error(`[FAIL] density ${name} sem ${k}`); failed++; }
  }
}
// categorias: texto da categoria sobre tint deve passar AA (>=4.5)
for (const [name, cat] of Object.entries(categories)) {
  for (const [field] of [['tint'], ['icon'], ['text']]) {
    if (!cat[field]) { console.error(`[FAIL] categoria ${name} sem ${field}`); failed++; }
  }
  const r = ratio(cat.text, cat.tint);
  const ok = r + 1e-9 >= 4.5;
  console.log(`[${ok ? 'OK' : 'FAIL'}] [category] ${name} text/tint  ${r.toFixed(2)}:1  (min 4.5:1)`);
  if (!ok) failed++;
}
// rampas existem
for (const [name, steps] of Object.entries(ramp)) {
  if (!steps || Object.keys(steps).length === 0) { console.error(`[FAIL] rampa vazia: ${name}`); failed++; }
}

for (const pair of contrastPairs) {
  const fg = colors[pair.theme][pair.contrast][pair.fg];
  const bg = colors[pair.theme][pair.contrast][pair.bg];
  const r = ratio(fg, bg);
  const min = minFor(pair);
  const ok = r + 1e-9 >= min;
  const status = ok ? 'OK' : 'FAIL';
  console.log(`[${status}] [${pair.theme}/${pair.contrast}] ${pair.label}  ${r.toFixed(2)}:1  (min ${min}:1)`);
  if (!ok) failed++;
}

if (failed > 0) {
  console.error(`\ncontraste: ${failed} falha(s) (AA; high=AAA/7:1 para texto).`);
  process.exit(1);
}
console.log(`\ncontraste: OK (${contrastPairs.length} pares, ${colorCombos.length} combinacoes, chaves completas).`);
