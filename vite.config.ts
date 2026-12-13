import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev/preview server must bind 0.0.0.0 and accept the Arena preview host.
export default defineConfig({
  plugins: [react()],
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 5173, allowedHosts: true },
});
