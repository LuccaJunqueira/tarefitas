'use client';

/**
 * Sons curtos sintetizados (sem arquivos de terceiros nem licenca adicional).
 * So tocam depois de um gesto e se o servidor marcou data-sounds="true"
 * (responsavel permitiu + crianca ligou); sempre ha alternativa visual.
 */
export type FeedbackSound = 'success' | 'done' | 'gentle';

const TONES: Readonly<Record<FeedbackSound, readonly number[]>> = {
  success: [523.25, 659.25],
  done: [587.33, 783.99],
  gentle: [392.0],
};

export function toneFrequencies(kind: FeedbackSound): readonly number[] {
  return TONES[kind];
}

export function soundsAllowedInDocument(doc: Document | undefined): boolean {
  return doc?.documentElement?.dataset.sounds === 'true';
}

export function playFeedbackSound(kind: FeedbackSound, doc?: Document): boolean {
  const target = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!soundsAllowedInDocument(target)) return false;

  const AudioCtx =
    typeof window !== 'undefined'
      ? (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined;
  if (!AudioCtx) return false;

  try {
    // Criado somente dentro do gesto do usuario (nunca no carregamento).
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    toneFrequencies(kind).forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + index * 0.12;
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.06, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    });
    window.setTimeout(() => void ctx.close(), 600);
    return true;
  } catch {
    return false;
  }
}
