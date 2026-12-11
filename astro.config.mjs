import { defineConfig } from 'astro/config';

// A user site on GitHub Pages: served from the root of https://rcp13.github.io
export default defineConfig({
  site: 'https://rcp13.github.io',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
});
