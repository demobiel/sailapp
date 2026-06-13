<script setup lang="ts">
import { inject, onMounted, onUnmounted } from 'vue'
import { useLoop } from '@tresjs/core'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { SIM_KEY } from '../composables/simKey'

/**
 * Visualiseert de WARE wind als een veld dikke lijnen in de lucht die met de
 * wind meedrijven. Het veld blijft rond de boot (posities "wrappen"), zodat je
 * altijd streaks ziet. Lengte/snelheid/dikte schalen met de windsnelheid.
 *
 * Dikke lijnen via Line2/LineMaterial (pixelbreedte). Kleurverloop tail→head
 * (donker → fel cyaan) toont duidelijk de stroomRICHTING van de wind.
 */
const sim = inject(SIM_KEY)!
const { view, wind } = sim

const N = 90
const HALF = 95
const SIZE = HALF * 2
const Y_MIN = 2
const Y_MAX = 30

let seed = 1234567
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff
  return seed / 0x7fffffff
}

const pts = new Float32Array(N * 3)
for (let i = 0; i < N; i++) {
  pts[i * 3] = (rand() * 2 - 1) * HALF
  pts[i * 3 + 1] = Y_MIN + rand() * (Y_MAX - Y_MIN)
  pts[i * 3 + 2] = (rand() * 2 - 1) * HALF
}

const linePos = new Float32Array(N * 2 * 3)
// Kleuren staan vast: tail (begin) donker, head (eind = waar de wind heen gaat) fel.
const lineCol = new Float32Array(N * 2 * 3)
for (let i = 0; i < N; i++) {
  const o = i * 6
  lineCol[o] = 0.2
  lineCol[o + 1] = 0.3
  lineCol[o + 2] = 0.4 // tail (gedempt blauw)
  lineCol[o + 3] = 0.5
  lineCol[o + 4] = 0.62
  lineCol[o + 5] = 0.72 // head (zacht lichtblauw, niet fel)
}

const geometry = new LineSegmentsGeometry()
geometry.setPositions(linePos)
geometry.setColors(lineCol)

const material = new LineMaterial({
  linewidth: 2, // pixelbreedte — dunner = subtieler
  transparent: true,
  opacity: 0.35,
  vertexColors: true,
  depthWrite: false,
})
material.resolution.set(window.innerWidth, window.innerHeight)

const lines = new LineSegments2(geometry, material)
lines.frustumCulled = false

const onResize = () => material.resolution.set(window.innerWidth, window.innerHeight)
onMounted(() => window.addEventListener('resize', onResize))
onUnmounted(() => window.removeEventListener('resize', onResize))

const wrap = (val: number, center: number) => {
  let rel = val - center
  while (rel > HALF) rel -= SIZE
  while (rel < -HALF) rel += SIZE
  return center + rel
}

const { onBeforeRender } = useLoop()
onBeforeRender(({ delta }) => {
  const dir = wind.directionRad // richting waar de wind HEEN waait
  const dx = Math.cos(dir)
  const dz = Math.sin(dir)
  const speed = wind.speed
  const len = 3 + speed * 0.9 // langere strepen bij meer wind
  const adv = speed * delta
  const bx = view.posX
  const bz = view.posZ

  for (let i = 0; i < N; i++) {
    let px = pts[i * 3] + dx * adv
    const py = pts[i * 3 + 1]
    let pz = pts[i * 3 + 2] + dz * adv
    px = wrap(px, bx)
    pz = wrap(pz, bz)
    pts[i * 3] = px
    pts[i * 3 + 2] = pz

    const o = i * 6
    linePos[o] = px
    linePos[o + 1] = py
    linePos[o + 2] = pz
    linePos[o + 3] = px + dx * len // head wijst in de windrichting
    linePos[o + 4] = py
    linePos[o + 5] = pz + dz * len
  }
  geometry.setPositions(linePos)

  material.opacity = speed > 0.2 ? Math.min(speed / 4, 1) * 0.35 : 0
})
</script>

<template>
  <primitive :object="lines" />
</template>
