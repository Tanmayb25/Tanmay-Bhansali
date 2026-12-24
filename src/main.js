import '@fontsource/bungee/latin-400.css'
import '@fontsource-variable/schibsted-grotesk'
import * as THREE from 'three'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import * as copy from './content.js'
import { R, END, CONES, TITLE_X, AFTER_X, EDGE, RUN, RISE, STEPS, COURT_X, COURT_Y, stepX, climb, ballAt, buildRoll } from './path.js'
import { createBall } from './ball.js'
import { paintMap, createPitch } from './pitch.js'
import { createCones } from './cones.js'
import { stairPaint, createStairs } from './stairs.js'
import { createTrail, signX } from './trail.js'
import { buildGallery } from './gallery.js'
import { createCinema, cinemaBall, SHOOT, WALL_Z } from './cinema.js'
import { createStadium } from './stadium.js'
import { buildContact } from './contact.js'
import { buildTickets } from './tickets.js'

const $ = (q) => document.querySelector(q)
const { lerp, clamp, smoothstep, degToRad } = THREE.MathUtils
const easeIn = (t) => t * t * t
const easeOut = (t) => 1 - Math.pow(1 - t, 4)
const test = import.meta.env.DEV ? location.search : '' // dev only: ?calm or ?static previews those versions
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || test === '?calm'
const body = document.body
const SHOT = 9 // scroll distance over which the summit view becomes a photo
const DIVE = 9 // and over which the last print opens into the cinema

/* ---------- copy ---------- */
$('#p-intro p').textContent = copy.INTRO
$('#p-nine p').textContent = copy.NINE_TO_FIVE
$('#p-after p').textContent = copy.AFTER_HOURS
$('#p-trail p').textContent = copy.TRAIL.text
$('.lead p').textContent = copy.GALLERY
buildGallery($('.strip'))
const tickets = buildTickets($('#tickets'))
buildContact($('#ways'))
const boards = [
  { el: $('#p-intro'), s: 0, x: 1.1, z: 2.5, range: 7 },
  { el: $('#p-nine'), s: TITLE_X, x: TITLE_X - 4.4, z: 2.4, range: 6 },
  { el: $('#p-after'), s: AFTER_X, x: AFTER_X - 3.8, z: 2.6, range: 4 },
  { el: $('#p-trail'), s: COURT_X + 11, x: COURT_X + 8, y: COURT_Y + climb(COURT_X + 8), z: 4.2, range: 6 },
]
copy.PROJECTS.slice(0, 3).forEach((p, i) => {
  const el = document.createElement('article')
  el.className = 'board'
  const h = document.createElement('h3'), t = document.createElement('p')
  h.textContent = p.title
  t.textContent = p.text
  el.append(h, t)
  $('#projects').append(el)
  const cx = CONES[i * 2]
  boards.push({ el, s: cx, x: cx + 1.1, z: -3.3, range: 5, above: true })
})

copy.STEPS.slice(0, STEPS).forEach((p, i) => {
  const el = document.createElement('article')
  el.className = 'board'
  const h = document.createElement('h3'), t = document.createElement('p')
  h.className = 'painted' // the visible word is on the step itself
  h.textContent = p.word
  t.textContent = p.text
  el.append(h, t)
  if (p.link) {
    const a = document.createElement('a')
    a.href = p.link
    a.className = 'hint'
    a.textContent = 'See it live'
    el.append(a)
  }
  $('#steps').append(el)
  boards.push({ el, s: stepX(i), x: stepX(i) - 3.4, y: -(i + 1) * RISE, z: 2.35, range: 4 })
})

/* ---------- renderer ---------- */
let renderer
try {
  if (test === '?static') throw 0
  renderer = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: true, alpha: true, powerPreference: 'high-performance' })
} catch {
  body.className = 'static'
}
if (renderer) start()

