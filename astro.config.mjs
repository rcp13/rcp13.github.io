import { defineConfig } from 'astro/config';

// A user site on GitHub Pages: served from the root of https://rcp13.github.io
export default defineConfig({
  site: 'https://rcp13.github.io',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  // The sensor page moved when its spelling changed to the report's "fiber".
  redirects: {
    '/work/fibre-sensor/': '/work/fiber-sensor/',
    '/work/fibre-sensor/live/': '/work/fiber-sensor/live/',
  },
});
