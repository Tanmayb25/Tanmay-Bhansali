import * as THREE from 'three'
import { EDGE, COURT_X, COURT_Y, SUMMIT, STONES, climb, trailZ } from './path.js'
import { TRAIL } from './content.js'
import { photosFor } from './photos.js'

const { smoothstep, lerp } = THREE.MathUtils

/* ---------- noise, seeded so the mountain is the same every visit ---------- */
const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v) }
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y)
  let u = x - i, v = y - j
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}
let seed = 7
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

/* ---------- the ridge ---------- */
export function groundAt(x, z) {
  const ridge = smoothstep(x, 124, 150)
  const off = Math.abs(z - trailZ(x))
  const rough = smoothstep(off, 0.9, 4) * smoothstep(x, COURT_X, COURT_X + 8)
  const back = Math.max(0, -z - 4.5), front = Math.max(0, z - 4.2)
  return COURT_Y + climb(x)
    - ridge * (0.42 * back ** 1.3 + 0.3 * front ** 1.12)
    + rough * ((noise(x * 0.32, z * 0.32) - 0.45) * 1.5 + (noise(x * 1.1, z * 1.1) - 0.5) * 0.35)
}

const GLSL = /* glsl */ `
  varying vec3 vW;
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }`

function painted(mat, colour, key) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPath; varying float vPath; varying vec3 vW; varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position,1.)).xyz; vPath = aPath; vUp = normal.y;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPath; varying float vUp;' + GLSL)
      .replace('#include <color_fragment>', colour)
  }
  mat.customProgramCacheKey = () => key
  return mat
}

function sheet(x0, x1, z0, z1, nx, nz, height, extra) {
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3), path = new Float32Array((nx + 1) * (nz + 1)), idx = []
  for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) {
    const x = lerp(x0, x1, i / nx), z = lerp(z0, z1, j / nz)
    pos.set([x, height(x, z), z], k * 3)
    path[k] = extra ? extra(x, z) : 0
    if (i < nx && j < nz) idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aPath', new THREE.BufferAttribute(path, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const SLICE = 16, SLICES = 8, GRASS_X = 74
function dryGrass(count, u) {
  const mat = dryGrassMaterial(u), group = new THREE.Group()
  for (let i = 0; i < SLICES; i++) group.add(grassSlice(Math.round(count / SLICES), GRASS_X + i * SLICE, mat))
  return group
}
function grassSlice(count, x0, mat) {
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -0.7, 0.55, 0, 0.7, 0.55, 0, 0, 1, 0], 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4])
  const off = [], rnd = []
  for (let tries = 0; off.length < count * 3 && tries < count * 6; tries++) {
    const x = x0 + rand() * SLICE, z = -9 + rand() * 20
    if (x < COURT_X + 0.3 && z < 3.6) continue
    const d = Math.abs(z - trailZ(x)) - 0.75 - 0.5 * noise(x * 1.4, z * 1.4)
    if (d < 0 || noise(x * 0.55 + 40, z * 0.55) < 0.34 + 0.25 * rand() - Math.min(d, 1) * 0.05) continue
    off.push(x, groundAt(x, z) - 0.03, z)
    rnd.push(rand(), rand(), rand(), rand())
  }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(off), 3))
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(new Float32Array(rnd), 4))
  geo.instanceCount = off.length / 3
  const m = new THREE.Mesh(geo, mat)
  m.frustumCulled = false
  m.receiveShadow = true
  return m
}
function dryGrassMaterial(u) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aOff; attribute vec4 aRnd; uniform float uTime; varying vec3 vTint;' + GLSL.replace('varying vec3 vW;', ''))
      .replace('#include <begin_vertex>', /* glsl */ `
        float y = position.y, ang = (aRnd.x - .5) * 2.4;
        float hgt = .2 + .42 * aRnd.y * aRnd.y;
        float w = n2(aOff.xz * .3 + vec2(uTime * .7, uTime * .2)) - .4;
        vec2 lean = (aRnd.zw - .5) * .3 + vec2(w * .32, w * .08);
        float wid = .032 * (.8 + .5 * aRnd.z);
        vec3 transformed = aOff + vec3(cos(ang)*position.x*wid + lean.x*y*y, y*hgt, sin(ang)*position.x*wid + lean.y*y*y);
        vTint = mix(vec3(.13,.055,.010), mix(vec3(.62,.27,.030), vec3(.46,.32,.055), aRnd.w), y) * (.75 + .5 * aRnd.x);`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
  }
  return mat
}

