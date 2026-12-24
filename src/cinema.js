import * as THREE from 'three'
import { R } from './path.js'
import { FILMS, SCREEN_COLOURS, MOVIES_LINE } from './films.js'

const INK = '#17101c'
const TOP = 1.5 // height of the seat backs the ball lands on
const SEAT = 1.75, HOP = SEAT * 2 // screens are a whole number of hops apart, so the ball sits down in front of each
const ROW_Z = 0.6
export const WALL_Z = -5
export const SHOOT = 20 // scroll distance from the last seat to the back of the net

export const genres = Object.entries(FILMS).map(([name, films], i) => ({
  name, films, colour: SCREEN_COLOURS[i % SCREEN_COLOURS.length], favourites: films.filter((f) => f.favourite).slice(0, 3),
}))

// All measurements that differ between wide and tall windows
export function hall(narrow) {
  const gap = narrow ? HOP * 2 : HOP * 4
  return {
    gap,
    lead: narrow ? 0.9 : 3.2, // how far the camera looks ahead of the ball
    w: narrow ? 6.2 : 11.4, h: narrow ? 7.4 : 5.5, y: narrow ? 5.9 : 4.25,
    dist: narrow ? 14.5 : 12.6, look: narrow ? 4.1 : 3.25,
    exit: gap * (genres.length + 1), // the seat in front of the opening onto the pitch
    length: gap * (genres.length + 1) + SHOOT + 3,
    screenX(i) { return this.lead + i * gap },
  }
}

export function cinemaBall(c, out) {
  const k = (((c % HOP) + HOP) % HOP) / HOP
  return out.set(c, TOP + R + 5 * k * (1 - k), ROW_Z)
}

function card(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = 1400
  c.height = Math.round((1400 * h) / w)
  draw(c.getContext('2d'), c.width, c.height)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
// largest Bungee size that fits a box; returns the cap height
function big(g, text, x, y, maxW, maxH) {
  g.font = '200px Bungee'
  const size = Math.min((200 * maxW) / g.measureText(text).width, maxH / 0.72)
  g.font = `${size}px Bungee`
  g.fillText(text, x, y + size * 0.72)
  return size * 0.72
}
const sans = (g, weight, size) => { g.font = `${weight} ${size}px "Schibsted Grotesk Variable"` }

function wrap(g, text, x, y, maxW, line) {
  let row = ''
  for (const word of text.split(' ')) {
    if (row && g.measureText(`${row} ${word}`).width > maxW) { g.fillText(row, x, y); y += line; row = word } else row = row ? `${row} ${word}` : word
  }
  g.fillText(row, x, y)
}

function drawOpening(g, w, h, narrow) {
  g.fillStyle = '#efe9d8'
  g.fillRect(0, 0, w, h)
  // countdown leader
  g.strokeStyle = 'rgba(23,16,28,.16)'
  g.lineWidth = 6
  for (const r of [0.36, 0.42]) { g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) * r, 0, 7); g.stroke() }
  g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke()
  g.fillStyle = INK
  const m = w * 0.06
  if (narrow) {
    const a = big(g, 'MOVIE', m, m, w - m * 2, h)
    const b = big(g, 'NIGHT', m, m + a + 50, w - m * 2, h)
    sans(g, 650, 84)
    wrap(g, MOVIES_LINE, m, m + a + b + 190, w - m * 2, 100)
  } else {
    const a = big(g, 'MOVIE NIGHT', m, m * 1.5, w - m * 2, h)
    sans(g, 650, 50)
    wrap(g, MOVIES_LINE, m, m * 1.5 + a + 100, w - m * 2, 60)
  }
}

function drawGenre(g, w, h, genre, narrow) {
  g.fillStyle = genre.colour
  g.fillRect(0, 0, w, h)
  g.fillStyle = INK
  const m = w * 0.055
  const a = big(g, genre.name.toUpperCase(), m, m * 1.1, w - m * 2, h * (narrow ? 0.3 : 0.4))
  const size = narrow ? 104 : 50
  const left = narrow ? m : w * 0.32 // clear of the ball
  let y = m * 1.1 + a + size * (narrow ? 1.9 : 1.75)
  sans(g, 500, size * 0.72)
  g.fillText(genre.favourites.length ? 'Favourites' : `${genre.films.length} watched`, left, y)
  y += size * 1.15
  for (const f of genre.favourites) {
    sans(g, 750, size)
    g.fillText(f.title, left, y, w - m - left)
    y += size * 1.14
  }
}

