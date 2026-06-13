<script setup lang="ts">
import { inject, onMounted, onUnmounted, useTemplateRef } from 'vue'
import { SIM_KEY } from '../composables/simKey'

/**
 * Tell-tale-uitlezing (rechtsboven). Twee streamers tonen de luchtstroom langs
 * het zeil:
 *   - loef (rood):  wappert als het zeil te los staat / je te hoog knijpt
 *   - lij  (groen): wappert als het zeil te strak staat (gestald)
 * Stromen beide vlak naar achter → goed getrimd.
 */
const sim = inject(SIM_KEY)!

const W = 150
const H = 96
const canvasRef = useTemplateRef<HTMLCanvasElement>('canvas')
let raf = 0
let t = 0

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

function drawStreamer(
  ctx: CanvasRenderingContext2D,
  y0: number,
  color: string,
  flutter: number,
  phase: number,
  flow: number,
) {
  const x0 = 30
  const len = W - 44
  const N = 28
  ctx.strokeStyle = color
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i <= N; i++) {
    const f = i / N
    const x = x0 + f * len
    // Basis-rimpeling die altijd meeloopt zolang er wind is (streamt naar achter).
    const base = (1 + 2.5 * flow) * Math.sin(f * 6 - t * 7 + phase) * f
    // Flutter: omhoog krullen + grotere, snellere golven bij loef/stall.
    const lift = flutter * 26 * f
    const wave = flutter * 11 * Math.sin(f * 9 - t * 13 + phase) * f
    const y = y0 - lift + base + wave
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  // Bevestigingspunt (oogje aan het voorlijk).
  ctx.fillStyle = '#cfe0ec'
  ctx.beginPath()
  ctx.arc(x0, y0, 3, 0, Math.PI * 2)
  ctx.fill()
}

function draw() {
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) {
    raf = requestAnimationFrame(draw)
    return
  }
  t += 1 / 60
  ctx.clearRect(0, 0, W, H)

  const d = sim.diagnostics.value
  const luff = d ? d.luff : 0
  const aoaDeg = d ? Math.abs((d.sailAoa * 180) / Math.PI) : 0
  const aws = d ? d.apparentWindSpeed : 0
  const flow = clamp01(aws / 5) // hoe hard de telltale "streamt"

  // Telltales reageren rond het optimale punt (aanstroomhoek ~OPT). Een kleine
  // "groef" eromheen blijft rustig; daarbuiten slaat één kant om:
  //   aanstroomhoek te LAAG (te los gevierd / te hoog geknepen) → LOEF wappert
  //   aanstroomhoek te HOOG (te strak / gestald)                → LIJ  wappert
  const OPT = 16
  const windward = clamp01(Math.max((OPT - aoaDeg) / 9, luff / 0.2))
  const leeward = clamp01((aoaDeg - OPT - 3) / 10)

  drawStreamer(ctx, 34, '#ef4444', windward, 0, flow) // loef (rood)
  drawStreamer(ctx, 70, '#22c55e', leeward, 1.6, flow) // lij (groen)

  raf = requestAnimationFrame(draw) // volgende frame plannen (anders staat alles stil)
}

onMounted(() => {
  raf = requestAnimationFrame(draw)
})
onUnmounted(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="telltales">
    <span class="title">Tell-tales</span>
    <canvas ref="canvas" :width="W" :height="H" />
    <div class="legend">
      <span><i class="dot red" /> loef</span>
      <span><i class="dot green" /> lij</span>
    </div>
  </div>
</template>

<style scoped>
.telltales {
  position: fixed;
  top: 16px;
  right: 16px;
  padding: 8px 10px 6px;
  background: rgba(10, 26, 42, 0.82);
  border-radius: 14px;
  backdrop-filter: blur(8px);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
  user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}
.title {
  display: block;
  font-size: 11px;
  color: #9fb6c7;
  margin-bottom: 2px;
}
canvas {
  display: block;
}
.legend {
  display: flex;
  justify-content: space-around;
  font-size: 10px;
  color: #9fb6c7;
  margin-top: 2px;
}
.legend span {
  display: flex;
  align-items: center;
  gap: 4px;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}
.dot.red {
  background: #ef4444;
}
.dot.green {
  background: #22c55e;
}
</style>
