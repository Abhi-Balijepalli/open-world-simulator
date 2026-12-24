import type * as T from 'three'
import { arena, museum } from './campus-halls.ts'
import { needle } from './campus-needle.ts'
import { monorail } from './campus-transit.ts'
import { skyUniforms } from './climate'
import { nightLighting } from './campus-kit.ts'
import { stadium } from './campus-stadium.ts'
import { court } from './campus-court.ts'

let spray: (time: number) => void
let train: (time: number) => void

export function drawCampus(scene: T.Scene) {
  needle(scene)
  arena(scene)
  stadium(scene)
  museum(scene)
  train = monorail(scene)
  spray = court(scene)
}

export function tickCampus(elapsed: number) {
  nightLighting(skyUniforms.darkness.value)
  train(elapsed)
  spray(elapsed)
}
