<script setup lang="ts">
import { inject, onUnmounted, ref, shallowRef, watchEffect } from 'vue'
import { useLoop, useTresContext } from '@tresjs/core'
import { ArrowHelper, Vector3, type PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { SIM_KEY } from '../composables/simKey'
import { useControls } from '../composables/useControls'
import { createOcean } from '../three/ocean'
import Boat from './Boat.vue'
import OsmWorld from './OsmWorld.vue'
import WindStreaks from './WindStreaks.vue'
import RemoteBoats from './RemoteBoats.vue'

const sim = inject(SIM_KEY)!
const { view, showVectors } = sim
const { applyInput } = useControls(sim)

// Zon-richting (gedeeld door licht en water-reflectie).
const sunDir = new Vector3(0.7, 0.9, 0.4)
const sunPos: [number, number, number] = [sunDir.x * 120, sunDir.y * 120, sunDir.z * 120]

// Oceaan (three.js Water) als los object, declaratief via <primitive>.
const ocean = createOcean(sunDir)

// Camera die de boot volgt, maar vrij draai-/zoombaar is met de muis
// (OrbitControls). We verschuiven camera + target elke frame mee met de boot,
// zodat de door de gebruiker gekozen kijkhoek behouden blijft.
const camRef = shallowRef<PerspectiveCamera | null>(null)
const CAM_OFFSET = { x: 0, y: 26, z: 34 }

const { renderer } = useTresContext()
let controls: OrbitControls | null = null
const prevBoat = new Vector3(view.posX, 0, view.posZ)

watchEffect(() => {
  const cam = camRef.value
  const dom = renderer.value?.domElement
  if (!cam || !dom || controls) return
  controls = new OrbitControls(cam, dom)
  controls.enableDamping = true
  controls.dampingFactor = 0.12
  controls.minDistance = 6
  controls.maxDistance = 140
  controls.maxPolarAngle = Math.PI * 0.49 // niet onder de horizon kantelen
  cam.position.set(view.posX + CAM_OFFSET.x, CAM_OFFSET.y, view.posZ + CAM_OFFSET.z)
  controls.target.set(view.posX, 0, view.posZ)
  prevBoat.set(view.posX, 0, view.posZ)
  controls.update()
})

onUnmounted(() => controls?.dispose())

// Debug-vectoren als ArrowHelpers (positie/richting elke frame bijgewerkt).
const windArrow = new ArrowHelper(new Vector3(1, 0, 0), new Vector3(), 5, 0x33ccff, 1.2, 0.8)
const sailArrow = new ArrowHelper(new Vector3(1, 0, 0), new Vector3(), 5, 0xffdd33, 1.2, 0.8)
const velArrow = new ArrowHelper(new Vector3(1, 0, 0), new Vector3(), 5, 0x55ff77, 1.2, 0.8)

const ZERO = new Vector3()
function setArrow(
  arrow: ArrowHelper,
  vx: number,
  vy: number,
  scale: number,
  minLen = 0.001,
) {
  const dir = new Vector3(vx, 0, vy) // fysica-(x,y) => wereld-(x,z)
  const len = dir.length()
  arrow.position.set(view.posX, 1.6, view.posZ)
  if (len < minLen) {
    arrow.setLength(0.0001)
    return
  }
  arrow.setDirection(dir.normalize())
  arrow.setLength(Math.min(len * scale, 30), 1.2, 0.8)
}

function updateArrows() {
  const d = sim.diagnostics.value
  if (!d) {
    windArrow.position.copy(ZERO)
    return
  }
  setArrow(windArrow, d.apparentWind.x, d.apparentWind.y, 0.6)
  setArrow(sailArrow, d.sailForce.x, d.sailForce.y, 0.004)
  setArrow(velArrow, sim.boat.vel.x, sim.boat.vel.y, 1.6)
}

const { onBeforeRender } = useLoop()
onBeforeRender(({ delta }) => {
  const dt = delta || 0
  applyInput(dt)
  sim.tick(dt)

  const cam = camRef.value
  if (cam && controls) {
    // Verschuif camera én target mee met de boot; de orbit-hoek/zoom blijft.
    cam.position.x += view.posX - prevBoat.x
    cam.position.z += view.posZ - prevBoat.z
    controls.target.set(view.posX, 0, view.posZ)
    prevBoat.set(view.posX, 0, view.posZ)
    controls.update()
  }

  ocean.update(dt)
  updateArrows()
})

// Voor de template (showVectors is een Ref → top-level auto-unwrap werkt niet
// op een geïnjecteerd object, dus we exposen 'm hierboven via destructuring).
const vectorsVisible = showVectors
const noShadow = ref(false)
</script>

<template>
  <TresPerspectiveCamera
    ref="camRef"
    :args="[55, 1, 0.1, 20000]"
    :position="[CAM_OFFSET.x, CAM_OFFSET.y, CAM_OFFSET.z]"
  />

  <TresAmbientLight :intensity="0.6" />
  <TresDirectionalLight :position="sunPos" :intensity="1.4" :cast-shadow="!noShadow" />

  <!-- Oceaan -->
  <primitive :object="ocean.mesh" />

  <!-- Echt vaargebied uit OSM/OpenSeaMap -->
  <OsmWorld />

  <!-- Boot -->
  <Boat />

  <!-- Andere spelers (multiplayer) -->
  <RemoteBoats />

  <!-- Windlijnen in de lucht -->
  <WindStreaks />

  <!-- Debug-vectoren -->
  <primitive :object="windArrow" :visible="vectorsVisible" />
  <primitive :object="sailArrow" :visible="vectorsVisible" />
  <primitive :object="velArrow" :visible="vectorsVisible" />
</template>
