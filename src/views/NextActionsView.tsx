import { closestCenter, DndContext } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../db/db'
import { updateAction } from '../db/operations'
import { AddAndClarify } from '../components/AddAndClarify'
import { SortableTaskRow } from '../components/SortableTaskRow'
import { matchesNextFilters, type NextFilters } from '../lib/nextFilters'
import { useDragReorder } from '../lib/useDragReorder'
import { startOfWorkday } from '../lib/date'
import { SomedayButton } from '../components/SomedayButton'
import { daysUntouched, STALE_AFTER_DAYS } from '../lib/staleness'
import { useSomedayProjectIds } from '../lib/useSomedayProjectIds'
import { isOnShortList, SHORT_LIST_MAX_WORD, sortShortList, useShortListDrag, useTodayPinCount } from '../lib/shortList'
import type { Action, EnergyLevel } from '../db/types'

export function NextActionsView({
  onOpenProject,
  onFocus,
  onAskWhatNow,
  startStaleOnly = false,
}: {
  onOpenProject: (projectId: string) => void
  /** Start Focus mode, staying within whatever filters are set here. */
  onFocus: (filters: NextFilters) => void
  onAskWhatNow: () => void
  /** Open already narrowed to what's been sitting untouched — where Today's "untouched" line leads. */
  startStaleOnly?: boolean
}) {
  const actions = useLiveQuery(() => db.actions.where('status').equals('next').sortBy('order'))
  const contexts = useLiveQuery(() => db.contexts.orderBy('order').toArray())
  const somedayProjectIds = useSomedayProjectIds()
  const today = startOfWorkday()
  // Global: a pinned Waiting For or Scheduled item uses a slot too, same cap as here.
  const pinnedTodayCount = useTodayPinCount()

  const [contextId, setContextId] = useState<string>('all')
  const [energy, setEnergy] = useState<EnergyLevel | 'all'>('all')
  const [maxTime, setMaxTime] = useState<number | 'all'>('all')
  const [staleOnly, setStaleOnly] = useState(startStaleOnly)

  // Today's Short List items float to the top of whatever's left after filtering, in your Short List order. Everything
  // else keeps its own (drag-reorderable) order underneath. The two groups reorder separately: dragging a starred
  // item reorders the Short List, dragging any other reorders Next Actions.
  const { starred, others } = useMemo(() => {
    const visible = (actions ?? [])
      .filter((a) => !(a.projectId && somedayProjectIds.has(a.projectId)))
      .filter((a) => matchesNextFilters(a, { contextId, energy, maxTime }))
      .filter((a) => !staleOnly || daysUntouched(a) > STALE_AFTER_DAYS)
    return {
      starred: sortShortList(visible.filter((a) => isOnShortList(a, today))),
      others: visible.filter((a) => !isOnShortList(a, today)),
    }
  }, [actions, contextId, energy, maxTime, staleOnly, somedayProjectIds, today])
  const filtered = [...starred, ...others]

  const renderRow = (a: Action) => (
    <SortableTaskRow
      key={a.id}
      action={a}
      showProject
      showBigThreePin
      pinnedTodayCount={pinnedTodayCount}
      onOpenProject={onOpenProject}
      extraAction={
        staleOnly && daysUntouched(a) > STALE_AFTER_DAYS ? (
          <span className="flex shrink-0 items-center gap-2">
            <span className="text-xs text-neutral-500">untouched {daysUntouched(a)} days</span>
            <SomedayButton action={a} />
          </span>
        ) : undefined
      }
    />
  )

  const starredDrag = useShortListDrag(starred)
  const othersDrag = useDragReorder(others, (id, order) => {
    void updateAction(id, { order })
  })

  return (
    <div className="mx-auto max-w-2xl p-6">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-neutral-100">Next Actions</h1>
        <button
          onClick={() => onFocus({ contextId, energy, maxTime })}
          title="Show just one task at a time"
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
        >
          Focus on one ▶
        </button>
      </div>
      <p className="mb-4 text-sm text-neutral-500">
        Engage: filter by what you can actually do right now — where you are, how much energy you have, how much
        time you've got. Drag the ⠿ handle to reorder. Hover a row and click ☆ to add up to {SHORT_LIST_MAX_WORD} to today's Short List
        — pinned items always float to the top, within any filter.{' '}
        <button onClick={onAskWhatNow} className="text-emerald-400 hover:text-emerald-300">
          Not sure what fits? Ask What Now? →
        </button>
      </p>

      <div className="mb-4">
        <AddAndClarify placeholder="Add a next action…" />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <select
          value={contextId}
          onChange={(e) => setContextId(e.target.value)}
          className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-xs text-neutral-200"
        >
          <option value="all">Any context</option>
          <option value="none">None</option>
          {contexts?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={energy}
          onChange={(e) => setEnergy(e.target.value as EnergyLevel | 'all')}
          className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-xs text-neutral-200"
        >
          <option value="all">Any energy</option>
          <option value="low">Low energy</option>
          <option value="medium">Medium energy</option>
          <option value="high">High energy</option>
        </select>

        <select
          value={maxTime}
          onChange={(e) => setMaxTime(e.target.value === 'all' ? 'all' : Number(e.target.value))}
          className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-xs text-neutral-200"
        >
          <option value="all">Any amount of time</option>
          <option value="15">≤ 15 min</option>
          <option value="30">≤ 30 min</option>
          <option value="60">≤ 1 hour</option>
        </select>

        <button
          onClick={() => setStaleOnly((v) => !v)}
          aria-pressed={staleOnly}
          title={`Only Next Actions you haven't touched in more than ${STALE_AFTER_DAYS} days`}
          className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
            staleOnly
              ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
              : 'border-neutral-700 text-neutral-300 hover:bg-neutral-800'
          }`}
        >
          Untouched {STALE_AFTER_DAYS}+ days
        </button>
      </div>
      {(energy !== 'all' || maxTime !== 'all') && (
        <p className="-mt-2 mb-4 text-xs text-neutral-600">
          Actions with no energy or time estimate still show — they might fit.
        </p>
      )}

      {filtered.length === 0 && (
        <div className="rounded-lg border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          Nothing matches those filters.
        </div>
      )}

      <div className="flex flex-col divide-y divide-neutral-900">
        <DndContext sensors={starredDrag.sensors} collisionDetection={closestCenter} onDragEnd={starredDrag.handleDragEnd}>
          <SortableContext items={starred.map((a) => a.id)} strategy={verticalListSortingStrategy}>
            {starred.map(renderRow)}
          </SortableContext>
        </DndContext>
        <DndContext sensors={othersDrag.sensors} collisionDetection={closestCenter} onDragEnd={othersDrag.handleDragEnd}>
          <SortableContext items={others.map((a) => a.id)} strategy={verticalListSortingStrategy}>
            {others.map(renderRow)}
          </SortableContext>
        </DndContext>
      </div>
    </div>
  )
}
