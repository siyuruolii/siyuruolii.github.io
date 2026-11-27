import type { AstroExpressiveCodeOptions } from 'astro-expressive-code';

export const expressiveCodeConfig: AstroExpressiveCodeOptions = {
  themes: ['github-light', 'github-dark-dimmed'],
  themeCssSelector: (theme) => (theme.type === 'dark' ? '.dark' : ':root:not(.dark)'),
  frames: {
    showCopyToClipboardButton: true,
    extractFileNameFromCode: true,
  },
  defaultProps: {
    wrap: false,
  },
  styleOverrides: {
    borderRadius: '0.5rem',
    borderWidth: '1px',
    codeFontFamily:
      '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    codeFontSize: '0.875rem',
    codeLineHeight: '1.65',
    frames: {
      frameBoxShadowCssValue: 'none',
    },
  },
};
