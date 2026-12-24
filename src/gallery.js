import { media } from './photos.js'

// [height in % of the screen, vertical offset in %, shape used by placeholders]
const RHYTHM = [[60, 2, 0.75], [40, -10, 1.5], [48, 8, 1], [64, -1, 0.8], [38, 11, 1.6], [52, -7, 0.75], [44, 6, 1.5], [58, 0, 0.8]]

export function buildGallery(strip) {
  const items = media.length ? media : RHYTHM.map(() => null)
  const box = document.querySelector('#viewer')
  items.forEach((m, i) => {
    const [h, y, ratio] = RHYTHM[i % RHYTHM.length]
    const fig = document.createElement('figure')
    fig.style.setProperty('--h', h)
    fig.style.setProperty('--y', y)
    if (!m) {
      fig.className = 'empty'
      fig.style.setProperty('--r', ratio)
      fig.innerHTML = '<div><span>Placeholder</span></div>'
    } else {
      const el = document.createElement(m.video ? 'video' : 'img')
      el.src = m.url
      if (m.video) Object.assign(el, { muted: true, loop: true, playsInline: true, preload: 'metadata' })
      else Object.assign(el, { alt: m.caption, decoding: 'async' })
      const b = document.createElement('button')
      b.type = 'button'
      b.setAttribute('aria-label', `Enlarge: ${m.caption}`)
      b.append(el)
      b.addEventListener('click', () => {
        const big = el.cloneNode()
        if (m.video) Object.assign(big, { controls: true, muted: false, autoplay: true })
        box.querySelector('div').replaceChildren(big)
        box.querySelector('p').textContent = m.caption
        box.showModal()
      })
      const cap = document.createElement('figcaption')
      cap.textContent = m.caption
      fig.append(b, cap)
    }
    strip.querySelector('.last').before(fig)
  })
  box.addEventListener('close', () => box.querySelector('div').replaceChildren())
  box.addEventListener('click', (e) => { if (e.target === box) box.close() })
  // clips play only while they are on screen
  const seen = new IntersectionObserver((list) => list.forEach((e) => (e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause())))
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) strip.querySelectorAll('video').forEach((v) => seen.observe(v))
}
