import * as THREE from 'three'
import { R } from './path.js'

// The last cinema screen is a hole in the wall. This is what stands behind it:
// a floodlit goal, a crowd, and the banner they raise when the ball goes in.
// The goal line is z = 0 here and the camera ends up on the +z side.

export const HELLO = 'Come say hi'
const TALL = 4.4 // crossbar height
const LIP = 1, FOOT = 2.4 // how deep the net is at the top and on the ground
const { clamp, lerp, smoothstep } = THREE.MathUtils

const NOISE = /* glsl */ `
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
`
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'

export function createStadium(narrow, count) {
  const wide = narrow ? 7.6 : 13
  const group = new THREE.Group()
  const u = {
    uTime: { value: 0 }, uCheer: { value: 0 }, uSince: { value: 0 }, uRise: { value: 0 },
    uBall: { value: new THREE.Vector3(0, 2, 20) }, uHit: { value: new THREE.Vector3() }, uPush: { value: 0 }, uShake: { value: 0 },
  }
  const shader = (o) => new THREE.ShaderMaterial({ ...o, uniforms: { ...u, ...o.uniforms } })

  /* ---------- turf: lit by four floodlights, so the ball throws four faint shadows ---------- */
  const TURF = NOISE + /* glsl */ `
    uniform vec3 uBall;
    float band(float d, float w){ float a = fwidth(d) + .001; return 1. - smoothstep(w - a, w + a, abs(d)); }
    float lines(vec2 p){
      float x = abs(p.x), l = band(p.y, .09);
      l = max(l, band(x - ${(wide * 0.8).toFixed(2)}, .08) * step(0., p.y) * step(p.y, 4.6));
      l = max(l, band(p.y - 4.6, .08) * step(x, ${(wide * 0.8).toFixed(2)}));
      return max(l, 1. - smoothstep(.2, .26, length(p - vec2(0., 9.))));
    }
    vec3 turf(vec2 p){
      vec3 c = mix(vec3(.022,.150,.045), vec3(.045,.235,.060), smoothstep(-.05, .05, sin(p.y * 3.14159 / 2.6)));
      return c * (.8 + .4 * n2(p * 1.3)) * (1.25 - .55 * smoothstep(4., 30., length(p - vec2(0., 3.))));
    }
    float shade(vec2 p){
      float k = 1.;
      for (int i = 0; i < 4; i++) {
        vec2 dir = normalize(vec2(i < 2 ? -1. : 1., mod(float(i), 2.) < .5 ? -.55 : .55));
        vec2 q = p - uBall.xz - dir * (uBall.y * .75);
        float along = dot(q, dir), across = dot(q, vec2(-dir.y, dir.x));
        k *= 1. - .30 * exp(-(along * along * .9 + across * across * 3.4) / (.5 + uBall.y * .25));
      }
      return k;
    }`
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shader({
    vertexShader: 'varying vec2 p; void main(){ vec4 w = modelMatrix * vec4(position,1.); p = w.xz - vec2(modelMatrix[3][0], 0.); p.y = w.z - uGoal; gl_Position = projectionMatrix * viewMatrix * w; }'.replace('varying', 'uniform float uGoal; varying'),
    fragmentShader: `varying vec2 p; ${TURF} void main(){ gl_FragColor = vec4(mix(turf(p) * (.55 + .75 * n2(p * vec2(17., 6.))) * (.8 + .4 * n2(p * vec2(41., 13.))), vec3(.75,.8,.74), lines(p)) * shade(p), 1.); ${OUT} }`,
    uniforms: { uGoal: { value: 0 } },
  }))
  group.add(ground)

  const blade = new THREE.InstancedBufferGeometry()
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 0, 1, 0], 3))
  const at = new Float32Array(count * 4)
  const reach = narrow ? 9 : 20
  for (let i = 0; i < count; i++) at.set([(Math.random() * 2 - 1) * reach, Math.random() ** 1.25 * 22 - 3, Math.random(), Math.random()], i * 4)
  blade.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4))
  blade.instanceCount = count
  const grass = new THREE.Mesh(blade, shader({
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec4 aAt; uniform float uTime; varying vec2 p; varying float vY; varying float vR; ${NOISE} uniform vec3 uBall;
      void main(){
        p = aAt.xy; vY = position.y; vR = aAt.w;
        float a = (aAt.z - .5) * 2.2, h = .13 + .12 * aAt.w;
        vec2 away = p - uBall.xz; float d = length(away);
        float press = smoothstep(${(R * 1.2).toFixed(2)}, .1, d) * smoothstep(${(R + 0.35).toFixed(2)}, ${R.toFixed(2)}, uBall.y);
        vec2 lean = (vec2(aAt.z, aAt.w) - .5) * .16 + (n2(p * .35 + uTime * .5) - .5) * .12;
        vec3 q = vec3(p.x + cos(a) * position.x * .034 + lean.x * vY, vY * h * (1. - .8 * press), p.y + sin(a) * position.x * .034 + lean.y * vY);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.);
      }`,
    fragmentShader: `varying vec2 p; varying float vY; varying float vR; ${TURF}
      void main(){ vec3 c = turf(p) * (.7 + .7 * vR) * mix(.6, 1.6, vY); c = mix(c, vec3(.8,.85,.78) * mix(.7, 1., vY), lines(p)); gl_FragColor = vec4(c * shade(p), 1.); ${OUT} }`,
  }))
  grass.frustumCulled = false
  group.add(grass)

  /* ---------- the goal ---------- */
  const white = new THREE.MeshBasicMaterial({ color: '#f1f1ec' }), steel = new THREE.MeshBasicMaterial({ color: '#8d97a3' })
  const bar = (a, b, r, m) => {
    const d = new THREE.Vector3().subVectors(b, a)
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length() + r, 14), m)
    o.position.copy(a).addScaledVector(d, 0.5)
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    group.add(o)
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  bar(V(-wide / 2, TALL, 0), V(wide / 2, TALL, 0), 0.12, white)
  for (const x of [-wide / 2, wide / 2]) {
    bar(V(x, 0, 0), V(x, TALL, 0), 0.12, white)
    bar(V(x, TALL, 0), V(x, TALL, -LIP), 0.04, steel)
    bar(V(x, TALL, -LIP), V(x, 0, -FOOT), 0.04, steel)
  }
  const slope = Math.hypot(TALL, FOOT - LIP)
  const depthAt = (y) => lerp(FOOT, LIP, y / TALL)
  const sheet = (nx, ny, f) => {
    const g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.getAttribute('position'), t = g.getAttribute('uv')
    for (let i = 0; i < p.count; i++) {
      const [x, y, z, a, b] = f(t.getX(i), t.getY(i))
      p.setXYZ(i, x, y, z)
      t.setXY(i, a, b)
    }
    return g
  }
  const net = shader({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 q; uniform vec3 uHit; uniform float uPush, uShake, uTime;
      void main(){
        q = uv; vec3 p = position;
        float d = distance(p, uHit);
        float held = smoothstep(0., .9, ${(wide / 2).toFixed(2)} - abs(p.x)) * smoothstep(0., .7, -p.z); // tied at the frame
        p.z -= held * uPush * exp(-d * d / 2.6);
        p.z += held * uShake * .22 * sin(d * 2.6 - uTime * 15.) * exp(-d * .32);
        p.y -= held * .1 * step(${(TALL - 0.01).toFixed(2)}, position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying vec2 q; void main(){
        vec2 g = q / .34, w = fwidth(g), d = abs(fract(g - .5) - .5);
        vec2 l = 1. - smoothstep(w * .5, w * 1.5, d);
        gl_FragColor = vec4(.93, .95, .95, max(l.x, l.y) * .62); ${OUT} }`,
  })
  const back = sheet(56, 34, (a, b) => {
    const l = b * (LIP + slope), x = (a - 0.5) * wide
    if (l < LIP) return [x, TALL, -l, x, l]
    const k = (l - LIP) / slope
    return [x, TALL * (1 - k), -lerp(LIP, FOOT, k), x, l]
  })
  group.add(new THREE.Mesh(back, net))
  for (const x of [-wide / 2, wide / 2]) group.add(new THREE.Mesh(sheet(6, 10, (a, b) => { const y = b * TALL, z = -a * depthAt(y); return [x, y, z, z, y] }), net))

  /* ---------- hoardings, crowd, sky ---------- */
  const paint = (w, h, draw) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d'))
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const ads = paint(1024, 128, (g) => {
    g.fillStyle = '#f4f3ec'; g.fillRect(0, 0, 512, 128)
    g.fillStyle = '#ffc21a'; g.fillRect(512, 0, 512, 128)
    g.fillStyle = '#17101c'; g.font = '84px Bungee'; g.textAlign = 'center'
    g.fillText('TANMAY', 256, 94); g.fillText('ATVA', 768, 94)
  })
  ads.wrapS = THREE.RepeatWrapping
  ads.repeat.x = 13
  const hoarding = new THREE.Mesh(new THREE.PlaneGeometry(120, 1.15), new THREE.MeshBasicMaterial({ map: ads, color: '#b9bcc4' }))
  hoarding.position.set(0, 0.57, -6)
  group.add(hoarding)

  const crowd = new THREE.Mesh(new THREE.PlaneGeometry(150, 26), shader({
    vertexShader: 'varying vec2 q; void main(){ q = uv * vec2(150., 26.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `varying vec2 q; uniform float uTime, uCheer; ${NOISE}
      void main(){
        vec3 c = vec3(.012,.014,.035);
        // three overlapping rows, nearest last
        for (int i = 2; i >= 0; i--) {
          float row = floor(q.y / .8) + float(i) - 1.;
          vec2 cell = vec2(floor(q.x / .62 + mod(row, 2.) * .5), row);
          float r = h21(cell), r2 = h21(cell + 7.3);
          float jump = uCheer * .3 * max(0., sin(uTime * (7. + r * 3.) + r2 * 6.28));
          vec2 p = vec2((fract(q.x / .62 + mod(row, 2.) * .5) - .5) * .62 + (r - .5) * .1, q.y - (row + .5) * .8 - jump);
          float head = 1. - smoothstep(.12, .15, length((p - vec2(0., .40)) * vec2(1., .72)));
          vec2 b = abs(p - vec2(0., -.22)) - vec2(.14, .32);
          float torso = 1. - smoothstep(.08, .11, length(max(b, 0.)));
          vec3 shirt = r2 < .42 ? vec3(.62,.10,.02) : r2 < .7 ? vec3(.42,.42,.38) : r2 < .85 ? vec3(.5,.32,.02) : vec3(.05,.08,.2);
          vec3 skin = mix(vec3(.10,.045,.025), vec3(.50,.28,.17), r);
          float lit = (.13 + .20 * r) * (1. - .55 * smoothstep(0., 22., q.y));
          c = mix(c, shirt * lit, torso);
          c = mix(c, skin * lit, head);
          float phone = step(.985, r) * step(.3, sin(uTime * .8 + r2 * 40.));
          c += vec3(.9,.95,1.) * phone * (1. - smoothstep(.02, .10, length(p - vec2(.12, .2))));
        }
        gl_FragColor = vec4(c, 1.); ${OUT} }`,
  }))
  crowd.position.set(0, 9.2, -19)
  crowd.rotation.x = -0.85
  group.add(crowd)
  const plinth = new THREE.Mesh(new THREE.PlaneGeometry(150, 3), new THREE.MeshBasicMaterial({ color: '#0b0d1c' }))
  plinth.position.set(0, 0.6, -10)
  group.add(plinth)

  const sky = new THREE.Mesh(new THREE.PlaneGeometry(420, 130), shader({
    vertexShader: 'varying float h; void main(){ h = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying float h; void main(){ gl_FragColor = vec4(mix(vec3(.05,.10,.24), vec3(.008,.012,.045), smoothstep(-10., 40., h)), 1.); ${OUT} }`,
  }))
  sky.position.set(0, 20, -42)
  group.add(sky)

  /* floodlights */
  const glare = new THREE.MeshBasicMaterial({
    color: '#cfe2ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75,
    map: paint(256, 256, (g) => {
      const s = g.createRadialGradient(128, 128, 0, 128, 128, 128)
      s.addColorStop(0, '#fff'); s.addColorStop(0.18, '#8a8a8a'); s.addColorStop(0.5, '#1d1d1d'); s.addColorStop(1, '#000')
      g.fillStyle = s; g.fillRect(0, 0, 256, 256)
    }),
  })
  const lamp = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
  const lampX = narrow ? 5.2 : 15.6, lampY = narrow ? 17.2 : 10.9
  for (const side of [-1, 1]) {
    bar(V(side * lampX, 0, -16), V(side * lampX, lampY, -16), 0.16, new THREE.MeshBasicMaterial({ color: '#1a2036' }))
    for (let i = 0; i < 8; i++) {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), lamp)
      l.position.set(side * lampX + ((i % 4) - 1.5) * 0.72, lampY + (i < 4 ? 0.36 : -0.36), -15.8)
      group.add(l)
    }
    const g = new THREE.Mesh(new THREE.PlaneGeometry(13, 10), glare)
    g.position.set(side * lampX, lampY, -15.6)
    g.renderOrder = 2
    group.add(g)
  }

  /* ---------- the banner ---------- */
  const [bw, bh, base] = narrow ? [9.6, 8.6, 5.9] : [21, 5, 5.5]
  const rows = narrow ? HELLO.toUpperCase().split(' ') : [HELLO.toUpperCase()]
  const cloth = paint(2048, Math.round((2048 * bh) / bw), (g) => {
    const { width: w, height: h } = g.canvas
    g.fillStyle = '#ff4b12'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#f4f3ec'
    const m = w * 0.045, tall = (h - m * (rows.length + 1)) / rows.length
    rows.forEach((text, i) => {
      g.save()
      g.font = '400px Bungee'
      const s = g.measureText(text), tw = s.actualBoundingBoxLeft + s.actualBoundingBoxRight, th = s.actualBoundingBoxAscent + s.actualBoundingBoxDescent
      // short words keep their shape instead of stretching the full width
      const sy = tall / th, sx = Math.min((w - m * 2) / tw, sy * 1.25)
      g.translate(m, m + i * (tall + m))
      g.scale(sx, sy)
      g.fillText(text, s.actualBoundingBoxLeft, s.actualBoundingBoxAscent)
      g.restore()
    })
  })
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh, 60, 16), shader({
    side: THREE.DoubleSide,
    uniforms: { uMap: { value: cloth } },
    vertexShader: /* glsl */ `varying vec2 q; varying float vS; uniform float uTime, uRise;
      void main(){
        q = uv; vec3 p = position;
        float t = p.x * .75 + p.y * .4 - uTime * 2.1;
        float loose = 1. + 2.2 * (1. - uRise);
        p.z += .22 * loose * sin(t); vS = cos(t);
        p.y += .10 * loose * sin(p.x * .6 + uTime * 1.6) - (1. - uRise) * .8 * cos(p.x * .35);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying vec2 q; varying float vS; uniform sampler2D uMap;
      void main(){ gl_FragColor = vec4(texture2D(uMap, q).rgb * (.93 + .07 * vS), 1.);\n#include <colorspace_fragment>\n }`,
  }))
  banner.position.z = -8
  group.add(banner)

  /* ---------- ticker tape ---------- */
  const N = narrow ? 160 : 380
  const paper = new THREE.InstancedBufferGeometry()
  paper.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.6, 0, 1, -0.6, 0, 1, 0.6, 0, -1, 0.6, 0], 3))
  paper.setIndex([0, 1, 2, 0, 2, 3])
  const seeds = new Float32Array(N * 4)
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
  paper.setAttribute('aR', new THREE.InstancedBufferAttribute(seeds, 4))
  paper.instanceCount = N
  const tape = new THREE.Mesh(paper, shader({
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec4 aR; uniform float uSince; varying vec3 vC;
      void main(){
        float fall = uSince * (2.4 + aR.w) - aR.y * 11.;       // each piece waits its turn, then falls once
        float y = 14. - fall, live = step(0., fall) * step(0., y);
        float a = uSince * (2. + 4. * aR.z) + aR.x * 6.28;
        vec3 p = position * .11 * live;
        p.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.yz;
        p.xy = mat2(cos(a*.6), -sin(a*.6), sin(a*.6), cos(a*.6)) * p.xy;
        p += vec3((aR.x - .5) * ${narrow ? '14.' : '34.'} + sin(a * .5) * .6, y, -7. + aR.z * 14.);
        vC = (aR.w < .4 ? vec3(1.,.09,.01) : aR.w < .75 ? vec3(.9,.9,.84) : vec3(1.,.54,.02)) * (.75 + .25 * cos(a));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); ${OUT} }`,
  }))
  tape.frustumCulled = false
  group.add(tape)

  /* ---------- where things are ---------- */
  const target = V(wide * 0.27, 3.05, 0)
  target.z = -depthAt(target.y) - 0.35 // the ball carries the net back with it
  u.uHit.value.set(target.x, target.y, -depthAt(target.y))
  const HIT = 0.56 // how far through the shot the ball meets the net
  const start = V(0, 0, 0)

  // Move the goal so the final camera always stands clear of the cinema wall
  const place = (x, dist, wall) => {
    group.position.set(x, 0, wall - 5 - dist)
    const front = -group.position.z + wall - 1.2, rear = -11
    ground.scale.set(170, 1, front - rear)
    ground.position.set(0, 0, (front + rear) / 2)
    ground.material.uniforms.uGoal.value = group.position.z
  }

  // k runs from 0 (ball on the seat at `from`) to 1 (ball at rest in the net). Writes a world position.
  const shot = (k, from, out) => {
    start.copy(from).sub(group.position)
    if (k < HIT) {
      const f = k / HIT
      out.lerpVectors(start, target, f)
      out.y += 7.6 * f * (1 - f)
      out.x += (narrow ? 0.7 : 2.2) * Math.sin(Math.PI * f) * f // bends towards the far post
    } else {
      const f = clamp((k - HIT) / 0.3, 0, 1)
      out.copy(target)
      out.z += 0.75 * smoothstep(f, 0, 0.6)
      out.x -= 0.5 * f
      const drop = target.y - R
      out.y = R + (f < 0.55 ? drop * (1 - (f / 0.55) ** 2) : 0.55 * Math.sin(Math.PI * clamp((f - 0.55) / 0.45, 0, 1)))
    }
    u.uPush.value = 0.9 * smoothstep(k, HIT - 0.03, HIT) * (1 - smoothstep(k, HIT, HIT + 0.17))
    return out.add(group.position)
  }

  let scored = false, shake = 0
  const update = (k, ball, time, dt, still) => {
    const goal = k >= HIT
    if (goal !== scored) { scored = goal; shake = goal ? 1 : 0; u.uSince.value = 0 }
    shake *= Math.exp(-2.1 * dt)
    u.uShake.value = still ? 0 : shake
    u.uTime.value = time
    u.uCheer.value = still ? 0 : lerp(u.uCheer.value, goal ? 1 : 0, 1 - Math.exp(-3 * dt))
    if (goal) u.uSince.value += dt
    tape.visible = goal && !still
    const up = smoothstep(k, HIT + 0.03, 0.93)
    u.uRise.value = up
    banner.position.y = lerp(-bh / 2 - 1.6, base + bh / 2, 1 - (1 - up) ** 2)
    u.uBall.value.copy(ball).sub(group.position)
  }
  const dispose = () => { cloth.dispose(); group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose() } }) }
  return { group, place, shot, update, dispose }
}
