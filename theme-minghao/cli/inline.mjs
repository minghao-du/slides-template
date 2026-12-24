import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { DomUtils, parseDocument } from 'htmlparser2'
import { lookup } from 'mrmime'

// Vite inlines imported assets, but leaves references to public/ untouched.
// Index only regular public files. Never read paths supplied by slide content.
export function publicAssets(roots) {
  const files = new Map()
  const cache = new Map()
  for (const root of roots) {
    const dir = join(root, 'public')
    if (!existsSync(dir)) continue
    for (const file of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue
      const path = join(file.parentPath, file.name)
      const url = '/' + relative(dir, path).split(sep).join('/')
      files.set(url, path)
      files.set(encodeURI(url), path)
    }
  }

  function inline(url) {
    const [name, fragment] = url.split('#')
    const path = files.get(name.split('?')[0].replace(/^\.\//, '/'))
    if (!path) return url
    if (!cache.has(path)) {
      const mime = lookup(path) ?? 'application/octet-stream'
      cache.set(path, `data:${mime};base64,${readFileSync(path, 'base64')}`)
    }
    return cache.get(path) + (fragment ? '#' + fragment : '')
  }

  // Slidev turns root-relative Markdown links into router links. An embedded
  // document is a download, while links to slide numbers stay with the router.
  function markdownSetup(md) {
    const original = md.renderer.rules.link_open
    md.renderer.rules.link_open = (tokens, index, options, env, self) => {
      const token = tokens[index]
      const href = token.attrGet('href')
      if (!href || !files.has(href)) return original(tokens, index, options, env, self)
      token.attrSet('download', href.split('/').pop())
      return self.renderToken(tokens, index, options)
    }
  }

  return { inline, markdownSetup }
}

export function standalone(output, assets) {
  const files = new Map(output.map(file => ['/' + file.fileName, file]))
  const document = parseDocument(files.get('/index.html').source)
  const remote = new Set()
  const warn = url => remote.add(url.split(/[?#]/)[0])
  const online = /^(?:https?:)?\/\//i

  function embed(text) {
    // Match literal public URLs in compiled Vue props, static markup and CSS.
    return text.replace(/(["'`]|url\()(\.?\/(?!\/)[^"'`\n<>)]{1,1024})(?=["'`)])/g,
      (_, prefix, url) => prefix + assets.inline(url))
  }

  function inlineTag(tag, name, content) {
    const replacement = parseDocument(`<${name}>${content}</${name}>`).children[0]
    if (name === 'script') replacement.attribs.type = 'module'
    DomUtils.replaceElement(tag, replacement)
  }

  for (const tag of DomUtils.findAll(() => true, document.children)) {
    const { rel, href, src } = tag.attribs
    if (tag.name === 'link' && ['preload', 'modulepreload'].includes(rel)) {
      DomUtils.removeElement(tag)
      continue
    }
    const url = tag.name === 'link' ? href : src
    if (!url) continue
    if (online.test(url)) {
      if (url === 'https://cdn.jsdelivr.net/gh/slidevjs/slidev/assets/favicon.png')
        DomUtils.removeElement(tag)
      else warn(url)
      continue
    }
    const file = files.get(url)
    if (file?.type === 'chunk' && tag.name === 'script') {
      if (file.imports.length || file.dynamicImports.some(name => name !== file.fileName))
        throw new Error('The deck still imports external JavaScript modules.')
      const code = embed(file.code).replace(/<\/script/gi, '<\\/script')
      inlineTag(tag, 'script', code)
    }
    else if (file && rel === 'stylesheet') {
      inlineTag(tag, 'style', embed(file.source).replace(/<\/style/gi, '<\\/style'))
    }
    else {
      tag.attribs[tag.name === 'link' ? 'href' : 'src'] = assets.inline(url)
    }
  }
  const html = DomUtils.getOuterHTML(document, { encodeEntities: 'utf8' })
  for (const match of html.matchAll(/(?:\b(?:src|poster|image|background|backgroundImage)\s*[:=]\s*|url\(\s*|@import\s*)["'`]?((?:https?:)?\/\/[^\s"'`<>\\)]+)/gi))
    warn(match[1])
  for (const url of remote)
    console.warn(`Warning: remote resource needs internet access: ${url}`)
  return html
}
