<script setup lang="ts">
import { inject } from 'vue'
import { useLoop } from '@tresjs/core'
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial } from 'three'
import { SIM_KEY } from '../composables/simKey'

/**
 * Asymmetrische spinnaker met drie vaste/​bewegende hoeken (alles in het
 * BOOTFRAME, dus dit component hangt direct in de heel-groep):
 *   - kop  : aan de masttop          (vast, prop `head`)
 *   - tack : aan de bowsprit-punt     (vast, prop `tack`)
 *   - clew : zwaait zo dat de VOET (tack→clew) ⊥ op de schijnbare wind staat,
 *            naar lij; het doek bolt van de wind WEG (benedenwinds).
 *
 * De voet en clew worden elke frame herberekend uit de schijnbare wind.
 */
const sim = inject(SIM_KEY)!

const props = withDefaults(
  defineProps<{
    head?: [number, number, number]
    tack?: [number, number, number]
    footLen?: number
    bulge?: number
  }>(),
  { head: () => [0.9, 9, 0], tack: () => [4.3, 0.5, 0], footLen: 4.6, bulge: 1.7 },
)

const NA = 18 // kop → voet
const NB = 18 // tack → clew (over de voet)
const vcount = (NA + 1) * (NB + 1)
const positions = new Float32Array(vcount * 3)
const colors = new Float32Array(vcount * 3)
const aGrid = new Float32Array(vcount)
const bGrid = new Float32Array(vcount)
const indices: number[] = []

let k = 0
for (let i = 0; i <= NA; i++) {
  const a = i / NA
  for (let j = 0; j <= NB; j++) {
    aGrid[k] = a
    bGrid[k] = j / NB
    colors[k * 3] = 0.95
    colors[k * 3 + 1] = 0.3 + 0.5 * a
    colors[k * 3 + 2] = 0.35 + 0.25 * (1 - a)
    k++
  }
}
for (let i = 0; i < NA; i++) {
  for (let j = 0; j < NB; j++) {
    const p = i * (NB + 1) + j
    const q = p + 1
    const r = p + (NB + 1)
    const s = r + 1
    indices.push(p, r, q, q, r, s)
  }
}

const geometry = new BufferGeometry()
geometry.setAttribute('position', new BufferAttribute(positions, 3))
geometry.setAttribute('color', new BufferAttribute(colors, 3))
geometry.setIndex(indices)

const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide })
const mesh = new Mesh(geometry, material)
mesh.castShadow = true
mesh.visible = false

let t = 0
const { onBeforeRender } = useLoop()
onBeforeRender(({ delta }) => {
  const d = sim.diagnostics.value
  mesh.visible = sim.spinnaker.value && !!d
  if (!mesh.visible || !d) return
  t += delta

  // Schijnbare wind naar het bootframe (boeg = +x, lij/​bakboord = +z).
  const h = sim.view.heading
  const cosh = Math.cos(h)
  const sinh = Math.sin(h)
  const wbx = d.apparentWind.x * cosh + d.apparentWind.y * sinh
  const wbz = -d.apparentWind.x * sinh + d.apparentWind.y * cosh
  const wlen = Math.hypot(wbx, wbz) || 1
  const dwx = wbx / wlen // benedenwindse richting (waar de wind heen waait)
  const dwz = wbz / wlen

  // Voet ⊥ wind, clew naar lij: kies de loodrechte richting aan de lij-kant.
  const leeSign = wbz >= 0 ? 1 : -1
  let ddx = -dwz
  let ddz = dwx
  if ((ddz >= 0 ? 1 : -1) !== leeSign) {
    ddx = dwz
    ddz = -dwx
  }

  const Hd = props.head
  const T = props.tack
  // Clew: vanaf de tack, ⊥ op de wind, iets omhoog.
  const Cx = T[0] + props.footLen * ddx
  const Cy = T[1] + 0.5
  const Cz = T[2] + props.footLen * ddz

  const pos = geometry.getAttribute('position') as BufferAttribute
  for (let n = 0; n < vcount; n++) {
    const a = aGrid[n]
    const b = bGrid[n]
    // Voetpunt tussen tack en clew, dan interpoleren naar de kop.
    const fx = T[0] + b * (Cx - T[0])
    const fy = T[1] + b * (Cy - T[1])
    const fz = T[2] + b * (Cz - T[2])
    let x = Hd[0] + a * (fx - Hd[0])
    let y = Hd[1] + a * (fy - Hd[1])
    let z = Hd[2] + a * (fz - Hd[2])
    // Opbolling benedenwinds (van de wind weg): max in het hart van het doek.
    const billow = props.bulge * Math.sin(Math.PI * a) * Math.sin(Math.PI * b) * (1 + 0.1 * Math.sin(t * 1.5))
    x += dwx * billow
    z += dwz * billow
    pos.setXYZ(n, x, y, z)
  }
  pos.needsUpdate = true
  geometry.computeVertexNormals()
})
</script>

<template>
  <primitive :object="mesh" />
</template>
