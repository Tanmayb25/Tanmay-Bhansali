import * as THREE from 'three'
import { CONES, CONE_Z } from './path.js'

export function createCones() {
  const orange = new THREE.MeshStandardMaterial({ color: '#ff4b12', roughness: 0.55 })
  const white = new THREE.MeshStandardMaterial({ color: '#f4f3ec', roughness: 0.5 })
  const at = (y) => 0.47 - (y - 0.1) * 0.262 // radius of the cone wall at height y
  const wall = (a, b, grow = 0) =>
    new THREE.LatheGeometry([new THREE.Vector2(at(a) + grow, a), new THREE.Vector2(at(b) + grow, b)], 48)
  const body = new THREE.LatheGeometry(
    [[0.52, 0.08], [0.47, 0.13], [at(1.5), 1.5], [at(1.5) - 0.02, 1.535], [at(1.5) - 0.05, 1.53], [at(1.5) - 0.06, 1.3]].map((p) => new THREE.Vector2(...p)), 48)
  const sq = new THREE.Shape(), h = 0.62, r = 0.14
  sq.moveTo(-h + r, -h).lineTo(h - r, -h).quadraticCurveTo(h, -h, h, -h + r).lineTo(h, h - r).quadraticCurveTo(h, h, h - r, h)
    .lineTo(-h + r, h).quadraticCurveTo(-h, h, -h, h - r).lineTo(-h, -h + r).quadraticCurveTo(-h, -h, -h + r, -h)
  const base = new THREE.ExtrudeGeometry(sq, { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }).rotateX(-Math.PI / 2)
  const band = wall(0.72, 1.08, 0.006)

  const group = new THREE.Group()
  const items = CONES.map((x, i) => {
    const g = new THREE.Group()
    for (const [geo, m] of [[body, orange], [base, orange], [band, white]]) {
      const mesh = new THREE.Mesh(geo, m)
      mesh.castShadow = mesh.receiveShadow = true
      g.add(mesh)
    }
    g.position.set(x, 0.12, CONE_Z)
    g.rotation.y = [0.2, -0.35, 0.1, 0.5, -0.15][i % 5]
    group.add(g)
    return g
  })
  // cones flinch away as the ball brushes past
  const update = (ball) => {
    for (const c of items) {
      const dx = c.position.x - ball.x, dz = c.position.z - ball.z
      const d = Math.hypot(dx, dz)
      const k = Math.max(0, 1 - Math.abs(d - 1.5) / 0.9) * 0.1 * (d < 2.4 ? 1 : 0)
      c.rotation.x = (dz / d) * k
      c.rotation.z = (-dx / d) * k
    }
  }
  return { group, update }
}
