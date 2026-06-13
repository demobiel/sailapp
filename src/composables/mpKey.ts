import type { InjectionKey } from 'vue'
import type { Multiplayer } from './useMultiplayer'

/** Injection-key voor de gedeelde multiplayer-status. */
export const MP_KEY: InjectionKey<Multiplayer> = Symbol('multiplayer')