/* ---------- things made of canvas ---------- */
const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
const fit = (g, text, w, size) => {
  g.font = `${size}px Bungee`
  const m = g.measureText(text)
  if (m.width > w) g.font = `${(size * w) / m.width}px Bungee`
}

// Tall letters standing on the hillside, stacked in layers to give them thickness
function hillsideWord(text, x0, z, group) {
  const face = new THREE.Color('#f7f5ec'), side = new THREE.Color('#ff4b12')
  let x = x0
  for (const ch of text) {
    if (ch === ' ') { x += 0.55; continue }
    let wide = 1
    const tex = canvasTexture(256, 256, (g, w) => {
      g.font = '290px Bungee'
      wide = (Math.min(g.measureText(ch).width, 250) / w) * 1.6
      g.textAlign = 'center'
      g.fillStyle = '#fff'
      g.fillText(ch, w / 2, 236, 250)
    })
    const g = new THREE.Group()
    const geo = new THREE.PlaneGeometry(1.6, 1.6)
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, color: i ? side : face, side: THREE.DoubleSide, roughness: 0.7 }))
      m.position.z = -i * 0.045
      m.castShadow = i % 4 === 0
      m.receiveShadow = i === 0
      g.add(m)
    }
    x += wide / 2
    g.position.set(x, groundAt(x, z) + 0.7, z)
    g.rotation.set(-0.06, (rand() - 0.5) * 0.16, (rand() - 0.5) * 0.09)
    group.add(g)
    x += wide / 2 + 0.06
  }
}

// One hobby: a huge photo with smaller ones around it, springing out of the hillside as the ball arrives.
// Places are [x, height above the hill, z, width, height, tilt]
const WALL = {
  wide: [[-0.4, 0.5, -3.7, 8, 5.4, 0], [-4.7, 0.2, -2.7, 2.7, 2.05, 0.05], [5, 2.75, -4.3, 2.9, 2.2, -0.05], [4.75, 0.1, -2.9, 2.7, 2.05, 0.05]],
  tall: [[0, 0.7, -3.7, 5.6, 4.6, 0], [-1.7, 5.7, -4.2, 2.7, 2.1, 0.05], [1.5, 5.5, -4.4, 2.6, 2.3, -0.05], [3.6, 0.1, -2.9, 1.9, 1.6, 0.06]],
}
const BLANK = ['#2b2550', '#a83a1c', '#24602c', '#3a3468']

