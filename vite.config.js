import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'

// Local-only theme dashboard (git-ignored dev/ folder): saves src/theme/peach.json
// from /dev/theme. Only loaded for the dev server, and only if the file exists.
const localDevPlugins = async (command) => {
  const file = path.resolve(__dirname, 'dev/theme-dev-plugin.mjs')
  if (command !== 'serve' || process.env.VITEST || !fs.existsSync(file)) return []
  const mod = await import(pathToFileURL(file).href)
  return [mod.default()]
}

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

// SEO: absolute URLs for link previews + canonical, sitemap.xml and robots.txt.
// The site URL comes from VITE_SITE_URL, else Netlify's URL (the primary domain,
// set automatically on Netlify builds). Locally it falls back to relative paths.
const PUBLIC_ROUTES = ['/', '/demo', '/exercises', '/privacy', '/terms']
const seo = (mode) => {
  const env = loadEnv(mode, process.cwd(), '')
  const site = String(env.VITE_SITE_URL || process.env.URL || '').replace(/\/+$/, '')
  const price = (String(env.VITE_PRICE_LABEL || '$2.99/month').match(/[\d.]+/) || ['2.99'])[0]
  const trial = String(env.VITE_TRIAL_DAYS || 7)
  return {
    name: 'p1k-seo',
    // 'pre' so the placeholders are gone before Vite parses the HTML
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replaceAll('%SITE_URL%', site).replaceAll('%PRICE%', price).replaceAll('%TRIAL_DAYS%', trial),
    },
    generateBundle() {
      const robots = ['User-agent: *', 'Allow: /', 'Disallow: /reset-password', ...(site ? ['', `Sitemap: ${site}/sitemap.xml`] : []), ''].join('\n')
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots })
      if (!site) return
      const today = new Date().toISOString().slice(0, 10)
      const urls = PUBLIC_ROUTES.map((p) => `  <url><loc>${site}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` })
    },
  }
}

// The iOS app build (npm run build:app) must know the website address
const appBuildCheck = (mode) => ({
  name: 'p1k-app-check',
  buildStart() {
    if (mode !== 'app') return
    const env = loadEnv(mode, process.cwd(), '')
    if (!env.VITE_SITE_URL) this.error('VITE_SITE_URL is not set. Copy .env.app.example to .env.app.local and fill it in.')
    if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) this.error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set.')
  },
})

export default defineConfig(async ({ mode, command }) => ({
  plugins: [react(), seo(mode), appBuildCheck(mode), ...(await localDevPlugins(command))],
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
    testTimeout: 15000, // some run a whole workout
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
  },
}))
