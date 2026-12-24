// Drop pictures and clips into the /photos folder and they appear on the site, in file-name order.
// The name becomes the caption: "hike-triund-at-dawn.jpg" reads "Hike triund at dawn".
// Names starting with football, hike or travel go on the matching album page and photo wall.
import { TRAIL } from './content.js'

const files = import.meta.glob('/photos/*.{jpg,jpeg,png,webp,avif,mp4,webm,JPG,JPEG,PNG,MP4}', { eager: true, query: '?url', import: 'default' })

export const media = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  .map(([path, url]) => {
    const name = path.split('/').pop().replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim()
    return { url, video: /\.(mp4|webm)$/i.test(path), caption: name.charAt(0).toUpperCase() + name.slice(1) }
  })

// 'HIKES' for "Hike triund at dawn", undefined when the name starts with something else
export const hobbyOf = (m) => TRAIL.signs.find((name) => m.caption.toLowerCase().startsWith(name.toLowerCase().replace(/s$/, '')))

// The first few photos of a hobby, loaded and ready to go up on the trail
export async function photosFor(label, most) {
  const list = media.filter((m) => hobbyOf(m) === label).slice(0, most)
  const ready = await Promise.all(list.map(async (m) => {
    try {
      if (m.video) {
        const v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src: m.url })
        await new Promise((yes, no) => { v.onloadeddata = yes; v.onerror = no; setTimeout(no, 6000) })
        return { el: v, video: true, ratio: v.videoWidth / v.videoHeight }
      }
      const img = new Image()
      img.src = m.url
      await img.decode()
      return { el: img, ratio: img.naturalWidth / img.naturalHeight }
    } catch { return null }
  }))
  return ready.filter(Boolean)
}
