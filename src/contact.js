import { WHATSAPP, INSTAGRAM, EMAIL } from './content.js'

// Three pitch-side boards. One without details yet shows as a placeholder and doesn't link anywhere.
const ways = [
  { name: 'WhatsApp', shows: WHATSAPP, href: `https://wa.me/${WHATSAPP.replace(/\D/g, '')}`, empty: 'Placeholder number' },
  { name: 'Instagram', shows: INSTAGRAM && `@${INSTAGRAM.replace(/^@/, '')}`, href: `https://www.instagram.com/${INSTAGRAM.replace(/^@/, '')}/`, empty: 'Placeholder handle' },
  { name: 'Email', shows: EMAIL, href: `mailto:${EMAIL}`, empty: 'Placeholder address' },
]

export function buildContact(list) {
  for (const w of ways) {
    const li = document.createElement('li'), a = document.createElement(w.shows ? 'a' : 'div')
    const name = document.createElement('strong'), detail = document.createElement('span')
    name.textContent = w.name
    detail.textContent = w.shows || w.empty
    if (w.shows) {
      a.href = w.href
      if (!w.href.startsWith('mailto')) { a.target = '_blank'; a.rel = 'noopener' }
    }
    a.dataset.part = 'Say hi'
    a.append(name, detail)
    li.append(a)
    list.append(li)
  }
}
