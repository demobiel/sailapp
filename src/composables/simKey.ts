import type { InjectionKey } from 'vue'
import type { Simulation } from './useSimulation'

/** Injection-key waarmee scene en HUD dezelfde simulatie-instantie delen. */
export const SIM_KEY: InjectionKey<Simulation> = Symbol('simulation')
