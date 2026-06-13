/* Snelle, headless verificatie van het fysicamodel (geen browser/WebGL nodig). */
import { createBoat, step } from '../src/physics/boat'
import type { TrueWind } from '../src/physics/wind'
import { MS_TO_KNOTS } from '../src/physics/constants'

const DEG = Math.PI / 180

function run(
  label: string,
  headingDeg: number,
  sailDeg: number,
  rudderDeg: number,
  secs = 25,
  initSpeed = 2,
) {
  const boat = createBoat()
  boat.heading = headingDeg * DEG
  boat.sailEase = sailDeg * DEG
  boat.rudder = rudderDeg * DEG
  // Wat beginvaart langs de koers (normale situatie: boot heeft al vaart).
  boat.vel = { x: Math.cos(boat.heading) * initSpeed, y: Math.sin(boat.heading) * initSpeed }
  // Wind: 7 m/s richting +x (komt uit het westen).
  const wind: TrueWind = { directionRad: 0, speed: 7 }

  const dt = 1 / 60
  let diag
  for (let i = 0; i < secs * 60; i++) diag = step(boat, wind, dt)

  const spd = Math.hypot(boat.vel.x, boat.vel.y)
  console.log(
    `${label.padEnd(22)} | speed=${(spd * MS_TO_KNOTS).toFixed(2)}kn ` +
      `heading=${((boat.heading / DEG + 360) % 360).toFixed(0)}° ` +
      `yawRate=${(boat.yawRate / DEG).toFixed(2)}°/s ` +
      `AoA=${(diag!.sailAoa / DEG).toFixed(0)}° drive=${diag!.driveForce.toFixed(0)}N ` +
      `leeway=${(diag!.leeway / DEG).toFixed(1)}° heel=${(boat.heel / DEG).toFixed(0)}°`,
  )
}

// Tijdsverloop: aan de wind VANUIT STILSTAND. Gaat de boot echt vooruit (langs
// de koers) of vooral zijwaarts (drift)?
function trajectory(label: string, headingDeg: number, sailDeg: number) {
  const boat = createBoat()
  boat.heading = headingDeg * DEG
  boat.sailEase = sailDeg * DEG
  const wind: TrueWind = { directionRad: 0, speed: 7 }
  const dt = 1 / 60
  const fwd = { x: Math.cos(boat.heading), y: Math.sin(boat.heading) }
  console.log(`${label} (koers ${headingDeg}°, schoot ${sailDeg}°):`)
  let diag
  for (let s = 0; s <= 12; s++) {
    for (let i = 0; i < 60; i++) diag = step(boat, wind, dt)
    const along = boat.vel.x * fwd.x + boat.vel.y * fwd.y
    const side = boat.vel.x * -fwd.y + boat.vel.y * fwd.x
    console.log(
      `  t=${s + 1}s vooruit=${(along * MS_TO_KNOTS).toFixed(2)}kn drift=${(side * MS_TO_KNOTS).toFixed(2)}kn` +
        ` drive=${diag!.driveForce.toFixed(0)}N AoA=${(diag!.sailAoa / DEG).toFixed(0)}° luff=${diag!.luff.toFixed(2)}`,
    )
  }
  console.log('')
}
trajectory('Halve wind v/uit stilstand', 90, 45)
trajectory('Halve wind, schoot strak', 90, 15)
trajectory('Aan de wind v/uit stilstand', 135, 15)

console.log('Wind 7 m/s naar +x (komt uit het westen). Trim per koers.\n')
run('Close-hauled (head 135°)', 135, 15, 0)
run('Beam reach (head 90°)', 90, 45, 0)
run('Broad reach (head 45°)', 45, 65, 0)
run('Voor de wind (head 0°)', 0, 85, 0)
run('In irons (head 180°)', 180, 10, 0)
console.log('')
run('Beam, roer +20° (head 90°)', 90, 45, 20, 8)
run('Beam, roer −20° (head 90°)', 90, 45, -20, 8)

// Test: draait de boot snel uit na het centreren van het roer?
console.log('\nNadraai-test (roer 8s, dan centreren):')
{
  const boat = createBoat()
  boat.heading = (90 * Math.PI) / 180
  boat.sailEase = (45 * Math.PI) / 180
  boat.rudder = (25 * Math.PI) / 180
  const wind: TrueWind = { directionRad: 0, speed: 7 }
  const dt = 1 / 60
  for (let i = 0; i < 8 * 60; i++) step(boat, wind, dt)
  console.log(`  draaiend: yawRate=${(boat.yawRate / DEG).toFixed(1)}°/s`)
  boat.rudder = 0
  const marks = [0.25, 0.5, 1, 2]
  let t = 0
  for (const m of marks) {
    while (t < m) {
      step(boat, wind, dt)
      t += dt
    }
    console.log(`  +${m}s na centreren: yawRate=${(boat.yawRate / DEG).toFixed(1)}°/s`)
  }
}
