import { computed, nextTick, reactive, ref, watch } from 'vue'
import type { Simulation } from './useSimulation'

/** Eén andere speler (relay-model). t* = laatst ontvangen doelwaarden voor interpolatie. */
export interface RemoteBoat {
  id: number
  name: string
  color: string
  tx: number
  tz: number
  theading: number
  theel: number
  tsail: number
  tboom: number
  spinnaker: boolean
}

interface BoatState {
  x: number
  z: number
  heading: number
  heel: number
  sailEase: number
  boomAngle: number
  spinnaker: boolean
}

/**
 * Multiplayer (client). Verbindt met de WebSocket-server, stuurt ~15×/s de
 * eigen boot-state en houdt een reactieve map van andere spelers bij. De wind
 * komt van de server (gedeeld); lokale windwijzigingen sturen we door.
 */
export function useMultiplayer(sim: Simulation) {
  const remote = reactive(new Map<number, RemoteBoat>())
  const connected = ref(false)
  const me = reactive({ id: 0, name: '', color: '#ffffff' })
  const playerCount = computed(() => remote.size + (connected.value ? 1 : 0))

  let ws: WebSocket | null = null
  let sendTimer: ReturnType<typeof setInterval> | null = null
  let suppressWind = false

  const wsUrl = () =>
    import.meta.env.DEV
      ? `ws://${location.hostname}:3000/ws`
      : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`

  function addRemote(p: { id: number; name: string; color: string; boat: BoatState | null }) {
    remote.set(p.id, {
      id: p.id,
      name: p.name,
      color: p.color,
      tx: p.boat?.x ?? 0,
      tz: p.boat?.z ?? 0,
      theading: p.boat?.heading ?? 0,
      theel: p.boat?.heel ?? 0,
      tsail: p.boat?.sailEase ?? 0,
      tboom: p.boat?.boomAngle ?? 0,
      spinnaker: p.boat?.spinnaker ?? false,
    })
  }

  function updateRemote(id: number, b: BoatState) {
    const r = remote.get(id)
    if (!r) return
    r.tx = b.x
    r.tz = b.z
    r.theading = b.heading
    r.theel = b.heel
    r.tsail = b.sailEase
    r.tboom = b.boomAngle
    r.spinnaker = b.spinnaker
  }

  function applyWind(w: { directionRad: number; speed: number }) {
    suppressWind = true
    sim.wind.directionRad = w.directionRad
    sim.wind.speed = w.speed
    nextTick(() => {
      suppressWind = false
    })
  }

  function handle(m: any) {
    switch (m.type) {
      case 'welcome':
        me.id = m.id
        me.name = m.name
        me.color = m.color
        applyWind(m.wind)
        for (const p of m.players) addRemote(p)
        break
      case 'join':
        addRemote(m.player)
        break
      case 'leave':
        remote.delete(m.id)
        break
      case 'wind':
        applyWind(m.wind)
        break
      case 'states':
        for (const s of m.states) if (s.id !== me.id) updateRemote(s.id, s.boat)
        break
    }
  }

  function ownState(): BoatState {
    const d = sim.diagnostics.value
    return {
      x: sim.boat.pos.x,
      z: sim.boat.pos.y, // fysica-y => wereld-z
      heading: sim.boat.heading,
      heel: sim.boat.heel,
      sailEase: sim.boat.sailEase,
      boomAngle: d ? d.boomAngle : 0,
      spinnaker: sim.spinnaker.value,
    }
  }

  function connect() {
    ws = new WebSocket(wsUrl())
    ws.onopen = () => {
      connected.value = true
      sendTimer = setInterval(() => {
        if (ws?.readyState === 1 && sim.ready.value) {
          ws.send(JSON.stringify({ type: 'state', boat: ownState() }))
        }
      }, 66)
    }
    ws.onmessage = (e) => {
      try {
        handle(JSON.parse(e.data))
      } catch {
        /* negeer */
      }
    }
    ws.onclose = () => {
      connected.value = false
      remote.clear()
      if (sendTimer) clearInterval(sendTimer)
      sendTimer = null
      setTimeout(connect, 2000) // herverbinden
    }
    ws.onerror = () => ws?.close()
  }

  // Lokale windwijzigingen doorsturen (tenzij ze net van de server kwamen).
  watch(
    () => [sim.wind.directionRad, sim.wind.speed],
    () => {
      if (suppressWind || ws?.readyState !== 1) return
      ws.send(JSON.stringify({ type: 'wind', wind: { directionRad: sim.wind.directionRad, speed: sim.wind.speed } }))
    },
  )

  return { remote, connected, me, playerCount, connect }
}

export type Multiplayer = ReturnType<typeof useMultiplayer>
