// The pin being written, kept in LocalStorage so it survives the Raycast
// window closing while you capture an area.

import { LocalStorage, environment } from '@raycast/api'
import { rmSync } from 'node:fs'

export interface PinState {
  /** Path of the Before image. */
  before: string | null
  /** Path of the After image. */
  after: string | null
  comment: string
}

export type Slot = 'before' | 'after'

const KEY = 'pin'
export const EMPTY: PinState = { before: null, after: null, comment: '' }
export const imagesDir = () => `${environment.supportPath}/images`

export async function loadPin(): Promise<PinState> {
  const raw = await LocalStorage.getItem<string>(KEY)
  return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY
}

export async function savePin(pin: PinState) {
  await LocalStorage.setItem(KEY, JSON.stringify(pin))
}

/** Fill a slot, deleting the image it replaces. */
export async function setSlot(slot: Slot, path: string | null) {
  const pin = await loadPin()
  removeImage(pin[slot])
  await savePin({ ...pin, [slot]: path })
}

/** Start over: forget the pin and delete its images. */
export async function clearPin() {
  const pin = await loadPin()
  removeImage(pin.before)
  removeImage(pin.after)
  await savePin(EMPTY)
}

function removeImage(path: string | null) {
  if (path) rmSync(path, { force: true })
}
