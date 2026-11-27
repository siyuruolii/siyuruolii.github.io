import type { AstroExpressiveCodeOptions } from 'astro-expressive-code';

export const expressiveCodeConfig: AstroExpressiveCodeOptions = {
  themes: ['github-light', 'github-dark-dimmed'],
  themeCssSelector: (theme) => (theme.type === 'dark' ? '.dark' : ':root:not(.dark)'),
};
