<script setup lang="ts">
import { inject, onMounted } from 'vue'
import { useLoop } from '@tresjs/core'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three'
import { SIM_KEY } from '../composables/simKey'

const sim = inject(SIM_KEY)!

// Parametrisch zeil — bruikbaar als grootzeil én (kleiner) als fok.
const props = withDefaults(
  defineProps<{
    /** Lengte voetlijk (langs de giek, naar achter = −x). */
    boomLen?: number
    /** Hoogte voorlijk (langs de mast). */
    sailH?: number
    /** Hoogte van de voet boven de oorsprong van de groep. */
    footY?: number
    /** Toon het mixx-logo (alleen zinvol op het grootzeil). */
    showLogo?: boolean
    /** Toon tell-tales. */
    telltales?: boolean
  }>(),
  { boomLen: 3.2, sailH: 4.4, footY: 0.95, showLogo: true, telltales: true },
)

const BOOM_LEN = props.boomLen
const SAIL_H = props.sailH
const FOOT_Y = props.footY
const NU = 16 // segmenten langs de koorde (voorlijk → achterlijk)
const NV = 18 // segmenten in de hoogte (voet → top)

const CAMBER = 0.42 * (BOOM_LEN / 3.2) // welving schaalt mee met de zeilgrootte
const FLAP_AMP = 0.6 // amplitude van het klapperen bij volledige luff

// --- Geometrie van het driehoekige grootzeil --------------------------------
// Lokaal frame: voorlijk (luff) op x=0 langs de mast; het zeil strekt naar
// achter (−x) en omhoog (+y). Op hoogtefractie v loopt het achterlijk van de
// klauw (x = −BOOM_LEN bij de voet) naar de top (x = 0), dus een driehoek.
const geometry = new BufferGeometry()
const vertexCount = (NU + 1) * (NV + 1)
const positions = new Float32Array(vertexCount * 3)
const uvs = new Float32Array(vertexCount * 2)
const indices: number[] = []

// `base` houdt de ongedeformeerde (platte) posities bij; elke frame vervormen we.
const baseX = new Float32Array(vertexCount)
const baseY = new Float32Array(vertexCount)
const uGrid = new Float32Array(vertexCount)
const vGrid = new Float32Array(vertexCount)

let idx = 0
for (let j = 0; j <= NV; j++) {
  const v = j / NV
  for (let i = 0; i <= NU; i++) {
    const u = i / NU
    const leechX = -BOOM_LEN * (1 - v) // x van het achterlijk op deze hoogte
    const x = u * leechX
    const y = FOOT_Y + v * SAIL_H
    baseX[idx] = x
    baseY[idx] = y
    uGrid[idx] = u
    vGrid[idx] = v
    positions[idx * 3] = x
    positions[idx * 3 + 1] = y
    positions[idx * 3 + 2] = 0
    // UV: hele textuur over het zeil; logo plaatsen we in het canvas zelf.
    uvs[idx * 2] = u
    uvs[idx * 2 + 1] = v
    idx++
  }
}

for (let j = 0; j < NV; j++) {
  for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i
    const b = a + 1
    const c = a + (NU + 1)
    const d = c + 1
    indices.push(a, c, b, b, c, d)
  }
}

geometry.setAttribute('position', new BufferAttribute(positions, 3))
geometry.setAttribute('uv', new BufferAttribute(uvs, 2))
geometry.setIndex(indices)
geometry.computeVertexNormals()

const material = new MeshStandardMaterial({
  color: '#fcfcfc',
  roughness: 0.85,
  metalness: 0.0,
  side: DoubleSide,
})

const sailMesh = new Mesh(geometry, material)
sailMesh.castShadow = true

