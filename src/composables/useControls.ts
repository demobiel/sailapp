import { onMounted, onUnmounted } from 'vue'
import type { Simulation } from './useSimulation'

/**
 * Toetsenbordbesturing. Houdt bij welke toetsen ingedrukt zijn en past de
 * besturing CONTINU toe (per frame), zodat ingedrukt houden vloeiend stuurt.
 *
 *   A / D        zeil losser / strakker (schoot vieren / aantrekken)
 *   ← / →        roer naar bakboord / stuurboord
 *   spatie       roer centreren
 *
 * Roep `applyInput(dt)` aan in de render-loop. Wanneer geen roertoets ingedrukt
 * is, loopt het roer zachtjes terug naar het midden (zelfcentrerend, realistisch
 * gevoel).
 */
export function useControls(sim: Simulation) {
  const keys = new Set<string>()

  const SAIL_RATE = 45 // graden per seconde
  const RUDDER_RATE = 80 // graden per seconde
  const RUDDER_RETURN = 60 // graden per seconde terug naar midden

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase()
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) {
      e.preventDefault()
    }
    if (k === ' ') {
      sim.centerRudder()
      return
    }
    if (k === 'p') {
      sim.paused.value = !sim.paused.value
      return
    }
    if (k === 's') {
      sim.spinnaker.value = !sim.spinnaker.value
      return
    }
    keys.add(k)
  }

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.key.toLowerCase())
  }

  function applyInput(dt: number) {
    // Zeil: A = vieren (losser), D = aantrekken (strakker).
    if (keys.has('a')) sim.nudgeSailDeg(SAIL_RATE * dt)
    if (keys.has('d')) sim.nudgeSailDeg(-SAIL_RATE * dt)

    // Roer: pijltjes sturen, anders zachtjes terug naar midden.
    const left = keys.has('arrowleft')
    const right = keys.has('arrowright')
    if (left && !right) {
      sim.nudgeRudderDeg(-RUDDER_RATE * dt)
    } else if (right && !left) {
      sim.nudgeRudderDeg(RUDDER_RATE * dt)
    } else {
      const cur = (sim.boat.rudder * 180) / Math.PI
      if (Math.abs(cur) > 0.1) {
        const back = Math.sign(cur) * Math.min(Math.abs(cur), RUDDER_RETURN * dt)
        sim.setRudderDeg(cur - back)
      }
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
  })
  onUnmounted(() => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
  })

  return { applyInput }
}
