<script setup lang="ts">
import { computed, inject } from 'vue'
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { SIM_KEY } from '../composables/simKey'
import { activeProfile as P } from '../physics/boatProfile'
import { createHullGeometry, createDeckGeometry } from '../three/hull'
import Sail from './Sail.vue'
import Wake from './Wake.vue'
import Spinnaker from './Spinnaker.vue'

const sim = inject(SIM_KEY)!
const view = sim.view

// Maatvoering uit het bootprofiel (J/70).
const LOA = P.loa
const BEAM = P.beam
const BOW_X = LOA / 2
const DECK_Y = P.freeboard * 0.95 // ≈ sheer-hoogte midscheeps, zodat alles op het dek staat
const MAST_X = BOW_X - P.mastFromBow // mastpositie t.o.v. het midden
const MAST_H = P.mastHeight

// Grootzeil-afmetingen (luff langs de mast, voet langs de giek).
const MAIN_BOOM = 2.9
const MAIN_LUFF = MAST_H * 0.9
const BOOM_Y = 1.0 // gieklhoogte boven het dek-niveau van de mastgroep

// De VOORSTAG is een schuine lijn van de masttop naar de punt van de boeg; de
// fok hangt langs die lijn. We berekenen 'm uit die twee punten.
const MAST_TOP_Y = DECK_Y + MAST_H
const BOW_TIP_Y = P.freeboard * 1.3 // de boeg(punt) ligt hoger dan het midscheepse dek
const forestayDX = BOW_X - MAST_X // horizontale span tack(boeg) → kop(mast)
const forestayDY = MAST_TOP_Y - BOW_TIP_Y // verticale span
const JIB_LUFF = Math.hypot(forestayDX, forestayDY) // lengte langs de voorstag
const JIB_FOOT = 2.4
// Leun-hoek van het voorlijk naar achter (om z), zodat de kop bij de masttop komt.
const JIB_LEAN = Math.atan2(forestayDX, forestayDY)
// Voorstag als zichtbare lijn (cilinder): midden, lengte, oriëntatie.
const FORESTAY_MID: [number, number, number] = [
  (BOW_X + MAST_X) / 2,
  (BOW_TIP_Y + MAST_TOP_Y) / 2,
  0,
]

// Gelofte romp als los mesh-object.
const hullMesh = new Mesh(
  createHullGeometry({ loa: LOA, beam: BEAM, freeboard: P.freeboard }),
  new MeshStandardMaterial({ color: '#eef2f5', roughness: 0.45, side: DoubleSide }),
)
hullMesh.material.metalness = 0.1
hullMesh.material.roughness = 0.28 // glanzende gelcoat-look
hullMesh.castShadow = true

// Dek dat de romp-omtrek volgt (taps naar de boeg → steekt niet door de boeg).
const deckMesh = new Mesh(
  createDeckGeometry({ loa: LOA, beam: BEAM, freeboard: P.freeboard }),
  new MeshStandardMaterial({ color: '#3f4a52', roughness: 0.8, side: DoubleSide }),
)

// --- Realistische details: berghout, want, reling --------------------------
// Deze hangen allemaal in de heel-groep (helt mee), in het lokale bootframe.
const halfBeam = BEAM / 2
// Halve dek/romp-breedte op lengtepositie x (zelfde profiel als hull.ts).
const halfWidthAt = (x: number): number => {
  const t = (x + LOA / 2) / LOA
  if (t >= 0.42) {
    const u = (t - 0.42) / 0.58
    return halfBeam * Math.sqrt(Math.max(0, 1 - u * u))
  }
  return halfBeam * (0.82 + 0.18 * (t / 0.42))
}
// Sheer-hoogte (dekrand) op lengtepositie x (zelfde profiel als hull.ts).
const sheerYAt = (x: number): number => {
  const t = (x + LOA / 2) / LOA
  return P.freeboard * (0.9 + 0.45 * t * t)
}

// Cilinder (strut) tussen twee punten — voor want, relingdraden en stijlen.
function strut(
  from: [number, number, number],
  to: [number, number, number],
  radius: number,
  mat: MeshStandardMaterial,
  radial = 6,
): Mesh {
  const a = new Vector3(...from)
  const b = new Vector3(...to)
  const dir = new Vector3().subVectors(b, a)
  const len = Math.max(dir.length(), 1e-4)
  const mesh = new Mesh(new CylinderGeometry(radius, radius, len, radial), mat)
  mesh.position.copy(a).lerp(b, 0.5)
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize())
  mesh.castShadow = radius >= 0.017
  return mesh
}

