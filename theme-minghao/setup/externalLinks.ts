import { slides } from '#slidev/slides'

const RE_DIGITS_ONLY = /^\d+$/
const MANAGED_LINK_ATTR = 'data-minghao-external-link'
const SLIDE_CONTENT_SELECTOR = '.slidev-page, .slidev-note'

export interface LinkClassificationOptions {
  currentHref: string
  baseUrl: string
  isHashRoute: boolean
  slideTargets: ReadonlySet<string>
}

function isSlidePath(pathname: string, slideTargets: ReadonlySet<string>): boolean {
  const clean = pathname.replace(/^\/+|\/+$/g, '')
  return clean === '' || RE_DIGITS_ONLY.test(clean) || slideTargets.has(clean)
}

/**
 * Determine whether a link href inside slide content or speaker notes should open in a new tab.
 * External URLs and non-slide same-origin asset paths open in a new tab; in-deck navigation,
 * fragment anchors, and non-web protocols stay in place.
 */
export function shouldOpenInNewTab(
  rawHref: string,
  options: LinkClassificationOptions,
): boolean {
  const trimmed = rawHref.trim()
  if (!trimmed)
    return false

  if (trimmed.startsWith('#')) {
    if (options.isHashRoute && trimmed.startsWith('#/')) {
      const spaPath = trimmed.slice(1).split(/[?#]/)[0] ?? ''
      return !isSlidePath(spaPath, options.slideTargets)
    }
    return false
  }

  let url: URL
  let currentUrl: URL
  try {
    currentUrl = new URL(options.currentHref)
    url = new URL(trimmed, currentUrl)
  }
  catch {
    return false
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    return false

  if (url.origin !== currentUrl.origin)
    return true

  const base = (options.baseUrl || '/').replace(/\/+$/, '')
  if (base && url.pathname !== base && !url.pathname.startsWith(`${base}/`))
    return true

  const relPath = base ? url.pathname.slice(base.length) || '/' : url.pathname
  return !isSlidePath(relPath, options.slideTargets)
}

function ensureRelTokens(anchor: HTMLAnchorElement): void {
  const existing = (anchor.getAttribute('rel') ?? '')
    .split(/\s+/)
    .filter(Boolean)
  const lower = new Set(existing.map(token => token.toLowerCase()))
  let changed = false

  for (const required of ['noopener', 'noreferrer']) {
    if (!lower.has(required)) {
      existing.push(required)
      lower.add(required)
      changed = true
    }
  }

  if (changed)
    anchor.setAttribute('rel', existing.join(' '))
}

function getSlideTargets(): Set<string> {
  const targets = new Set<string>()
  for (const route of slides.value) {
    targets.add(String(route.no))
    const alias = route.meta?.slide?.frontmatter?.routeAlias
    if (typeof alias === 'string' && alias.trim())
      targets.add(alias.trim().replace(/^\/+|\/+$/g, ''))
  }
  return targets
}

function processAnchor(anchor: HTMLAnchorElement, slideTargets: ReadonlySet<string>): void {
  if (!anchor.closest(SLIDE_CONTENT_SELECTOR))
    return
  if (anchor.hasAttribute('download'))
    return

  const rawHref = anchor.getAttribute('href')
  if (rawHref == null)
    return

  const openInNewTab = shouldOpenInNewTab(rawHref, {
    currentHref: window.location.href,
    baseUrl: import.meta.env.BASE_URL || '/',
    isHashRoute: typeof __SLIDEV_HASH_ROUTE__ !== 'undefined' && Boolean(__SLIDEV_HASH_ROUTE__),
    slideTargets,
  })

  const existingTarget = anchor.getAttribute('target')
  const managed = anchor.hasAttribute(MANAGED_LINK_ATTR)

  if (existingTarget != null && !managed) {
    if (openInNewTab && existingTarget.trim().toLowerCase() === '_blank')
      ensureRelTokens(anchor)
    return
  }

  if (openInNewTab) {
    if (existingTarget !== '_blank')
      anchor.setAttribute('target', '_blank')
    if (!managed)
      anchor.setAttribute(MANAGED_LINK_ATTR, 'true')
    ensureRelTokens(anchor)
  }
  else if (managed) {
    anchor.removeAttribute('target')
    anchor.removeAttribute(MANAGED_LINK_ATTR)
  }
}

function scanAnchors(root: ParentNode, slideTargets: ReadonlySet<string>): void {
  if (root instanceof HTMLAnchorElement && root.hasAttribute('href'))
    processAnchor(root, slideTargets)
  for (const anchor of root.querySelectorAll<HTMLAnchorElement>('a[href]'))
    processAnchor(anchor, slideTargets)
}

let initialized = false

/**
 * Observe slide content and speaker notes to open external and static-asset links
 * in a new browser tab without navigating away from the active presentation.
 */
export function setupExternalLinks(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || initialized)
    return
  initialized = true

  const syncAll = () => {
    scanAnchors(document, getSlideTargets())
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', syncAll, { once: true })
  else
    syncAll()

  const observer = new MutationObserver((mutations) => {
    const slideTargets = getSlideTargets()
    for (const mutation of mutations) {
      if (mutation.type === 'attributes') {
        if (mutation.target instanceof HTMLAnchorElement)
          processAnchor(mutation.target, slideTargets)
        continue
      }
      for (const node of mutation.addedNodes) {
        if (node instanceof Element)
          scanAnchors(node, slideTargets)
      }
    }
  })

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['href', 'target', 'download'],
  })

  // Refresh the target just before Vue Router's bubble-phase click handler runs.
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element))
      return
    const anchor = event.target.closest<HTMLAnchorElement>('a[href]')
    if (anchor)
      processAnchor(anchor, getSlideTargets())
  }, true)
}
