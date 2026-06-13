/**
 * Bootprofiel: per-boot instelbare parameters, los van de algemene fysica-
 * constanten. De visuals (romp, kiel, tuigage) schalen uit de afmetingen; de
 * fysica-afstemming staat in constants.ts en is op dit profiel gekozen.
 *
 * Het actieve profiel is gebaseerd op de J/70 — een moderne sport-kielboot met
 * grootzeil + fok + (asymmetrische) spinnaker en een ballastkiel met bulb.
 */
export interface BoatProfile {
  /** Weergavenaam van de boot. */
  name: string

  // --- Afmetingen (m) ---
  /** Lengte over alles. */
  loa: number
  /** Grootste breedte. */
  beam: number
  /** Diepgang van de kiel (onderkant bulb onder water). */
  draft: number
  /** Vrijboord: hoogte dek boven water (gemiddeld). */
  freeboard: number

  // --- Tuigage ---
  /** Masthoogte boven het dek (m). */
  mastHeight: number
  /** Mastpositie vanaf de boeg (m). */
  mastFromBow: number
  /** Zeiloppervlak grootzeil / fok / spinnaker (m², referentie voor visuals). */
  mainArea: number
  jibArea: number
  spinnakerArea: number

  // --- Schoot-bereik ---
  /** Volle schoothoek (°): van volledig aangetrokken (0°) tot volledig gevierd. */
  sheetFullDeg: number
  /** Min/max schoothoek als fractie van het volle bereik. */
  sheetMinFrac: number
  sheetMaxFrac: number
}

/** J/70-geïnspireerde sport-kielboot. */
export const J70_PROFILE: BoatProfile = {
  name: 'J/70 sport-kielboot',
  loa: 6.9,
  beam: 2.25,
  draft: 1.45,
  freeboard: 0.55,
  mastHeight: 8.9,
  mastFromBow: 2.55,
  mainArea: 13.4,
  jibArea: 5.9,
  spinnakerArea: 38,
  sheetFullDeg: 90,
  sheetMinFrac: 0.02, // 2%  → 1,8°
  sheetMaxFrac: 0.88, // 88% → 79,2°
}

/**
 * Het actieve profiel. Later kun je hier tussen boten wisselen; de rest van de
 * app leest afmetingen en het schoot-bereik hieruit.
 */
export const activeProfile: BoatProfile = J70_PROFILE

/** Schoot-grenzen (°) van een profiel. */
export const sheetMinDeg = (p: BoatProfile = activeProfile) => p.sheetFullDeg * p.sheetMinFrac
export const sheetMaxDeg = (p: BoatProfile = activeProfile) => p.sheetFullDeg * p.sheetMaxFrac

export const SHEET_MIN_DEG = sheetMinDeg()
export const SHEET_MAX_DEG = sheetMaxDeg()
