import http from 'http'
import path from 'path'
import { fileURLToPath } from 'url'
import express from 'express'
import { WebSocketServer } from 'ws'

/**
 * Multiplayer-server voor de zeilsimulator.
 *
 * - Serveert de gebouwde Vue-app (../dist).
 * - WebSocket op /ws: relay-model. Elke client stuurt zijn eigen boot-state;
 *   de server bundelt alle states en stuurt ze ~15×/s naar iedereen door.
 * - De server bezit de gedeelde WIND, zodat alle spelers dezelfde condities
 *   hebben. Een client mag de wind aanpassen; de server verspreidt dat.
 *
 * Bewust GEEN fysica op de server (client-authoritative): licht en simpel.
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dist = path.join(__dirname, '..', 'dist')

const app = express()
app.use(express.static(dist))
// SPA-fallback (alles wat geen bestand is → index.html).
app.get(/^(?!\/ws).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')))

const server = http.createServer(app)
const wss = new WebSocketServer({ server, path: '/ws' })

const COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#fde047']
const NAMES = ['Zeehond', 'Meeuw', 'Stormvogel', 'Aalscholver', 'Bruinvis', 'Scholekster', 'Zeearend', 'Lepelaar']

let nextId = 1
/** id → { ws, id, name, color, boat } */
const players = new Map()
/** Gedeelde wind (richting waar de wind heen waait + snelheid m/s). */
let wind = { directionRad: 0, speed: 7 }

const pub = (p) => ({ id: p.id, name: p.name, color: p.color, boat: p.boat })

function broadcast(obj, exceptId = null) {
  const data = JSON.stringify(obj)
  for (const p of players.values()) {
    if (p.id === exceptId) continue
    if (p.ws.readyState === 1) p.ws.send(data)
  }
}

wss.on('connection', (ws) => {
  const id = nextId++
  const color = COLORS[id % COLORS.length]
  const name = `${NAMES[Math.floor(Math.random() * NAMES.length)]} ${id}`
  const player = { ws, id, name, color, boat: null }
  players.set(id, player)

  ws.send(
    JSON.stringify({
      type: 'welcome',
      id,
      name,
      color,
      wind,
      players: [...players.values()].filter((p) => p.id !== id).map(pub),
    }),
  )
  broadcast({ type: 'join', player: pub(player) }, id)

  ws.on('message', (raw) => {
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    if (msg.type === 'state') {
      player.boat = msg.boat
    } else if (msg.type === 'wind' && msg.wind) {
      wind = { directionRad: msg.wind.directionRad, speed: msg.wind.speed }
      broadcast({ type: 'wind', wind })
    }
  })

  ws.on('close', () => {
    players.delete(id)
    broadcast({ type: 'leave', id })
  })
})

// Bundel alle boot-states en stuur ze ~15×/s rond.
setInterval(() => {
  const states = []
  for (const p of players.values()) if (p.boat) states.push({ id: p.id, boat: p.boat })
  if (states.length) broadcast({ type: 'states', states })
}, 66)

const PORT = process.env.PORT || 3000
server.listen(PORT, () => console.log(`⛵ Zeilsim-server op poort ${PORT}`))
