<script setup lang="ts">
import { computed, inject } from 'vue'
import { SIM_KEY } from '../composables/simKey'
import { MP_KEY } from '../composables/mpKey'
import { AIR_DENSITY, BOAT, KNOTS_TO_MS, MS_TO_KNOTS } from '../physics/constants'
import { SHEET_MIN_DEG, SHEET_MAX_DEG } from '../physics/boatProfile'
import { angleDiff } from '../physics/vec'
import { pointOfSail } from '../physics/sail'

const sim = inject(SIM_KEY)!
const { view, wind, diagnostics, paused, showVectors, spinnaker } = sim
const mp = inject(MP_KEY, null)

const RAD = 180 / Math.PI

// Schoot-bereik van deze boot (afgerond binnen de toegestane grenzen).
const sheetMin = Math.ceil(SHEET_MIN_DEG)
const sheetMax = Math.floor(SHEET_MAX_DEG)

const norm360 = (deg: number) => ((deg % 360) + 360) % 360

const headingDeg = computed(() => Math.round(norm360(view.heading * RAD)))
const speedKn = computed(() => (view.speed * MS_TO_KNOTS).toFixed(1))
const heelDeg = computed(() => Math.round(Math.abs(view.heel * RAD)))

// Ware-windhoek t.o.v. de boeg (waar de wind VANDAAN komt).
const twaDeg = computed(() => {
  const windFrom = wind.directionRad + Math.PI
  return angleDiff(windFrom, view.heading) * RAD
})
const twaDisplay = computed(() => Math.round(Math.abs(twaDeg.value)))
const twaSide = computed(() => (twaDeg.value >= 0 ? 'BB' : 'SB'))
const twsKn = computed(() => Math.round(wind.speed * MS_TO_KNOTS))

const awaDeg = computed(() => {
  const d = diagnostics.value
  if (!d) return 0
  const awFrom = Math.atan2(d.apparentWind.y, d.apparentWind.x) + Math.PI
  return angleDiff(awFrom, view.heading) * RAD
})
const awaDisplay = computed(() => Math.round(Math.abs(awaDeg.value)))
const awsKn = computed(() =>
  diagnostics.value ? (diagnostics.value.apparentWindSpeed * MS_TO_KNOTS).toFixed(1) : '0.0',
)
const aoaDeg = computed(() =>
  diagnostics.value ? Math.round(Math.abs(diagnostics.value.sailAoa * RAD)) : 0,
)
const pos = computed(() => pointOfSail(twaDeg.value))

// --- Zeiltrim-indicator -----------------------------------------------------
// Hoe goed staat het zeil t.o.v. de huidige (schijnbare) wind? We vergelijken de
// werkelijke schoothoek met de optimale (zeil net niet klapperend, aanstroomhoek
// ~15°). + = te los (klappert), − = te strak (gekild/gestald).
const OPT_AOA = 15
const TRIM_RANGE = 28 // graden afwijking voor de naaldpositie
// Referentie voor de stuwkracht-coëfficiënt (drive / dynamische druk × opp.).
// Boven deze waarde tellen we de stuwing als "vol".
const DRIVE_REF = 0.32
const trim = computed(() => {
  const d = diagnostics.value
  const awa = Math.abs(awaDeg.value)
  if (!d) return { quality: 0, advice: '—', pos: 0, state: 'bad' as const }

  // Naald = geometrische schootfout (schoot vs. optimale schoot voor deze windhoek).
  const optimalEase = Math.min(sheetMax, Math.max(sheetMin, awa - OPT_AOA))
  const curEase = view.sailEase * RAD
  const err = curEase - optimalEase // + = te los, − = te strak
  const needle = Math.max(-1, Math.min(1, err / TRIM_RANGE))

  // Kwaliteit = hoeveel STUWKRACHT je daadwerkelijk haalt (drive-coëfficiënt),
  // genormaliseerd. Zo kan "perfect getrimd maar 0 vaart" (knijpen, luffen) niet
  // meer 99% tonen.
  const aws = d.apparentWindSpeed
  const q = 0.5 * AIR_DENSITY * BOAT.sailArea * aws * aws
  const driveCoeff = q > 1 ? d.driveForce / q : 0
  const quality = Math.max(0, Math.min(1, driveCoeff / DRIVE_REF))

  let advice = 'Goed getrimd'
  let state: 'good' | 'ok' | 'bad' = 'good'
  if (awa < 22 || (quality < 0.25 && err < 2)) {
    advice = 'Te hoog aan de wind — val af'
    state = 'bad'
  } else if (d.luff > 0.3) {
    advice = 'Klappert — trek aan'
    state = 'bad'
  } else if (d.luff > 0.08) {
    advice = 'Begint te klapperen — trek aan'
    state = 'ok'
  } else if (err < -8) {
    advice = 'Te strak — vier'
    state = 'bad'
  } else if (err < -4) {
    advice = 'Iets te strak — vier'
    state = 'ok'
  } else if (quality < 0.5) {
    advice = 'Weinig stuwing'
    state = 'ok'
  }
  return { quality, advice, pos: needle, state }
})
const trimPct = computed(() => Math.round(trim.value.quality * 100))

