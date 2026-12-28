import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  css: {
    modules: {
      localsConvention: 'camelCase',
    }
  },
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    host: '0.0.0.0',
    port: 13001,
    strictPort: true,
    origin: 'https://main.cherryon.art',
    allowedHosts: ['main.cherryon.art'],
    // Сайт открыт по HTTPS, Vite слушает HTTP на 13001. Сокет идёт на 443,
    // иначе браузер поднимает wss://main.cherryon.art:13001 и соединение рвётся.
    hmr: {
      host: 'main.cherryon.art',
      protocol: 'wss',
      clientPort: 443,
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
