import { onMounted, onUnmounted, watch } from 'vue'
import { useNav } from '@slidev/client'

export function useFullscreenZoom() {
  const { currentPage } = useNav()
  let zoom = 1
  let offsetX = 0
  let offsetY = 0
  let content: HTMLElement | null = null
  let gestureStartZoom = 1

  let dragging = false

  function reset() {
    dragging = false
    content?.style.removeProperty('transform')
    content = null
    zoom = 1
    offsetX = offsetY = 0
  }

  function slideAt(event: Event) {
    if (!document.fullscreenElement || !(event.target instanceof Element))
      return null
    const container = event.target.closest('#page-root > #slide-container')
    const slide = container?.querySelector<HTMLElement>(':scope > #slide-content')
    return slide && (event.target === container || slide.contains(event.target)) ? slide : null
  }

  function applyView(slide: HTMLElement, width: number, height: number) {
    const container = slide.parentElement!
    const limitX = Math.max(0, (width - container.clientWidth) / 2)
    const limitY = Math.max(0, (height - container.clientHeight) / 2)
    offsetX = Math.max(-limitX, Math.min(limitX, offsetX))
    offsetY = Math.max(-limitY, Math.min(limitY, offsetY))
    slide.style.transform = `translate(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px)) scale(calc(var(--slidev-slide-scale) * ${zoom}))`
  }

  function magnify(slide: HTMLElement, requested: number, x: number, y: number) {
    const next = Math.min(5, Math.max(1, requested))
    if (next === 1) {
      reset()
      return
    }
    const rect = slide.getBoundingClientRect()
    const ratio = next / zoom
    offsetX += (1 - ratio) * (x - rect.left - rect.width / 2)
    offsetY += (1 - ratio) * (y - rect.top - rect.height / 2)
    zoom = next
    content = slide
    applyView(slide, rect.width * ratio, rect.height * ratio)
  }

  function wheel(event: WheelEvent) {
    if (!event.ctrlKey) return
    const slide = slideAt(event)
    if (!slide) return
    event.preventDefault()
    magnify(slide, zoom * Math.exp(-event.deltaY / 100), event.clientX, event.clientY)
  }

  // macOS exposes three-finger drag as a primary-button drag.
  function startDrag(event: MouseEvent) {
    if (zoom === 1 || event.button !== 0 || !slideAt(event)) return
    if ((event.target as Element).closest('a, button, input, textarea, select, [contenteditable="true"], canvas, .drauu-container')) return
    dragging = true
    event.preventDefault()
  }

  function moveDrag(event: MouseEvent) {
    if (!(event.buttons & 1)) dragging = false
    if (!dragging || !content) return
    const slide = content
    const rect = slide.getBoundingClientRect()
    offsetX += event.movementX
    offsetY += event.movementY
    applyView(slide, rect.width, rect.height)
  }

  // Safari reports trackpad pinches as gesture events with cumulative scale.
  function gesture(event: Event) {
    const slide = slideAt(event)
    if (!slide) return
    event.preventDefault()
    if (event.type === 'gesturestart') gestureStartZoom = zoom
    else {
      const { scale, clientX, clientY } = event as MouseEvent & { scale: number }
      magnify(slide, gestureStartZoom * scale, clientX, clientY)
    }
  }

  const listeners = new AbortController()
  onMounted(() => {
    const options = { passive: false, capture: true, signal: listeners.signal }
    document.addEventListener('mousedown', startDrag, options)
    window.addEventListener('mousemove', moveDrag, options)
    window.addEventListener('mouseup', () => { dragging = false }, options)
    window.addEventListener('blur', () => { dragging = false }, options)
    document.addEventListener('wheel', wheel, options)
    document.addEventListener('gesturestart', gesture, options)
    document.addEventListener('gesturechange', gesture, options)
    document.addEventListener('fullscreenchange', reset, options)
  })
  watch(currentPage, reset)
  onUnmounted(() => {
    listeners.abort()
    reset()
  })
}
