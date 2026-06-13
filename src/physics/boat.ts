import {
  add,
  angleDiff,
  angleOf,
  clamp01,
  cross,
  dot,
  fromAngle,
  length,
  perp,
  scale,
  vec,
  type Vec2,
} from './vec'
import {
  AIR_DENSITY,
  BOAT,
  MAX_DT,
  NO_GO_DEG,
  NO_GO_RAMP_DEG,
  SAIL_FOIL,
  SHEET_LUFF_RAMP_DEG,
  SPINNAKER,
} from './constants'
import { apparentWind } from './wind'
import type { TrueWind } from './wind'

/** Volledige toestand van de boot in het horizontale vlak. */
export interface BoatState {
  /** Positie in de wereld (m). */
  pos: Vec2
  /** Snelheidsvector (m/s). */
  vel: Vec2
  /** Koers: richting waarin de neus wijst (rad). */
  heading: number
  /** Giersnelheid (rad/s). */
  yawRate: number
  /** Gevierde zeilhoek / schoot (rad), 0..~π/2. */
  sailEase: number
  /** Roeruitslag (rad), − = bakboord, + = stuurboord. */
  rudder: number
  /** Helling (heel, rad), getekend: + = naar bakboord overhellend. */
  heel: number
  /** Rolsnelheid (rad/s). */
  heelRate: number
  /** Spinnaker gehesen? (werkt alleen ruim/voor de wind) */
  spinnaker: boolean
}

/** Momentane krachten/uitlezingen na een stap — voor HUD en debug-vectoren. */
export interface StepDiagnostics {
  apparentWind: Vec2
  apparentWindSpeed: number
  /** Aanstroomhoek op het zeil (rad). */
  sailAoa: number
  /** Totale zeilkracht (wereld). */
  sailForce: Vec2
  /** Totale romp/kiel-weerstand (wereld). */
  hullForce: Vec2
  /** Voortstuwing langs de kiellijn (N, + = vooruit). */
  driveForce: number
  /** Drifthoek tussen koers en vaarrichting (leeway, rad). */
  leeway: number
  /** Bootsnelheid (m/s). */
  speed: number
  /** Mate van klapperen: 0 = helemaal vol, 1 = helemaal klapperend (luff). */
  luff: number
  /**
   * Werkelijke giekhoek t.o.v. de kiellijn (rad, getekend). Dit is de door de
   * wind bepaalde stand — begrensd door de schoot — en NIET zomaar de
   * ingestelde schoothoek. Gebruik dit voor de weergave van giek en zeil.
   */
  boomAngle: number
}

export const createBoat = (): BoatState => ({
  pos: vec(0, 0),
  vel: vec(0, 0),
  heading: 0,
  yawRate: 0,
  sailEase: (15 * Math.PI) / 180,
  rudder: 0,
  heel: 0,
  heelRate: 0,
  spinnaker: false,
})

/**
 * Eén fysica-stap (semi-impliciete Euler). Werkt het model uit Tao's stuk uit:
 * zeil = foil in lucht (lift ⊥ schijnbare wind), kiel = foil in water
 * (lift ⊥ −v), roer = kleine foil die een draaimoment levert.
 *
 * Retourneert diagnostiek voor de HUD/visualisatie. `dt` wordt geclampt zodat
 * een haperende framerate de simulatie niet laat exploderen.
 */