// --- Sliders (two-way via computed) -------------------------------------
const sailDeg = computed({
  get: () => Math.round(view.sailEase * RAD),
  set: (v: number) => sim.setSailEaseDeg(v),
})
const rudderDeg = computed({
  get: () => Math.round(view.rudder * RAD),
  set: (v: number) => sim.setRudderDeg(v),
})
const twsSlider = computed({
  get: () => Math.round(wind.speed * MS_TO_KNOTS),
  set: (v: number) => {
    wind.speed = v * KNOTS_TO_MS
  },
})
const twdFromSlider = computed({
  get: () => Math.round(norm360((wind.directionRad + Math.PI) * RAD)),
  set: (v: number) => {
    wind.directionRad = (norm360(v + 180) / RAD)
  },
})
</script>

<template>
  <div class="hud">
    <h1>
      ⛵ Zeilsimulator
      <span v-if="mp" class="online" :class="{ on: mp.connected.value }">
        ● {{ mp.connected.value ? `${mp.playerCount.value} online` : 'offline' }}
      </span>
    </h1>

    <div class="readouts">
      <div><span>Bootsnelheid</span><b>{{ speedKn }}</b> kn</div>
      <div><span>Koers</span><b>{{ headingDeg }}</b>°</div>
      <div><span>Helling</span><b>{{ heelDeg }}</b>°</div>
      <div><span>Ware wind</span><b>{{ twaDisplay }}</b>° {{ twaSide }} / <b>{{ twsKn }}</b> kn</div>
      <div><span>Schijnbare wind</span><b>{{ awaDisplay }}</b>° / <b>{{ awsKn }}</b> kn</div>
      <div><span>Aanstroomhoek zeil</span><b>{{ aoaDeg }}</b>°</div>
      <div class="pos"><span>Point of sail</span><b>{{ pos }}</b></div>
    </div>

    <!-- Zeiltrim t.o.v. de wind -->
    <div class="trim">
      <div class="trim-head">
        <span>Zeiltrim</span>
        <b :class="trim.state">{{ trim.advice }}</b>
      </div>
      <div class="trim-bar">
        <div class="trim-zone" />
        <div class="trim-needle" :style="{ left: `${(trim.pos + 1) * 50}%` }" />
      </div>
      <div class="trim-scale"><span>te strak ◄</span><span>► te los</span></div>
      <div class="trim-eff">
        <span>Rendement</span>
        <div class="eff-bar"><div class="eff-fill" :style="{ width: `${trimPct}%` }" /></div>
        <b>{{ trimPct }}%</b>
      </div>
    </div>

    <div class="control">
      <label>Zeil (schoot) <b>{{ sailDeg }}°</b></label>
      <input
        type="range"
        :min="sheetMin"
        :max="sheetMax"
        step="1"
        v-model.number="sailDeg"
      />
      <small>A / D — vieren / aantrekken</small>
    </div>

    <div class="control">
      <label>Roer <b>{{ rudderDeg }}°</b></label>
      <input type="range" min="-35" max="35" step="1" v-model.number="rudderDeg" />
      <small>← / → — bakboord / stuurboord · spatie = midden</small>
    </div>

    <div class="control">
      <label>Ware windsnelheid <b>{{ twsSlider }} kn</b></label>
      <input type="range" min="0" max="35" step="1" v-model.number="twsSlider" />
    </div>

    <div class="control">
      <label>Wind komt uit <b>{{ twdFromSlider }}°</b></label>
      <input type="range" min="0" max="359" step="1" v-model.number="twdFromSlider" />
    </div>

    <div class="buttons">
      <button @click="sim.reset()">Reset</button>
      <button @click="paused = !paused">{{ paused ? 'Verder' : 'Pauze' }}</button>
      <button :class="{ active: spinnaker }" @click="spinnaker = !spinnaker">
        Spi {{ spinnaker ? '▲' : '▽' }}
      </button>
      <label class="chk"><input type="checkbox" v-model="showVectors" /> Vectoren</label>
    </div>

    <p class="legend">
      <span class="dot wind"></span>schijnbare wind
      <span class="dot sail"></span>zeilkracht
      <span class="dot vel"></span>snelheid
    </p>
    <p class="hint">
      Trim het zeil tot de aanstroomhoek ~15–25° is voor maximale stuwkracht.
      Recht in de wind val je stil (in irons). Toets <b>S</b> = spinnaker hijsen
      (alleen nuttig op ruime/voor-de-wind koersen).
    </p>
  </div>
