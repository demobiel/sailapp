import { OVERPASS_URL, type OsmRegion } from './osmConfig'

/**
 * Laadt een vaargebied uit OpenStreetMap / OpenSeaMap via de Overpass API en
 * projecteert alles naar lokale meters (XZ-vlak, oorsprong = middelpunt).
 *
 * We halen op: water (meer/zee), land (kustlijn/landgebruik), gebouwen
 * (geëxtrudeerd) en seamark-boeien/bakens (de OpenSeaMap-laag zit als tags in de
 * OSM-data). Diepte (bathymetrie) is een aparte bron — nog niet hier.
 *
 * Coördinaten: x = oost(+), z = noord(−). Waterlijn op y = 0.
 */
export type Ring = Array<[number, number]>

export interface OsmBuilding {
  ring: Ring
  height: number
}
export interface OsmArea {
  /** Buitenring. */
  outer: Ring
  /** Binnenringen (gaten / eilandjes). */
  holes: Ring[]
}
export type BuoyColor = 'red' | 'green' | 'yellow' | 'white'
export interface OsmBuoy {
  x: number
  z: number
  color: BuoyColor
}

export interface OsmWorldData {
  /** Wateroppervlakken (meer/zee), met eilandjes als gaten. */
  water: OsmArea[]
  /** Landgebieden (kustlijn-eilanden, bos, landgebruik). */
  land: OsmArea[]
  buildings: OsmBuilding[]
  buoys: OsmBuoy[]
  /** Halve breedte van het gebied (m) — handig voor de land-basis. */
  extent: number
}

interface OverpassNode {
  type: 'node'
  id: number
  lat: number
  lon: number
  tags?: Record<string, string>
}
interface OverpassWay {
  type: 'way'
  id: number
  nodes: number[]
  tags?: Record<string, string>
}
interface OverpassRel {
  type: 'relation'
  id: number
  members: Array<{ type: string; ref: number; role: string }>
  tags?: Record<string, string>
}
type OverpassEl = OverpassNode | OverpassWay | OverpassRel

function buildingHeight(tags: Record<string, string>): number {
  if (tags['height']) {
    const h = parseFloat(tags['height'])
    if (!isNaN(h)) return h
  }
  if (tags['building:levels']) {
    const l = parseFloat(tags['building:levels'])
    if (!isNaN(l)) return l * 3.1
  }
  return 6
}

function buoyColor(tags: Record<string, string>): BuoyColor {
  const c =
    tags['seamark:buoy_lateral:colour'] ||
    tags['seamark:buoy_cardinal:colour'] ||
    tags['seamark:buoy_special_purpose:colour'] ||
    tags['seamark:beacon_lateral:colour'] ||
    ''
  if (c.includes('red')) return 'red'
  if (c.includes('green')) return 'green'
  if (c.includes('yellow')) return 'yellow'
  return 'white'
}

