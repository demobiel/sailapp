import { fromAngle, scale, sub, length, angleOf, type Vec2 } from './vec'

/**
 * Ware wind: zoals beschreven door snelheid + richting.
 *
 * `directionRad` = de richting waar de wind NAARTOE waait (radialen, +x = oost,
 * tegen de klok in). In de UI denken zeilers in "waar komt de wind vandaan",
 * dus daar converteren we; intern gebruiken we de stroomrichting als vector.
 */
export interface TrueWind {
  /** Richting waar de wind heen waait (rad). */
  directionRad: number
  /** Windsnelheid in simulatie-eenheden (m/s-achtig). */
  speed: number
}

/** Ware wind als snelheidsvector (waar de lucht naartoe beweegt). */
export const trueWindVector = (wind: TrueWind): Vec2 =>
  scale(fromAngle(wind.directionRad), wind.speed)

/**
 * Schijnbare wind = de wind die de boot "voelt" = ware windvector min de
 * eigen snelheid van de boot. Dit is de kern waardoor een boot sneller kan
 * varen dan je naïef zou denken: door de eigen vaart verschuift de wind naar
 * voren en wordt sterker.
 */
export const apparentWindVector = (wind: TrueWind, boatVelocity: Vec2): Vec2 =>
  sub(trueWindVector(wind), boatVelocity)

export interface WindReadout {
  /** Schijnbare windvector. */
  vector: Vec2
  /** Schijnbare windsnelheid (magnitude). */
  speed: number
  /** Schijnbare windrichting (rad), stroomrichting. */
  directionRad: number
}

export const apparentWind = (wind: TrueWind, boatVelocity: Vec2): WindReadout => {
  const vector = apparentWindVector(wind, boatVelocity)
  return {
    vector,
    speed: length(vector),
    directionRad: angleOf(vector),
  }
}
