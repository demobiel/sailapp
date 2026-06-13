<script setup lang="ts">
import { inject } from 'vue'
import { useLoop } from '@tresjs/core'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three'
import { MP_KEY } from '../composables/mpKey'
import { activeProfile as P } from '../physics/boatProfile'
import { createHullGeometry, createDeckGeometry } from '../three/hull'

/**
 * Rendert andere spelers als volwaardige boten (zelfde silhouet als de eigen
 * boot: gelofte romp, dek, kiel + bulb, mast, giek, grootzeil + fok), vloeiend
 * geïnterpoleerd. Een gekleurde wimpel in de mast onderscheidt de spelers.
 */
const mp = inject(MP_KEY)!

// Maatvoering uit het profiel (gelijk aan Boat.vue).
const LOA = P.loa
const BEAM = P.beam
const BOW_X = LOA / 2
const DECK_Y = P.freeboard * 0.95
const MAST_X = BOW_X - P.mastFromBow
const MAST_H = P.mastHeight
const MAIN_BOOM = 2.9
const MAIN_LUFF = MAST_H * 0.9
const BOOM_Y = 1.0
const MAST_TOP_Y = DECK_Y + MAST_H
const BOW_TIP_Y = P.freeboard * 1.3
const JIB_FOOT = 2.4
const JIB_LUFF = Math.hypot(BOW_X - MAST_X, MAST_TOP_Y - BOW_TIP_Y)
const JIB_LEAN = Math.atan2(BOW_X - MAST_X, MAST_TOP_Y - BOW_TIP_Y)

// --- Gedeelde geometrieën & materialen (één keer) ---
const hullGeo = createHullGeometry({ loa: LOA, beam: BEAM, freeboard: P.freeboard })
const deckGeo = createDeckGeometry({ loa: LOA, beam: BEAM, freeboard: P.freeboard })
const mastGeo = new CylinderGeometry(0.08, 0.11, MAST_H, 10)
const boomGeo = new CylinderGeometry(0.06, 0.06, MAIN_BOOM, 8)
const keelGeo = new BoxGeometry(0.55, 1.1, 0.1)
const bulbGeo = new SphereGeometry(0.32, 12, 8)
const flagGeo = new PlaneGeometry(0.7, 0.35)

const triGeo = (a: number[], b: number[], c: number[]) => {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c]), 3))
  g.setIndex([0, 1, 2])
  g.computeVertexNormals()
  return g
}
// Grootzeil: luff aan de mast (x=0), voet naar de klauw (−MAIN_BOOM).
const mainGeo = triGeo([0, BOOM_Y, 0], [0, BOOM_Y + MAIN_LUFF, 0], [-MAIN_BOOM, BOOM_Y, 0])
// Fok: luff langs de voorstag (lokaal +y), voet naar achter (−x).
const jibGeo = triGeo([0, 0, 0], [0, JIB_LUFF, 0], [-JIB_FOOT, 0.2, 0])

const hullMat = new MeshStandardMaterial({ color: '#eef2f5', roughness: 0.3, metalness: 0.1, side: DoubleSide })
const deckMat = new MeshStandardMaterial({ color: '#3f4a52', roughness: 0.8, side: DoubleSide })
const keelMat = new MeshStandardMaterial({ color: '#2c3136', roughness: 0.5 })
const sparMat = new MeshStandardMaterial({ color: '#cdd2d6', metalness: 0.4, roughness: 0.4 })
const sailMat = new MeshStandardMaterial({ color: '#fbfbfb', roughness: 0.85, side: DoubleSide })

interface Ghost {
  group: Group
  yaw: Group
  heel: Group
  sail: Group
  jib: Group
  cx: number
  cz: number
  ch: number
  che: number
  cb: number
}
const ghosts = new Map<number, Ghost>()
const root = new Group()

function makeGhost(color: string): Ghost {
  const group = new Group()
  const yaw = new Group()
  const heel = new Group()

  const hull = new Mesh(hullGeo, hullMat)
  const deck = new Mesh(deckGeo, deckMat)
  const keel = new Mesh(keelGeo, keelMat)
  keel.position.set(0.2, -0.7, 0)
  const bulb = new Mesh(bulbGeo, keelMat)
  bulb.position.set(0.2, P.draft * -0.92, 0)
  bulb.scale.set(2, 0.7, 0.7)
  const mast = new Mesh(mastGeo, sparMat)
  mast.position.set(MAST_X, DECK_Y + MAST_H / 2, 0)
  // Wimpel in spelerskleur bovenin de mast.
  const flag = new Mesh(flagGeo, new MeshStandardMaterial({ color, roughness: 0.7, side: DoubleSide }))
  flag.position.set(MAST_X - 0.35, DECK_Y + MAST_H - 0.25, 0)

  // Grootzeil + giek (draaien om de mast).
  const sail = new Group()
  sail.position.set(MAST_X, 0, 0)
  const boom = new Mesh(boomGeo, sparMat)
  boom.position.set(-MAIN_BOOM / 2, BOOM_Y, 0)
  boom.rotation.z = Math.PI / 2
  sail.add(boom, new Mesh(mainGeo, sailMat))

  // Fok aan de voorstag (leunt + draait om de luff-as).
  const jibOuter = new Group()
  jibOuter.position.set(BOW_X, BOW_TIP_Y, 0)
  jibOuter.rotation.z = JIB_LEAN
  const jib = new Group()
  jib.add(new Mesh(jibGeo, sailMat))
  jibOuter.add(jib)

  heel.add(hull, deck, keel, bulb, mast, flag, sail, jibOuter)
  yaw.add(heel)
  group.add(yaw)
  root.add(group)
  return { group, yaw, heel, sail, jib, cx: 0, cz: 0, ch: 0, che: 0, cb: 0 }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerpAngle = (a: number, b: number, t: number) => {
  let d = b - a
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return a + d * t
}

const { onBeforeRender } = useLoop()
onBeforeRender(({ delta }) => {
  for (const [id, r] of mp.remote) {
    if (!ghosts.has(id)) {
      const g = makeGhost(r.color)
      g.cx = r.tx
      g.cz = r.tz
      g.ch = r.theading
      ghosts.set(id, g)
    }
  }
  for (const id of ghosts.keys()) {
    if (!mp.remote.has(id)) {
      root.remove(ghosts.get(id)!.group)
      ghosts.delete(id)
    }
  }

  const t = Math.min(1, delta * 8)
  for (const [id, g] of ghosts) {
    const r = mp.remote.get(id)!
    g.cx = lerp(g.cx, r.tx, t)
    g.cz = lerp(g.cz, r.tz, t)
    g.ch = lerpAngle(g.ch, r.theading, t)
    g.che = lerp(g.che, r.theel, t)
    g.cb = lerpAngle(g.cb, r.tboom, t)
    g.group.position.set(g.cx, 0, g.cz)
    g.yaw.rotation.y = -g.ch
    g.heel.rotation.x = g.che
    g.sail.rotation.y = -g.cb
    g.jib.rotation.y = -g.cb * 0.82
  }
})
</script>

<template>
  <primitive :object="root" />
</template>
