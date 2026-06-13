import { BufferAttribute, BufferGeometry } from 'three'

/**
 * Genereert een gelofte kielboot-romp als BufferGeometry.
 *
 * We loften dwarsdoorsnedes (stations) van het hek (−x) naar de boeg (+x). Per
 * station loopt een doorsnede van de kiellijn (onderkant, midscheeps z=0) naar
 * het boord (sheer, buitenkant). Naar de boeg toe loopt de breedte naar 0 (een
 * spitse steven); aan het hek blijft een vlakke spiegel (transom).
 *
 * Lokaal frame: boeg = +x, omhoog = +y, stuurboord/​bakboord = ±z. De waterlijn
 * ligt rond y = 0.
 */
export interface HullOptions {
  loa: number
  beam: number
  /** Hoe diep de romp(bodem) onder water steekt (zonder kiel). */
  hullDepth?: number
  /** Vrijboord (dekrand boven water). */
  freeboard?: number
  /** Aantal stations (lengte) en doorsnedepunten. */
  stations?: number
  sectionPoints?: number
}

/** Gedeeld romp-profiel (zodat romp én dek exact dezelfde omtrek gebruiken). */
function hullProfile(opts: HullOptions) {
  const loa = opts.loa
  const beam = opts.beam
  const hullDepth = opts.hullDepth ?? 0.28
  const freeboard = opts.freeboard ?? 0.55
  const halfBeam = beam / 2
  const xStern = -loa / 2

  // t in [0,1]: 0 = hek, 1 = boeg. Halve breedte op station t.
  const bw = (t: number): number => {
    if (t >= 0.42) {
      const u = (t - 0.42) / 0.58 // 0 bij t=0.42, 1 bij de boeg
      return halfBeam * Math.sqrt(Math.max(0, 1 - u * u)) // naar 0 aan de boeg
    }
    return halfBeam * (0.82 + 0.18 * (t / 0.42))
  }
  // Sheer-hoogte (dekrand) — iets hoger naar de boeg voor vrijboord/spring.
  const sheerY = (t: number): number => freeboard * (0.9 + 0.45 * t * t)
  // Bodemdiepte (romp) onder water — 0 aan de uiteinden, max midscheeps.
  const keelY = (t: number): number => {
    const s = Math.sin(Math.PI * Math.min(Math.max(t, 0), 1))
    return -hullDepth * Math.pow(s, 0.65)
  }
  return { loa, xStern, bw, sheerY, keelY }
}

export function createHullGeometry(opts: HullOptions): BufferGeometry {
  const NS = opts.stations ?? 28
  const NP = opts.sectionPoints ?? 10
  const { loa, xStern, bw, sheerY, keelY } = hullProfile(opts)

  // Eén doorsnedepunt (t, s in [0,1], side ±1). s=0 kiellijn, s=1 boord.
  const point = (t: number, s: number, side: number): [number, number, number] => {
    const x = xStern + t * loa
    const z = side * bw(t) * Math.sin((s * Math.PI) / 2)
    const ky = keelY(t)
    const sy = sheerY(t)
    const y = ky + (sy - ky) * Math.pow(s, 1.3)
    return [x, y, z]
  }

  const verts: number[] = []
  const pushGrid = (side: number) => {
    for (let i = 0; i <= NS; i++) {
      const t = i / NS
      for (let j = 0; j <= NP; j++) {
        const s = j / NP
        const [x, y, z] = point(t, s, side)
        verts.push(x, y, z)
      }
    }
  }
  const stride = (NP + 1)
  const sbOffset = 0
  pushGrid(1) // stuurboord (z ≥ 0)
  const pbOffset = (NS + 1) * stride
  pushGrid(-1) // bakboord (z ≤ 0)

  const idx: number[] = []
  const quad = (a: number, b: number, c: number, d: number) => {
    idx.push(a, b, c, a, c, d)
  }
  // Stuurboord: winding zo dat normalen naar buiten wijzen.
  for (let i = 0; i < NS; i++) {
    for (let j = 0; j < NP; j++) {
      const a = sbOffset + i * stride + j
      const b = sbOffset + (i + 1) * stride + j
      const c = sbOffset + (i + 1) * stride + (j + 1)
      const d = sbOffset + i * stride + (j + 1)
      quad(a, d, c, b)
    }
  }
  // Bakboord: gespiegeld, dus omgekeerde winding.
  for (let i = 0; i < NS; i++) {
    for (let j = 0; j < NP; j++) {
      const a = pbOffset + i * stride + j
      const b = pbOffset + (i + 1) * stride + j
      const c = pbOffset + (i + 1) * stride + (j + 1)
      const d = pbOffset + i * stride + (j + 1)
      quad(a, b, c, d)
    }
  }
  // Spiegel (transom) aan het hek (i=0): verbind stuurboord- en bakboordrand.
  for (let j = 0; j < NP; j++) {
    const sb0 = sbOffset + 0 * stride + j
    const pb0 = pbOffset + 0 * stride + j
    quad(sb0, sb0 + 1, pb0 + 1, pb0)
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3))
  geometry.setIndex(idx)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * Dekvlak dat exact de romp-omtrek (de sheer-lijn) volgt en naar de boeg taps
 * toeloopt — zodat het dek niet door de romp/boeg steekt. Ligt iets onder de
 * dekrand zodat de romprand zichtbaar blijft.
 */
export function createDeckGeometry(opts: HullOptions): BufferGeometry {
  const NS = opts.stations ?? 28
  const { loa, xStern, bw, sheerY } = hullProfile(opts)

  const verts: number[] = []
  for (let i = 0; i <= NS; i++) {
    const t = i / NS
    const x = xStern + t * loa
    const y = sheerY(t) - 0.03 // net onder de dekrand
    const w = bw(t) * 0.97 // iets ingehouden t.o.v. de romprand
    verts.push(x, y, w) // stuurboord
    verts.push(x, y, -w) // bakboord
  }
  const idx: number[] = []
  for (let i = 0; i < NS; i++) {
    const sb = i * 2
    const pb = i * 2 + 1
    const sbN = (i + 1) * 2
    const pbN = (i + 1) * 2 + 1
    // Normaal omhoog (+y).
    idx.push(sb, sbN, pb, pb, sbN, pbN)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3))
  geometry.setIndex(idx)
  geometry.computeVertexNormals()
  return geometry
}
