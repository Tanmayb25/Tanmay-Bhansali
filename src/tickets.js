import { genres } from './cinema.js'

// The screens are painted in 3D; these give each one a real heading, its favourites and a button.
export function buildTickets(root) {
  const box = document.querySelector('#films')
  const list = box.querySelector('ul')
  box.addEventListener('click', (e) => { if (e.target === box) box.close() })

  const open = (genre) => {
    box.style.setProperty('--screen', genre.colour)
    box.querySelector('h2').textContent = genre.name
    const films = [...genre.films].sort((a, b) => Boolean(b.favourite) - Boolean(a.favourite))
    list.replaceChildren(...films.map((f) => {
      const li = document.createElement('li'), t = document.createElement('b')
      t.textContent = f.year ? `${f.title} (${f.year})` : f.title
      li.append(t)
      if (f.favourite) { const s = document.createElement('span'); s.textContent = 'Favourite'; li.append(s) }
      if (f.note) { const p = document.createElement('p'); p.textContent = f.note; li.append(p) }
      return li
    }))
    box.showModal()
    box.scrollTop = 0
  }

  return genres.map((genre) => {
    const el = document.createElement('article')
    el.className = 'ticket'
    const h = document.createElement('h3'), p = document.createElement('p'), b = document.createElement('button')
    h.className = 'painted'
    h.textContent = genre.name
    p.className = 'painted'
    p.textContent = genre.favourites.length ? `Favourites: ${genre.favourites.map((f) => f.title).join(', ')}` : ''
    b.type = 'button'
    b.textContent = `See all ${genre.films.length}`
    b.setAttribute('aria-label', `See all ${genre.films.length} ${genre.name} films`)
    b.addEventListener('click', () => open(genre))
    el.append(h, p, b)
    root.append(el)
    return el
  })
}
