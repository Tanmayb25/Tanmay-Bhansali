import { media, hobbyOf } from './photos.js'
import { TRAIL, GALLERY } from './content.js'

// The camera roll is a football sticker album. Scrolling sticks photos in, then turns the page.
// Two stickers are special: the first is the summit view, the last is the way into the cinema.
const LOOK = { FOOTBALL: 'green', HIKES: 'yellow', TRAVEL: 'blue' }
const clamp = (x) => Math.min(1, Math.max(0, x))

// Sticker places on a page as [left, top, width, height] in %, by how many there are
const WIDE = {
  1: [[8, 23, 84, 69]],
  2: [[6, 21, 88, 36], [6, 60, 88, 36]],
  3: [[6, 21, 88, 39], [6, 63, 42, 32], [52, 63, 42, 32]],
  4: [[6, 21, 51, 35], [61, 20, 33, 41], [6, 60, 33, 35], [43, 65, 51, 30]],
}
const TALL = { ...WIDE, 1: [[6, 16, 88, 78]], 2: [[6, 16, 88, 38], [6, 57, 88, 38]], 3: [[6, 15, 88, 40], [6, 58, 42, 36], [52, 58, 42, 36]], 4: [[6, 15, 88, 29], [6, 47, 42, 25], [52, 47, 42, 25], [6, 75, 88, 21]] }
const TILT = [-2, 1.8, 1.2, -1.3]

const make = (tag, cls, text) => {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text) el.textContent = text
  return el
}

export function buildAlbum(root) {
  const book = root.querySelector('.book')
  const groups = TRAIL.signs.map((name) => ({ name, look: LOOK[name] ?? 'pink', items: media.filter((m) => hobbyOf(m) === name) }))
  if (!media.length) for (const g of groups) g.items = [null, null, null, null]
  const rest = media.filter((m) => !hobbyOf(m))
  if (rest.length) groups.push({ name: 'Extra time', look: 'pink', items: rest })

  const order = [] // every photo, in album order, for the full-screen viewer
  let number = 0
  const page = (look, title) => {
    const el = make('div', `page ${look}`)
    el.append(make('h4', '', title))
    return { el, stickers: [] }
  }

  const first = page('orange', 'Camera roll')
  first.el.append(make('p', '', GALLERY))
  const summit = make('canvas', 'snap')
  summit.setAttribute('aria-hidden', 'true')
  first.el.append(summit)

  const middle = groups.filter((g) => g.items.length).flatMap((g) => {
    const out = []
    for (let i = 0; i < g.items.length; i += 4) {
      const p = page(g.look, g.name), some = g.items.slice(i, i + 4)
      some.forEach((m, j) => {
        const slot = make('div', 'slot')
        slot.append(make('span', '', String(++number)))
        const s = make(m ? 'button' : 'div', m ? 'photo' : 'photo empty', m ? '' : 'Placeholder photo')
        s.style.setProperty('--tilt', `${TILT[(j + i) % 4]}deg`)
        if (m) {
          s.type = 'button'
          s.setAttribute('aria-label', `Open full screen: ${m.caption}`)
          const pic = make(m.video ? 'video' : 'img')
          pic.src = m.url
          if (m.video) Object.assign(pic, { muted: true, loop: true, playsInline: true, preload: 'metadata' })
          else Object.assign(pic, { alt: '', decoding: 'async' })
          s.append(pic)
          const at = order.push(m) - 1
          s.addEventListener('click', () => view(at))
        }
        slot.append(s)
        p.el.append(slot)
        p.stickers.push({ slot, s, video: m?.video ? s.firstChild : null })
      })
      out.push(p)
    }
    return out
  })

  const spare = page('chalk', 'Got, got, need')
  spare.el.append(make('p', '', 'Next up, the cinema.'))
  const last = page('night', 'Movie night')
  const door = make('canvas', 'snap')
  door.setAttribute('aria-hidden', 'true')
  last.el.append(door)
  book.append(first.el, ...middle.map((p) => p.el), spare.el, last.el)

  const view = viewer(order)

  /* ---------- pages ---------- */
  let pages = [], wide = true, dwell = 0, turn = 0
  const spreadOf = (p) => (wide ? Math.floor(p / 2) : p)

  // Sizes everything for the window; returns where the two special stickers sit and how far the album scrolls
  function layout(w, h, narrow) {
    wide = w / h > 1.05
    const pad = wide ? !(middle.length % 2 === 0) : false
    spare.el.hidden = !pad
    pages = [first, ...middle, ...(pad ? [spare] : []), last]
    const top = narrow || w <= 760 ? 88 : 80
    const ph = Math.min(h - top - (wide ? 36 : 28), wide ? w * 0.52 : w * 1.9)
    const pw = Math.min(wide ? w * 0.445 : w * 0.92, ph * (wide ? 0.98 : 0.86))
    const x = (w - pw * (wide ? 2 : 1)) / 2, y = top + (h - top - (wide ? 36 : 28) - ph) / 2
    Object.assign(book.style, { left: `${x}px`, top: `${y}px`, width: `${pw * (wide ? 2 : 1)}px`, height: `${ph}px` })
    book.style.setProperty('--pw', `${pw}px`)
    root.style.setProperty('--page', `${pw}px`)
    pages.forEach((p, i) => {
      p.right = !wide || i % 2 === 1
      p.el.style.left = wide && p.right ? `${pw}px` : '0px'
      p.el.style.transformOrigin = p.right ? '0 50%' : '100% 50%'
      p.el.classList.toggle('verso', !p.right)
      const plan = (wide ? WIDE : TALL)[p.stickers.length]
      p.stickers.forEach(({ slot }, j) => {
        const mirror = wide && p.right && p.stickers.length === 4
        const [l, t, sw, sh] = plan[j]
        Object.assign(slot.style, { left: `${mirror ? 100 - l - sw : l}%`, top: `${t}%`, width: `${sw}%`, height: `${sh}%` })
      })
    })
    dwell = h * (wide ? 0.8 : 0.5)
    turn = h * (wide ? 0.55 : 0.34)
    const spreads = spreadOf(pages.length - 1)
    const place = (canvas, p) => {
      const k = Math.min((pw * 0.84) / w, (ph * 0.66) / h)
      const left = (pw - w * k) / 2, down = ph * 0.24 + (ph * 0.7 - h * k) / 2
      Object.assign(canvas.style, { left: `${left}px`, top: `${down}px`, width: `${w * k}px`, height: `${h * k}px` })
      canvas.width = Math.round(w * k * Math.min(2, devicePixelRatio))
      canvas.height = Math.round(h * k * Math.min(2, devicePixelRatio))
      return { k, x: x + (wide && p.right ? pw : 0) + left, y: y + down }
    }
    return { summit: place(summit, first), door: place(door, last), length: spreads * (dwell + turn) + dwell * 0.4 }
  }

  function update(px, still) {
    const step = dwell + turn
    const t = (j) => {
      if (j < 0) return 1
      const k = clamp((px - j * step - dwell) / turn)
      return still ? Math.round(k) : k * k * (3 - 2 * k)
    }
    const end = spreadOf(pages.length - 1)
    pages.forEach((p, i) => {
      const sp = spreadOf(i), out = sp < end ? t(sp) : 0, into = t(sp - 1)
      let angle = 0, on
      if (!wide) { angle = -90 * out; on = into > 0 && out < 1 }
      else if (p.right) { angle = -180 * out; on = into > 0 && out < 0.5 }
      else { angle = 180 - 180 * into; on = into >= 0.5 && out < 1 }
      p.el.classList.toggle('open', on)
      if (!on && !p.on) return
      p.on = on
      const moving = Math.abs(angle) > 0.01
      p.el.style.zIndex = moving ? 10 : wide ? 1 : 5 - Math.min(4, Math.max(0, sp - Math.floor(px / step)))
      p.el.style.transform = moving ? `perspective(2400px) rotateY(${angle.toFixed(2)}deg)` : 'none'
      p.el.style.setProperty('--shade', (0.5 * Math.sin((Math.min(90, Math.abs(angle)) * Math.PI) / 180)).toFixed(3))
      // stickers go on one after another once the page is down
      const q = (px - sp * step + (sp ? turn * 0.25 : 0)) / (dwell * 0.6)
      const lead = wide && p.right ? 0.36 : 0.02
      p.stickers.forEach(({ s, video }, j) => {
        const k = still || on === false ? 1 : clamp((q - lead - j * 0.1) / 0.24)
        const e = 1 - (1 - k) ** 3
        s.style.opacity = clamp(k * 3).toFixed(2)
        s.style.setProperty('--lift', (1.45 - 0.45 * e).toFixed(3))
        if (video) { if (on && k > 0.5 && !still) { if (video.paused) video.play().catch(() => {}) } else if (!video.paused) video.pause() }
      })
    })
  }
  const rest0 = () => pages.forEach((p) => p.stickers.forEach(({ video }) => video?.pause()))
  // how far to scroll into the album to see a given sticker
  const find = (el) => {
    const i = pages.findIndex((p) => p.el.contains(el))
    return i < 0 ? null : spreadOf(i) * (dwell + turn) + dwell * 0.75
  }
  return { layout, update, find, pause: rest0, summit, door }
}

