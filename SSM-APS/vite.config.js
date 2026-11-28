import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// CMMS-APS uses 5173 -> 3000 and SWS-APS 5174 -> 3001: SSM-APS takes 5175 and the future SSM-API 3002.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5175,
    proxy: {
      '/api': 'http://127.0.0.1:3002'
    }
  }
});
