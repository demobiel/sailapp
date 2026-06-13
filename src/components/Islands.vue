<script setup lang="ts">
import WorldModel from './WorldModel.vue'
import { BUOYS, ISLANDS, MODELS, type Island } from '../world/features'

/**
 * Rendert de statische wereld uit de datalaag (features.ts): eilanden (strand +
 * heuvel + boompjes + gebouwen), boeien en losse 3D-modellen. Vaste
 * oriëntatiepunten geven gevoel van beweging tijdens het zeilen.
 *
 * Alle posities worden hier één keer voorberekend zodat de template puur
 * declaratief blijft.
 */

const SAND = '#e3d2a8'
const GRASS = '#4f8a3f'
const TRUNK = '#6b4a2f'
const FOLIAGE = '#3f7a34'

const BEACH_H = 1.6
const BEACH_TOP = 1.1
const BEACH_CENTER_Y = BEACH_TOP - BEACH_H / 2 // strandcilinder zit deels onder water

// Kleine deterministische RNG zodat bomen elke reload op dezelfde plek staan.
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface TreeView {
  trunk: [number, number, number]
  trunkH: number
  foliage: [number, number, number]
  foliageH: number
  foliageR: number
}
interface BuildingView {
  wall: [number, number, number]
  w: number
  d: number
  h: number
  rotationY: number
  color: string
  roof: [number, number, number]
  roofR: number
  roofH: number
  roofRot: number
  roofColor: string
}
interface IslandView {
  pos: [number, number, number]
  beachRTop: number
  beachRBottom: number
  hillR: number
  hillH: number
  hillCenterY: number
  trees: TreeView[]
  buildings: BuildingView[]
}

function buildIsland(isl: Island, idx: number): IslandView {
  const hillR = isl.radius * 0.8
  const rng = mulberry32(idx * 977 + 13)
  // Oppervlaktehoogte van de kegelheuvel op horizontale straal r vanaf het midden.
  const surfaceY = (r: number) => BEACH_TOP + isl.height * Math.max(0, 1 - r / hillR)

  const treeCount = isl.treeCount ?? Math.floor(isl.radius / 4)
  const trees: TreeView[] = []
  for (let i = 0; i < treeCount; i++) {
    const ang = rng() * Math.PI * 2
    const rr = (0.15 + 0.7 * rng()) * hillR
    const tx = Math.cos(ang) * rr
    const tz = Math.sin(ang) * rr
    const by = surfaceY(rr)
    const trunkH = 0.8 + rng() * 0.8
    const foliageH = 1.4 + rng() * 1.2
    trees.push({
      trunk: [tx, by + trunkH / 2, tz],
      trunkH,
      foliage: [tx, by + trunkH + foliageH / 2, tz],
      foliageH,
      foliageR: 0.6 + rng() * 0.4,
    })
  }

  const buildings: BuildingView[] = (isl.buildings ?? []).map((b) => {
    const rr = Math.hypot(b.dx, b.dz)
    const by = surfaceY(rr)
    const roofH = Math.max(b.width, b.depth) * 0.5
    return {
      wall: [b.dx, by + b.height / 2, b.dz],
      w: b.width,
      d: b.depth,
      h: b.height,
      rotationY: b.rotationY ?? 0,
      color: b.color ?? '#d8c4a0',
      roof: [b.dx, by + b.height + roofH / 2, b.dz],
      roofR: (Math.hypot(b.width, b.depth) / 2) * 0.85,
      roofH,
      roofRot: (b.rotationY ?? 0) + Math.PI / 4,
      roofColor: b.roofColor ?? '#8a4034',
    }
  })

  return {
    pos: [isl.x, 0, isl.z],
    beachRTop: isl.radius * 0.92,
    beachRBottom: isl.radius * 1.05,
    hillR,
    hillH: isl.height,
    hillCenterY: BEACH_TOP + isl.height / 2,
    trees,
    buildings,
  }
}

const islands = ISLANDS.map(buildIsland)
const buoys = BUOYS.map((b) => ({
  pos: [b.x, 0, b.z] as [number, number, number],
  color: b.color === 'red' ? '#dc2626' : '#16a34a',
}))
const models = MODELS
</script>

<template>
  <!-- Eilanden -->
  <TresGroup v-for="(isl, i) in islands" :key="'isl' + i" :position="isl.pos">
    <!-- Strand -->
    <TresMesh :position="[0, BEACH_CENTER_Y, 0]" receive-shadow>
      <TresCylinderGeometry :args="[isl.beachRTop, isl.beachRBottom, BEACH_H, 24]" />
      <TresMeshStandardMaterial :color="SAND" :roughness="1" />
    </TresMesh>
    <!-- Heuvel (begroeiing) -->
    <TresMesh :position="[0, isl.hillCenterY, 0]" cast-shadow>
      <TresConeGeometry :args="[isl.hillR, isl.hillH, 24]" />
      <TresMeshStandardMaterial :color="GRASS" :roughness="1" />
    </TresMesh>
    <!-- Bomen -->
    <template v-for="(t, ti) in isl.trees" :key="'t' + ti">
      <TresMesh :position="t.trunk">
        <TresCylinderGeometry :args="[0.12, 0.16, t.trunkH, 6]" />
        <TresMeshStandardMaterial :color="TRUNK" :roughness="1" />
      </TresMesh>
      <TresMesh :position="t.foliage">
        <TresConeGeometry :args="[t.foliageR, t.foliageH, 8]" />
        <TresMeshStandardMaterial :color="FOLIAGE" :roughness="1" />
      </TresMesh>
    </template>
    <!-- Gebouwen -->
    <template v-for="(b, bi) in isl.buildings" :key="'b' + bi">
      <TresMesh :position="b.wall" :rotation-y="b.rotationY" cast-shadow>
        <TresBoxGeometry :args="[b.w, b.h, b.d]" />
        <TresMeshStandardMaterial :color="b.color" :roughness="0.9" />
      </TresMesh>
      <TresMesh :position="b.roof" :rotation-y="b.roofRot">
        <TresConeGeometry :args="[b.roofR, b.roofH, 4]" />
        <TresMeshStandardMaterial :color="b.roofColor" :roughness="0.9" />
      </TresMesh>
    </template>
  </TresGroup>

  <!-- Boeien -->
  <TresGroup v-for="(b, i) in buoys" :key="'buoy' + i" :position="b.pos">
    <TresMesh :position="[0, 0.4, 0]">
      <TresCylinderGeometry :args="[0.4, 0.5, 1.2, 10]" />
      <TresMeshStandardMaterial :color="b.color" :roughness="0.5" />
    </TresMesh>
    <TresMesh :position="[0, 1.2, 0]">
      <TresConeGeometry :args="[0.35, 0.6, 10]" />
      <TresMeshStandardMaterial :color="b.color" :roughness="0.5" />
    </TresMesh>
  </TresGroup>

  <!-- Losse 3D-modellen (toekomst: Kenney-kits, kaartgenerator) -->
  <WorldModel v-for="(m, i) in models" :key="'m' + i" :model="m" />
</template>
