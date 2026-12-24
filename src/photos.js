// Drop pictures and clips into the /photos folder and they appear on the site, in file-name order.
// The name becomes the caption: "hike-triund-at-dawn.jpg" reads "Hike triund at dawn".
// Names starting with football, hike or travel also go up on the matching trail sign.
const files = import.meta.glob('/photos/*.{jpg,jpeg,png,webp,avif,mp4,webm,JPG,JPEG,PNG,MP4}', { eager: true, query: '?url', import: 'default' })

export const media = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  .map(([path, url]) => {
    const name = path.split('/').pop().replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim()
    return { url, video: /\.(mp4|webm)$/i.test(path), caption: name.charAt(0).toUpperCase() + name.slice(1) }
  })

export async function photoFor(label) {
  const key = label.toLowerCase().replace(/s$/, '')
  const hit = media.find((m) => !m.video && m.caption.toLowerCase().startsWith(key))
  if (!hit) return null
  const img = new Image()
  img.src = hit.url
  try { await img.decode(); return img } catch { return null }
}