export async function fetchOsmWorld(region: OsmRegion): Promise<OsmWorldData> {
  const mLat = 111320
  const mLon = 111320 * Math.cos((region.lat * Math.PI) / 180)
  const dLat = region.radius / mLat
  const dLon = region.radius / mLon
  const s = region.lat - dLat
  const n = region.lat + dLat
  const w = region.lon - dLon
  const e = region.lon + dLon
  const bbox = `${s},${w},${n},${e}`

  const query = `[out:json][timeout:40];
(
  way["natural"="water"](${bbox});
  relation["natural"="water"](${bbox});
  way["natural"="coastline"](${bbox});
  way["landuse"](${bbox});
  way["natural"="wood"](${bbox});
  way["building"](${bbox});
  relation["building"](${bbox});
  node["seamark:type"](${bbox});
);
out body;
>;
out skel qt;`

  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    body: 'data=' + encodeURIComponent(query),
  })
  if (!res.ok) throw new Error(`Overpass ${res.status}`)
  const json = (await res.json()) as { elements: OverpassEl[] }

  const nodes = new Map<number, OverpassNode>()
  const ways = new Map<number, OverpassWay>()
  const rels: OverpassRel[] = []
  for (const el of json.elements) {
    if (el.type === 'node') nodes.set(el.id, el)
    else if (el.type === 'way') ways.set(el.id, el)
    else if (el.type === 'relation') rels.push(el)
  }

  const proj = (lat: number, lon: number): [number, number] => [
    (lon - region.lon) * mLon,
    -(lat - region.lat) * mLat,
  ]
  const ringOfWay = (way: OverpassWay): Ring =>
    way.nodes
      .map((id) => nodes.get(id))
      .filter((nd): nd is OverpassNode => !!nd)
      .map((nd) => proj(nd.lat, nd.lon))

  // Node-id-ring → coördinaat-ring.
  const idsToRing = (ids: number[]): Ring =>
    ids
      .map((id) => nodes.get(id))
      .filter((nd): nd is OverpassNode => !!nd)
      .map((nd) => proj(nd.lat, nd.lon))

  // Point-in-polygon (lokaal, voor het toewijzen van gaten aan een buitenring).
  const inRing = (x: number, z: number, ring: Ring): boolean => {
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

  // OSM-multipolygoon: rijg losse member-ways aan elkaar tot gesloten ringen
  // door telkens een stuk te zoeken dat op het huidige eindpunt aansluit.
  const assembleRings = (wayNodeLists: number[][]): number[][] => {
    const segs = wayNodeLists.map((n) => n.slice()).filter((n) => n.length >= 2)
    const rings: number[][] = []
    while (segs.length) {
      const ring = segs.pop() as number[]
      let changed = true
      while (ring[0] !== ring[ring.length - 1] && changed) {
        changed = false
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i]
          const tail = ring[ring.length - 1]
          const head = ring[0]
          if (s[0] === tail) ring.push(...s.slice(1))
          else if (s[s.length - 1] === tail) ring.push(...s.slice(0, -1).reverse())
          else if (s[s.length - 1] === head) ring.unshift(...s.slice(0, -1))
          else if (s[0] === head) ring.unshift(...s.slice(1).reverse())
          else continue
          segs.splice(i, 1)
          changed = true
          break
        }
      }
      rings.push(ring)
    }
    return rings
  }

  const isClosed = (way: OverpassWay) =>
    way.nodes.length > 3 && way.nodes[0] === way.nodes[way.nodes.length - 1]

  const water: OsmArea[] = []
  const land: OsmArea[] = []
  const buildings: OsmBuilding[] = []
  const buoys: OsmBuoy[] = []
  const usedInRel = new Set<number>()

  // Multipolygon-relaties (water): rijg de outer-/inner-ways aan elkaar tot
  // gesloten ringen. Outer = water; inner = eilandjes (gat), toegewezen aan de
  // buitenring die ze bevatten.
  for (const rel of rels) {
    if (rel.tags?.['natural'] !== 'water') continue
    const outerWays: number[][] = []
    const innerWays: number[][] = []
    for (const m of rel.members) {
      if (m.type !== 'way') continue
      const way = ways.get(m.ref)
      if (!way) continue
      usedInRel.add(m.ref)
      ;(m.role === 'inner' ? innerWays : outerWays).push(way.nodes)
    }
    const outerRings = assembleRings(outerWays)
      .map(idsToRing)
      .filter((r) => r.length >= 3)
    const innerRings = assembleRings(innerWays)
      .map(idsToRing)
      .filter((r) => r.length >= 3)
    for (const outer of outerRings) {
      const holes = innerRings.filter((h) => inRing(h[0][0], h[0][1], outer))
      water.push({ outer, holes })
    }
  }

  for (const way of ways.values()) {
    const tags = way.tags ?? {}
    const ring = ringOfWay(way)
    if (tags['building']) {
      if (ring.length >= 3) buildings.push({ ring, height: buildingHeight(tags) })
      continue
    }
    if (usedInRel.has(way.id)) continue
    if (!isClosed(way) && tags['natural'] !== 'coastline') continue
    if (ring.length < 3) continue
    if (tags['natural'] === 'water') water.push({ outer: ring, holes: [] })
    else if (
      tags['natural'] === 'coastline' ||
      tags['natural'] === 'wood' ||
      tags['landuse']
    )
      land.push({ outer: ring, holes: [] })
  }

  for (const nd of nodes.values()) {
    const tags = nd.tags
    if (!tags || !tags['seamark:type']) continue
    const type = tags['seamark:type']
    if (!/buoy|beacon|mooring/.test(type)) continue
    const [x, z] = proj(nd.lat, nd.lon)
    buoys.push({ x, z, color: buoyColor(tags) })
  }

  return { water, land, buildings, buoys, extent: region.radius }
}