const matWire = new MeshStandardMaterial({ color: '#cfd5da', metalness: 0.7, roughness: 0.3 })
const matSpar = new MeshStandardMaterial({ color: '#2b2f33', metalness: 0.35, roughness: 0.5 })
const matRail = new MeshStandardMaterial({ color: '#c9d0d6', metalness: 0.6, roughness: 0.35 })
const matRub = new MeshStandardMaterial({ color: '#23272b', roughness: 0.6 })

const details = new Group()

// Berghout / rubrail: donkere lijn langs de romp-dek-naad, beide zijden.
{
  const NSEG = 24
  for (const side of [1, -1]) {
    let prev: [number, number, number] | null = null
    for (let i = 0; i <= NSEG; i++) {
      const x = -LOA / 2 + (i / NSEG) * LOA
      const p: [number, number, number] = [x, sheerYAt(x) - 0.02, side * halfWidthAt(x)]
      if (prev) details.add(strut(prev, p, 0.035, matRub))
      prev = p
    }
  }
}

// Want (cap shrouds) over gepijlde zalingen — herkenbaar fractioneel J/70-tuig.
{
  const houndsY = DECK_Y + MAST_H * 0.92
  const spreaderY = DECK_Y + MAST_H * 0.48
  const tipZ = halfBeam * 0.62
  const tipX = MAST_X - 0.18 // lichte pijlstand naar achter
  const cpX = MAST_X - 0.05
  const cpZ = halfWidthAt(cpX) * 0.96
  for (const side of [1, -1]) {
    const hounds: [number, number, number] = [MAST_X, houndsY, 0]
    const tip: [number, number, number] = [tipX, spreaderY, side * tipZ]
    const chain: [number, number, number] = [cpX, DECK_Y, side * cpZ]
    details.add(strut([MAST_X, spreaderY, 0], tip, 0.025, matSpar)) // zaling
    details.add(strut(hounds, tip, 0.012, matWire, 5)) // bovenste wantdeel
    details.add(strut(tip, chain, 0.012, matWire, 5)) // onderste wantdeel
  }
}

// Reling: stanchions + dubbele lifelines + preekstoel rond de boeg.
{
  const railTop = 0.45
  const railMid = 0.23
  const xs = [2.7, 1.7, 0.6, -0.6, -1.6]
  for (const side of [1, -1]) {
    const tops: [number, number, number][] = []
    const mids: [number, number, number][] = []
    for (const x of xs) {
      const z = side * (halfWidthAt(x) - 0.04)
      const sy = sheerYAt(x)
      details.add(strut([x, sy - 0.01, z], [x, sy + railTop, z], 0.018, matRail)) // stanchion
      tops.push([x, sy + railTop, z])
      mids.push([x, sy + railMid, z])
    }
    for (let i = 0; i < tops.length - 1; i++) {
      details.add(strut(tops[i], tops[i + 1], 0.01, matWire, 5)) // bovenste lifeline
      details.add(strut(mids[i], mids[i + 1], 0.01, matWire, 5)) // onderste lifeline
    }
  }
  // Preekstoel (bow pulpit): stijlen die om de boegpunt weglopen.
  const bx = 3.1
  const pz = halfWidthAt(bx) - 0.04
  const bowTip: [number, number, number] = [BOW_X - 0.05, sheerYAt(BOW_X - 0.05) + railTop * 0.9, 0]
  for (const side of [1, -1]) {
    const sy = sheerYAt(bx)
    const top: [number, number, number] = [bx, sy + railTop, side * pz]
    details.add(strut([bx, sy - 0.01, side * pz], top, 0.02, matRail)) // pulpit-stijl
    details.add(strut(top, bowTip, 0.012, matWire, 5)) // top → boegpunt (wraparound)
    const fwd: [number, number, number] = [2.7, sheerYAt(2.7) + railTop, side * (halfWidthAt(2.7) - 0.04)]
    details.add(strut(top, fwd, 0.01, matWire, 5)) // top → voorste stanchion
  }
}

// Mainsheet-traveler: dwarse rail vooraan in de kuip.
details.add(
  strut([-0.35, DECK_Y + 0.04, -0.6], [-0.35, DECK_Y + 0.04, 0.6], 0.02, matRail),
)

// Three.js rotatie om Y = − fysica-koers.
const hullRotationY = computed(() => -view.heading)

const boomAngle = computed(() => sim.diagnostics.value?.boomAngle ?? view.sailEase)
const mainRotationY = computed(() => -boomAngle.value)
// De fok sheet wat strakker dan het grootzeil.
const jibRotationY = computed(() => -boomAngle.value * 0.82)
const rudderRotationY = computed(() => -view.rudder)
const heelRoll = computed(() => view.heel)

