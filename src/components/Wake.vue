<script setup lang="ts">
import { inject } from 'vue'
import { useLoop } from '@tresjs/core'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from 'three'
import { SIM_KEY } from '../composables/simKey'
import { activeProfile as P } from '../physics/boatProfile'

const sim = inject(SIM_KEY)!

// Lokaal frame (kind van de romp): boeg = +x, hek = −x, omhoog = +y.
const BOW_X = P.loa / 2
const STERN_X = -P.loa / 2

/** Snelheid (m/s) waarbij het effect "vol" is. */
const FULL_SPEED = 4.0

// --- Procedurele schuim-textuur ---------------------------------------------
function makeFoamTexture(): CanvasTexture {
  const w = 256
  const h = 64
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, w, 0)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.55)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  const vgrad = ctx.createLinearGradient(0, 0, 0, h)
  vgrad.addColorStop(0, 'rgba(0,0,0,1)')
  vgrad.addColorStop(0.5, 'rgba(0,0,0,0)')
  vgrad.addColorStop(1, 'rgba(0,0,0,1)')
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = vgrad
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  for (let i = 0; i < 300; i++) {
    const x = Math.random() * w
    const y = Math.random() * h
    const r = Math.random() * 2 + 0.4
    const a = Math.random() * 0.5 * (1 - x / w)
    ctx.fillStyle = `rgba(255,255,255,${a})`
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

const foamTex = makeFoamTexture()

const foamMat = () =>
  new MeshBasicMaterial({
    map: foamTex,
    color: '#ffffff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: DoubleSide,
  })

const root = new Group()

// --- Opstaande V-vormige boeggolf (3D-kam) ----------------------------------
// Per zijde een schuimkam: een lint met een opstaande nok dat vanaf de steven
// schuin naar achter-buiten loopt. Drie rijen (binnen-laag, nok-hoog,
// buiten-laag) geven een opbollende waterkam i.p.v. een platte sticker.
// We bouwen op eenheidsmaat (boeg op x=0, naar −x) en schalen per frame.
function makeBowWaveGeometry(sign: number): BufferGeometry {
  const N = 22
  const pos: number[] = []
  const uv: number[] = []
  for (let i = 0; i <= N; i++) {
    const u = i / N // 0 = steven, 1 = staart
    const x = -u // naar achteren
    const baseZ = sign * (0.12 + u * 0.55) // spreidt naar buiten
    const width = 0.18 + u * 0.5 // kam wordt breder naar achteren
    const crest = Math.sin(Math.PI * Math.min(u * 1.15, 1)) * (1 - 0.35 * u) // nokhoogte
    // binnen (richting romp), nok, buiten
    pos.push(x, 0.0, baseZ - sign * width * 0.5)
    pos.push(x, crest, baseZ)
    pos.push(x, 0.0, baseZ + sign * width * 0.5)
    uv.push(u, 0, u, 0.5, u, 1)
  }
  const idx: number[] = []
  for (let i = 0; i < N; i++) {
    const a = i * 3
    const b = (i + 1) * 3
    // binnen→nok strip
    idx.push(a, b, a + 1, a + 1, b, b + 1)
    // nok→buiten strip
    idx.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

interface BowWave {
  mesh: Mesh
  mat: MeshBasicMaterial
}
const bowWaves: BowWave[] = []
for (const sign of [1, -1]) {
  const mat = foamMat()
  const mesh = new Mesh(makeBowWaveGeometry(sign), mat)
  mesh.position.set(BOW_X - 0.15, 0.04, 0)
  bowWaves.push({ mesh, mat })
  root.add(mesh)
}

// --- Boegschuim: heldere plek waar de steven het water openduwt --------------
const bowFoamMat = foamMat()
const bowFoam = new Mesh(new PlaneGeometry(1, 1), bowFoamMat)
bowFoam.rotation.x = -Math.PI / 2 // plat op het water
bowFoam.position.set(BOW_X - 0.2, 0.05, 0)
root.add(bowFoam)

// --- Hektrek: vervagende schuimstreep achter het hek -------------------------
const wakeMat = foamMat()
const wakeMesh = new Mesh(new PlaneGeometry(1, 1).translate(0.5, 0, 0), wakeMat)
wakeMesh.rotation.x = -Math.PI / 2
wakeMesh.rotation.z = Math.PI // schuimrand aan het hek (u=0)
wakeMesh.position.set(STERN_X, 0.05, 0)
root.add(wakeMesh)

// --- Animatie per frame ------------------------------------------------------
let t = 0
const { onBeforeRender } = useLoop()
onBeforeRender(({ delta }) => {
  t += delta
  const speed = sim.view.speed
  const s = Math.min(1, Math.max(0, speed / FULL_SPEED))
  // Drempel + niet-lineaire groei: pas echt schuim als de boot vaart loopt.
  const k = Math.max(0, s - 0.05) / 0.95
  const grow = Math.pow(k, 1.4)

  // Boeggolven: langer (x), breder/verder uit elkaar (z) en hoger (y) met snelheid.
  for (const w of bowWaves) {
    const len = 1.4 + 3.6 * grow
    const spread = 0.7 + 0.7 * grow
    const height = 0.12 + 0.85 * grow
    const wobble = 1 + 0.05 * Math.sin(t * 5 + (w.mesh.position.z >= 0 ? 0 : Math.PI))
    w.mesh.scale.set(len * wobble, height, spread)
    w.mat.opacity = 0.9 * grow
  }

  // Boegschuim groeit mee en pulseert licht.
  const bf = 0.7 + 1.6 * grow
  bowFoam.scale.set(bf, bf * 0.7, 1)
  bowFoamMat.opacity = 0.8 * grow * (0.85 + 0.15 * Math.sin(t * 8))

  // Hektrek wordt langer en duidelijker.
  wakeMesh.scale.set(3 + 9 * grow, 0.7 + 1.2 * grow, 1)
  wakeMat.opacity = 0.6 * grow

  // Textuur-drift: stromend, sneller bij meer vaart.
  foamTex.offset.x = -t * (0.1 + 0.25 * grow)
})
</script>

<template>
  <primitive :object="root" />
</template>
