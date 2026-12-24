import type * as T from 'three'
import { arena, museum } from './campus-halls'
import { needle } from './campus-needle'
import { monorail } from './campus-transit'

let train: (time: number) => void

export function drawCampus(scene: T.Scene) {
  needle(scene)
  arena(scene)
  museum(scene)
  train = monorail(scene)
}

export function tickCampus(elapsed: number) {
  train(elapsed)
}
