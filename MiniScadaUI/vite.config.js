import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
    plugins: [react()],
    server: {
        host: "127.0.0.1",
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://localhost:5001',
                changeOrigin: true,
            },
            '/grafana-api': {
                target: 'http://localhost:5005',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/grafana-api/, '/api'),
            },
        },
    },
});
