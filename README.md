# Minghao Slides Template

Minghao's personal Slidev theme and layout reference. Reusable design lives in the theme; example content and its offline preview live in a separate project.

## Repository Structure

- [`theme-minghao/`](./theme-minghao/): Reusable layouts, styles, and bundled font imports.
- [`examples/minghao/example.md`](./examples/minghao/example.md): A layout showcase to consult when writing a presentation.
- [`examples/minghao/public/assets/`](./examples/minghao/public/assets/): Local example artwork, copied into the preview during a build.
- `examples/minghao/preview/`: Generated HTML, JavaScript, CSS, images, and fonts. Ignored by Git.

## Save a Standalone HTML File

Use Node.js 22.18+ (22.x) or 24.11+. From this checkout, run `npm ci` once, then pass the path to a trusted Slidev deck.

```sh
npm run html -- examples/minghao/example.md
npm run html -- "/path/to/my talk/slides.md" ~/Desktop/talk.html
```

The first command writes `examples/minghao/example.html`. Double-click the file in a modern browser or share it on its own. The second command sets a custom output path. Run these commands from the repository root so relative paths resolve there. The exporter creates missing output directories and replaces only files it generated.

For a separate Slidev project with the theme installed, use either command from that project.

```sh
npx minghao-html slides.md
pnpm exec minghao-html slides.md
```

The CLI defaults to `slides.md` and writes a sibling `.html` file. It uses the project's Slidev installation when available. A checkout can also export an external deck with `theme: minghao` using its own dependencies. Install any custom add-ons and project dependencies first. Like a regular Slidev build, exporting runs project code.

- Speaker notes are omitted by default. Add `--with-notes` to include them. Anyone with the file can read them.
- PT Mono is embedded. Chinese text uses system fonts by default. Add `--embed-fonts` only if you have permission to embed and share [STKaiti](./theme-minghao/fonts/stkaiti/README.md).
- Keep media local. Use Vite imports or literal paths such as `/assets/photo.png` for files under the deck's `public/` directory. Linked public files become downloads. Web links remain clickable. The exporter warns about detected remote media and leaves those URLs online. Dynamically constructed URLs and features that require a server may still need a connection.

Run `npm run html -- --help` for options. Run `npm run test:html` to test offline playback with Playwright Chromium or installed Google Chrome. Set `CHROMIUM_PATH` to use an existing Chromium executable.

## Serve the Example as a Static Website

Requires Node.js 22.18+ (22.x) or 24.11+ and npm. Run these commands from the repository root:

```sh
npm ci
npm run build
npm run preview
```

Open <http://127.0.0.1:4173>. Installation needs internet access the first time. After installation and building, the preview works without internet access. Keep the server running while browsing; stop it with Ctrl+C.

The preview is a complete static website directory, not a standalone HTML file. Serve it locally rather than double-clicking `index.html`. Generated files are never committed. After changing the example or theme, run `npm run build` again and refresh the browser.

For editing with live reload:

```sh
npm run dev
```

See the [example guide](./examples/minghao/README.md) for asset handling and reuse.

## Use the Theme in Another Presentation

In an existing Slidev project, install the theme from this checkout:

```sh
npm install /path/to/slides-template/theme-minghao
```

Set the presentation's frontmatter:

```yaml
---
theme: minghao
themeConfig:
  primary: '#4d7534'
---
```

The theme uses system Helvetica (Arial fallback) for Latin text and bundled STKaiti for Chinese. No Chinese system font installation is needed. PT Mono is bundled for code; remote font loading is disabled. Minghao’s Mac is the primary font reference. Other devices may use fallback fonts. See the [theme guide](./theme-minghao/README.md) for title bands, font requirements, and PDF export. Keep runtime assets local for offline use.

Use the example as a design reference. Keep presentation-specific content in each deck and reusable design changes in the theme.

## Attribution and License

Derived from the Seriph theme by Anthony Fu and the Slidev.js Team. Upstream history remains in [CHANGELOG.md](./theme-minghao/CHANGELOG.md). See [LICENSE](./LICENSE) for the MIT license. Fontsource packages include their own font licenses.
