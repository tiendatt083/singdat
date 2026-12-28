import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import legacy from '@vitejs/plugin-legacy';

export default defineConfig({
  // Đường dẫn tương đối để gói Tizen .wgt chạy trực tiếp từ file:// bên trong Smart TV Samsung
  base: './',
  plugins: [
    react(),
    legacy({
      targets: ['chrome >= 56', 'samsung >= 4'],
      additionalLegacyPolyfills: ['regenerator-runtime/runtime'],
    }),
  ],
  build: {
    cssTarget: 'chrome56',
  },
  server: {
    port: 5173,
    host: true,
  },
});
