<script setup lang="ts">
import { inject } from 'vue'
import { SIM_KEY } from '../composables/simKey'
import { activeRegion } from '../world/osmConfig'

const sim = inject(SIM_KEY)!
const { osmStatus } = sim
</script>

<template>
  <div class="overlay">
    <div class="box">
      <h1>⛵ Zeilsimulator</h1>
      <p class="region">Vaargebied laden — {{ activeRegion.name }}</p>
      <div class="bar"><div class="fill" /></div>
      <p class="hint">Kaart, gebouwen en boeien ophalen uit OpenStreetMap / OpenSeaMap…</p>
      <p v-if="osmStatus === 'fout'" class="err">
        Kon de kaart niet laden — je vaart zo zonder kaart verder.
      </p>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 50% 35%, #143b5a, #08182a 75%);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  color: #eaf2f8;
}
.box {
  text-align: center;
  width: 320px;
}
h1 {
  font-size: 24px;
  margin-bottom: 14px;
}
.region {
  font-size: 14px;
  color: #cfe0ec;
  margin-bottom: 16px;
}
.bar {
  height: 6px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
  margin-bottom: 14px;
}
.fill {
  height: 100%;
  width: 40%;
  border-radius: 3px;
  background: linear-gradient(90deg, #38bdf8, #7dd3fc);
  animation: slide 1.2s ease-in-out infinite;
}
@keyframes slide {
  0% {
    margin-left: -40%;
  }
  100% {
    margin-left: 100%;
  }
}
.hint {
  font-size: 12px;
  color: #8aa0b1;
  line-height: 1.4;
}
.err {
  margin-top: 12px;
  font-size: 12px;
  color: #fca5a5;
}
</style>
