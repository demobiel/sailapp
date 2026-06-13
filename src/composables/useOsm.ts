import { shallowRef } from 'vue'
import { fetchOsmWorld, type OsmWorldData } from '../world/osm'
import { activeRegion } from '../world/osmConfig'

/**
 * Gedeelde OSM-store: laadt het actieve vaargebied één keer en deelt het tussen
 * de 3D-wereld (OsmWorld) en de minimap, zodat ze dezelfde kaart tonen.
 */
const data = shallowRef<OsmWorldData | null>(null)
const status = shallowRef<'laden' | 'klaar' | 'fout'>('laden')
let started = false

export function useOsm() {
  if (!started) {
    started = true
    fetchOsmWorld(activeRegion)
      .then((d) => {
        data.value = d
        status.value = 'klaar'
        console.log(
          `[OSM] ${activeRegion.name}: ${d.buildings.length} gebouwen, ${d.water.length} water, ${d.land.length} land, ${d.buoys.length} boeien`,
        )
      })
      .catch((e) => {
        status.value = 'fout'
        console.error('[OSM] laden mislukt', e)
      })
  }
  return { data, status }
}
