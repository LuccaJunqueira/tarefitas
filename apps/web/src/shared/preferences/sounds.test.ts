import { playFeedbackSound, soundsAllowedInDocument, toneFrequencies } from './sounds';

describe('sons suaves', () => {
  it('nao toca quando o servidor nao marcou data-sounds=true', () => {
    const doc = { documentElement: { dataset: {} } } as unknown as Document;
    expect(soundsAllowedInDocument(doc)).toBe(false);
    expect(playFeedbackSound('done', doc)).toBe(false);
  });

  it('toca somente depois de gesto com permissao explicita', () => {
    const doc = { documentElement: { dataset: { sounds: 'true' } } } as unknown as Document;
    expect(soundsAllowedInDocument(doc)).toBe(true);
    expect(toneFrequencies('success').length).toBe(2);
    expect(toneFrequencies('gentle').length).toBe(1);
    // Sem AudioContext no jsdom, falha de forma segura sem lancar.
    expect(playFeedbackSound('gentle', doc)).toBe(false);
  });
});
