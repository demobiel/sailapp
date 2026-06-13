/**
 * Statische wereld-elementen (eilanden, boeien, gebouwen, 3D-modellen) als pure
 * data.
 *
 * Dit is bewust een losse datalaag: de weergave (Islands.vue / WorldModel.vue)
 * leest hieruit. Later kan een kaartgenerator (bv. op basis van Google Maps /
 * OSM) exact deze arrays vullen of uitbreiden, zonder dat de renderlaag hoeft te
 * veranderen. Ook losse 3D-modellen (glTF, ook voxel/Minecraft-stijl) worden via
 * `MODELS` geplaatst.
 *
 * Coördinaten zijn wereld-meters in het XZ-vlak (x = oost/west, z = noord/zuid),
 * met de boot-start op (0, 0). Waterlijn ligt op y = 0.
 */

/** Een eenvoudig procedureel gebouwtje, geplaatst t.o.v. het eiland-middelpunt. */
export interface BuildingSpec {
  /** Offset vanaf het eiland-middelpunt (m). */
  dx: number
  dz: number
  /** Afmetingen (m). */
  width: number
  depth: number
  height: number
  /** Rotatie om de verticale as (rad). */
  rotationY?: number
  /** Muurkleur. */
  color?: string
  /** Dakkleur. */
  roofColor?: string
}

export interface Island {
  /** Middelpunt (wereld-x, wereld-z). */
  x: number
  z: number
  /** Straal van het eiland aan de waterlijn (m). */
  radius: number
  /** Hoogte van de heuvel boven water (m). */
  height: number
  /** Optionele gebouwen op dit eiland. */
  buildings?: BuildingSpec[]
  /** Aantal boompjes (default ≈ radius/4). Zet op 0 voor een kaal eiland. */
  treeCount?: number
}

export type BuoyColor = 'red' | 'green'

export interface Buoy {
  x: number
  z: number
  color: BuoyColor
}

/**
 * Los te plaatsen 3D-model (glTF/GLB). Nu nog leeg; later vult een
 * kaart-/modelgenerator deze lijst. WorldModel.vue laadt `url` en zet het op
 * (x, y, z) met rotatie en schaal.
 */
export interface ModelProp {
  /** Pad/URL naar een .gltf of .glb bestand. */
  url: string
  x: number
  z: number
  /** Hoogte (default 0 = op de waterlijn / grond). */
  y?: number
  /** Rotatie om de verticale as (rad). */
  rotationY?: number
  /** Uniforme schaal. */
  scale?: number
}

/** Een handvol eilanden verspreid rond het vaargebied als oriëntatiepunten. */
export const ISLANDS: Island[] = [
  {
    x: 120,
    z: -50,
    radius: 24,
    height: 11,
    // Een klein dorpje op het grootste nabije eiland.
    buildings: [
      { dx: 2, dz: 0, width: 5, depth: 4, height: 4, rotationY: 0.3, color: '#d8c4a0', roofColor: '#9b4a3a' },
      { dx: -6, dz: 5, width: 4, depth: 4, height: 3.2, rotationY: -0.5, color: '#cdd6df', roofColor: '#6b4f3a' },
      { dx: 7, dz: -6, width: 4.5, depth: 3.5, height: 3.6, rotationY: 0.9, color: '#e0d2b4', roofColor: '#7a3b34' },
    ],
  },
  // Afgevlakt "huis-eiland": draagt het glTF Forest House-model (zie MODELS).
  { x: -95, z: 85, radius: 20, height: 0.8, treeCount: 3 },
  {
    x: 45,
    z: 165,
    radius: 30,
    height: 14,
    buildings: [
      { dx: 0, dz: 3, width: 6, depth: 5, height: 5, rotationY: 0.2, color: '#cfd8e0', roofColor: '#8a4034' },
      { dx: -9, dz: -4, width: 4, depth: 4, height: 3, rotationY: 1.1, color: '#ddcfb0', roofColor: '#6f4a38' },
    ],
  },
  { x: -160, z: -120, radius: 20, height: 8 },
  { x: 210, z: 95, radius: 18, height: 7 },
  { x: -40, z: -180, radius: 22, height: 9 },
]

/** Boeien die een vaargeul markeren vlak bij de start (rood = BB, groen = SB). */
export const BUOYS: Buoy[] = [
  { x: 35, z: -16, color: 'green' },
  { x: 35, z: 16, color: 'red' },
  { x: 85, z: -26, color: 'green' },
  { x: 85, z: 6, color: 'red' },
  { x: 135, z: -36, color: 'green' },
  { x: 135, z: -4, color: 'red' },
]

/**
 * Losse 3D-modellen (glTF/GLB). Proof-of-concept: een echt huis-model op het
 * afgevlakte eiland op (-95, 85). Pas `scale`, `y` en `rotationY` aan naar smaak.
 *
 * Attributie (CC-BY-4.0): "Forest House" door Wesai
 * (https://sketchfab.com/3d-models/forest-house-5646e6a3c8834022a0e289465f0bbc5d).
 */
export const MODELS: ModelProp[] = [
  { url: '/models/forest_house/scene.gltf', x: -95, z: 85, y: 1.0, scale: 0.5, rotationY: 0.6 },
]
