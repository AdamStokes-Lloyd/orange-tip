import { defineConfig } from 'vite';

// Relative asset paths, so the built site works in a subfolder
// (example.com/games/orange-tip/) and as plain static files.
export default defineConfig({
  base: './',
  // three.js is one library, so the warning about a large file is not useful here.
  build: {
    chunkSizeWarningLimit: 800,
  },
});