async function photoWall(label, x, turn, group) {
  const wood = new THREE.MeshStandardMaterial({ color: '#4a3527', roughness: 0.9 })
  const yellow = new THREE.MeshStandardMaterial({ color: '#ffb800', roughness: 0.55 })
  const white = new THREE.MeshStandardMaterial({ color: '#f4f3ec', roughness: 0.7 })
  const all = new THREE.Group()
  group.add(all)
  const photos = await photosFor(label, 4)
  const blanks = photos.length === 0
  const list = blanks ? WALL.wide.map((_, i) => ({ blank: i })) : photos

  const boards = list.map((photo, i) => {
    const g = new THREE.Group()
    let map, ratio = photo.ratio
    if (blanks) {
      ratio = i ? 1.33 : 1.5
      map = canvasTexture(1200, Math.round(1200 / ratio), (c, w, h) => {
        c.fillStyle = BLANK[(i + turn) % 4]
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#f4f3ec'
        c.textAlign = 'center'
        c.font = `${i ? 120 : 104}px Bungee`
        c.fillText('YOUR PHOTO', w / 2, h / 2 + 16)
        c.font = `600 ${i ? 76 : 48}px "Schibsted Grotesk Variable"`
        c.fillText('Placeholder', w / 2, h / 2 + (i ? 118 : 92))
      })
    } else if (photo.video) {
      map = new THREE.VideoTexture(photo.el)
      map.colorSpace = THREE.SRGBColorSpace
    } else {
      const wide = Math.min(i ? 900 : 1600, photo.el.naturalWidth)
      map = canvasTexture(wide, Math.round(wide / ratio), (c, w, h) => c.drawImage(photo.el, 0, 0, w, h))
    }
    const mesh = (geo, mat, shadow) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; g.add(m); return m }
    const frame = mesh(new THREE.BoxGeometry(1, 1, 0.12), white, true)
    // photos keep their own colours instead of picking up the sunset
    const pic = mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, toneMapped: false }), false)
    pic.position.z = 0.07
    const posts = [0, 1].map(() => mesh(new THREE.CylinderGeometry(0.1, 0.12, 1, 10), wood, true))
    all.add(g)
    return { g, map, ratio, frame, pic, posts, el: photo.video ? photo.el : null }
  })

  // finger board, pointing up the trail
  const sign = new THREE.Group()
  const s = new THREE.Shape()
  s.moveTo(-1.85, -0.42).lineTo(1.6, -0.42).lineTo(2.15, 0).lineTo(1.6, 0.42).lineTo(-1.85, 0.42)
  const plank = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelSize: 0.015, bevelThickness: 0.015 }), yellow)
  plank.castShadow = true
  const text = canvasTexture(1024, 224, (c, w, h) => {
    c.fillStyle = '#17130a'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    fit(c, label, w * 0.9, 190)
    c.fillText(label, w / 2, h * 0.54)
  })
  const words = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.765), new THREE.MeshStandardMaterial({ map: text, transparent: true, roughness: 0.6 }))
  words.position.set(-0.08, 0, 0.125)
  sign.add(plank, words)
  boards[0].g.add(sign)

  const layout = (tall) => boards.forEach((b, i) => {
    let [dx, up, z, w, h, tilt] = WALL[tall ? 'tall' : 'wide'][i]
    // let the big one keep its own shape, within reason
    if (i === 0) { const r = THREE.MathUtils.clamp(b.ratio, tall ? 0.8 : 1.1, tall ? 1.3 : 1.7); if (w / h > r) w = h * r; else h = w / r }
    const px = x + dx
    const foot = groundAt(px, z), clear = Math.max(foot, groundAt(px + w * 0.42, z)) - foot
    b.base = foot
    b.height = up + clear + h + 1
    b.g.position.set(px, foot, z)
    b.tilt = tilt
    b.g.rotation.y = -0.05
    const mid = up + clear + h / 2
    b.frame.position.y = b.pic.position.y = mid
    b.frame.scale.set(w + 0.34, h + 0.34, 1)
    b.pic.scale.set(w, h, 1)
    const want = w / h
    b.map.repeat.set(Math.min(1, want / b.ratio), Math.min(1, b.ratio / want))
    b.map.offset.set((1 - b.map.repeat.x) / 2, (1 - b.map.repeat.y) / 2)
    const tallPost = up + clear + 1.6
    b.posts.forEach((p, k) => {
      p.visible = !(tall && (i === 1 || i === 2)) || k === 0
      p.position.set((k ? 1 : -1) * w * 0.34, up + clear - tallPost / 2, -0.14)
      p.scale.y = tallPost
    })
    if (i === 0) sign.position.set(-w / 2 + 1.35, mid + h / 2 + 0.12, 0.16)
  })

  const spring = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 1.9 * (k - 1) ** 3 + 0.9 * (k - 1) ** 2)
  const gone = Math.max(x + 4.5, 174) // everything ducks back down before the summit
  const update = (at, still) => {
    const show = at > x - 17 && at < gone + 5
    all.visible = show
    boards.forEach((b, i) => {
      const from = x - 14.5 + i * 1.3
      const k = still ? 1 : spring(THREE.MathUtils.clamp((at - from) / 6, 0, 1)) * (1 - smoothstep(at, gone + i * 0.3, gone + 4))
      b.g.position.y = b.base - (1 - k) * b.height
      b.g.rotation.z = b.tilt + (1 - k) * (i % 2 ? 0.25 : -0.16)
      b.g.visible = show && k > 0.01
      if (b.el) { if (b.g.visible && !still) { if (b.el.paused) b.el.play().catch(() => {}) } else if (!b.el.paused) b.el.pause() }
    })
  }
  return { group: all, layout, update }
}

