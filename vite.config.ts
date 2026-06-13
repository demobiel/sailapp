import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { templateCompilerOptions } from '@tresjs/core'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    // templateCompilerOptions tells Vue's compiler that <Tres*> tags are
    // custom elements handled by the TresJS renderer (prevents warnings).
    vue({
      ...templateCompilerOptions,
    }),
  ],
  server: {
    // Vaste poort zodat de URL niet verspringt; faal liever dan stilletjes
    // naar een andere poort te wisselen.
    port: 5180,
    strictPort: true,
  },
})
