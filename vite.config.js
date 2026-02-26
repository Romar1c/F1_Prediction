import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration for the F1 predictor application.
// This config enables the React plugin and sets a default port
// for the development server. Feel free to adjust these values
// if you run into port conflicts.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173
  }
});