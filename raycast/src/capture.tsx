// Capture Before (or After): Raycast's window is out of the way, so you can
// drag over any app. Then the pin opens with the capture in place.

import { LaunchProps, LaunchType, closeMainWindow, launchCommand, showHUD } from '@raycast/api'
import { captureArea, imagePath } from './macos'
import { imagesDir, setSlot, type Slot } from './state'

export default async function Capture(props: LaunchProps<{ launchContext: { slot?: Slot } }>) {
  const slot = props.launchContext?.slot ?? 'before'
  await closeMainWindow()
  const path = await captureArea(imagePath(imagesDir(), slot))
  if (!path) {
    await showHUD('Capture cancelled')
    return
  }
  await setSlot(slot, path)
  await launchCommand({ name: 'pin', type: LaunchType.UserInitiated })
}
