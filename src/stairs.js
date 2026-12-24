import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { EDGE, RUN, RISE, STEPS, COURT_X, COURT_Y, stepX } from './path.js'
import { STEPS as COPY } from './content.js'
import { word, paintTexture } from './pitch.js'

const X1 = COURT_X, ZH = 6
const FRONT = 3.3 // near side of the staircase, where its profile shows
const BACK = -45

export function stairPaint(maxSize, narrow) {
  const W = Math.min(narrow ? 4096 : 8192, maxSize)
  const k = W / (X1 - EDGE)
  const c = document.createElement('canvas')
  c.width = W
  c.height = Math.round(k * ZH * 2)
  const g = c.getContext('2d')
  g.fillRect(0, 0, c.width, c.height)
  g.setTransform(k, 0, 0, k, -EDGE * k, ZH * k)
  g.fillStyle = '#fff'
  for (let i = 0; i < STEPS; i++) if (COPY[i]) word(g, COPY[i].word, stepX(i), -3.5, 0, narrow ? 4.7 : 6.9)
  return paintTexture(c)
}

const NOISE = /* glsl */ `
  varying vec3 vW; varying vec3 vWN;
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  vec2 face(){ vec3 n = abs(vWN); return n.y > .7 ? vW.xz : (n.x > n.z ? vW.zy : vW.xy); }`

function surface(params, uniforms, colour) {
  const m = new THREE.MeshStandardMaterial(params)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position,1.)).xyz; vWN = mat3(modelMatrix) * normal;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE + '\nuniform sampler2D uPaint;')
      .replace('#include <color_fragment>', colour)
  }
  m.customProgramCacheKey = () => colour
  return m
}

export function createStairs(paint) {
  const group = new THREE.Group()
  const u = { uPaint: { value: paint } }

  // running-track rubber: pressed granules, white line paint with a little wear
  const track = surface({ roughness: 0.92, envMapIntensity: 0.7 }, u, /* glsl */ `
    vec2 q = face();
    float grain = n2(q * 34.);
    vec3 c = vec3(.40,.034,.014) * (.72 + .5 * grain) * (.9 + .2 * n2(q * .9));
    c = mix(c, vec3(.17,.02,.015), step(.8, n2(q * 27. + 9.)) * .55);
    float top = step(.9, vWN.y);
    vec2 uv = vec2((vW.x - ${EDGE.toFixed(1)}) / ${(X1 - EDGE).toFixed(1)}, (${ZH.toFixed(1)} - vW.z) / ${(ZH * 2).toFixed(1)});
    float p = (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) ? texture2D(uPaint, uv).r : 0.;
    float along = mod(vW.x - ${EDGE.toFixed(1)}, ${RUN.toFixed(1)});
    float nose = smoothstep(${(RUN - 0.4).toFixed(2)}, ${(RUN - 0.38).toFixed(2)}, along) * step(${EDGE.toFixed(1)}, vW.x);
    p = max(smoothstep(.42, .58, p + (grain - .5) * .22), nose) * top;
    diffuseColor.rgb = mix(c, vec3(.86,.85,.78) * (.86 + .2 * grain), p * (.88 + .12 * step(.12, grain)));`)

  const box = (x0, x1, y, z0, z1, mat) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, y - COURT_Y + 1, z1 - z0, 3, 0.07), mat)
    m.position.set((x0 + x1) / 2, (y + COURT_Y - 1) / 2, (z0 + z1) / 2)
    m.castShadow = m.receiveShadow = true
    group.add(m)
  }
  for (let i = 0; i < STEPS; i++) box(EDGE + i * RUN - 0.2, EDGE + (i + 1) * RUN, -(i + 1) * RISE, BACK, FRONT, track)
  box(EDGE - 60, EDGE - 0.02, -0.04, BACK, 60, track) // the bank the pitch sits on

  const chalk = new THREE.MeshStandardMaterial({ color: '#efeee6', roughness: 0.6 })
  const kerb = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.3, 60 - BACK, 3, 0.05), chalk)
  kerb.position.set(EDGE - 0.18, -0.06, (60 + BACK) / 2)
  kerb.castShadow = kerb.receiveShadow = true
  group.add(kerb)

  // handrail along the far side
  const tube = (a, b, r) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 16), chalk)
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    m.castShadow = true
    group.add(m)
  }
  const rz = -5.3, tall = 2.9
  const pt = (x, y) => new THREE.Vector3(x, y, rz)
  const railY = (i) => -(i + 1) * RISE + tall
  const slope = (x) => railY((x - EDGE) / RUN - 0.5)
  const xa = stepX(-1) + 3.6, xb = stepX(STEPS) - 3.6
  for (const drop of [0, 1.1]) tube(pt(xa, slope(xa) - drop), pt(xb, slope(xb) - drop), drop ? 0.06 : 0.11)
  for (let i = 0; i < STEPS; i++) tube(pt(stepX(i), -(i + 1) * RISE - 0.1), pt(stepX(i), railY(i)), 0.09)
  tube(pt(stepX(-1) + 3.6, -0.1), pt(stepX(-1) + 3.6, slope(stepX(-1) + 3.6)), 0.09)
  tube(pt(stepX(STEPS) - 3.6, COURT_Y - 0.1), pt(stepX(STEPS) - 3.6, slope(stepX(STEPS) - 3.6)), 0.09)


  return { group, u }
}
