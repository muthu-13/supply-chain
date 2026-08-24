/**
 * WaypointTimeline — Renders a visual vertical timeline of multi-stop shipment tracking.
 *
 * Each stop shows one of three states:
 *   ✅  completed  — green with checkmark
 *   🚚  current    — blue, animated pulse, truck icon
 *   ⏳  upcoming   — gray, dashed
 *
 * Props:
 *   waypoints  — array of {city: string, status: 'completed'|'current'|'upcoming'}
 *   compact    — if true, renders a smaller version (for sidebars)
 */
export default function WaypointTimeline({ waypoints = [], compact = false }) {
  if (!waypoints || waypoints.length === 0) return null

  const total    = waypoints.length - 1  // number of segments
  const doneIdx  = waypoints.filter(w => w.status === 'completed').length
  const progress = total > 0 ? Math.round((doneIdx / total) * 100) : 100

  return (
    <div className={`space-y-0 ${compact ? 'text-xs' : 'text-sm'}`}>
      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex justify-between items-center mb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Route Progress
          </span>
          <span className="text-xs font-bold text-brand-400">{progress}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-slate-700/60 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-400 transition-all duration-700"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Stops list */}
      <div className="relative">
        {waypoints.map((wp, idx) => {
          const isCompleted = wp.status === 'completed'
          const isCurrent   = wp.status === 'current'
          const isLast      = idx === waypoints.length - 1

          return (
            <div key={idx} className="flex gap-3">
              {/* Left column: icon + connector line */}
              <div className="flex flex-col items-center">
                {/* Node icon */}
                <div className={`
                  flex-shrink-0 flex items-center justify-center rounded-full border-2
                  ${compact ? 'w-7 h-7 text-sm' : 'w-9 h-9 text-base'}
                  ${isCompleted
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                    : isCurrent
                      ? 'bg-brand-500/20 border-brand-400 text-brand-300'
                      : 'bg-slate-800/50 border-slate-600 text-slate-500'
                  }
                `}>
                  {isCompleted ? '✅' : isCurrent ? '🚚' : '⏳'}
                </div>

                {/* Connector line */}
                {!isLast && (
                  <div className={`
                    w-0.5 flex-1 my-1 min-h-[20px]
                    ${isCompleted ? 'bg-emerald-500/50' : 'bg-slate-700/50 border-l border-dashed border-slate-600'}
                  `} />
                )}
              </div>

              {/* Right column: city name + label */}
              <div className={`flex flex-col justify-center ${isLast ? 'pb-0' : 'pb-3'}`}>
                <span className={`
                  font-semibold leading-tight
                  ${isCompleted
                    ? 'text-emerald-400'
                    : isCurrent
                      ? 'text-white'
                      : 'text-slate-500'
                  }
                `}>
                  {wp.city}
                </span>
                {isCurrent && (
                  <span className="text-[10px] text-brand-400 font-medium mt-0.5 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse inline-block" />
                    Current Location
                  </span>
                )}
                {isCompleted && !compact && (
                  <span className="text-[10px] text-emerald-600 mt-0.5">Completed</span>
                )}
                {wp.status === 'upcoming' && !compact && (
                  <span className="text-[10px] text-slate-600 mt-0.5">Upcoming</span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
