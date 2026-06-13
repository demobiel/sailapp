/**
 * Centrale plek om het bootgedrag te tunen.
 *
 * Model gebaseerd op Terence Tao, "Sailing into the wind, or faster than the
 * wind?" (https://terrytao.wordpress.com/2009/03/23/). Kerngedachte: zowel het
 * zeil (in lucht) als de kiel (in water) zijn FOILS die kracht opsplitsen in
 *   - lift  ⊥ op de aanstromende vloeistof
 *   - drag  ∥ aan de aanstromende vloeistof
 * Het zeil ziet de schijnbare wind (v0 − v); de kiel ziet het water (−v).
 * De combinatie van die twee lift-krachten laat een boot hoog aan de wind en
 * zelfs sneller dan de wind varen.
 *
 * (Importeert het actieve bootprofiel voor het spinnaker-oppervlak.)
 *
 * Waarden zijn ongeveer SI (een kleine ~6 m kielboot), maar vooral getuned op
 * plezierig gedrag. Pas hier aan om de "feel" te veranderen.
 */
import { activeProfile } from './boatProfile'

/** Vloeistofdichtheden (kg/m³), benaderd. */
export const AIR_DENSITY = 1.225
export const WATER_DENSITY = 1025

/**
 * Coëfficiënten voor het vlakke-plaat / foil-model:
 *   Cl(α) = clSlope · sin(2α)
 *   Cd(α) = cd0 + cdInduced · (1 − cos(2α))
 * Dit is glad, stabiel (nooit NaN) en gedraagt zich realistisch: lift piekt
 * rond α≈45° en valt daarna terug (stall), drag groeit met de hoek.
 */
export interface FoilCoeffs {
  clSlope: number
  cd0: number
  cdInduced: number
}

/** Zacht zeil ≈ gebogen dunne plaat: veel lift, lage basisweerstand. */
export const SAIL_FOIL: FoilCoeffs = { clSlope: 1.3, cd0: 0.05, cdInduced: 0.9 }

export const BOAT = {
  /** Massa (kg) — J/70 zeilklaar incl. bemanning. */
  mass: 950,
  /** Traagheidsmoment om de gier-as (≈ massa·LOA²/12). */
  inertia: 3800,

  /** Effectief zeiloppervlak (m²) — grootzeil + fok, bovenwinds samengevat. */
  sailArea: 19,

  /**
   * Romp/kiel-weerstand, ontbonden in het bootframe. Dit is de robuuste,
   * gelineariseerde vorm van Tao's kiel-als-hydrofoil: in het regime waarin de
   * boot echt vaart (kleine leeway) is de kiel-lift ≈ lineair met de drifthoek,
   * d.w.z. een sterke laterale weerstand die zijwaarts wegdrijven tegengaat,
   * terwijl de boot vooruit makkelijk glijdt.
   */
  /** Voorwaartse weerstand ∝ u·|u| (laag => glijdt vooruit). */
  dragForward: 14,
  /** Achterwaartse weerstand (hoog => geen vlotte sternway, zoals in het echt). */
  dragBackward: 180,
  /** Laterale weerstand, lineair deel (groot => weinig leeway). */
  keelLateralLinear: 2000,
  /** Laterale weerstand, kwadratisch deel. */
  keelLateralQuad: 400,

  /**
   * Roer: levert een gierkoppel ∝ voorwaartse vaart · sin(roerhoek). Nul bij
   * stilstand => zonder vaart geen sturen (realistisch). Reverseert bij
   * achteruitvaren.
   */
  rudderPower: 2400,

  /**
   * Koersstabiliteit (als de veren van een pijl): een licht koppel dat de neus
   * zachtjes naar de vaarrichting laat zakken. Bewust klein: de kiel werkt de
   * leeway krachtsmatig weg; dit koppel mag de gekozen koers niet overrulen.
   */
  yawStability: 25,

  /**
   * Demping van de gierrotatie (water dat de draaiing afremt). Hoog gekozen
   * zodat de boot snel stopt met draaien zodra het roer weer in het midden
   * staat (tijdconstante ≈ inertia / yawDamping ≈ 0,5 s) — net als in het echt.
   */
  yawDamping: 6000,

  // --- Hellen (heel) ------------------------------------------------------
  /** Traagheidsmoment om de lengteas (rollen). */
  rollInertia: 900,
  /**
   * Oprichtend moment van de ballast onder in de kiel: M = ballastRighting ·
   * sin(heel). Dit is (gewicht · g · hefboomarm tot de kielbol) samengevat —
   * trekt de boot terug rechtop.
   */
  ballastRighting: 7800,
  /** Hoogte van het zeil-krachtpunt boven de rolas (hefboom voor het hellen). */
  ceHeight: 3.8,
  /** Roldemping door het water (voorkomt eindeloos slingeren). */
  rollDamping: 2600,
  /** Maximale heel (rad), ~55°. */
  maxHeel: 0.96,

  /** Maximale roeruitslag in graden (UI begrenst hier ook op). */
  maxRudderDeg: 35,
} as const

/**
 * No-go zone: binnen deze hoek van de (schijnbare) wind klappert het zeil en
 * levert het geen kracht. Hiermee modelleren we het luffen — anders zou een
 * star foil-zeil de boot recht in de wind nog achteruit duwen.
 */
export const NO_GO_DEG = 15
/** Over hoeveel graden het zeil van 0 → volledig "vult". */
export const NO_GO_RAMP_DEG = 12
/**
 * Luff bij te ver vieren: als de giekhoek de schijnbare-windhoek nadert,
 * klappert het zeil. Over dit aantal graden "speling" loopt de vulling 0 → 1.
 */
export const SHEET_LUFF_RAMP_DEG = 14

/**
 * Spinnaker: groot, voornamelijk drag-gedreven zeil voor ruime/voor-de-wind
 * koersen. Werkt alleen als hij gehesen is én de schijnbare wind ruim genoeg
 * achterlijk staat (vandaar minAwaDeg + ramp). Levert dan flinke extra stuwing.
 */
export const SPINNAKER = {
  area: activeProfile.spinnakerArea,
  cn: 0.95,
  minAwaDeg: 70, // pas vanaf hier vult de spinnaker
  rampDeg: 55, // over dit bereik loopt hij van 0 → vol
}

/** Knopen <-> simulatie-eenheden (m/s). 1 kn ≈ 0.5144 m/s. */
export const KNOTS_TO_MS = 0.5144
export const MS_TO_KNOTS = 1 / KNOTS_TO_MS

/** Maximale dt per fysica-stap (s), om instabiliteit bij lag te voorkomen. */
export const MAX_DT = 1 / 30