function rocks(group) {
  const geo = new THREE.IcosahedronGeometry(1, 3)
  const p = geo.getAttribute('position'), v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const k = 0.72 + 0.5 * noise(v.x * 1.3 + 5, v.y * 1.3 + v.z * 1.7 + 9)
    p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k)
  }
  geo.computeVertexNormals()
  const spots = STONES.map((x) => [x, trailZ(x), 0.42, 0.04])
  for (let i = 0; i < 90; i++) {
    const x = 124 + rand() * 74, z = -8 + rand() * 18
    const signs = TRAIL.signs.some((_, k) => Math.abs(x - signX(k)) < 5.6 && z < 0.2 && z > -6)
    if (Math.abs(z - trailZ(x)) < 1.7 || signs || (x < 148 && z > -5.5 && z < -1)) continue
    spots.push([x, z, 0.12 + 0.75 * rand() ** 3, 0])
  }
  // cairn by the summit
  for (let i = 0, y = 0; i < 5; i++) { const r = 0.52 - i * 0.085; spots.push([SUMMIT - 3.2 + (i % 2) * 0.05, -1.1, r, y + r * 0.4]); y += r * 1.02 }
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#6f6174', roughness: 0.95 }), spots.length)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
  spots.forEach(([x, z, r, lift], i) => {
    q.setFromEuler(e.set(lift ? 0 : rand(), rand() * 6, lift ? 0 : rand() * 0.6))
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, groundAt(x, z) + lift, z), q, new THREE.Vector3(r, r, r)))
  })
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  group.add(mesh)
}

export const signX = (i) => 148.5 + i * 12.8

