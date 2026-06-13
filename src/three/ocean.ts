import {
  DataTexture,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  Vector3,
} from 'three'
import { Water } from 'three/examples/jsm/objects/Water.js'

/**
 * Bouwt een groot wateroppervlak met de three.js `Water`-shader. De shader
 * heeft een herhalende normal-map nodig voor de rimpels; die genereren we
 * procedureel zodat we geen externe texture-bestanden hoeven te laden.
 *
 * In plaats van losse ruis (die korrelig/vlak oogt) stapelen we hier meerdere
 * sinus-golflagen met verschillende richtingen, golflengtes en amplitudes. Dat
 * geeft een hoogtekaart die op echte capillaire golfjes lijkt. Uit die
 * hoogtekaart leiden we de normalen af (via de helling) en coderen die als RGB.
 * De golven worden zo gesampled dat de texture naadloos tileable blijft
 * (RepeatWrapping), wat essentieel is omdat de Water-shader de map vele malen
 * over het 10000-unit oppervlak herhaalt.
 */

/** Eén richtinggevoelige golflaag voor de procedurele hoogtekaart. */
interface WaveLayer {
  /** Aantal volledige golfperiodes over de breedte/hoogte (geheel → tileable). */
  freqX: number
  freqY: number
  /** Hoogtebijdrage van deze laag. */
  amplitude: number
  /** Faseverschuiving zodat lagen niet samenvallen. */
  phase: number
}

function makeRippleNormalMap(size = 512): DataTexture {
  // Een set golflagen: enkele grote, trage deinende golven plus fijnere
  // rimpels eroverheen. Gehele frequenties houden alles naadloos tileable.
  const layers: WaveLayer[] = [
    { freqX: 1, freqY: 2, amplitude: 1.0, phase: 0.0 },
    { freqX: 2, freqY: 1, amplitude: 0.7, phase: 1.7 },
    { freqX: 3, freqY: 4, amplitude: 0.45, phase: 0.6 },
    { freqX: 5, freqY: 3, amplitude: 0.3, phase: 2.4 },
    { freqX: 7, freqY: 8, amplitude: 0.18, phase: 1.1 },
    { freqX: 11, freqY: 9, amplitude: 0.12, phase: 3.0 },
    { freqX: 13, freqY: 16, amplitude: 0.07, phase: 0.3 },
  ]

  const TWO_PI = Math.PI * 2

  // Hoogte op genormaliseerde coördinaten (u, v in [0,1)). Omdat we hele
  // frequenties * 2π gebruiken, is height(0) == height(1): perfect tileable.
  const height = (u: number, v: number): number => {
    let h = 0
    for (const l of layers) {
      h += l.amplitude * Math.sin(TWO_PI * (l.freqX * u + l.freqY * v) + l.phase)
    }
    return h
  }

  // De helling bepaalt hoe "schuin" het wateroppervlak is op dit punt; daaruit
  // halen we de normaal. We bemonsteren met een kleine offset (centrale
  // differentie) en wrappen rond zodat ook de naden kloppen.
  const data = new Uint8Array(size * size * 4)
  const step = 1 / size
  // Schaalt de afgeleide naar een aangename rimpel-sterkte (hoger = vlakker).
  const normalStrength = 6.0

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x * step
      const v = y * step

      // Centrale differentie over de gewrapte buren.
      const uL = (u - step + 1) % 1
      const uR = (u + step) % 1
      const vD = (v - step + 1) % 1
      const vU = (v + step) % 1

      const dx = (height(uR, v) - height(uL, v)) / (2 * step)
      const dy = (height(u, vU) - height(u, vD)) / (2 * step)

      // Normaal van een hoogteveld: (-dh/dx, -dh/dy, 1), genormaliseerd.
      let nx = -dx / normalStrength
      let ny = -dy / normalStrength
      const nz = 1
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
      nx *= inv
      ny *= inv
      const nzn = nz * inv

      // Codeer [-1,1] → [0,255] (standaard tangent-space normal-map encoding).
      const o = (y * size + x) * 4
      data[o] = Math.round((nx * 0.5 + 0.5) * 255)
      data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      data[o + 2] = Math.round((nzn * 0.5 + 0.5) * 255)
      data[o + 3] = 255
    }
  }

  const tex = new DataTexture(data, size, size, RGBAFormat)
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.needsUpdate = true
  return tex
}

export interface Ocean {
  mesh: Water
  /** Werk de golf-animatie bij (roep elke frame aan met delta in seconden). */
  update: (dt: number) => void
}

export function createOcean(sunDirection: Vector3): Ocean {
  const geometry = new PlaneGeometry(10000, 10000)
  const water = new Water(geometry, {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals: makeRippleNormalMap(),
    sunDirection: sunDirection.clone().normalize(),
    sunColor: 0xffffff,
    waterColor: 0x1a4d6b,
    // Sterkere vervorming laat de gestapelde golflagen beter doorkomen, wat
    // levendiger glinstering en reflecties geeft dan de oude vlakke ruis.
    distortionScale: 3.7,
    fog: false,
  })
  // Het plane ligt standaard in het XY-vlak; leg het plat in het XZ-vlak.
  water.rotation.x = -Math.PI / 2

  // Hoe vaak de normal-map over het oppervlak herhaalt. Een grotere herhaling
  // geeft kleinere, geloofwaardiger golfjes i.p.v. één uitgerekt patroon.
  water.material.uniforms.size.value = 8.0

  return {
    mesh: water,
    update: (dt: number) => {
      // De Water-shader animeert via de 'time'-uniform; iets trager dan 1:1
      // oogt rustiger en natuurlijker voor open water.
      water.material.uniforms.time.value += dt * 0.6
    },
  }
}
