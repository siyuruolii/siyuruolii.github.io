// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import expressiveCode from 'astro-expressive-code';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import { siteConfig } from './src/site.config';
import { expressiveCodeConfig } from './src/lib/markdown/ec';
import { remarkPlugins, rehypePlugins } from './src/lib/markdown/index';

export default defineConfig({
  site: siteConfig.siteUrl,
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [expressiveCode(expressiveCodeConfig), mdx(), sitemap()],
  markdown: {
    processor: unified({ remarkPlugins, rehypePlugins }),
  },
});
