import * as THREE from 'three'
import { R, TITLE_X, AFTER_X, EDGE, ballAt } from './path.js'
import { NAME } from './content.js'

const X0 = -14, X1 = 82, ZH = 7 // area covered by the paint map

// letters stretched along the ground, as road and pitch markings are, so they read upright
export function word(g, text, cx, zTop, zBottom, width) {
  g.save()
  g.font = '100px Bungee'
  const m = g.measureText(text)
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
  g.translate(cx - width / 2, zTop)
  g.scale(width / w, (zBottom - zTop) / h)
  g.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent)
  g.restore()
}

export function paintTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas)
  t.format = THREE.RedFormat
  t.anisotropy = 8
  return t
}

// White line paint, drawn once to a canvas and read by both the soil and every blade of grass.
export function paintMap(maxSize, { nameWidth, nameX, startX, narrow }) {
  const W = Math.min(8192, maxSize)
  const k = W / (X1 - X0)
  const c = document.createElement('canvas')
  c.width = W
  c.height = Math.round(k * ZH * 2)
  const g = c.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.setTransform(k, 0, 0, k, -X0 * k, ZH * k)
  g.fillStyle = g.strokeStyle = '#fff'

  word(g, NAME, nameX, -3.9, 0.35, nameWidth)
  const w2 = narrow ? 5 : 9
  word(g, '9 TO 5', TITLE_X, -3.7, -0.3, w2)
  word(g, 'AFTER', AFTER_X, -4.6, -2.2, narrow ? 4.6 : 8)
  word(g, 'HOURS', AFTER_X, -1.8, 0.6, narrow ? 4.6 : 8)

  // kick-off spot, touchline, and the drill drawn as a coach would
  const p = new THREE.Vector3()
  ballAt(0, startX, p)
  g.beginPath(); g.arc(p.x, p.z, 0.3, 0, 7); g.fill()
  g.fillRect(X0, -5.7, X1 - X0, 0.17)
  g.lineWidth = 0.17
  g.setLineDash([0.7, 0.5])
  g.beginPath()
  for (let s = 20.5; s < 56; s += 0.1) { ballAt(s, startX, p); g.lineTo(p.x, p.z) }
  g.stroke()

  return paintTexture(c)
}

const GLSL = /* glsl */ `
  uniform sampler2D uPaint;
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float paintAt(vec2 p){
    vec2 uv = vec2((p.x - ${X0.toFixed(1)}) / ${(X1 - X0).toFixed(1)}, (${ZH.toFixed(1)} - p.y) / ${(ZH * 2).toFixed(1)});
    if (uv.y < 0. || uv.y > 1. || uv.x < 0. || uv.x > 1.) return 0.;
    return texture2D(uPaint, uv).r;
  }
  vec3 turf(vec2 p){
    float stripe = smoothstep(-.06, .06, sin(p.x * 3.14159 / 3.5));
    vec3 c = mix(vec3(.030,.160,.030), vec3(.060,.245,.040), stripe);
    return c * (.82 + .36 * n2(p * 1.3)) ;
  }
`

export function createPitch(paint, count) {
  const u = {
    uPaint: { value: paint },
    uTime: { value: 0 },
    uCamX: { value: 0 },
    uBall: { value: new THREE.Vector3() },
  }
  const group = new THREE.Group()

  const soilMat = new THREE.MeshLambertMaterial()
  soilMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position,1.)).xz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vP;' + GLSL)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(turf(vP) * .55, vec3(.62,.66,.55), paintAt(vP) * .85);')
  }
  const soil = new THREE.Mesh(new THREE.PlaneGeometry(160, 120), soilMat)
  soil.rotation.x = -Math.PI / 2
  soil.position.x = EDGE - 0.3 - 80
  soil.receiveShadow = true
  group.add(soil)

  // grass: one patch of blades that wraps around the camera as it travels
  const PW = 38, Z0 = -13, Z1 = 6.5
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -0.75, 0.55, 0, 0.75, 0.55, 0, 0, 1, 0], 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4])
  const off = new Float32Array(count * 2), rnd = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    off[i * 2] = Math.random() * PW
    off[i * 2 + 1] = Z0 + Math.random() * (Z1 - Z0)
    for (let j = 0; j < 4; j++) rnd[i * 4 + j] = Math.random()
  }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2))
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 4))
  geo.instanceCount = count

  const bladeMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  bladeMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec2 aOff; attribute vec4 aRnd;
        uniform float uTime, uCamX; uniform vec3 uBall;
        varying vec3 vTint;` + GLSL)
      .replace('#include <begin_vertex>', /* glsl */ `
        vec2 b = aOff;
        b.x += floor((uCamX - b.x) / ${PW.toFixed(1)} + .5) * ${PW.toFixed(1)};
        float y = position.y;
        float ang = (aRnd.x - .5) * 2.2;
        float hgt = (.12 + .11 * aRnd.y) * step(b.x, ${(EDGE - 0.34).toFixed(2)});
        vec2 lean = (aRnd.zw - .5) * .16;
        float w = n2(b * .35 + vec2(uTime * .55, uTime * .2)) - .5;
        lean += vec2(w * .13, w * .05);
        vec2 away = b - uBall.xz;
        float dist = length(away);
        float press = smoothstep(${(R * 1.15).toFixed(3)}, ${(R * 0.25).toFixed(3)}, dist) * smoothstep(${(R + 0.35).toFixed(3)}, ${R.toFixed(3)}, uBall.y);
        lean += away / max(dist, .001) * press * .2;
        hgt *= 1. - .8 * press;
        float wid = .030 * (.8 + .5 * aRnd.z) * step(.001, hgt);
        vec3 transformed = vec3(b.x + cos(ang)*position.x*wid + lean.x*y*y, y*hgt, b.y + sin(ang)*position.x*wid + lean.y*y*y);
        float pt = paintAt(b);
        pt = smoothstep(.25, .7, pt + (aRnd.w - .5) * .35) * (.80 + .2 * step(.09, aRnd.x));
        vec3 g = turf(b) * (.75 + .6 * aRnd.w) * mix(.5, 1.45, y);
        g += vec3(.05,.05,.0) * y * aRnd.y;
        vTint = mix(g, vec3(.90,.91,.84) * mix(.62, 1., y), pt);`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
  }
  const blades = new THREE.Mesh(geo, bladeMat)
  blades.frustumCulled = false
  blades.receiveShadow = true
  group.add(blades)
  return { group, u, blades }
}
