import { reactive, ref, shallowRef, watch } from 'vue'
import { createBoat, step, type BoatState, type StepDiagnostics } from '../physics/boat'
import type { TrueWind } from '../physics/wind'
import { SHEET_MIN_DEG, SHEET_MAX_DEG } from '../physics/boatProfile'
import { useOsm } from './useOsm'
import type { Ring } from '../world/osm'

/** Ray-casting: ligt punt (x,z) binnen een polygon-ring? */
function pointInRing(x: number, z: number, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const zi = ring[i][1]
    const xj = ring[j][0]
    const zj = ring[j][1]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}


/**
 * Houdt de simulatietoestand vast en levert een `tick(dt)` die één fysica-stap
 * uitvoert. De TresJS render-loop roept `tick` elke frame aan; de reactieve
 * refs sturen vervolgens de 3D-meshes en de HUD aan.
 *
 * De `BoatState` zelf is bewust géén diep-reactief object (de fysica muteert
 * het elke frame in-place); we spiegelen de relevante waarden naar refs voor de
 * weergave. Dat houdt de hot loop goedkoop.
 */
export function useSimulation() {
  const boat: BoatState = createBoat()
  const { data: osm, status: osmStatus } = useOsm()

  // De simulatie is pas "klaar" als de kaart geladen is én de boot in het water
  // nabij Veere is neergezet. Tot dan houden we de fysica stil en toont de UI een
  // laadscherm.
  const ready = ref(false)

  // Bevaarbaar = binnen een water-polygoon (het meer), buiten de eilandjes.
  function isNavigable(x: number, z: number): boolean {
    const d = osm.value
    if (!d || d.water.length === 0) return true // kaart nog niet geladen → vrij
    for (const w of d.water) {
      if (pointInRing(x, z, w.outer)) {
        for (const hole of w.holes) if (pointInRing(x, z, hole)) return false
        // Losse land-eilandjes binnen het meer blokkeren ook.
        for (const a of d.land) if (pointInRing(x, z, a.outer)) return false
        return true
      }
    }
    return false
  }

  // Zoek een bevaarbaar punt dichtbij een doel (spiraal naar buiten). Wordt
  // gebruikt om de boot in het water bij Veere te droppen.
  function findSpawn(tx: number, tz: number): [number, number] {
    if (isNavigable(tx, tz)) return [tx, tz]
    for (let r = 30; r <= 2500; r += 30) {
      const steps = Math.max(8, Math.round((2 * Math.PI * r) / 40))
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2
        const x = tx + Math.cos(a) * r
        const z = tz + Math.sin(a) * r
        if (isNavigable(x, z)) return [x, z]
      }
    }
    return [tx, tz]
  }

  // "Aan de grond lopen": zodra de boot het water verlaat, terug naar de laatste
  // geldige plek en de snelheid het land in annuleren (glijdt langs de kust).
  let lastWaterX = 0
  let lastWaterZ = 0
  let everFloated = false
  function resolveLandCollision() {
    if (isNavigable(boat.pos.x, boat.pos.y)) {
      lastWaterX = boat.pos.x
      lastWaterZ = boat.pos.y
      everFloated = true
      return
    }
    if (!everFloated) return // start mogelijk op land → laat 'm eerst water vinden
    const moveX = boat.pos.x - lastWaterX
    const moveZ = boat.pos.y - lastWaterZ
    boat.pos.x = lastWaterX
    boat.pos.y = lastWaterZ
    const len = Math.hypot(moveX, moveZ)
    if (len > 1e-6) {
      const nx = moveX / len
      const nz = moveZ / len
      const vn = boat.vel.x * nx + boat.vel.y * nz
      if (vn > 0) {
        boat.vel.x -= vn * nx
        boat.vel.y -= vn * nz
      }
    }
  }

  // Ware wind: standaard 14 kn uit het westen (waait naar het oosten => +x).
  const wind = reactive<TrueWind>({
    directionRad: 0,
    speed: 14 * 0.5144,
  })

  const paused = ref(false)
  const showVectors = ref(true)
  const spinnaker = ref(false) // spinnaker gehesen?

  // Reactieve spiegel van de toestand voor weergave.
  const view = reactive({
    posX: 0,
    posZ: 0,
    heading: 0,
    speed: 0,
    sailEase: boat.sailEase,
    rudder: boat.rudder,
    heel: 0,
  })

  const diagnostics = shallowRef<StepDiagnostics | null>(null)

  // Doelpunt voor de spawn: het water vlak bij Veere (lokale meters t.o.v. het
  // gebiedsmiddelpunt). findSpawn schuift op naar het dichtstbijzijnde water.
  const SPAWN_TARGET: [number, number] = [-1245, 55]

  // Zodra de kaart geladen is: zoek water bij Veere en zet de boot daar neer.
  watch(
    osm,
    (d) => {
      if (!d || ready.value) return
      const [sx, sz] = findSpawn(SPAWN_TARGET[0], SPAWN_TARGET[1])
      boat.pos.x = sx
      boat.pos.y = sz
      boat.vel.x = 0
      boat.vel.y = 0
      lastWaterX = sx
      lastWaterZ = sz
      everFloated = true
      ready.value = true
    },
    { immediate: true },
  )

  // Als OSM faalt: toch starten (vrij varen, geen kaart/collision) i.p.v. blijven hangen.
  watch(osmStatus, (s) => {
    if (s === 'fout' && !ready.value) {
      everFloated = false
      ready.value = true
    }
  })

  function tick(dt: number) {
    boat.spinnaker = spinnaker.value
    if (ready.value && !paused.value) {
      diagnostics.value = step(boat, wind, dt)
      resolveLandCollision()
    }
    view.posX = boat.pos.x
    view.posZ = boat.pos.y // fysica-y => wereld-z in 3D
    view.heading = boat.heading
    view.speed = Math.hypot(boat.vel.x, boat.vel.y)
    view.sailEase = boat.sailEase
    view.rudder = boat.rudder
    view.heel = boat.heel
  }

  function setSailEaseDeg(deg: number) {
    // Begrens op het schoot-bereik van deze boot (min/max schoothoek).
    const clamped = Math.min(SHEET_MAX_DEG, Math.max(SHEET_MIN_DEG, deg))
    boat.sailEase = (clamped * Math.PI) / 180
    view.sailEase = boat.sailEase
  }

  function setRudderDeg(deg: number) {
    boat.rudder = (deg * Math.PI) / 180
    view.rudder = boat.rudder
  }

  function nudgeSailDeg(delta: number) {
    const deg = (boat.sailEase * 180) / Math.PI + delta
    setSailEaseDeg(deg) // setSailEaseDeg begrenst zelf op het schoot-bereik
  }

  function nudgeRudderDeg(delta: number) {
    const deg = (boat.rudder * 180) / Math.PI + delta
    setRudderDeg(Math.min(35, Math.max(-35, deg)))
  }

  function centerRudder() {
    setRudderDeg(0)
  }

  function reset() {
    const fresh = createBoat()
    // Terug naar het water bij Veere (niet naar de oorsprong, die op land kan liggen).
    const [sx, sz] = findSpawn(SPAWN_TARGET[0], SPAWN_TARGET[1])
    boat.pos = { x: sx, y: sz }
    boat.vel = fresh.vel
    boat.heading = fresh.heading
    boat.yawRate = fresh.yawRate
    boat.sailEase = fresh.sailEase
    boat.rudder = fresh.rudder
    boat.heel = 0
    boat.heelRate = 0
    lastWaterX = sx
    lastWaterZ = sz
    everFloated = true
    diagnostics.value = null
  }

  return {
    boat,
    wind,
    paused,
    showVectors,
    spinnaker,
    ready,
    osmStatus,
    view,
    diagnostics,
    tick,
    setSailEaseDeg,
    setRudderDeg,
    nudgeSailDeg,
    nudgeRudderDeg,
    centerRudder,
    reset,
  }
}

export type Simulation = ReturnType<typeof useSimulation>