export function step(state: BoatState, wind: TrueWind, dtRaw: number): StepDiagnostics {
  const dt = Math.min(Math.max(dtRaw, 0), MAX_DT)
  const heading = fromAngle(state.heading)

  // --- Schijnbare wind (v0 − v) -------------------------------------------
  const aw = apparentWind(wind, state.vel)

  // --- Zeilkracht (aerofoil in lucht) -------------------------------------
  // Het zeil is GEEN symmetrische foil: de voorlijk (luff) zit vast aan de mast.
  // Daarom rekenen we met de effectieve aanstroomhoek = schijnbare-windhoek −
  // giekhoek, i.p.v. een koorde symmetrisch te "flippen". Lift staat loodrecht
  // op de schijnbare wind (naar lij), drag ligt er evenwijdig aan (Tao).
  const aws = aw.speed
  const flowDir = aws > 1e-4 ? scale(aw.vector, 1 / aws) : heading

  const windFromAngle = angleOf(scale(aw.vector, -1))
  const awaOffBow = Math.abs(angleDiff(windFromAngle, state.heading)) // schijnbare windhoek 0..π

  // De schoot begrenst alleen de MAXIMALE giekhoek. De wind blaast de giek naar
  // lij tot de schoot 'm tegenhoudt; vier je verder dan de windhoek, dan kan de
  // giek niet voorbij de wind en gaat hij als vlag mee met de wind. Dus:
  const lateralAxis0 = perp(heading)
  // `side` = multiplier op de dwarsas zodat side·perp(heading) NAAR LIJ wijst
  // (de kant waar de wind heen waait). Gebruikt voor de lift-richting hieronder.
  const side = dot(aw.vector, lateralAxis0) >= 0 ? 1 : -1
  const actualEase = Math.min(state.sailEase, awaOffBow)
  // De giek zwaait naar LIJ. T.o.v. de koers (gemeten naar de boeg) is dat de
  // tegengestelde draairichting van `side` → vandaar het minteken.
  const boomAngle = -side * actualEase

  // Effectieve aanstroomhoek op het zeil = windhoek − werkelijke giekhoek.
  const effAoA = awaOffBow - actualEase

  // Luff = klapperen, als gradient. 0 = helemaal vol, 1 = helemaal klapperend.
  // Twee oorzaken: (1) no-go zone (boeg te dicht bij de wind) en (2) te ver
  // gevierd (giek staat in/voorbij de wind => effAoA → 0).
  const noGo = (NO_GO_DEG * Math.PI) / 180
  const noGoRamp = (NO_GO_RAMP_DEG * Math.PI) / 180
  const luffRamp = (SHEET_LUFF_RAMP_DEG * Math.PI) / 180
  const noGoFill = clamp01((awaOffBow - noGo) / noGoRamp)
  const sheetFill = clamp01(effAoA / luffRamp)
  const fill = noGoFill * sheetFill // 1 = vol, 0 = klappert
  const luff = 1 - fill // 0 = vol, 1 = klappert (zoals gevraagd)

  // Lift/drag-coëfficiënten uit de effectieve aanstroomhoek (vlakke-plaat model).
  // We clampen α op [0°, 90°]: voorbij 90° (bv. voor de wind met het zeil niet
  // helemaal vierkant) moet de weerstand MAXIMAAL blijven — niet terugzakken.
  // Anders zou de boot voor de wind geleidelijk stilvallen.
  const a = Math.min(Math.max(effAoA, 0), Math.PI / 2)
  const q = 0.5 * AIR_DENSITY * BOAT.sailArea * aws * aws
  const cl = SAIL_FOIL.clSlope * Math.sin(2 * a)
  const cd = SAIL_FOIL.cd0 + SAIL_FOIL.cdInduced * (1 - Math.cos(2 * a))
  const lift = q * cl * fill
  const drag = q * cd * fill

  // Richtingen: drag mee met de wind; lift er loodrecht op. Het TEKEN van de
  // lift volgt uit de stand van de zeilkoorde t.o.v. de stroming (kruisproduct
  // van stroomrichting en koorde), NIET uit de bootrichting. Anders kan een
  // achteruit-/zijwaarts driftende toestand de lift omklappen en zichzelf in
  // stand houden (boot "vaart achteruit op een halve wind").
  const chordFwd = fromAngle(state.heading + boomAngle) // koorde richting voorlijk
  const liftSign = Math.sign(cross(flowDir, chordFwd)) || 1
  const liftDir = scale(perp(flowDir), liftSign)
  let sailForce = add(scale(flowDir, drag), scale(liftDir, lift))
  const sailAoa = a

  // --- Spinnaker (optioneel, ruim/voor de wind) ---------------------------
  // Groot drag-zeil dat alleen vult als hij gehesen is én de schijnbare wind
  // ruim achterlijk staat. Duwt langs de schijnbare wind (downwind).
  if (state.spinnaker) {
    const spinMin = (SPINNAKER.minAwaDeg * Math.PI) / 180
    const spinRamp = (SPINNAKER.rampDeg * Math.PI) / 180
    const spinFill = clamp01((awaOffBow - spinMin) / spinRamp)
    if (spinFill > 0) {
      const spinForce = 0.5 * AIR_DENSITY * SPINNAKER.area * aws * aws * SPINNAKER.cn * spinFill
      sailForce = add(sailForce, scale(flowDir, spinForce))
    }
  }

  // --- Romp/kiel-weerstand (ontbonden in het bootframe) -------------------
  // Voorwaarts: lage weerstand (boot glijdt vooruit). Dwars: hoge weerstand
  // (kiel houdt de boot tegen het wegdrijven). Dit is de robuuste, lineaire
  // vorm van Tao's kiel-lift in het regime van kleine leeway.
  const speed = length(state.vel)
  const lateralAxis = perp(heading)
  const u = dot(state.vel, heading) // voorwaartse snelheid
  const w = dot(state.vel, lateralAxis) // dwarssnelheid (leeway)

  // Vooruit glijdt de romp makkelijk; achteruit is er veel meer weerstand.
  const fwdCoeff = u >= 0 ? BOAT.dragForward : BOAT.dragBackward
  const fFwd = -fwdCoeff * u * Math.abs(u)
  const fLat = -(BOAT.keelLateralLinear * w + BOAT.keelLateralQuad * w * Math.abs(w))
  const hullForce = add(scale(heading, fFwd), scale(lateralAxis, fLat))

  // --- Totale lineaire kracht & versnelling -------------------------------
  const force = add(sailForce, hullForce)
  const accel = scale(force, 1 / BOAT.mass)

  // Semi-impliciet: eerst snelheid bijwerken, dan positie met nieuwe snelheid.
  state.vel = add(state.vel, scale(accel, dt))
  state.pos = add(state.pos, scale(state.vel, dt))

  // --- Gierdynamica -------------------------------------------------------
  // Voorwaartse vaart na de snelheidsupdate (roer werkt op langsstromend water).
  const uNew = dot(state.vel, heading)
  const leeway = speed > 0.05 ? angleDiff(angleOf(state.vel), state.heading) : 0

  // Roerkoppel: positieve roerhoek => bocht naar één vaste kant. Schaalt met de
  // voorwaartse vaart, dus zonder vaart stuurt het roer niet (en reverseert het
  // bij achteruitvaren).
  const rudderTorque = -BOAT.rudderPower * uNew * Math.sin(state.rudder)

  // Koersstabiliteit: mild koppel dat de neus naar de vaarrichting trekt.
  const stabilizeTorque = BOAT.yawStability * speed * Math.sin(leeway)

  // Gierdemping ∝ giersnelheid.
  const yawDamp = -BOAT.yawDamping * state.yawRate

  const angAccel = (rudderTorque + stabilizeTorque + yawDamp) / BOAT.inertia

  state.yawRate += angAccel * dt
  state.heading += state.yawRate * dt
  // Houd de koers genormaliseerd in (−π, π].
  state.heading = angleDiff(state.heading, 0)

  // --- Hellen (heel) ------------------------------------------------------
  // De dwarscomponent van de zeilkracht grijpt hoog in de mast aan (ceHeight)
  // en kantelt de boot naar lij. De ballast onder in de kiel levert een
  // oprichtend moment (ballastRighting · sin(heel)); roldemping dempt het
  // slingeren. Evenwicht: tan(heel) ≈ zijkracht · ceHeight / ballastRighting.
  const sideForce = dot(sailForce, lateralAxis) // + = naar bakboord
  const heelMoment = sideForce * BOAT.ceHeight * Math.cos(state.heel)
  const righting = -BOAT.ballastRighting * Math.sin(state.heel)
  const rollDamp = -BOAT.rollDamping * state.heelRate
  const heelAccel = (heelMoment + righting + rollDamp) / BOAT.rollInertia
  state.heelRate += heelAccel * dt
  state.heel += state.heelRate * dt
  state.heel = Math.max(-BOAT.maxHeel, Math.min(BOAT.maxHeel, state.heel))

  // --- Diagnostiek --------------------------------------------------------
  const drive = dot(sailForce, heading)

  return {
    apparentWind: aw.vector,
    apparentWindSpeed: aw.speed,
    sailAoa,
    sailForce,
    hullForce,
    driveForce: drive,
    leeway,
    speed: length(state.vel),
    luff,
    boomAngle,
  }
}
