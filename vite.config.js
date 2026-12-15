import { defineConfig } from 'vite';

// Relative base so the build works from the GitHub Pages sub-path (vonrotter.github.io/soulspire/).
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1200 },
});