async function start() {
  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 760
  const blades = coarse ? 14000 : 36000 // on the last pitch
  let dpr = Math.min(devicePixelRatio, coarse ? 1.5 : 1.75)
  renderer.setPixelRatio(dpr)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12

  const scene = new THREE.Scene()
  const cam = new THREE.PerspectiveCamera(30, 1, 0.08, 420)

  /* early morning: low warm sun, cool sky */
  // it slides towards golden hour on the way down the stairs
  const morning = new THREE.Vector3(-7, 6.4, 3.4), evening = new THREE.Vector3(-5.2, 6, 5.4)
  const low = new THREE.Vector3(-6.4, 3.9, 5.6)
  const warm = new THREE.Color('#ffe2b0'), amber = new THREE.Color('#ffb066'), ember = new THREE.Color('#ff9a52')
  const sunDir = morning.clone()
  const sun = new THREE.DirectionalLight('#ffe2b0', 4.2)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 10, bottom: -10, near: 1, far: 40 })
  sun.shadow.radius = 5
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)
  const hemi = new THREE.HemisphereLight('#cfe6ff', '#3f6b2a', 1.5)
  scene.add(hemi)
  scene.environment = skyEnvironment(renderer)
  scene.environmentIntensity = 0.55

  const ball = createBall()
  scene.add(ball)
  const world = new THREE.Group()
  scene.add(world)

  /* ---------- loading, with real steps ---------- */
  let loaded = 0
  const ballStart = new THREE.Vector3()
  const view = { narrow: false, fov: 30, startX: -3.4 }
  let roll, pitch, cones, paint, stairs, steps, trail, cinema, stadium
  measure()

  function pause() { return new Promise((r) => setTimeout(r, 30)) }

  function makePaint() {
    const k = view.narrow
    return paintMap(renderer.capabilities.maxTextureSize, {
      nameWidth: view.nameWidth, nameX: 0, startX: view.startX, narrow: k,
    })
  }

  function measure() {
    const w = innerWidth, h = innerHeight
    view.w = w
    view.h = h
    const aspect = w / h
    const narrow = aspect < 0.85
    const flip = view.ready && narrow !== view.narrow
    view.narrow = narrow
    view.fov = narrow ? 46 : 30
    // keep the same width of pitch in view on squarer windows
    view.dist = narrow ? 14.5 : 14 * Math.max(1, 1.6 / aspect)
    cam.fov = view.fov
    cam.aspect = aspect
    cam.updateProjectionMatrix()
    renderer.setSize(w, h)
    const halfW = Math.tan(degToRad(view.fov / 2)) * view.dist * aspect
    const startX = narrow ? -1.5 : -Math.min(4, halfW * 0.56)
    const nameWidth = Math.min(halfW * 2 * 0.9, 14)
    const moved = startX !== view.startX || !roll
    view.startX = startX
    if (moved) roll = buildRoll(startX)
    const repaint = view.ready && (flip || Math.abs(nameWidth - view.nameWidth) > 0.25)
    if (!view.ready || repaint) view.nameWidth = nameWidth
    if (repaint) {
      const next = makePaint()
      pitch.u.uPaint.value = next
      paint.dispose()
      paint = next
      if (flip) {
        scene.remove(cinema.group)
        cinema.dispose()
        cinema = createCinema(narrow)
        cinema.group.visible = inside
        scene.add(cinema.group)
        scene.remove(stadium.group)
        stadium.dispose()
        stadium = createStadium(narrow, blades)
        stadium.group.visible = false
        scene.add(stadium.group)
      }
      steps.dispose()
      stairs.u.uPaint.value = steps = stairPaint(renderer.capabilities.maxTextureSize, narrow)
    }
    view.ppu = narrow ? 90 : 115 // pixels of scroll per unit of travel
    layoutGallery()
    layoutGoal()
    view.dirty = true
  }

  function layoutGoal() {
    view.box = 24 * (view.narrow ? 1 : Math.max(1, 1.6 / (view.w / view.h))) // how far back the last view stands
    stadium?.place(cinema.H.screenX(cinema.H.exit / cinema.H.gap), view.box, WALL_Z)
  }

  // The summit view shrinks into the first print of the gallery; this works out where it lands
  function layoutGallery() {
    const k = view.narrow ? Math.min(0.74, (view.h * 0.62) / view.h) : Math.min(0.6, (view.w * 0.64) / view.w)
    view.print = { k, x: view.narrow ? view.w * 0.09 : view.w * 0.07, y: (view.h * (1 - k)) / 2 + 12 }
    const slot = $('.slot').style
    slot.width = `${view.w * k + view.print.x}px`
    const last = $('.slot.last').style
    last.width = `${view.w * k}px`
    $('.strip').style.paddingRight = `${view.print.x}px`
    // with only a few photos, keep enough distance for the summit print to leave before the cinema arrives
    last.marginLeft = '0px'
    const spare = view.w * 1.7 - ($('.strip').scrollWidth - view.w)
    if (spare > 0) last.marginLeft = `${spare}px`
    view.stripW = Math.max(0, $('.strip').scrollWidth - view.w)
    view.swap = view.w * k + view.print.x + 60 // the canvas changes scene once the summit print is out of sight
    view.door = END + SHOT + view.stripW / view.ppu // cinema print fully in view
    view.seat = view.door + DIVE // inside
    $('#track').style.height = `${(view.seat + (cinema?.H.length ?? 60)) * view.ppu + view.h}px`
  }
  addEventListener('load', layoutGallery)
  document.querySelectorAll('.strip img, .strip video').forEach((m) =>
    m.addEventListener(m.tagName === 'IMG' ? 'load' : 'loadedmetadata', () => { layoutGallery(); lenis?.resize() }))
  let rz
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { measure(); lenis?.resize() }, 120) })

  /* ---------- scroll ---------- */
  history.scrollRestoration = 'manual'
  scrollTo(0, 0)
  const lenis = calm ? null : new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 })
  lenis?.stop()
  const maxScroll = () => document.documentElement.scrollHeight - innerHeight
  const stops = [0, TITLE_X, CONES[0], CONES[2], CONES[4], AFTER_X, ...copy.STEPS.slice(0, STEPS).map((_, i) => stepX(i) + 1.6), COURT_X + 11, ...copy.TRAIL.signs.map((_, i) => signX(i)), END]
  document.querySelectorAll('a[data-s]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault()
      if (!body.classList.contains('ready')) return
      const y = a.dataset.s === 'end' || a.dataset.s === 'hi' ? maxScroll() : (a.dataset.s === 'movies' ? view.seat : +a.dataset.s) * view.ppu
      if (lenis) lenis.scrollTo(y, { duration: 2.2, easing: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2) })
      else scrollTo(0, y)
    }))

  // tabbing to a photo brings it into view
  $('.strip').addEventListener('focusin', (e) => {
    const fig = e.target.closest('figure')
    if (!fig || !e.target.matches(':focus-visible')) return
    const y = (END + SHOT) * view.ppu + Math.min(view.stripW, Math.max(0, fig.offsetLeft - view.w * 0.3))
    if (lenis) lenis.scrollTo(y)
    else scrollTo(0, y)
  })

  $('#tickets').addEventListener('focusin', (e) => {
    const i = tickets.findIndex((t) => t.contains(e.target))
    if (i < 0 || !e.target.matches(':focus-visible')) return
    const y = (view.seat + (i + 1) * cinema.H.gap) * view.ppu
    if (lenis) lenis.scrollTo(y)
    else scrollTo(0, y)
  })

  /* ---------- lights down: the cinema shares the camera, ball and lights with the world outside ---------- */
  let inside = false
  function houseLights(dark) {
    inside = dark
    world.visible = !dark
    cinema.group.visible = dark
    if (!dark) stadium.group.visible = false
    view.dirty = true
    scene.background.set(dark ? '#0c0612' : '#174d1c')
    scene.environmentIntensity = dark ? 0.1 : 0.55
    sun.intensity = 4.2
    hemi.intensity = 1.5
    hemi.position.set(0, dark ? 0.35 : 1, dark ? -1 : 0) // indoors the glow comes from the screens
    hemi.color.set('#cfe6ff')
    hemi.groundColor.set(dark ? '#3a2030' : '#3f6b2a')
  }
  const floodSky = new THREE.Color('#dfeaff'), floodTurf = new THREE.Color('#2a5a34'), foyer = new THREE.Color('#3a2030')
  function sitDown(run, dt) {
    const H = cinema.H
    let c = clamp(run - view.seat, 0, H.length)
    if (calm) c = c > H.exit + SHOOT * 0.3 ? H.length : Math.min(H.exit, Math.round(c / H.gap) * H.gap)
    const reel = c
    const kick = clamp((c - H.exit) / SHOOT, 0, 1) // the shot: 0 on the seat, 1 in the net
    c = Math.min(c, H.exit)
    cinemaBall(c, pos)
    if (calm) pos.y = 1.5 + R
    const tint = cinema.update(c, pos, calm ? 0 : time)
    stadium.group.visible = c > H.exit - H.gap * 1.7
    if (kick > 0) stadium.shot(kick, v.copy(pos), pos)
    pos.y += hop.y
    if (stadium.group.visible) stadium.update(kick, pos, calm ? 0 : time, dt, calm)
    ball.position.copy(pos)
    ball.quaternion.setFromAxisAngle(v.set(0, 0, 1), -c / R).premultiply(dq.setFromAxisAngle(v.set(1, 0, 0), -9 * (1 - (1 - kick) ** 2))).multiply(spin)
    const out = smoothstep(kick, 0.02, 0.8) // the camera follows it through the wall
    hemi.color.copy(tint).lerp(floodSky, out)
    hemi.groundColor.copy(foyer).lerp(floodTurf, out)
    hemi.intensity = lerp(2.1, 2.4, out)
    hemi.position.set(0, lerp(0.35, 1, out), out - 1)
    sun.intensity = lerp(1.5, 3.2, out)
    scene.environmentIntensity = lerp(0.1, 0.35, out)
    look.set(c + H.lead, H.look, 0)
    cam.position.set(look.x, H.look + 0.35, H.dist)
    if (out > 0) {
      const goal = stadium.group.position
      cam.position.lerp(v.set(goal.x, 4.1, goal.z + view.box), out)
      look.lerp(v.set(goal.x, view.narrow ? 4.3 : 3.85, goal.z), out)
    }
    cam.lookAt(look)
    cinema.group.visible = cam.position.z > WALL_Z - 1
    sun.color.set('#ffdcb8').lerp(floodSky, out)
    sun.target.position.set(pos.x, 0, pos.z)
    sun.position.set(pos.x - 5, 11, pos.z + 12)
    return reel
  }

  /* ---------- ball in the air: the drop, and juggling ---------- */
  const hop = { y: calm ? 0 : 2.5, v: 0, free: calm, count: 0 }
  const spin = new THREE.Quaternion(), dq = new THREE.Quaternion(), rollQ = new THREE.Quaternion()
  const spinAxis = new THREE.Vector3(0.35, 1, 0.12).normalize()
  let spinRate = 1.5
  $('#kick').addEventListener('click', () => {
    const airborne = hop.y > 0.05
    hop.count = airborne ? hop.count + 1 : 1
    hop.v = 8.6
    hop.free = true
    spinAxis.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, -1).normalize()
    spinRate = 7
    const j = $('#juggle')
    if (hop.count > 1) { j.textContent = hop.count; j.classList.add('on') }
  })
  function flyBall(dt) {
    if (!hop.free) return
    if (hop.y > 0 || hop.v !== 0) {
      hop.v -= 19 * dt
      hop.y += hop.v * dt
      if (hop.y <= 0) {
        hop.y = 0
        hop.v = hop.v < -1.6 ? -hop.v * 0.5 : 0
        hop.count = 0
        spinRate *= 0.35
        $('#juggle').classList.remove('on')
      }
    } else spinRate = 0
  }

  /* ---------- intro: spin, push in, pull back ---------- */
  let phase = calm ? 'wait' : 'load', t = 0, shown = 0, rush = 1
  const hurry = () => { rush = 2.5 }
  if (!calm) for (const e of ['wheel', 'keydown', 'pointerdown', 'touchmove']) addEventListener(e, hurry, { once: true, passive: true })
  const goLive = () => {
    world.visible = true
    scene.background = new THREE.Color('#174d1c')
    body.classList.remove('loading')
    $('meta[name=theme-color]').content = '#1f6b27'
  }
  const goReady = () => {
    body.classList.add('ready')
    lenis?.start()
    lenis?.resize()
  }

  const pos = new THREE.Vector3(), look = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3()
  let clicked = false, tune = null, tuned = false
  let last = performance.now(), s = 0, time = 0, slow = 0, frames = 0, cut = 0, target = 0

  function frame(now) {
    requestAnimationFrame(frame)
    const raw = (now - last) / 1000
    const dt = Math.min(raw, 0.05)
    last = now
    time += dt
    lenis?.raf(now)

    /* where are we on the run */
    const run = Math.max(0, scrollY / view.ppu)
    const at = Math.min(run, END)
    const past = run - END // beyond the summit: shutter, then gallery
    if (calm) {
      // no travelling camera: cut between fixed views instead
      const n = stops.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a))
      if (n !== target) { target = n; cut = 0.14; $('#scene').classList.add('cut') }
      if (cut > 0 && (cut -= dt) <= 0) { s = target; $('#scene').classList.remove('cut') }
    } else s = at

    /* intro */
    let zoom = 0, settle = 1 // zoom: 0 resting, 1 lens against the leather
    if (phase === 'load') {
      shown = Math.min(loaded, shown + dt * 0.62 * rush)
      $('#count').textContent = Math.round(shown * 100)
      settle = 0
      if (shown >= 1 && (t += dt * rush) > 0.25) { phase = 'push'; t = 0 }
    } else if (phase === 'push') {
      t += (dt / 0.95) * rush
      zoom = easeIn(Math.min(t, 1))
      settle = 0
      if (t >= 1) { phase = 'pull'; t = 0; goLive() }
    } else if (phase === 'pull') {
      t += (dt / 1.9) * rush
      const k = easeOut(Math.min(t, 1))
      zoom = 1 - k
      settle = k
      if (t > 0.34) hop.free = true
      if (t >= 1) { phase = 'run'; goReady() }
    } else if (phase === 'wait' && loaded === 1) { phase = 'run'; goLive(); goReady() }

    /* ball */
    flyBall(dt)
    if (!calm || hop.y > 0) spin.premultiply(dq.setFromAxisAngle(spinAxis, spinRate * dt))
    ballAt(s, view.startX, pos)
    pos.y += hop.y
    ball.position.copy(pos)
    ball.quaternion.copy(roll(s, rollQ)).multiply(spin)

    /* camera: overhead enough to read the name, lower and closer through the cones */
    const drill = smoothstep(s, 17, 25) * (1 - smoothstep(s, 53, 63))
    const down = smoothstep(s, 68, 80)
    const hike = smoothstep(s, 119, 140), peak = smoothstep(s, 166, END - 1)
    const pitchA = degToRad(view.narrow ? lerp(54, 46, drill) - 6 * down : lerp(47, 35, drill) - 9 * down) - degToRad(lerp((view.narrow ? 17 : 13) * hike, view.narrow ? 37 : 30, peak))
    const yaw = degToRad(view.narrow ? 6 * down : -9 * drill + 11 * down) * (1 - hike) - degToRad(5 * hike * (1 - peak))
    const far = view.dist * lerp(1, 0.92, drill) * (1 + (view.narrow ? 0.12 : 0.24) * down) * lerp(1, view.narrow ? 1.5 : 1.75, peak)
    dir.set(Math.sin(yaw) * Math.cos(pitchA), Math.sin(pitchA), Math.cos(yaw) * Math.cos(pitchA))
    look.set(s + peak * (view.narrow ? 0.4 : 2.6), 0.2 + descent(s) + climb(s) + 1.5 * hike + (view.narrow ? 2.6 : 2.4) * peak, view.narrow ? lerp(1.0, 0.7, drill) : lerp(-0.35, -0.75, drill))
    if (settle < 1 || zoom > 0) {
      const half = degToRad(view.fov / 2)
      const rest = R / (0.3 * Math.tan(half) * Math.min(1, cam.aspect))
      const near = R * 1.22
      const d = phase === 'pull' ? lerp(near, far, settle) : lerp(rest, near, zoom)
      look.lerpVectors(pos, look, phase === 'pull' ? settle : 0)
      cam.position.copy(look).addScaledVector(dir, d)
    } else cam.position.copy(look).addScaledVector(dir, far)
    cam.lookAt(look)

    const wantInside = Boolean(cinema && phase === 'run' && (past - SHOT) * view.ppu > view.swap)
    if (wantInside !== inside) houseLights(wantInside)

    /* light travels with the camera, snapped to avoid crawling shadow edges */
    const lx = Math.round(look.x * 20) / 20
    const ly = Math.round(look.y * 20) / 20
    const dusk = smoothstep(s, 66, 112)
    const late = smoothstep(s, 122, 172)
    sunDir.lerpVectors(morning, evening, dusk).lerp(low, late)
    sun.color.lerpColors(warm, amber, dusk).lerp(ember, late)
    const reach = Math.round(lerp(13, 24, peak))
    if (reach !== sun.shadow.camera.right) {
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach * 0.77, bottom: -reach * 0.77 })
      sun.shadow.camera.updateProjectionMatrix()
    }
    sun.target.position.set(lx, ly, -1)
    sun.position.set(lx, ly, -1).addScaledVector(sunDir, 1.9)

    if (pitch) {
      pitch.u.uTime.value = calm ? 0 : time
      pitch.u.uCamX.value = look.x
      pitch.u.uBall.value.copy(pos)
      cones.update(pos)
      pitch.blades.visible = s < EDGE + 20
      cones.group.visible = s < EDGE
      stairs.group.visible = s > EDGE - 24 && s < COURT_X + 34
      trail.update(s, peak > 0)
      trail.u.uTime.value = calm ? 0 : time
      trail.sky.position.copy(cam.position)
    }
    if (inside) view.reel = sitDown(run, dt)
    // once the shutter has fired the view is a photograph, so stop drawing it
    const frozen = phase === 'run' && past > 0.6 && !(inside && run > view.door - view.w / view.ppu)
    if (!frozen || view.dirty) renderer.render(scene, cam)
    view.dirty = false
    if (phase === 'run') placeGallery(past, run)
    if (body.classList.contains('ready')) placeInterface()

    /* drop resolution if the machine can't keep up */
    if (phase === 'run' && raw < 0.2 && !frozen) {
      frames++
      slow += raw
      if (frames === 90) {
        const mean = slow / 90
        const setDpr = (v) => { dpr = v; renderer.setPixelRatio(v); renderer.setSize(view.w, view.h) }
        if (tune && mean > tune.mean * 0.9) { setDpr(tune.dpr); tune = null; tuned = true } // fewer pixels didn't help: put them back
        else if (!tuned && mean > 1 / 42 && dpr > 0.85) { tune = { mean, dpr }; setDpr(Math.max(0.85, dpr * 0.8)) }
        else tune = null
        frames = slow = 0
      }
    }
  }

  function placeGallery(past, run) {
    const fired = past > 0.6 && run < view.seat
    if (fired !== clicked) {
      clicked = fired
      if (fired && !calm && past < SHOT) $('#flash').animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 650, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
      body.classList.toggle('developed', fired)
    }
    body.classList.toggle('cinema', run >= view.seat)
    if (!fired) body.classList.remove('opening')
    const c = $('#scene').style, p = $('#print').style
    if (!fired) { if (c.transform) c.transform = ''; return }
    const ease = (k) => (calm ? Math.round(k) : k * k * (3 - 2 * k))
    const shrink = calm ? 1 : ease(clamp((past - 0.9) / (SHOT - 1.6), 0, 1))
    const open = ease(clamp((run - view.door) / (DIVE - 0.4), 0, 1))
    const slide = clamp((past - SHOT) * view.ppu, 0, view.stripW)
    body.classList.toggle('opening', open > 0)
    const small = shrink * (1 - open) // 0 fills the window, 1 is a print on the strip
    // the summit hangs at the left end of the strip, the cinema at the right end
    const home = inside ? view.w * (1 - view.print.k) - view.print.x + view.stripW - slide : view.print.x - slide
    const z = lerp(1, view.print.k, small), x = home * small, y = view.print.y * small
    const edge = lerp(0, view.narrow ? 9 : 14, small)
    c.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${z.toFixed(4)})`
    p.width = `${(view.w * z + edge * 2).toFixed(1)}px`
    p.height = `${(view.h * z + edge * 2).toFixed(1)}px`
    p.transform = `translate3d(${(x - edge).toFixed(1)}px, ${(y - edge).toFixed(1)}px, 0)`
    $('.strip').style.transform = `translate3d(${-slide.toFixed(1)}px, 0, 0)`
    $('#gallery').style.setProperty('--in', shrink.toFixed(3))
  }
  const screen = (x, y, z) => {
    v.set(x, y, z).project(cam)
    return [(v.x * 0.5 + 0.5) * view.w, (-v.y * 0.5 + 0.5) * view.h]
  }
  function placeInterface() {
    const stacked = view.w <= 760
    for (const b of boards) {
      const near = inside ? 99 : Math.abs(b.s - s)
      if (stacked) { b.el.classList.toggle('on', near < Math.min(b.range, 4)); continue }
      let [x, y] = screen(b.x, b.y ?? 0, b.z)
      const w = b.el.offsetWidth, h = b.el.offsetHeight
      const on = x > -w && x < view.w && near < 16
      b.el.classList.toggle('on', on)
      if (!on) continue
      if (b.above) y -= h
      y = clamp(y, 76, view.h - h - 24)
      b.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    }
    const seated = body.classList.contains('cinema')
    tickets.forEach((t, i) => {
      const H = cinema.H, on = seated && Math.abs(view.reel - (i + 1) * H.gap) < H.gap * 0.62
      t.classList.toggle('on', on)
      if (!on) return
      const [x, y] = screen(H.screenX(i + 1) + H.w / 2 - 0.45, H.y - H.h / 2 + 0.4, -5)
      t.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-100%, -100%)`
    })
    const shooting = seated && view.reel > cinema.H.exit + SHOOT * 0.3
    $('#contact').classList.toggle('on', seated && view.reel > cinema.H.exit + SHOOT * 0.8)
    const [bx, by] = screen(pos.x, pos.y, pos.z)
    const r = Math.max(26, (R / (cam.position.distanceTo(pos) * Math.tan(degToRad(view.fov / 2)))) * view.h * 0.5 * 1.1)
    const k = $('#kick').style
    k.width = k.height = `${(r * 2).toFixed(0)}px`
    k.transform = `translate3d(${(bx - r).toFixed(1)}px, ${(by - r).toFixed(1)}px, 0)`
    $('#juggle').style.transform = `translate3d(${(bx + r * 1.3).toFixed(1)}px, ${(by - r).toFixed(1)}px, 0)`
    for (const a of document.querySelectorAll('nav a')) {
      const here = a.dataset.s === 'hi' ? shooting : a.dataset.s === 'movies' ? seated && !shooting : seated ? false : a.dataset.s === '14' ? s > 8 && s < 57 : a.dataset.s === '66' ? s >= 57 && s < 123 : s >= 123
      if (here) a.setAttribute('aria-current', 'true')
      else a.removeAttribute('aria-current')
    }
  }
  requestAnimationFrame(frame)
  await Promise.all([document.fonts.load('100px Bungee', copy.NAME), document.fonts.load('500 17px "Schibsted Grotesk Variable"')])
  loaded = 0.3
  await pause()
  paint = makePaint()
  loaded = 0.55
  await pause()
  pitch = createPitch(paint, coarse ? 50000 : 95000)
  cones = createCones()
  steps = stairPaint(renderer.capabilities.maxTextureSize, view.narrow)
  stairs = createStairs(steps)
  trail = await createTrail(coarse ? 28000 : 68000)
  cinema = createCinema(view.narrow)
  stadium = createStadium(view.narrow, blades)
  scene.add(cinema.group, stadium.group)
  world.add(pitch.group, cones.group, stairs.group, trail.group)
  world.visible = false
  loaded = 0.75
  await pause()
  world.visible = true
  trail.update(COURT_X, true) // everything on, so it all compiles now rather than mid-scroll
  const compiled = renderer.compileAsync(scene, cam)
  world.visible = cinema.group.visible = stadium.group.visible = false
  layoutGallery()
  layoutGoal()
  await compiled
  view.ready = true
  loaded = 1
  if (import.meta.env.DEV) window.__run = { loadMs: Math.round(performance.now()), cam, renderer, view, get H() { return cinema.H }, get s() { return s }, get phase() { return phase }, get dpr() { return dpr }, hop }
}

// The camera follows an even slope while the ball bounces from step to step
function descent(s) {
  const k = (s - (EDGE - RUN / 2)) / RUN
  const soft = (x) => (x < -0.4 ? 0 : x > 0.4 ? x : (x + 0.4) ** 2 / 1.6) // rounds the corners
  return -RISE * (soft(k) - soft(k - STEPS - 1))
}

function skyEnvironment(renderer) {
  const scene = new THREE.Scene()
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 p; void main(){ vec3 d = normalize(p);
        vec3 c = mix(vec3(1.,.86,.68), vec3(.42,.62,.95), smoothstep(0.,.6,d.y));
        c = mix(vec3(.10,.22,.06), c, smoothstep(-.05,.05,d.y));
        c += vec3(9.,7.,4.5) * smoothstep(.93,.99,dot(d, normalize(vec3(-7.,6.4,3.4))));
        gl_FragColor = vec4(c,1.); }`,
    }))
  scene.add(dome)
  const pm = new THREE.PMREMGenerator(renderer)
  const tex = pm.fromScene(scene, 0.03).texture
  pm.dispose()
  return tex
}