</template>

<style scoped>
.hud {
  position: fixed;
  top: 16px;
  left: 16px;
  width: 290px;
  padding: 16px 18px;
  background: rgba(10, 26, 42, 0.82);
  color: #eaf2f8;
  border-radius: 14px;
  backdrop-filter: blur(8px);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
  font-size: 13px;
  user-select: none;
}
h1 {
  font-size: 17px;
  margin-bottom: 12px;
  font-weight: 600;
}
.online {
  font-size: 11px;
  font-weight: 500;
  color: #7e94a5;
  margin-left: 6px;
}
.online.on {
  color: #4ade80;
}
.readouts {
  display: grid;
  gap: 5px;
  margin-bottom: 14px;
}
.readouts > div {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding-bottom: 4px;
}
.readouts span {
  color: #9fb6c7;
}
.readouts b {
  color: #fff;
  font-variant-numeric: tabular-nums;
}
.readouts .pos b {
  font-size: 12px;
  text-align: right;
}
.trim {
  margin: 4px 0 14px;
}
.trim-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 5px;
}
.trim-head > span {
  color: #9fb6c7;
}
.trim-head b {
  font-size: 12px;
}
.trim-head b.good {
  color: #4ade80;
}
.trim-head b.ok {
  color: #fbbf24;
}
.trim-head b.bad {
  color: #f87171;
}
.trim-bar {
  position: relative;
  height: 12px;
  border-radius: 6px;
  /* rood (te strak) → groen (goed) → rood (te los) */
  background: linear-gradient(
    to right,
    #b91c1c 0%,
    #fbbf24 28%,
    #16a34a 50%,
    #fbbf24 72%,
    #b91c1c 100%
  );
}
.trim-zone {
  position: absolute;
  left: 42%;
  width: 16%;
  top: -2px;
  bottom: -2px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 6px;
}
.trim-needle {
  position: absolute;
  top: -3px;
  width: 3px;
  height: 18px;
  background: #fff;
  border-radius: 2px;
  transform: translateX(-50%);
  box-shadow: 0 0 4px rgba(0, 0, 0, 0.6);
  transition: left 0.1s linear;
}
.trim-scale {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: #7e94a5;
  margin-top: 3px;
}
.trim-eff {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  font-size: 11px;
  color: #9fb6c7;
}
.trim-eff .eff-bar {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}
.trim-eff .eff-fill {
  height: 100%;
  background: #38bdf8;
  transition: width 0.15s linear;
}
.trim-eff b {
  color: #fff;
  font-variant-numeric: tabular-nums;
  min-width: 34px;
  text-align: right;
}
.control {
  margin-bottom: 12px;
}
.control label {
  display: block;
  margin-bottom: 4px;
  color: #cfe0ec;
}
.control input[type='range'] {
  width: 100%;
  accent-color: #38bdf8;
}
.control small {
  color: #7e94a5;
  font-size: 11px;
}
.buttons {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 14px 0 10px;
  flex-wrap: wrap;
}
button {
  background: #1e6091;
  color: #fff;
  border: none;
  padding: 6px 12px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 12px;
}
button:hover {
  background: #2a7ab0;
}
button.active {
  background: #c2410c;
}
.chk {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #cfe0ec;
}
.legend {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 11px;
  color: #9fb6c7;
  margin-bottom: 8px;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
  margin-left: 4px;
}
.dot.wind {
  background: #33ccff;
}
.dot.sail {
  background: #ffdd33;
}
.dot.vel {
  background: #55ff77;
}
.hint {
  font-size: 11px;
  color: #8aa0b1;
  line-height: 1.4;
}
</style>
