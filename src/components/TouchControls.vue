<script setup lang="ts">
import { computed, inject, onUnmounted } from 'vue'
import { SIM_KEY } from '../composables/simKey'

/**
 * Touch-vriendelijke besturing voor tablet/iPad: grote vasthoud-knoppen voor
 * roer en zeilstand. In plaats van de fysica-API te dupliceren sturen we
 * SYNTHETISCHE toetsaanslagen naar het venster, zodat exact dezelfde besturing
 * uit `useControls` wordt hergebruikt — inclusief het zelfcentrerende roer
 * zodra je een roerknop loslaat.
 *
 * Standaard alleen zichtbaar op touch-apparaten (grove aanwijzer). Op desktop
 * blijft de muis/het toetsenbord leidend en blijft het scherm schoon.
 */
const sim = inject(SIM_KEY)!
const { view } = sim

const RAD = 180 / Math.PI
const sailDeg = computed(() => Math.round(view.sailEase * RAD))
const rudderDeg = computed(() => Math.round(view.rudder * RAD))

// Houd bij welke "toetsen" actief zijn, zodat we niet dubbel keydown sturen en
// alles netjes loslaten als het component verdwijnt.
const active = new Set<string>()

function press(key: string) {
  if (active.has(key)) return
  active.add(key)
  window.dispatchEvent(new KeyboardEvent('keydown', { key }))
}
function release(key: string) {
  if (!active.has(key)) return
  active.delete(key)
  window.dispatchEvent(new KeyboardEvent('keyup', { key }))
}
function tap(key: string) {
  // Eenmalige actie (bv. roer centreren): kort in- en weer uitdrukken.
  window.dispatchEvent(new KeyboardEvent('keydown', { key }))
  window.dispatchEvent(new KeyboardEvent('keyup', { key }))
}

// Pointer capture zorgt dat een ingedrukte knop blijft sturen ook als je vinger
// een beetje verschuift; we laten los bij up/cancel.
function onDown(e: PointerEvent, key: string) {
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  press(key)
}

onUnmounted(() => {
  for (const k of [...active]) release(k)
})
</script>

<template>
  <div class="touch">
    <!-- Roer (links): vasthouden om te sturen, midden centreert -->
    <div class="pad rudder">
      <div class="pad-label">Roer <b>{{ rudderDeg }}°</b></div>
      <div class="row">
        <button
          class="big"
          @pointerdown="onDown($event, 'ArrowLeft')"
          @pointerup="release('ArrowLeft')"
          @pointercancel="release('ArrowLeft')"
          @contextmenu.prevent
        >◄<small>bakboord</small></button>
        <button class="mid" @pointerdown="tap(' ')" @contextmenu.prevent>
          ⊙<small>midden</small>
        </button>
        <button
          class="big"
          @pointerdown="onDown($event, 'ArrowRight')"
          @pointerup="release('ArrowRight')"
          @pointercancel="release('ArrowRight')"
          @contextmenu.prevent
        >►<small>stuurboord</small></button>
      </div>
    </div>

    <!-- Zeil (rechts): vasthouden om te vieren / aan te trekken -->
    <div class="pad sail">
      <div class="pad-label">Zeil <b>{{ sailDeg }}°</b></div>
      <div class="row">
        <button
          class="big"
          @pointerdown="onDown($event, 'a')"
          @pointerup="release('a')"
          @pointercancel="release('a')"
          @contextmenu.prevent
        >▽<small>vieren</small></button>
        <button
          class="big"
          @pointerdown="onDown($event, 'd')"
          @pointerup="release('d')"
          @pointercancel="release('d')"
          @contextmenu.prevent
        >△<small>aantrekken</small></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.touch {
  position: fixed;
  inset: auto 0 0 0;
  bottom: max(18px, env(safe-area-inset-bottom));
  /* Standaard verbergen; alleen tonen op touch-apparaten (grove aanwijzer). */
  display: none;
  justify-content: space-between;
  align-items: flex-end;
  padding: 0 max(18px, env(safe-area-inset-left)) 0 max(18px, env(safe-area-inset-right));
  pointer-events: none; /* alleen de knoppen vangen aanrakingen */
  z-index: 20;
}
@media (pointer: coarse) {
  .touch {
    display: flex;
  }
}
.pad {
  pointer-events: auto;
  background: rgba(10, 26, 42, 0.62);
  backdrop-filter: blur(8px);
  border-radius: 18px;
  padding: 10px 12px 12px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
  user-select: none;
}
.pad-label {
  color: #9fb6c7;
  font-size: 13px;
  margin: 0 4px 8px;
  text-align: center;
}
.pad-label b {
  color: #fff;
  font-variant-numeric: tabular-nums;
}
.row {
  display: flex;
  gap: 10px;
}
button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border: none;
  border-radius: 16px;
  background: #1e6091;
  color: #fff;
  font-size: 30px;
  line-height: 1;
  touch-action: none; /* geen scroll/zoom-gebaren op de knoppen */
  -webkit-user-select: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  cursor: pointer;
}
button small {
  font-size: 12px;
  opacity: 0.85;
  font-weight: 600;
}
button.big {
  width: 88px;
  height: 88px;
}
button.mid {
  width: 64px;
  height: 88px;
  background: #2a4a63;
  font-size: 24px;
}
button:active {
  background: #2a7ab0;
  transform: scale(0.96);
}
button.mid:active {
  background: #3a6a8a;
}
</style>
