<script setup lang="ts">
import { inject, onMounted, onUnmounted, useTemplateRef } from 'vue'
import { SIM_KEY } from '../composables/simKey'
import { useOsm } from '../composables/useOsm'
import type { Ring } from '../world/osm'

/**
 * Bootgecentreerde minimap. Tekent het echte OSM-vaargebied (water, land,
 * eilandjes, boeien) plus je positie/koers en de windrichting.
 */
const sim = inject(SIM_KEY)!
const { view, wind } = sim
const { data, status } = useOsm()

const SIZE = 190
const RANGE = 500 // zichtbare straal in meter
const SCALE = SIZE / 2 / RANGE

const LAND = '#cbb98f'
const GRASS = '#4f8a3f'
const WATER = '#15405f'

const canvasRef = useTemplateRef<HTMLCanvasElement>('canvas')
let raf = 0

function ringPath(
  ctx: CanvasRenderingContext2D,
  ring: Ring,
  bx: number,
  bz: number,
  cx: number,
  cy: number,
) {
  ctx.beginPath()
  for (let i = 0; i < ring.length; i++) {
    const X = cx + (ring[i][0] - bx) * SCALE
    const Y = cy + (ring[i][1] - bz) * SCALE
    if (i === 0) ctx.moveTo(X, Y)
    else ctx.lineTo(X, Y)
  }
  ctx.closePath()
}

function draw() {
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) {
    raf = requestAnimationFrame(draw)
    return
  }
  const cx = SIZE / 2
  const cy = SIZE / 2
  const bx = view.posX
  const bz = view.posZ

  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, SIZE / 2 - 2, 0, Math.PI * 2)
  ctx.clip()

  const d = data.value
  // Achtergrond: land als er OSM-data is, anders water (tijdens laden).
  ctx.fillStyle = d ? LAND : WATER
  ctx.fillRect(0, 0, SIZE, SIZE)

  if (d) {
    // Water (het meer) + eilandjes als gaten.
    ctx.fillStyle = WATER
    for (const w of d.water) {
      ringPath(ctx, w.outer, bx, bz, cx, cy)
      ctx.fill()
    }
    ctx.fillStyle = GRASS
    for (const w of d.water) {
      for (const hole of w.holes) {
        ringPath(ctx, hole, bx, bz, cx, cy)
        ctx.fill()
      }
    }
    for (const a of d.land) {
      ringPath(ctx, a.outer, bx, bz, cx, cy)
      ctx.fill()
    }
    // Boeien.
    for (const b of d.buoys) {
      const X = cx + (b.x - bx) * SCALE
      const Y = cy + (b.z - bz) * SCALE
      ctx.fillStyle =
        b.color === 'red' ? '#dc2626' : b.color === 'green' ? '#16a34a' : b.color === 'yellow' ? '#eab308' : '#e5e7eb'
      ctx.beginPath()
      ctx.arc(X, Y, 2, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()

  // Windpijl (vanuit-richting) bovenin.
  const windFrom = wind.directionRad + Math.PI
  ctx.save()
  ctx.translate(cx, 18)
  ctx.rotate(windFrom)
  ctx.strokeStyle = '#7dd3fc'
  ctx.fillStyle = '#7dd3fc'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, -8)
  ctx.lineTo(0, 8)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(0, 8)
  ctx.lineTo(-3, 3)
  ctx.lineTo(3, 3)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // Boot in het midden, gedraaid naar de koers.
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(view.heading)
  ctx.fillStyle = '#fde047'
  ctx.strokeStyle = '#1e293b'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(8, 0)
  ctx.lineTo(-5, -4)
  ctx.lineTo(-5, 4)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  ctx.strokeStyle = 'rgba(255,255,255,0.25)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, SIZE / 2 - 2, 0, Math.PI * 2)
  ctx.stroke()

  raf = requestAnimationFrame(draw)
}

onMounted(() => {
  raf = requestAnimationFrame(draw)
})
onUnmounted(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="minimap">
    <span class="label">Kaart{{ status === 'laden' ? ' — laden…' : status === 'fout' ? ' — fout' : '' }}</span>
    <canvas ref="canvas" :width="SIZE" :height="SIZE" />
  </div>
</template>

<style scoped>
.minimap {
  position: fixed;
  right: 16px;
  bottom: 16px;
  padding: 8px;
  background: rgba(10, 26, 42, 0.82);
  border-radius: 14px;
  backdrop-filter: blur(8px);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
  user-select: none;
}
.label {
  position: absolute;
  top: 12px;
  left: 16px;
  font-size: 11px;
  color: #9fb6c7;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}
canvas {
  display: block;
  border-radius: 50%;
}
</style>
