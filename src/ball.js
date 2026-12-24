import * as THREE from 'three'
import { R } from './path.js'

// 32-panel football. Panels are computed per pixel, so it stays sharp when the camera dives in.
function panels() {
  const ico = new THREE.IcosahedronGeometry(1, 0).getAttribute('position')
  const pent = [], hex = []
  const v = new THREE.Vector3()
  for (let i = 0; i < ico.count; i++) {
    v.fromBufferAttribute(ico, i).normalize()
    if (!pent.some((p) => p.distanceTo(v) < 0.01)) pent.push(v.clone())
  }
  for (let i = 0; i < ico.count; i += 3) {
    const c = new THREE.Vector3()
    for (let j = 0; j < 3; j++) c.add(v.fromBufferAttribute(ico, i + j))
    hex.push(c.normalize())
  }
  // scale normals by 1/(face distance) of a truncated icosahedron
  return [
    ...pent.map((p) => new THREE.Vector4(p.x, p.y, p.z, 2.26728 / 2.32744)),
    ...hex.map((p) => new THREE.Vector4(p.x, p.y, p.z, 1)),
  ]
}

export function createBall() {
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 })
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPanels = { value: panels() }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vObj;
        uniform vec4 uPanels[32];
        uniform mat3 normalMatrix;
        float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float n3(vec3 p){
          vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
        }
        vec2 panel(vec3 d){ // x: distance to seam, y: 1 on pentagons
          float a = -9., b = -9., t = 0.;
          for (int i = 0; i < 32; i++) {
            float v = dot(d, uPanels[i].xyz) * uPanels[i].w;
            if (v > a) { b = a; a = v; t = i < 12 ? 1. : 0.; } else if (v > b) b = v;
          }
          return vec2(a - b, t);
        }
        float relief(vec3 d){
          float e = panel(d).x;
          return .03 * (1. - exp(-e * 22.)) + .0011 * n3(d * 95.);
        }`)
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 bd = normalize(vObj);
        vec2 pn = panel(bd);
        float seam = smoothstep(.004, .016, pn.x);
        vec3 leather = mix(vec3(.90,.89,.85), vec3(.018,.021,.024), pn.y);
        float dirt = smoothstep(.52, .86, n3(bd*3.1) * .65 + n3(bd*14.) * .4);
        leather = mix(leather, vec3(.36,.36,.17), dirt * .32 * (1. - pn.y*.6));
        diffuseColor.rgb = mix(vec3(.05,.05,.045), leather, seam);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 t = normalize(cross(bd, abs(bd.y) < .9 ? vec3(0,1,0) : vec3(1,0,0)));
          vec3 bt = cross(bd, t);
          float e = .004, h0 = relief(bd);
          float hx = (relief(normalize(bd + t*e)) - h0) / e;
          float hy = (relief(normalize(bd + bt*e)) - h0) / e;
          normal = normalize(normalMatrix * normalize(bd - (t*hx + bt*hy) * 1.1));
        }`)
  }
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), mat)
  mesh.castShadow = true
  return mesh
}
