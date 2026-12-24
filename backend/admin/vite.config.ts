import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served under /admin/ on the app domain (copied into the Flutter web
// output at deploy time) and by the backend on the api domain.
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
});
