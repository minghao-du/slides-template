import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { publicAssets, standalone } from './inline.mjs'

// Use the deck's own Slidev and its matching Vite, even with pnpm's isolated layout.
function resolveSlidev(entry) {
  for (const from of [entry, import.meta.url]) {
    try {
      return createRequire(from).resolve('@slidev/cli/package.json')
    }
    catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error
    }
  }
  throw new Error('Install @slidev/cli in the presentation project first.')
}

export async function buildDeck(entry, { embedFonts, withNotes }) {
  const cli = resolveSlidev(entry)
  const { main } = JSON.parse(readFileSync(cli, 'utf8'))
  const { resolveOptions, ViteSlidevPlugin, parser } = await import(pathToFileURL(join(dirname(cli), main)))
  const { build, normalizePath } = await import(pathToFileURL(createRequire(cli).resolve('vite')))
  // A deck outside this checkout may use the theme without installing it locally.
  let theme
  try {
    createRequire(entry).resolve('slidev-theme-minghao/package.json')
  }
  catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error
    const { slides } = await parser.parse(readFileSync(entry, 'utf8'), entry)
    if (['minghao', 'slidev-theme-minghao'].includes(slides[0]?.frontmatter.theme))
      theme = dirname(import.meta.dirname)
  }
  const options = await resolveOptions({
    theme,
    entry,
    base: '/',
    routerMode: 'hash',
    withoutNotes: !withNotes,
  }, 'build')
  // Everything is already in memory. Slidev's preloader treats data URLs as paths.
  Object.assign(options.data.config, { remoteAssets: false, preloadImages: false, pwa: false, download: false })
  // Slidev substitutes these flags in Vue files before Vite runs its own define pass.
  options.utils.define.__SLIDEV_FEATURE_WAKE_LOCK__ = 'false'
  options.utils.define.__SLIDEV_FEATURE_PWA__ = 'false'
  const index = normalizePath(join(options.userRoot, 'index.html'))
  const assets = publicAssets(options.roots)
  const result = await build({
    root: options.userRoot,
    base: '/',
    logLevel: 'warn',
    plugins: [
      {
        name: 'minghao:html',
        enforce: 'pre',
        resolveId(id) {
          if (id === index) return index
        },
        load(id) {
          if (id === index) return options.utils.indexHtml
        },
        transform(code, id) {
          if (!embedFonts && id.endsWith('/styles/fonts.css') && code.includes('Minghao STKaiti'))
            return ''
        },
        config: {
          order: 'post',
          handler(config) {
            // Slidev normally separates Vue, Shiki and each slide into chunks.
            delete config.build.rollupOptions.output.manualChunks
          },
        },
      },
      await ViteSlidevPlugin(options, { markdown: { markdownSetup: assets.markdownSetup } }),
    ],
    build: {
      write: false,
      cssCodeSplit: false,
      modulePreload: false,
      assetsInlineLimit: () => true,
      rollupOptions: { checks: { bundlerTimings: false }, input: index, output: { codeSplitting: false } },
    },
  })
  return standalone(result.output, assets)
}