// --- Spinnaker: kop aan de masttop, tack aan de bowsprit-punt ---------------
const SPRIT_LEN = 0.85
const SPIN_HEAD: [number, number, number] = [MAST_X, MAST_TOP_Y, 0]
const SPIN_TACK: [number, number, number] = [BOW_X + SPRIT_LEN, DECK_Y, 0]

const boatPosition = computed<[number, number, number]>(() => [view.posX, 0, view.posZ])
</script>

<template>
  <TresGroup :position="boatPosition">
    <!-- Gier-groep: draait met de koers -->
    <TresGroup :rotation-y="hullRotationY">
      <!-- Boeggolven + kielzog blijven plat op het water (hellen NIET mee) -->
      <Wake />

      <!-- Heel-groep: rolt om de lengteas; alles aan boord helt mee -->
      <TresGroup :rotation-x="heelRoll">
        <!-- Gelofte romp -->
        <primitive :object="hullMesh" />

        <!-- Dek dat de romp-omtrek volgt -->
        <primitive :object="deckMesh" />

        <!-- Ballastkiel: dunne vin -->
        <TresMesh :position="[0.2, -0.7, 0]">
          <TresBoxGeometry :args="[0.55, 1.1, 0.1]" />
          <TresMeshStandardMaterial color="#2c3136" :roughness="0.5" />
        </TresMesh>
        <!-- Ballastbulb onderaan de kiel -->
        <TresMesh :position="[0.2, P.draft * -0.92, 0]" :scale="[2.0, 0.7, 0.7]">
          <TresSphereGeometry :args="[0.32, 16, 12]" />
          <TresMeshStandardMaterial color="#23272b" :metalness="0.3" :roughness="0.4" />
        </TresMesh>

        <!-- Roer + helmstok aan het hek -->
        <TresGroup :position="[-BOW_X + 0.25, 0, 0]" :rotation-y="rudderRotationY">
          <!-- Roerblad -->
          <TresMesh :position="[-0.15, -0.55, 0]">
            <TresBoxGeometry :args="[0.35, 1.1, 0.08]" />
            <TresMeshStandardMaterial color="#2c3136" :roughness="0.5" />
          </TresMesh>
          <!-- Helmstok (naar voren over het dek) -->
          <TresMesh :position="[0.9, DECK_Y + 0.15, 0]">
            <TresBoxGeometry :args="[1.8, 0.06, 0.06]" />
            <TresMeshStandardMaterial color="#7a5230" :roughness="0.6" />
          </TresMesh>
        </TresGroup>

        <!-- Mast -->
        <TresMesh :position="[MAST_X, DECK_Y + MAST_H / 2, 0]">
          <TresCylinderGeometry :args="[0.08, 0.11, MAST_H, 12]" />
          <TresMeshStandardMaterial color="#cdd2d6" :metalness="0.4" :roughness="0.4" />
        </TresMesh>

        <!-- Voorstag: schuine lijn van de boegpunt naar de masttop -->
        <TresMesh :position="FORESTAY_MID" :rotation-z="JIB_LEAN">
          <TresCylinderGeometry :args="[0.018, 0.018, JIB_LUFF, 6]" />
          <TresMeshStandardMaterial color="#9aa3ab" :metalness="0.6" :roughness="0.3" />
        </TresMesh>

        <!-- Fok hangt aan de voorstag: tack op de boegpunt, kop aan de masttop.
             Buitenste groep leunt langs de voorstag (om z); de fok draait om díe
             luff-as (rotation-y), zodat kop én tack vast blijven en alleen de
             schoot (clew) zwaait. -->
        <TresGroup :position="[BOW_X, BOW_TIP_Y, 0]" :rotation-z="JIB_LEAN">
          <TresGroup :rotation-y="jibRotationY">
            <Sail
              :boom-len="JIB_FOOT"
              :sail-h="JIB_LUFF"
              :foot-y="0.0"
              :show-logo="false"
              :telltales="false"
            />
          </TresGroup>
        </TresGroup>

        <!-- Grootzeil + giek, draaien om de mast -->
        <TresGroup :rotation-y="mainRotationY" :position="[MAST_X, DECK_Y, 0]">
          <!-- Giek -->
          <TresMesh :position="[-MAIN_BOOM / 2, BOOM_Y, 0]" :rotation-z="Math.PI / 2">
            <TresCylinderGeometry :args="[0.06, 0.06, MAIN_BOOM, 10]" />
            <TresMeshStandardMaterial color="#cdd2d6" :metalness="0.4" :roughness="0.4" />
          </TresMesh>
          <!-- Grootzeil met welving, klapperen, tell-tales en logo -->
          <Sail :boom-len="MAIN_BOOM" :sail-h="MAIN_LUFF" :foot-y="BOOM_Y" :show-logo="true" :telltales="true" />
        </TresGroup>

        <!-- Losse details: berghout, want, zalingen, reling, preekstoel -->
        <primitive :object="details" />

        <!-- Roef (coachroof): gelaagd zodat hij naar boven taps toeloopt -->
        <TresMesh :position="[MAST_X + 0.85, DECK_Y + 0.08, 0]">
          <TresBoxGeometry :args="[2.4, 0.16, 1.05]" />
          <TresMeshStandardMaterial color="#e7edf2" :roughness="0.35" />
        </TresMesh>
        <TresMesh :position="[MAST_X + 0.85, DECK_Y + 0.22, 0]">
          <TresBoxGeometry :args="[2.2, 0.14, 0.8]" />
          <TresMeshStandardMaterial color="#eef3f7" :roughness="0.35" />
        </TresMesh>
        <!-- Handrails bovenop de roef -->
        <TresMesh :position="[MAST_X + 0.85, DECK_Y + 0.34, 0.3]" :rotation-z="Math.PI / 2">
          <TresCylinderGeometry :args="[0.025, 0.025, 1.7, 8]" />
          <TresMeshStandardMaterial color="#c9d0d6" :metalness="0.5" :roughness="0.35" />
        </TresMesh>
        <TresMesh :position="[MAST_X + 0.85, DECK_Y + 0.34, -0.3]" :rotation-z="Math.PI / 2">
          <TresCylinderGeometry :args="[0.025, 0.025, 1.7, 8]" />
          <TresMeshStandardMaterial color="#c9d0d6" :metalness="0.5" :roughness="0.35" />
        </TresMesh>
        <!-- Voordekluik (gerookt glas) -->
        <TresMesh :position="[BOW_X - 1.5, sheerYAt(BOW_X - 1.5) + 0.02, 0]">
          <TresBoxGeometry :args="[0.42, 0.05, 0.42]" />
          <TresMeshStandardMaterial color="#1c2630" :metalness="0.5" :roughness="0.2" />
        </TresMesh>

        <!-- Schuifluik (companionway garage) net achter de mast -->
        <TresMesh :position="[MAST_X - 0.05, DECK_Y + 0.3, 0]">
          <TresBoxGeometry :args="[0.55, 0.08, 0.5]" />
          <TresMeshStandardMaterial color="#30363c" :roughness="0.5" />
        </TresMesh>
        <!-- Companionway-opening (donkere uitsparing naar binnen) -->
        <TresMesh :position="[MAST_X - 0.35, DECK_Y + 0.02, 0]">
          <TresBoxGeometry :args="[0.42, 0.3, 0.42]" />
          <TresMeshStandardMaterial color="#15191d" :roughness="0.95" />
        </TresMesh>

        <!-- Kuip: verdiepte vloer (footwell) -->
        <TresMesh :position="[-LOA * 0.2, DECK_Y - 0.1, 0]">
          <TresBoxGeometry :args="[LOA * 0.42, 0.04, 1.1]" />
          <TresMeshStandardMaterial color="#2a3036" :roughness="0.85" />
        </TresMesh>
        <!-- Kuiprand (coaming): opstaande randen aan weerszijden -->
        <TresMesh :position="[-LOA * 0.2, DECK_Y + 0.05, 0.62]">
          <TresBoxGeometry :args="[LOA * 0.42, 0.16, 0.05]" />
          <TresMeshStandardMaterial color="#dfe6ec" :roughness="0.4" />
        </TresMesh>
        <TresMesh :position="[-LOA * 0.2, DECK_Y + 0.05, -0.62]">
          <TresBoxGeometry :args="[LOA * 0.42, 0.16, 0.05]" />
          <TresMeshStandardMaterial color="#dfe6ec" :roughness="0.4" />
        </TresMesh>

        <!-- Bowsprit (waaraan de spinnaker tackt) -->
        <TresMesh :position="[BOW_X + 0.35, DECK_Y - 0.02, 0]" :rotation-z="Math.PI / 2">
          <TresCylinderGeometry :args="[0.04, 0.04, 1.0, 8]" />
          <TresMeshStandardMaterial color="#cdd2d6" :metalness="0.4" :roughness="0.4" />
        </TresMesh>

        <!-- Spinnaker (hijsbaar, toets S): kop aan de masttop, tack aan de
             bowsprit. De clew zwaait zo dat de voet ⊥ op de wind staat en het
             doek van de wind weg bolt. -->
        <Spinnaker :head="SPIN_HEAD" :tack="SPIN_TACK" :foot-len="4.6" :bulge="1.7" />
      </TresGroup>
    </TresGroup>
  </TresGroup>
</template>
