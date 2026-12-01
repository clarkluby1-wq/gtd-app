import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { BigThree } from '../components/BigThree'
import { useTodayPinCount, useTodayShortList } from '../lib/shortList'
import { TaskRow } from '../components/TaskRow'
import { startOfDay, startOfToday } from '../lib/date'
import { STALE_AFTER_DAYS, staleNextActions } from '../lib/staleness'
import { describeStatus } from '../lib/reviewSchedule'
import { useFeatures } from '../lib/levels'
import { useReviewStatus } from '../lib/useReviewStatus'
import { useSomedayProjectIds } from '../lib/useSomedayProjectIds'
import type { Action } from '../db/types'

/**
 * "Today" — the home base for the day: what you're committed to (the Short List), what's tied to today on the
 * calendar, and a door into the guided Start My Day routine for anyone who wants that fuller walk-through. Nothing
 * here is a separate list — every item shown also lives in Next Actions or the Calendar; this is just today's slice.
 */
export function TodayHomeView({
  onOpenProject,
  onStartDay,
  onEndDay,
  onViewNextActions,
  onViewStale,
  onViewCalendar,
  onViewWeeklyReview,
}: {
  onOpenProject: (projectId: string) => void
  onStartDay: () => void
  onEndDay: () => void
  onViewNextActions: () => void
  /** Opens Next Actions narrowed to what's been sitting untouched. */
  onViewStale: () => void
  onViewCalendar: () => void
  onViewWeeklyReview: () => void
}) {
  const today = startOfToday()
  const review = useReviewStatus()
  const features = useFeatures()
  const somedayProjectIds = useSomedayProjectIds()
  const notParked = (a: Action) => !a.projectId || !somedayProjectIds.has(a.projectId)

  // Not just Next Actions — a pinned Waiting For or Scheduled item is just as much today's short list.
  const shortListRaw = useTodayShortList()
  const pinnedTodayCount = useTodayPinCount()
  const shortList = (shortListRaw ?? []).filter((a) => notParked(a))
  const scheduled = useLiveQuery(() => db.actions.where('status').equals('scheduled').toArray())
  const withDue = useLiveQuery(() => db.actions.filter((a) => a.status === 'next' && a.dueDate != null).toArray())
  const nexts = useLiveQuery(() => db.actions.where('status').equals('next').toArray())
  const staleCount = staleNextActions(nexts ?? [], somedayProjectIds).length

  const tomorrow = startOfDay(today + 24 * 60 * 60 * 1000)
  const onCalendarToday = [...(scheduled ?? []), ...(withDue ?? [])]
    .filter(notParked)
    .filter((a) => (a.status === 'scheduled' ? a.scheduledDate! : a.dueDate!) >= today && (a.status === 'scheduled' ? a.scheduledDate! : a.dueDate!) < tomorrow)
    .sort((a, b) => a.order - b.order)

  if (shortListRaw === undefined || scheduled === undefined || withDue === undefined) return null

  const heading = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

  return (
    <div className="mx-auto max-w-2xl p-6">
      <div className="mb-4 flex items-baseline justify-between">
        <h1 className="text-xl font-semibold text-neutral-100">Today</h1>
        <span className="text-sm text-neutral-500">{heading}</span>
      </div>

      {features.has('weeklyReview') && (review.phase === 'today' || review.phase === 'open') && review.schedule && (
        <button
          onClick={onViewWeeklyReview}
          className="mb-4 flex w-full items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-left hover:border-amber-500/50"
        >
          <div className="min-w-0">
            <div className="text-sm font-medium text-neutral-100">Weekly Review</div>
            <div className="text-xs text-neutral-400">{describeStatus(review.schedule, review.now, false)}</div>
          </div>
          <span className="shrink-0 text-xs text-neutral-400">Open →</span>
        </button>
      )}

      <BigThree actions={shortList} onViewNextActions={onViewNextActions} onOpenProject={onOpenProject} />

      {/* A quiet door, never a prompt: always the same on every device, so it can't read as "didn't I just do this?" */}
      {features.has('dayFlows') && (
        <>
          <button onClick={onStartDay} className="-mt-2 block text-sm text-neutral-500 hover:text-neutral-300">
            ☀️ Start your day — a quick guided look →
          </button>
          <button onClick={onEndDay} className="mb-6 block text-sm text-neutral-500 hover:text-neutral-300">
            🌆 End your day — plan for tomorrow →
          </button>
        </>
      )}

      {staleCount > 0 && (
        <button onClick={onViewStale} className="-mt-3 mb-6 block text-sm text-amber-400 hover:text-amber-300">
          {staleCount} Next {staleCount === 1 ? 'Action' : 'Actions'} untouched for over {STALE_AFTER_DAYS} days →
        </button>
      )}

      <div className="mb-6 rounded-lg border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="mb-2 text-sm font-medium text-neutral-300">
          {features.has('calendar') ? 'On your calendar today' : 'Due or scheduled today'}
        </h2>
        {onCalendarToday.length === 0 ? (
          <p className="text-sm text-neutral-500">Nothing tied to today.</p>
        ) : (
          <div className="flex flex-col divide-y divide-neutral-900">
            {onCalendarToday.map((a) => (
              <TaskRow
                key={a.id}
                action={a}
                showProject
                showBigThreePin
                pinnedTodayCount={pinnedTodayCount}
                onOpenProject={onOpenProject}
              />
            ))}
          </div>
        )}
        {features.has('calendar') && (
          <button onClick={onViewCalendar} className="mt-3 text-xs text-neutral-500 hover:text-neutral-300">
            See the whole Calendar →
          </button>
        )}
      </div>
    </div>
  )
}
