import { dot, fromAngle, perp, type Vec2 } from './vec'

/**
 * Oriëntatie van het zeil (de koorde) in de wereld.
 *
 * De speler bepaalt de schoot-/vier-hoek `sheetEase` (0 = strak langs de
 * kiellijn, oplopend tot ~90° = volledig gevierd). De giek zwaait naar LIJ —
 * de kant waar de wind heen waait. Welke kant dat is leiden we af uit de
 * dwarscomponent van de schijnbare wind.
 *
 * @param headingRad  koers van de boot (rad)
 * @param apparentWind schijnbare windvector
 * @param sheetEaseRad gevierde hoek (rad), 0..~π/2
 * @returns koorde-richting van het zeil (eenheidsvector, wijst naar de neus)
 */
export function sailChordDirection(
  headingRad: number,
  apparentWind: Vec2,
  sheetEaseRad: number,
): Vec2 {
  const heading = fromAngle(headingRad)
  // Dwarsas (bakboord = +90° t.o.v. koers). Positieve dwarscomponent van de
  // wind => wind waait naar bakboord => lij is bakboord => giek naar bakboord.
  const lateral = dot(apparentWind, perp(heading))
  const side = lateral >= 0 ? 1 : -1
  return fromAngle(headingRad + side * sheetEaseRad)
}

/** Naam van de point of sail op basis van de ware-windhoek (TWA, graden). */
export function pointOfSail(twaDeg: number): string {
  const a = Math.abs(((twaDeg + 180) % 360) - 180) // 0..180
  if (a < 30) return 'In de wind (in irons)'
  if (a < 50) return 'Aan de wind (close-hauled)'
  if (a < 80) return 'Halve wind (close reach)'
  if (a < 100) return 'Halve wind (beam reach)'
  if (a < 150) return 'Ruime wind (broad reach)'
  return 'Voor de wind (running)'
}
