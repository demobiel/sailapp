<script setup lang="ts">
import { computed } from 'vue'
import { useGltf } from '../composables/useGltf'
import type { ModelProp } from '../world/features'

/**
 * Plaatst één los 3D-model (glTF/GLB) in de wereld op basis van een ModelProp.
 * Kant-en-klare insteek voor toekomstige modellen (Kenney-kits, kaartgenerator).
 */
const props = defineProps<{ model: ModelProp }>()

const object = useGltf(props.model.url)

const position = computed<[number, number, number]>(() => [
  props.model.x,
  props.model.y ?? 0,
  props.model.z,
])
const scale = computed(() => props.model.scale ?? 1)
const rotationY = computed(() => props.model.rotationY ?? 0)
</script>

<template>
  <primitive
    v-if="object"
    :object="object"
    :position="position"
    :scale="[scale, scale, scale]"
    :rotation-y="rotationY"
  />
</template>
