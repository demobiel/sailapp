import { shallowRef } from 'vue'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Object3D } from 'three'

/**
 * Laadt een glTF/GLB-model en geeft een ref naar de scene-root terug, klaar om
 * via `<primitive :object="model" />` te tonen.
 *
 * Dit is de insteek voor toekomstige 3D-modellen (bv. gratis Kenney/Quaternius
 * gebouw-kits, CC0). Een echte-wereld-tiles-laag (Google Photorealistic 3D
 * Tiles via `3d-tiles-renderer`) komt later als aparte laag — die hoort niet
 * hier maar wordt een eigen component.
 *
 * De loader wordt gedeeld (één instantie) zodat we 'm niet per model opnieuw
 * opbouwen.
 */
const loader = new GLTFLoader()

export function useGltf(url: string) {
  const model = shallowRef<Object3D | null>(null)
  loader.load(
    url,
    (gltf) => {
      model.value = gltf.scene
    },
    undefined,
    (err) => {
      console.error(`[useGltf] kon model niet laden: ${url}`, err)
    },
  )
  return model
}
