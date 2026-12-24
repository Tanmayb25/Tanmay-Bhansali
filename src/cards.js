// Pictures for the stickers, looked up by the file name given in content.js
const files = import.meta.glob('/work/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG}', { eager: true, query: '?url', import: 'default' })

// Anything with an `image` entry becomes a football sticker; the rest are match tickets.
export function buildCard({ title, text, image, link }, { part, painted }) {
  const el = document.createElement('article')
  const sticker = image !== undefined
  el.className = `board ${sticker ? 'sticker' : 'pass'}`
  if (!sticker) el.dataset.part = part

  if (sticker) {
    const art = document.createElement('div')
    art.className = 'art'
    const src = files[`/work/${image}`]
    if (src) {
      const img = document.createElement('img')
      img.src = src
      img.alt = ''
      art.append(img)
    } else art.textContent = 'Placeholder picture'
    el.append(art)
  }

  const words = document.createElement('div')
  const h = document.createElement('h3'), p = document.createElement('p')
  if (painted) h.className = 'painted' // the visible word is on the step itself
  h.textContent = title
  p.textContent = text
  words.append(h, p)
  if (link) {
    const a = document.createElement('a')
    a.href = link
    a.className = 'hint'
    a.textContent = 'See it live'
    words.append(a)
  }
  el.append(words)
  return el
}
