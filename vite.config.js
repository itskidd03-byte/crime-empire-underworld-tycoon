import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const page = (name) => fileURLToPath(new URL(name, import.meta.url));

// The extra allowed hostname for the dev server comes from the environment
// (Vite adds one hostname from __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS).
export default defineConfig({
  // Relative asset paths so the build works from a GitHub Pages sub-folder and inside the Android app.
  base: './',
  server: {
    host: '0.0.0.0',
    port: 3000,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      input: {
        main: page('index.html'),
        models: page('models.html'),
      },
    },
  },
});