// --- Tell-tales --------------------------------------------------------------
// Korte lintjes vlak achter het voorlijk, aan beide zijden, op drie hoogtes.
// Bij een gevuld zeil stromen ze rustig naar achter; bij luff fladderen ze.
const telltaleGroup = new Group()
interface Telltale {
  mesh: Mesh
  v: number
  sign: number // +1 / −1: welke zijde van het zeil
  phase: number
}
const telltales: Telltale[] = []
const ttHeights = props.telltales ? [0.32, 0.55, 0.78] : []
let ttPhase = 0
for (const v of ttHeights) {
  for (const sign of [1, -1]) {
    const g = new PlaneGeometry(0.5, 0.05)
    // verschuif zodat het lintje vanaf het bevestigingspunt naar achter (−x) wijst
    g.translate(-0.25, 0, 0)
    const m = new MeshStandardMaterial({
      color: sign > 0 ? '#22c55e' : '#ef4444', // stuurboord groen / bakboord rood
      roughness: 0.9,
      side: DoubleSide,
      emissive: sign > 0 ? '#0f5132' : '#7f1d1d',
      emissiveIntensity: 0.3,
    })
    const mesh = new Mesh(g, m)
    const leechX = -BOOM_LEN * (1 - v)
    mesh.position.set(0.18 * leechX, FOOT_Y + v * SAIL_H, sign * 0.04) // ~18% koorde achter het voorlijk
    telltaleGroup.add(mesh)
    telltales.push({ mesh, v, sign, phase: v * 7.1 + (sign > 0 ? 0 : 1.7) })
    ttPhase += 1
  }
}

// --- Logo als textuur (canvas met witte achtergrond + gerasterd SVG) ---------
onMounted(() => {
  if (!props.showLogo) return
  const img = new Image()
  img.onload = () => {
    const size = 512
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#fcfcfc'
    ctx.fillRect(0, 0, size, size)
    // Logo gecentreerd in het brede, lagere deel van het zeil plaatsen.
    const aspect = 1481 / 4275
    const lw = size * 0.62
    const lh = lw * aspect
    ctx.drawImage(img, (size - lw) / 2, size * 0.42, lw, lh)
    const tex = new CanvasTexture(c)
    tex.anisotropy = 4
    tex.needsUpdate = true
    material.map = tex
    material.needsUpdate = true
  }
  img.src = '/mixx_logo.svg'
})

// --- Animatie per frame ------------------------------------------------------
let t = 0
const { onBeforeRender } = useLoop()
onBeforeRender(({ delta }) => {
  t += delta
  const d = sim.diagnostics.value
  const luff = d ? d.luff : 1
  const side = d && d.boomAngle !== 0 ? Math.sign(d.boomAngle) : 1
  const fill = 1 - luff

  const pos = geometry.getAttribute('position') as BufferAttribute
  for (let k = 0; k < vertexCount; k++) {
    const u = uGrid[k]
    const v = vGrid[k]
    // Welving (buik): nul aan voor- en achterlijk, max in het midden; minder
    // bovenin. Verdwijnt naarmate het zeil klappert.
    const camber = CAMBER * Math.sin(Math.PI * u) * (1 - 0.25 * v) * fill
    // Klapperen: lopende golven die naar het achterlijk (u) en omhoog groeien.
    const flap =
      luff *
      FLAP_AMP *
      (0.25 + 0.75 * u) *
      (0.4 + 0.6 * v) *
      (Math.sin(6.0 * u + 3.0 * v - t * 13) + 0.5 * Math.sin(11 * u - t * 19))
    // Welving bolt naar lij (−side in dit lokale frame); flap oscilleert beide kanten.
    const z = -side * camber + flap
    pos.setZ(k, z)
  }
  pos.needsUpdate = true
  geometry.computeVertexNormals()

  // Tell-tales: stroomhoek naar achter, met flutter die toeneemt bij luff.
  for (const tt of telltales) {
    const flutter = (0.05 + 0.9 * luff) * Math.sin(t * (8 + 4 * luff) + tt.phase)
    // rond de y-as: lichtjes naar buiten waaieren; rond z: op en neer fladderen
    tt.mesh.rotation.set(0, flutter * 0.5 * tt.sign, flutter)
  }
})
</script>

<template>
  <primitive :object="sailMesh" />
  <primitive :object="telltaleGroup" />
</template>
