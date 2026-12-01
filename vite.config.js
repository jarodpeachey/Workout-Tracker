import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'

// The sandbox seed is a real account snapshot. It must only ever be bundled in
// sandbox/test builds; every other build resolves "@sandbox-seed" to an empty stub.
// "demo" mode uses a fictional account (scripts/make-demo-seed.mjs) for marketing screenshots.
const seedFor = (mode) => {
  const real = path.resolve(__dirname, 'src/sandbox/seed.local.json')
  const empty = path.resolve(__dirname, 'src/sandbox/emptySeed.json')
  const demo = path.resolve(__dirname, 'src/sandbox/demoSeed.json')
  if (mode === 'demo') return fs.existsSync(demo) ? demo : empty
  return (mode === 'sandbox' || mode === 'test') && fs.existsSync(real) ? real : empty
}

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  publicDir: 'public',
  resolve: {
    alias: { '@sandbox-seed': seedFor(mode) },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          supabase: ["@supabase/supabase-js"],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
  },
}))
