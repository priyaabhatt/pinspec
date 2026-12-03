// Pin a UI Change: the card. Shows the Before and After, and holds the actions
// that fill them, write the comment and copy the handoff image.

import {
  Action,
  ActionPanel,
  Alert,
  Clipboard,
  Detail,
  Form,
  Icon,
  LaunchType,
  Toast,
  confirmAlert,
  launchCommand,
  showHUD,
  showToast,
  useNavigation,
  Keyboard,
} from '@raycast/api'
import { useCallback, useEffect, useState } from 'react'
import { copyHandoff, imagePath, pasteImage } from './macos'
import { EMPTY, clearPin, imagesDir, loadPin, savePin, setSlot, type PinState, type Slot } from './state'

export default function Pin() {
  const [pin, setPin] = useState<PinState>(EMPTY)
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    setPin(await loadPin())
    setLoading(false)
  }, [])
  useEffect(() => {
    reload()
  }, [reload])

  const capture = (slot: Slot) => launchCommand({ name: 'capture', type: LaunchType.UserInitiated, context: { slot } })

  // A pasted image fills the first empty slot: Before, then After.
  const paste = async () => {
    const slot: Slot = pin.before ? 'after' : 'before'
    const path = await pasteImage(imagePath(imagesDir(), slot))
    if (!path) {
      await showToast({ style: Toast.Style.Failure, title: 'No image on the clipboard' })
      return
    }
    await setSlot(slot, path)
    await reload()
  }

  const clear = async (slot: Slot) => {
    await setSlot(slot, null)
    await reload()
  }

  const startOver = async () => {
    if (
      await confirmAlert({
        title: 'Start over?',
        message: 'The Before, After and comment are cleared.',
        primaryAction: { title: 'Start Over', style: Alert.ActionStyle.Destructive },
      })
    ) {
      await clearPin()
      await reload()
    }
  }

  const canCopy = !!pin.before && (!!pin.after || pin.comment.trim().length > 0)
  const copy = async () => {
    if (!pin.before) return
    const toast = await showToast({ style: Toast.Style.Animated, title: 'Copying…' })
    try {
      await copyHandoff({ before: pin.before, after: pin.after, comment: pin.comment, out: imagePath(imagesDir(), 'handoff') })
      await clearPin()
      await showHUD('Copied. Paste it into your agent')
    } catch (err) {
      const message = (err as Error).message
      toast.style = Toast.Style.Failure
      toast.title = "Couldn't copy"
      toast.message = message
      toast.primaryAction = { title: 'Copy Error', onAction: () => Clipboard.copy(message) }
    }
  }

  return (
    <Detail
      isLoading={loading}
      markdown={markdown(pin)}
      actions={
        <ActionPanel>
          {!pin.before && <Action title="Capture Before" icon={Icon.Crop} onAction={() => capture('before')} />}
          {canCopy && <Action title="Copy Handoff Image" icon={Icon.Clipboard} onAction={copy} />}
          {pin.before && !pin.after && (
            <Action
              title="Capture After"
              icon={Icon.Crop}
              shortcut={{ modifiers: ['cmd', 'shift'], key: 'a' }}
              onAction={() => capture('after')}
            />
          )}
          <Action.Push
            title={pin.comment ? 'Edit Comment' : 'Write Comment'}
            icon={Icon.Text}
            shortcut={Keyboard.Shortcut.Common.Edit}
            target={<CommentForm pin={pin} onSaved={reload} />}
          />
          <Action
            title="Paste Image from Clipboard"
            icon={Icon.Image}
            shortcut={{ modifiers: ['cmd', 'shift'], key: 'v' }}
            onAction={paste}
          />
          <ActionPanel.Section>
            {pin.before && (
              <Action
                title="Capture New Before"
                icon={Icon.Crop}
                shortcut={{ modifiers: ['cmd', 'shift'], key: 'b' }}
                onAction={() => capture('before')}
              />
            )}
            {pin.after && (
              <Action
                title="Capture New After"
                icon={Icon.Crop}
                shortcut={{ modifiers: ['cmd', 'shift'], key: 'a' }}
                onAction={() => capture('after')}
              />
            )}
            {pin.before && <Action title="Clear Before" icon={Icon.XMarkCircle} onAction={() => clear('before')} />}
            {pin.after && <Action title="Clear After" icon={Icon.XMarkCircle} onAction={() => clear('after')} />}
            <Action
              title="Start over"
              icon={Icon.Trash}
              style={Action.Style.Destructive}
              shortcut={{ modifiers: ['ctrl'], key: 'x' }}
              onAction={startOver}
            />
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  )
}

function CommentForm({ pin, onSaved }: { pin: PinState; onSaved: () => Promise<void> }) {
  const { pop } = useNavigation()
  return (
    <Form
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Save Comment"
            onSubmit={async (values: { comment: string }) => {
              await savePin({ ...(await loadPin()), comment: values.comment })
              await onSaved()
              pop()
            }}
          />
        </ActionPanel>
      }
    >
      <Form.TextArea
        id="comment"
        title="Comment"
        defaultValue={pin.comment}
        placeholder="What should change? Type or dictate (optional)."
      />
    </Form>
  )
}

/** The card as markdown: the pictures, the comment, and what to do next. */
function markdown(pin: PinState) {
  // Each image says how to retake it, so replacing one doesn't need the Actions menu.
  const image = (label: string, path: string, retake: string) =>
    `**${label}** · press **${retake}** to retake it\n\n![${label}](${encodeURI(`file://${path}`)}?raycast-height=180)`
  const parts = ['# Pin a UI change']
  if (!pin.before) {
    parts.push(
      'Press **↵** to capture the **Before**: drag over the part of any app you want to change (Space picks a whole window, Esc cancels).',
    )
    parts.push('Or copy a screenshot and press **⌘⇧V** to paste it.')
    return parts.join('\n\n')
  }
  parts.push(image('Before', pin.before, '⌘⇧B'))
  parts.push(pin.after ? image('After', pin.after, '⌘⇧A') : '**After** · optional. Press **⌘⇧A** to capture it, or **⌘⇧V** to paste one.')
  parts.push(pin.comment ? `**Comment**\n\n${pin.comment}` : '**Comment** · optional. Press **⌘E** to write one.')
  parts.push(
    pin.after || pin.comment.trim() ? 'Press **↵** to copy the handoff image.' : 'Add an After or a comment, then press **↵** to copy.',
  )
  parts.push('**⌘K** clears either image or starts over (**⌃X**).')
  return parts.join('\n\n')
}