/* ---------- one photo, full screen ---------- */
function viewer(order) {
  const box = document.querySelector('#viewer')
  const stage = box.querySelector('.stage'), title = box.querySelector('h2'), thumbs = box.querySelector('.thumbs')
  let at = 0
  const show = (i) => {
    at = (i + order.length) % order.length
    const m = order[at]
    const el = document.createElement(m.video ? 'video' : 'img')
    el.src = m.url
    if (m.video) Object.assign(el, { controls: true, autoplay: true, playsInline: true, loop: true })
    else el.alt = m.caption
    // fill the screen when the shape is close to it, otherwise show the whole picture
    const shape = () => {
      const r = (el.videoWidth || el.naturalWidth) / (el.videoHeight || el.naturalHeight) / (innerWidth / innerHeight)
      el.classList.toggle('fill', !m.video && r > 0.72 && r < 1.4)
    }
    el.addEventListener(m.video ? 'loadedmetadata' : 'load', shape)
    stage.replaceChildren(el)
    title.textContent = m.caption
    ;[...thumbs.children].forEach((b, j) => {
      if (j === at) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest', inline: 'center' }) } else b.removeAttribute('aria-current')
    })
  }
  order.forEach((m, i) => {
    const b = make('button')
    b.type = 'button'
    b.setAttribute('aria-label', m.caption)
    const pic = make(m.video ? 'video' : 'img')
    pic.src = m.url
    if (m.video) Object.assign(pic, { muted: true, preload: 'metadata' })
    else Object.assign(pic, { alt: '', loading: 'lazy' })
    b.append(pic)
    b.addEventListener('click', () => show(i))
    thumbs.append(b)
  })
  box.querySelector('.prev').addEventListener('click', () => show(at - 1))
  box.querySelector('.next').addEventListener('click', () => show(at + 1))
  box.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'VIDEO') return
    if (e.key === 'ArrowLeft') show(at - 1)
    if (e.key === 'ArrowRight') show(at + 1)
  })
  box.addEventListener('close', () => stage.replaceChildren())
  box.classList.toggle('single', order.length < 2)
  return (i) => { box.showModal(); show(i) }
}
