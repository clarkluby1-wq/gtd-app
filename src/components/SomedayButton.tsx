import { restoreAction, sendToSomeday } from '../db/operations'
import { showUndo } from '../lib/undoSnack'
import type { Action } from '../db/types'

/**
 * Park something in Someday/Maybe with one tap, and an Undo that puts it back exactly as it was. For things that
 * aren't moving: not dead, just not now.
 */
export function SomedayButton({ action, title }: { action: Action; title?: string }) {
  return (
    <button
      onClick={() => {
        const before = { ...action }
        void sendToSomeday(action.id)
        showUndo(`Moved “${action.title}” to Someday/Maybe`, () => void restoreAction(before))
      }}
      title={title ?? 'Not moving? Park it in Someday/Maybe'}
      className="shrink-0 rounded-md border border-neutral-700 px-2 py-1 text-xs text-neutral-300 hover:border-amber-700 hover:bg-amber-950/30 hover:text-amber-300"
    >
      🌙 Someday
    </button>
  )
}
