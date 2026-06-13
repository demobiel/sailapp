/**
 * Configuratie voor het inladen van een echt vaargebied uit OpenStreetMap /
 * OpenSeaMap (via de Overpass API).
 *
 * Standaard: het Veerse Meer bij Veere (Zeeland) — besloten water met eilandjes,
 * een jachthaven, het stadje Veere en (OpenSeaMap-)boeien.
 */
export interface OsmRegion {
  name: string
  /** Middelpunt van het gebied. */
  lat: number
  lon: number
  /** Straal (m): halve breedte/hoogte van het ingeladen vierkant. */
  radius: number
}

export const VEERSE_MEER: OsmRegion = {
  name: 'Veerse Meer (Veere)',
  lat: 51.547,
  lon: 3.69,
  radius: 2200,
}

/** Actief gebied. Wijzig dit (of de waarden) om elders te varen. */
export const activeRegion: OsmRegion = VEERSE_MEER

/** Publiek Overpass-eindpunt. */
export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter'
