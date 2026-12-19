import type { Preview } from '@storybook/react';
import React from 'react';
import '../apps/web/src/app/globals.css';
import '../packages/ui/src/components/components.css';

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Tema',
      toolbar: { title: 'Tema', items: ['light', 'dark'], dynamicTitle: true },
    },
    contrast: {
      description: 'Contraste',
      toolbar: { title: 'Contraste', items: ['default', 'high'], dynamicTitle: true },
    },
    audience: {
      description: 'Audiencia',
      toolbar: { title: 'Audiencia', items: ['parent', 'child'], dynamicTitle: true },
    },
    scale: {
      description: 'Escala',
      toolbar: { title: 'Escala', items: ['100', '115', '130', '150'], dynamicTitle: true },
    },
    font: {
      description: 'Fonte',
      toolbar: { title: 'Fonte', items: ['default', 'dyslexia'], dynamicTitle: true },
    },
    motion: {
      description: 'Movimento',
      toolbar: { title: 'Movimento', items: ['system', 'reduced', 'full'], dynamicTitle: true },
    },
  },
  initialGlobals: {
    theme: 'light',
    contrast: 'default',
    audience: 'parent',
    scale: '100',
    font: 'default',
    motion: 'system',
  },
  decorators: [
    (Story, context) => {
      const root = document.documentElement;
      const g = context.globals as Record<string, string>;
      root.dataset.theme = g.theme ?? 'light';
      root.dataset.contrast = g.contrast ?? 'default';
      root.dataset.audience = g.audience ?? 'parent';
      root.dataset.scale = g.scale ?? '100';
      root.dataset.font = g.font ?? 'default';
      root.dataset.motion = g.motion ?? 'system';
      root.dataset.complexity = 'standard';
      document.body.style.margin = '0';
      document.body.style.padding = '16px';
      document.body.style.background = 'var(--color-bg)';
      document.body.style.color = 'var(--color-text)';
      return React.createElement(Story);
    },
  ],
};

export default preview;