export function createCinema(narrow) {
  const H = hall(narrow)
  const group = new THREE.Group()
  const x0 = -26, x1 = H.exit + 34

  /* pleated curtain, carpet */
  const curtain = new THREE.PlaneGeometry(x1 - x0, 20, Math.round((x1 - x0) * 9), 1)
  const p = curtain.getAttribute('position')
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, 0.2 * Math.sin(x * 5.2) + 0.1 * Math.sin(x * 2.3 + 1)) }
  curtain.computeVertexNormals()
  const velour = new THREE.MeshStandardMaterial({ color: '#4d0b20', roughness: 0.9 })
  // the last screen is a hole in the wall
  velour.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vHole;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHole = (modelMatrix * vec4(position, 1.)).xy;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vHole;').replace('void main() {', `void main() {
      if (abs(vHole.x - ${(H.screenX(genres.length + 1)).toFixed(3)}) < ${(H.w / 2).toFixed(3)} && abs(vHole.y - ${H.y.toFixed(3)}) < ${(H.h / 2).toFixed(3)}) discard;`)
  }
  const drape = new THREE.Mesh(curtain, velour)
  drape.position.set((x0 + x1) / 2, 7, WALL_Z - 0.5)
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 30), new THREE.MeshStandardMaterial({ color: '#1f0a1c', roughness: 1 }))
  carpet.rotation.x = -Math.PI / 2
  carpet.position.set((x0 + x1) / 2, -1.5, 5)
  carpet.receiveShadow = true
  group.add(drape, carpet)

  /* screens */
  const glowTex = card(1, 1, (g, w) => {
    const s = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
    s.addColorStop(0, '#fff'); s.addColorStop(0.45, '#777'); s.addColorStop(0.75, '#1c1c1c'); s.addColorStop(1, '#000')
    g.fillStyle = s
    g.fillRect(0, 0, w, w)
  })
  const colours = []
  const screens = [null, ...genres].map((genre, i) => {
    const colour = new THREE.Color(genre ? genre.colour : '#efe9d8')
    colours.push(colour)
    const tex = card(H.w, H.h, (g, w, h) => (genre ? drawGenre(g, w, h, genre, narrow) : drawOpening(g, w, h, narrow)))
    const face = new THREE.Mesh(new THREE.PlaneGeometry(H.w, H.h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))
    face.position.set(H.screenX(i), H.y, WALL_Z)
    const mask = new THREE.Mesh(new THREE.BoxGeometry(H.w + 0.35, H.h + 0.35, 0.3), new THREE.MeshStandardMaterial({ color: '#0a060c', roughness: 0.8 }))
    mask.position.set(H.screenX(i), H.y, WALL_Z - 0.17)
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(H.w * 1.9, H.h * 2), new THREE.MeshBasicMaterial({ map: glowTex, color: colour, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }))
    glow.position.set(H.screenX(i), H.y, WALL_Z - 0.25)
    group.add(glow, mask, face)
    return face
  })

  colours.push(new THREE.Color('#a9ccff')) // floodlight spilling in from the pitch
  const black = new THREE.MeshStandardMaterial({ color: '#0a060c', roughness: 0.8 })
  const ox = H.screenX(genres.length + 1), t = 0.18
  for (const [w, h, x, y] of [[H.w + t * 2, t, 0, H.h / 2 + t / 2], [H.w + t * 2, t, 0, -H.h / 2 - t / 2], [t, H.h, H.w / 2 + t / 2, 0], [t, H.h, -H.w / 2 - t / 2, 0]]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.9), black)
    edge.position.set(ox + x, H.y + y, WALL_Z - 0.35)
    group.add(edge)
  }

  /* velvet seats: one row for the ball, one lower row in front of it */
  const s = new THREE.Shape(), w = 0.77, r = 0.42, bottom = -1.5
  s.moveTo(-w, bottom).lineTo(w, bottom).lineTo(w, -r).quadraticCurveTo(w, 0, w - r, 0).lineTo(-w + r, 0).quadraticCurveTo(-w, 0, -w, -r)
  const back = new THREE.ExtrudeGeometry(s, { depth: 0.26, bevelSize: 0.07, bevelThickness: 0.09, bevelSegments: 4, curveSegments: 10 }).translate(0, -0.07, -0.13)
  const velvet = new THREE.MeshPhysicalMaterial({ color: '#8c1026', roughness: 0.85, sheen: 0.7, sheenRoughness: 0.45, sheenColor: '#ff6a7a' })
  const n = Math.floor((x1 - x0) / SEAT)
  const seatX = (i) => Math.ceil(x0 / SEAT) * SEAT + i * SEAT
  const m4 = new THREE.Matrix4()
  const rows = [[TOP, ROW_Z], [0.75, -2]].map(([y, z]) => {
    const row = new THREE.InstancedMesh(back, velvet, n)
    for (let i = 0; i < n; i++) row.setMatrixAt(i, m4.makeTranslation(seatX(i), y, z))
    row.castShadow = row.receiveShadow = true
    row.frustumCulled = false
    group.add(row)
    return row
  })

  /* seats give a little as the ball lands */
  let pressed = -1
  const tint = new THREE.Color()
  const update = (c, ball, time) => {
    const i = Math.round((ball.x - seatX(0)) / SEAT)
    if (pressed >= 0 && pressed !== i) rows[0].setMatrixAt(pressed, m4.makeTranslation(seatX(pressed), TOP, ROW_Z))
    if (i >= 0 && i < n) {
      const dip = 0.12 * Math.max(0, 1 - (ball.y - TOP - R) / 0.45) * Math.max(0, 1 - Math.abs(ball.x - seatX(i)))
      rows[0].setMatrixAt(i, m4.makeTranslation(seatX(i), TOP - dip, ROW_Z))
      pressed = i
    }
    rows[0].instanceMatrix.needsUpdate = true
    // the room takes the colour of whichever screen is in view
    const end = colours.length - 1, f = THREE.MathUtils.clamp(c / H.gap, 0, end), a = Math.min(Math.floor(f), end - 1), k = THREE.MathUtils.smoothstep(f - a, 0.25, 0.75)
    tint.lerpColors(colours[a], colours[a + 1], k)
    const flicker = 0.975 + 0.025 * Math.sin(time * 21) * Math.sin(time * 13.7)
    for (const f of screens) f.material.color.setScalar(flicker)
    return tint
  }
  const dispose = () => group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose() } })
  return { group, H, update, dispose }
}
