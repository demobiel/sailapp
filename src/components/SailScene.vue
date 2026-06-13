<script setup lang="ts">
import { TresCanvas } from '@tresjs/core'
import SceneContent from './SceneContent.vue'
</script>

<template>
  <TresCanvas clear-color="#9ec9e8" window-size>
    <SceneContent />
  </TresCanvas>
</template>
