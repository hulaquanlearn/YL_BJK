// iOS can pan the visual viewport above the keyboard without resizing the layout.
const viewport = window.visualViewport
if (viewport) {
  const style = document.documentElement.style
  let frame = 0
  function measure() {
    frame = 0
    if (viewport.scale !== 1 || viewport.height <= 0) {
      style.removeProperty('--app-visible-height')
      style.removeProperty('--app-visible-top')
      return
    }
    style.setProperty('--app-visible-height', Math.floor(viewport.height) + 'px')
    style.setProperty('--app-visible-top', Math.max(0, Math.round(viewport.offsetTop)) + 'px')
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(measure)
  }
  measure()
  viewport.addEventListener('resize', schedule)
  viewport.addEventListener('scroll', schedule)
  window.addEventListener('pageshow', schedule)
}
