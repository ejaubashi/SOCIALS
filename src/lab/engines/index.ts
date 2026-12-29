import type { EngineDef } from '../core'
import { dna } from './dna'
import { negative } from './negative'
import { other } from './other'
import { physics } from './physics'
import { relay } from './relay'
import { shadow } from './shadow'
import { time } from './time'

export const ENGINES: EngineDef[] = [time, dna, other, shadow, relay, negative, physics]
