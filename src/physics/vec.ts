/**
 * Minimale 2D-vectorhelpers voor het horizontale vlak (wereld-XZ).
 * We werken in het platte vlak: x = oost/west, y = (in deze module) de tweede
 * horizontale as. In de 3D-scene mappen we deze y naar de Three.js z-as.
 *
 * Een Vec2 is gewoon { x, y }. Functies zijn puur (geven nieuwe objecten terug),
 * zodat de fysica makkelijk te redeneren en te testen valt.
 */
export interface Vec2 {
  x: number
  y: number
}

export const vec = (x: number, y: number): Vec2 => ({ x, y })

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y })

export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })

export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s })

export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y

/** 2D "kruisproduct" (z-component) — handig voor draairichting/teken. */
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x

export const length = (a: Vec2): number => Math.hypot(a.x, a.y)

/** Loodrechte vector (90° tegen de klok in). */
export const perp = (a: Vec2): Vec2 => ({ x: -a.y, y: a.x })

/** Begrens een getal tot [0, 1]. */
export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))

export const normalize = (a: Vec2): Vec2 => {
  const len = length(a)
  return len > 1e-9 ? { x: a.x / len, y: a.y / len } : { x: 0, y: 0 }
}

/** Eenheidsvector uit een hoek (radialen), gemeten vanaf +x tegen de klok in. */
export const fromAngle = (angle: number): Vec2 => ({
  x: Math.cos(angle),
  y: Math.sin(angle),
})

/** Hoek van een vector in radialen. */
export const angleOf = (a: Vec2): number => Math.atan2(a.y, a.x)

/** Roteer een vector over `angle` radialen (tegen de klok in). */
export const rotate = (a: Vec2, angle: number): Vec2 => {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c }
}

/**
 * Kleinste verschil tussen twee hoeken, genormaliseerd naar (-π, π].
 * Onmisbaar bij hoekvergelijkingen (bv. aanstroomhoek), anders krijg je
 * sprongen rond ±π.
 */
export const angleDiff = (a: number, b: number): number => {
  let d = a - b
  while (d > Math.PI) d -= 2 * Math.PI
  while (d <= -Math.PI) d += 2 * Math.PI
  return d
}
