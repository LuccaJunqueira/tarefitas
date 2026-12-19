import React from 'react';
import type { Decorator } from '@storybook/react';

export const matrixDecorator: Decorator = (Story) => (
  <div style={{ display: 'grid', gap: 16 }}>
    {(['light', 'dark'] as const).flatMap((theme) =>
      (['default', 'high'] as const).flatMap((contrast) =>
        (['parent', 'child'] as const).map((audience) => (
          <div
            key={theme + contrast + audience}
            data-theme={theme}
            data-contrast={contrast}
            data-audience={audience}
            data-scale="150"
            data-font="default"
            data-motion="reduced"
            style={{ padding: 16, background: 'var(--color-bg)', color: 'var(--color-text)', border: '1px solid var(--color-border)', borderRadius: 12 }}
          >
            <div style={{ fontSize: 12, marginBottom: 8, color: 'var(--color-text-muted)' }}>
              {theme}/{contrast} ? {audience} ? 150%
            </div>
            <Story />
          </div>
        )),
      ),
    )}
  </div>
);