export async function createTrail(count, narrow) {
  const u = { uTime: { value: 0 } }
  const group = new THREE.Group()

  const ground = new THREE.Mesh(
    sheet(66, 230, -40, 46, 300, 160, groundAt, (x, z) => (x < COURT_X - 2 ? 9 : Math.abs(z - trailZ(x)))),
    painted(new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.6 }), /* glsl */ `
      float big = n2(vW.xz * .45), mid = n2(vW.xz * 2.3), fine = n2(vW.xz * 17.);
      vec3 c = mix(vec3(.17,.072,.012), vec3(.30,.145,.020), big) * (.55 + .5 * mid + .4 * fine);
      vec3 rock = vec3(.23,.17,.18) * (.6 + .5 * mid + .3 * fine);
      c = mix(c, rock, smoothstep(.86, .7, vUp + (mid - .5) * .12));
      float path = 1. - smoothstep(.55, 1.15, vPath + (mid - .5) * .7);
      c = mix(c, vec3(.40,.215,.105) * (.74 + .28 * fine + .2 * mid), path);
      diffuseColor.rgb = c;`, 'ground'))
  ground.receiveShadow = true
  group.add(ground)
  const blades = dryGrass(count, u)
  group.add(blades)
  rocks(group)
  hillsideWord('OFF THE PITCH', COURT_X + 6.2, -3.2, group)
  const walls = await Promise.all(TRAIL.signs.map((s, i) => photoWall(s, signX(i), i, group)))
  const layout = (tall) => walls.forEach((w) => w.layout(tall))
  layout(narrow)

  // corner flag at the top
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.4, 10), new THREE.MeshStandardMaterial({ color: '#f4f3ec' }))
  const fx = SUMMIT + 1.7, fz = 0.2, fy = groundAt(fx, fz)
  pole.position.set(fx, fy + 2, fz)
  pole.castShadow = true
  const flagMat = new THREE.MeshStandardMaterial({ color: '#ff4b12', side: THREE.DoubleSide, roughness: 0.7 })
  flagMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = u.uTime
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed = position; float k = position.x / 1.5; transformed.z += sin(k * 5. - uTime * 6.) * .16 * k; transformed.y += sin(k * 4. - uTime * 5.) * .05 * k;')
  }
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1, 20, 6).translate(0.75, 0, 0), flagMat)
  flag.position.set(fx + 0.04, fy + 3.65, fz)
  flag.castShadow = true
  group.add(pole, flag)

  /* ---------- far country: snow peaks in haze ---------- */
  const ridged = (x, z) => {
    let a = 1, f = 0.013, sum = 0
    for (let o = 0; o < 6; o++) { sum += a * (1 - Math.abs(noise(x * f + o * 19, z * f + o * 7) * 2 - 1)) ** 1.6; a *= 0.48; f *= 2.07 }
    return sum / 1.9
  }
  const peaks = new THREE.Mesh(
    sheet(SUMMIT - 330, SUMMIT + 330, -330, -62, 300, 110, (x, z) => {
      const far = (-z - 62) / 268
      return -62 + ridged(x, z) * lerp(42, 128, far) * smoothstep(far, -0.05, 0.12)
    }),
    painted(new THREE.MeshLambertMaterial({ flatShading: false }), /* glsl */ `
      float far = clamp((-vW.z - 62.) / 268., 0., 1.);
      float r = n2(vW.xz * .22) * .6 + n2(vW.xz * .9) * .4;
      vec3 c = mix(vec3(.085,.075,.17), vec3(.17,.12,.21), r);
      float snow = smoothstep(4., 20., vW.y + (r - .5) * 26. - (1. - vUp) * 26.);
      c = mix(c, vec3(.92,.82,.84), snow);
      diffuseColor.rgb = c;`, 'peaks'))
  const base = peaks.material.onBeforeCompile
  peaks.material.onBeforeCompile = (sh) => {
    base(sh)
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
      vec3 haze = vec3(.80,.27,.20);
      float low = smoothstep(10., -45., vW.y);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, clamp(.08 + .46 * far + .85 * low, 0., 1.));`)
  }
  group.add(peaks)

  const sky = new THREE.Mesh(new THREE.SphereGeometry(390, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `varying vec3 p;
      void main(){
        float y = normalize(p).y;
        vec3 c = mix(vec3(.80,.27,.20), vec3(1.,.40,.14), smoothstep(-.10, .07, y));
        c = mix(c, vec3(.50,.14,.32), smoothstep(.08, .27, y));
        c = mix(c, vec3(.07,.06,.27), smoothstep(.2, .55, y));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))
  sky.renderOrder = 5 // last, so it only fills what is left
  sky.frustumCulled = false
  group.add(sky)
  const near = group.children.filter((c) => !walls.some((w) => w.group === c) && c !== ground && c !== blades && c !== peaks && c !== sky)
  const update = (s, wide, still) => {
    group.visible = s > EDGE
    walls.forEach((w) => w.update(group.visible ? s : 0, still))
    if (!group.visible) return
    for (const c of near) c.visible = s > COURT_X - 20
    peaks.visible = sky.visible = s > COURT_X - 14
    blades.children.forEach((m, i) => { m.visible = Math.abs(GRASS_X + (i + 0.5) * SLICE - s) < SLICE / 2 + (wide ? 22 : 14) })
  }
  return { group, u, sky, update, layout }
}
