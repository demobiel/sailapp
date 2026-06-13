<script setup lang="ts">
import { watch } from 'vue'
import {
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  ShapeGeometry,
  Vector2,
} from 'three'
import type { OsmArea, Ring } from '../world/osm'
import { useOsm } from '../composables/useOsm'

/**
 * Rendert een echt vaargebied uit OSM/OpenSeaMap. Model: een land-basis over het
 * hele gebied met de wateroppervlakken als GATEN, zodat de globale oceaan
 * (bevaarbaar water) erdoor zichtbaar is. Eilandjes, gebouwen en boeien staan
 * daar bovenop. Alles plat in het XZ-vlak; land ligt iets boven de waterlijn.
 */
const root = new Group()
const { data } = useOsm()

const LAND_Y = 0.4

// Ring [x,z] → Vector2 voor THREE.Shape. We spiegelen z, zodat na de −90°-
// kanteling om de x-as de wereld-z weer klopt (z_wereld = z_ring).
const toPts = (ring: Ring) => ring.map(([x, z]) => new Vector2(x, -z))

// Getekende oppervlakte (>0 = tegen de klok in).
const signedArea = (pts: Vector2[]): number => {
  let a = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += (pts[j].x + pts[i].x) * (pts[j].y - pts[i].y)
  }
  return a / 2
}
// Forceer de draairichting (ccw = true → tegen de klok in).
const orient = (pts: Vector2[], ccw: boolean): Vector2[] =>
  signedArea(pts) > 0 === ccw ? pts : pts.slice().reverse()

const sand = new MeshStandardMaterial({ color: '#cbb98f', roughness: 1, side: DoubleSide })
const grass = new MeshStandardMaterial({ color: '#4f8a3f', roughness: 1, side: DoubleSide })
// DoubleSide: de (x,−z)-spiegeling keert de winding/normalen om, dus
// enkelzijdige muren zouden binnenstebuiten (onzichtbaar) zijn.
const wallMat = new MeshStandardMaterial({ color: '#dfe6ec', roughness: 0.7, side: DoubleSide })
const roofMat = new MeshStandardMaterial({ color: '#8a4034', roughness: 0.8, side: DoubleSide })

function flatMesh(geo: ShapeGeometry, mat: MeshStandardMaterial, y: number) {
  const m = new Mesh(geo, mat)
  m.rotation.x = -Math.PI / 2
  m.position.y = y
  return m
}

function build(
  water: OsmArea[],
  land: OsmArea[],
  buildings: { ring: Ring; height: number }[],
  buoys: { x: number; z: number; color: string }[],
  extent: number,
) {
  // --- Land-basis met water-gaten ---
  // Alleen sizeable wateren als gat (anders laten honderden slootjes de ene
  // uitsnijding klappen). Gesorteerd op oppervlakte, gecapt.
  const ringArea = (ring: Ring): number => {
    let a = 0
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
    }
    return Math.abs(a / 2)
  }
  const bigWater = water
    .filter((w) => ringArea(w.outer) > 3000)
    .sort((a, b) => ringArea(b.outer) - ringArea(a.outer))
    .slice(0, 80)

  if (bigWater.length > 0) {
    // De land-basis moet het hele wateroppervlak omsluiten.
    let minX = -extent
    let maxX = extent
    let minZ = -extent
    let maxZ = extent
    for (const w of bigWater) {
      for (const [x, z] of w.outer) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (z < minZ) minZ = z
        if (z > maxZ) maxZ = z
      }
    }
    const pad = 600
    // toPts spiegelt z → −z. Basis tegen de klok in (CCW), gaten met de klok mee
    // (CW) zodat THREE ze als gat herkent.
    const basePts = orient(
      [
        new Vector2(minX - pad, -(minZ - pad)),
        new Vector2(maxX + pad, -(minZ - pad)),
        new Vector2(maxX + pad, -(maxZ + pad)),
        new Vector2(minX - pad, -(maxZ + pad)),
      ],
      true,
    )
    const base = new Shape(basePts)
    for (const w of bigWater) base.holes.push(new Path(orient(toPts(w.outer), false)))
    try {
      root.add(flatMesh(new ShapeGeometry(base), sand, LAND_Y))
    } catch (e) {
      console.error('[OSM] land-basis triangulatie mislukt', e)
    }

    // Eilandjes = gaten ín het water → weer land.
    for (const w of bigWater) {
      for (const hole of w.holes) {
        if (hole.length < 3) continue
        try {
          root.add(flatMesh(new ShapeGeometry(new Shape(toPts(hole))), grass, LAND_Y + 0.03))
        } catch {
          /* sla foute ring over */
        }
      }
    }
  }

  // --- Losse landgebieden (kustlijn-eilanden, bos, landgebruik) ---
  for (const a of land) {
    if (a.outer.length < 3) continue
    root.add(flatMesh(new ShapeGeometry(new Shape(toPts(a.outer))), grass, LAND_Y + 0.02))
  }

  // --- Gebouwen (geëxtrudeerd) ---
  for (const b of buildings) {
    if (b.ring.length < 3) continue
    const shape = new Shape(toPts(b.ring))
    const geo = new ExtrudeGeometry(shape, { depth: b.height, bevelEnabled: false })
    const mesh = new Mesh(geo, wallMat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = LAND_Y
    mesh.castShadow = true
    root.add(mesh)
  }

  // --- Boeien (OpenSeaMap seamarks) ---
  const buoyMat: Record<string, MeshStandardMaterial> = {
    red: new MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 }),
    green: new MeshStandardMaterial({ color: '#16a34a', roughness: 0.5 }),
    yellow: new MeshStandardMaterial({ color: '#eab308', roughness: 0.5 }),
    white: new MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.5 }),
  }
  for (const b of buoys) {
    const mat = buoyMat[b.color] ?? buoyMat.white
    const g = new Group()
    const body = new Mesh(new CylinderGeometry(0.5, 0.6, 1.4, 8), mat)
    body.position.y = 0.7
    const top = new Mesh(new ConeGeometry(0.45, 0.7, 8), mat)
    top.position.y = 1.7
    g.add(body, top)
    g.position.set(b.x, 0, b.z)
    root.add(g)
  }

  // Roofs weglaten in v1 (alleen muren). roofMat blijft beschikbaar voor later.
  void roofMat
}

// Bouw zodra de gedeelde OSM-data binnen is.
watch(
  data,
  (d) => {
    if (d) build(d.water, d.land, d.buildings, d.buoys, d.extent)
  },
  { immediate: true },
)
</script>

<template>
  <primitive :object="root" />
</template>
