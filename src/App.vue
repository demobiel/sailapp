<script setup lang="ts">
import { onMounted, provide } from 'vue'
import { useSimulation } from './composables/useSimulation'
import { useMultiplayer } from './composables/useMultiplayer'
import { SIM_KEY } from './composables/simKey'
import { MP_KEY } from './composables/mpKey'
import SailScene from './components/SailScene.vue'
import Hud from './components/Hud.vue'
import Minimap from './components/Minimap.vue'
import Telltales from './components/Telltales.vue'
import TouchControls from './components/TouchControls.vue'
import Loading from './components/Loading.vue'

// Eén gedeelde simulatie-instantie voor scene én HUD.
const sim = useSimulation()
provide(SIM_KEY, sim)

// Multiplayer: verbind met de server, deel je boot-state met anderen.
const mp = useMultiplayer(sim)
provide(MP_KEY, mp)
onMounted(() => mp.connect())
</script>

<template>
  <SailScene />
  <Hud />
  <Minimap />
  <Telltales />
  <TouchControls />
  <Loading v-if="!sim.ready.value" />
</template>
