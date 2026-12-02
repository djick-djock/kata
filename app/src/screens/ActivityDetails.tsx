import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ACTIVITY_TYPES, activityLabel, activityPace, deleteActivity, formatPace, getActivity, saveActivity, type ActivityRow, type ActivityType } from '../data/activities'
import type { Feel } from '../data/sessions'
import { formatDuration } from '../history/calendar'
import {
  TAB_LABELS, availableTabs, averageCadence, isImported, linePath, lineY, paceSeries, pickTab, projectRoute, readHeartRate, routeAspect,
  scaleBar, sourceLine, splitRows, timeAxis, timeRange, type DetailTab, type HeartRateView,
} from '../activity/view'
import { BackIcon, LockIcon, PencilIcon, WatchIcon } from '../ui/Icons'
import { Sheet } from '../ui/Sheet'
import { notify } from '../ui/Toast'
import './exercises.css'
import './routines.css'
import './complete.css'
import './log.css'
import './activity.css'

const FEELS: { value: Feel; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'good', label: 'Good' },
  { value: 'hard', label: 'Hard' },
]
/** Smallest y ranges of the charts (s/km, bpm), so a steady run reads as steady. */
const PACE_SPAN = 120
const HR_SPAN = 40
const feelLabel = (f: Feel) => `Felt ${FEELS.find((x) => x.value === f)?.label.toLowerCase()}`

const Num = ({ value, unit }: { value: ReactNode; unit?: string }) => (
  <span className="anum">{value}{unit && <span className="aunit">{unit}</span>}</span>
)

/** Pushed screen at /activity/:id: one activity from History, imported or logged by hand (ticket 10). */
export function ActivityDetails() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const hasHistory = useLocation().key !== 'default'
  const [params, setParams] = useSearchParams()
  const [row, setRow] = useState<ActivityRow | null | undefined>(undefined)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    let live = true
    getActivity(id).then((a) => live && setRow(a ?? null), () => live && setRow(null))
    return () => { live = false }
  }, [id])

  function back() {
    if (hasHistory) navigate(-1)
    else navigate('/history', { replace: true })
  }

  if (row === undefined) return <div className="detail" />
  if (row === null) {
    return <div className="detail"><div className="detail__scroll"><p className="no-match">Activity not found.</p><Link to="/history" className="btn" replace>History</Link></div></div>
  }

  const a = row
  const tabs = availableTabs(a)
  const tab = pickTab(params.get('tab'), tabs)
  const show = (t: DetailTab) => setParams(t === 'summary' ? {} : { tab: t }, { replace: true })
  const hr = readHeartRate(a.heartRate)
  const imported = isImported(a)

  function edit() {
    if (imported) setEditing(true)
    else navigate(`/log/${a.id}`, { state: { fromDetails: hasHistory } })
  }

  return (
    <div className="detail adetail">
      <div className="detail__scroll">
        <div className="adetail__nav">
          <button type="button" className="adetail__back" onClick={back}><BackIcon />History</button>
          <button type="button" className="text-btn" onClick={edit}><PencilIcon />Edit</button>
        </div>
        <h1 className="adetail__title"><i className="adetail__dot" aria-hidden="true" />{activityLabel(a.type)}</h1>
        <p className="adetail__meta">{timeRange(a.startedAt, a.durationSeconds)}</p>

        <Trio a={a} />

        {tabs.length > 1 && (
          <div className="atabs" role="tablist" aria-label="Sections" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
            {tabs.map((t) => (
              <button key={t} type="button" role="tab" id={`tab-${t}`} aria-controls="atab-panel" aria-selected={tab === t} className="atabs__tab" onClick={() => show(t)}>{TAB_LABELS[t]}</button>
            ))}
          </div>
        )}

        <div className="adetail__panel" id="atab-panel" role={tabs.length > 1 ? 'tabpanel' : undefined} aria-labelledby={tabs.length > 1 ? `tab-${tab}` : undefined}>
          {tab === 'summary' && <SummaryTab a={a} hr={hr} tabs={tabs} show={show} />}
          {tab === 'splits' && <SplitsTab a={a} />}
          {tab === 'heart' && hr && <HeartCard hr={hr} seconds={a.durationSeconds} />}
          {tab === 'route' && <RouteCard a={a} />}
        </div>
      </div>
      {editing && <EditSheet a={a} onClose={() => setEditing(false)} onSaved={(r) => { setRow(r); setEditing(false) }} onDeleted={back} />}
    </div>
  )
}

function Trio({ a }: { a: ActivityRow }) {
  const hasDistance = a.distanceKm !== undefined && a.distanceKm > 0
  const pace = activityPace(a)
  return (
    <div className="acard atrio" data-testid="activity-summary">
      {hasDistance && <div><Num value={a.distanceKm!.toFixed(2)} unit="km" /><span className="acap">Distance</span></div>}
      <div><Num value={formatDuration(a.durationSeconds)} /><span className="acap">Time</span></div>
      {pace !== undefined && <div><Num value={formatPace(pace)} unit="/km" /><span className="acap">Avg pace</span></div>}
    </div>
  )
}

function SummaryTab({ a, hr, tabs, show }: { a: ActivityRow; hr?: HeartRateView; tabs: DetailTab[]; show: (t: DetailTab) => void }) {
  const d = a.details
  const route = tabs.includes('route') ? d?.route : undefined
  const heart = tabs.includes('heart') ? hr : undefined
  const cadence = averageCadence(d)
  const tiles: { label: string; value: string; unit?: string }[] = []
  if (a.calories !== undefined && a.calories > 0) tiles.push({ label: 'Calories', value: String(Math.round(a.calories)), unit: 'kcal' })
  if (d?.elevationGainM !== undefined && d.elevationGainM > 0) tiles.push({ label: 'Elevation gain', value: `+${Math.round(d.elevationGainM)}`, unit: 'm' })
  if (cadence !== undefined) tiles.push({ label: 'Cadence', value: String(cadence), unit: 'spm' })
  if (d?.steps !== undefined && d.steps > 0) tiles.push({ label: 'Steps', value: d.steps.toLocaleString('en-US') })
  // A heart rate without a curve still has its numbers: shown as tiles.
  if (hr && !heart) tiles.push({ label: 'Avg heart rate', value: String(hr.avgBpm), unit: 'bpm' }, { label: 'Max heart rate', value: String(hr.maxBpm), unit: 'bpm' })

  return (
    <>
      {(route || heart) && (
        <div className={`apeek${route && heart ? '' : ' apeek--one'}`}>
          {route && (
            <button type="button" className="acard apeek__route" aria-label="Show the route" onClick={() => show('route')}>
              <RouteDrawing route={route} size={112} pad={12} />
            </button>
          )}
          {heart && (
            <button type="button" className="apeek__hr" aria-label="Show the heart rate" onClick={() => show('heart')}>
              <span className="apeek__avg"><Num value={heart.avgBpm} unit="avg bpm" /></span>
              <LineChart points={heart.series} height={44} colour="var(--color-illustration-strength)" xMax={a.durationSeconds} minSpan={HR_SPAN} />
              <span className="acap">Max {heart.maxBpm} bpm</span>
            </button>
          )}
        </div>
      )}
      {tiles.length > 0 && (
        <div className="atiles">
          {tiles.map((t) => <div key={t.label} className="atile"><Num value={t.value} unit={t.unit} /><span className="acap">{t.label}</span></div>)}
        </div>
      )}
      {(a.feel || a.notes) && (
        <section className="acard anotes" aria-label="Your notes">
          <h2 className="alabel">Your notes</h2>
          {a.feel && <span className="anotes__feel">{feelLabel(a.feel)}</span>}
          {a.notes && <p className="anotes__text">{a.notes}</p>}
        </section>
      )}
      <p className="asource">{isImported(a) && <WatchIcon />}{sourceLine(a)}</p>
    </>
  )
}

function SplitsTab({ a }: { a: ActivityRow }) {
  const rows = splitRows(a.details?.splits ?? [])
  const pace = paceSeries(a.details)
  const withBpm = rows.some((r) => r.bpm !== undefined)
  const axis = timeAxis(a.durationSeconds)
  return (
    <>
      {rows.length > 0 && (
        <section className="acard" aria-label="Splits">
          <h2 className="alabel">Splits</h2>
          <table className="asplits">
            <thead><tr><th>Km</th><th>Pace</th><th aria-label="Speed" />{withBpm && <th className="asplits__h">bpm</th>}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} data-fastest={r.fastest || undefined}>
                  <td className="asplits__km">{r.label}</td>
                  <td className="asplits__p">{formatPace(r.pace)}</td>
                  <td><span className={`abar${r.fastest ? ' abar--best' : ''}`}><i style={{ width: `${Math.round(r.bar * 100)}%` }} /></span></td>
                  {withBpm && <td className="asplits__h">{r.bpm ?? ''}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.some((r) => r.fastest) && rows.length > 1 && <p className="acap asplits__note">Longer bar is faster. The darker one is your fastest km.</p>}
        </section>
      )}
      {pace.length >= 2 && (
        <section className="acard achart" aria-label="Pace">
          <div className="achart__head"><h2 className="alabel">Pace</h2><span className="acap">faster ↑</span></div>
          <LineChart points={pace} height={110} colour="var(--color-restText)" xMax={a.durationSeconds} invert minSpan={PACE_SPAN} />
          <Axis labels={axis} />
        </section>
      )}
    </>
  )
}

function HeartCard({ hr, seconds }: { hr: HeartRateView; seconds: number }) {
  const H = 140
  return (
    <section className="acard achart" aria-label="Heart rate">
      <h2 className="alabel">Heart rate</h2>
      <div className="ahr">
        <Num value={hr.avgBpm} unit="avg" />
        <Num value={hr.maxBpm} unit="max bpm" />
      </div>
      <LineChart points={hr.series} height={H} colour="var(--color-illustration-strength)" xMax={seconds} avg={hr.avgBpm} minSpan={HR_SPAN} />
      <Axis labels={timeAxis(seconds)} />
    </section>
  )
}

function RouteCard({ a }: { a: ActivityRow }) {
  const route = a.details?.route ?? []
  const W = 320
  const PAD = 24
  // The drawing takes the route's shape: a wide loop gets a shorter card, never taller than square.
  const H = Math.round(Math.min(W, Math.max(200, (W - PAD * 2) * routeAspect(route) + PAD * 2)))
  const p = projectRoute(route, { width: W, height: H, pad: PAD })
  if (!p) return null
  const bar = scaleBar(p.metersPerUnit, 80)
  return (
    <section className="acard aroute" aria-label="Route">
      <svg viewBox={`0 0 ${W} ${H}`} className="aroute__svg" role="img" aria-label={`Route drawing, scale bar ${bar.label}`}>
        <polyline points={p.points} fill="none" stroke="var(--color-accentText)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
        <Ends start={p.start} end={p.end} r={5} />
      </svg>
      {/* Same viewBox width as the drawing, so the bar is to scale. */}
      <svg viewBox={`0 0 ${W} 32`} className="aroute__svg" aria-hidden="true">
        <g data-testid="scale-bar">
          <path d={`M16 10V17H${16 + bar.units}V10`} fill="none" stroke="var(--color-textMuted)" strokeWidth={1.5} />
          <text x={22 + bar.units} y={18} fontSize={12} fill="var(--color-textMuted)">{bar.label}</text>
        </g>
        <circle cx={W - 116} cy={14} r={4.5} fill="var(--color-accentText)" />
        <text x={W - 106} y={18} fontSize={12} fill="var(--color-textMuted)">Start</text>
        <circle cx={W - 62} cy={14} r={5} fill="none" stroke="var(--color-text)" strokeWidth={2} />
        <text x={W - 52} y={18} fontSize={12} fill="var(--color-textMuted)">Finish</text>
      </svg>
    </section>
  )
}

/** Start: a filled dot. Finish: a ring, so a loop that ends where it began shows both. */
function Ends({ start, end, r }: { start: [number, number]; end: [number, number]; r: number }) {
  return (
    <>
      <circle cx={end[0]} cy={end[1]} r={r + 3} fill="var(--color-surface)" stroke="var(--color-text)" strokeWidth={r * 0.45} />
      <circle cx={start[0]} cy={start[1]} r={r} fill="var(--color-accentText)" />
    </>
  )
}

function RouteDrawing({ route, size, pad }: { route: NonNullable<NonNullable<ActivityRow['details']>['route']>; size: number; pad: number }) {
  const p = projectRoute(route, { width: size, height: size, pad })
  if (!p) return null
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width="100%" height="100%" aria-hidden="true">
      <polyline points={p.points} fill="none" stroke="var(--color-accentText)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <Ends start={p.start} end={p.end} r={3} />
    </svg>
  )
}

function LineChart({ points, height, colour, xMax, invert, avg, minSpan }: { points: [number, number][]; height: number; colour: string; xMax: number; invert?: boolean; avg?: number; minSpan?: number }) {
  const W = 300
  const box = { width: W, height, pad: 3 }
  const d = linePath(points, box, { xMax, invert, minSpan })
  return (
    <svg className="aline" viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" style={{ height }} aria-hidden="true">
      {avg !== undefined && <line x1={0} x2={W} y1={lineY(avg, points, box, minSpan)} y2={lineY(avg, points, box, minSpan)} stroke="var(--color-textFaint)" strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
      <path d={d} fill="none" stroke={colour} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

const Axis = ({ labels }: { labels: [string, string, string] }) => (
  <div className="aaxis" aria-hidden="true"><span>{labels[0]}</span><span>{labels[1]}</span><span>{labels[2]}</span></div>
)

/** Edit an imported workout: only type, feel and notes. Every measured field is kept as it is. */
function EditSheet({ a, onClose, onSaved, onDeleted }: { a: ActivityRow; onClose: () => void; onSaved: (r: ActivityRow) => void; onDeleted: () => void }) {
  const [type, setType] = useState<ActivityType>(a.type)
  const [feel, setFeel] = useState<Feel | undefined>(a.feel)
  const [notes, setNotes] = useState(a.notes ?? '')
  const [saving, setSaving] = useState(false)

  async function save() {
    if (saving) return
    setSaving(true)
    try {
      const saved = await saveActivity({ ...a, type, feel, notes })
      notify('Activity updated')
      onSaved(saved)
    } catch {
      setSaving(false)
      notify('Could not save the activity')
    }
  }

  async function remove() {
    if (!window.confirm('Delete this activity? It will not be imported again.')) return
    await deleteActivity(a.id)
    notify('Activity deleted')
    onDeleted()
  }

  return (
    <Sheet
      title={`Edit ${activityLabel(type).toLowerCase()}`}
      onClose={onClose}
      action={<span className="asheet__actions"><button type="button" className="text-btn asheet__cancel" onClick={onClose}>Cancel</button><button type="button" className="text-btn" onClick={() => void save()} disabled={saving}>Save</button></span>}
    >
      <div className="log__group" role="group" aria-label="Type">
        <span className="log__label">Type</span>
        <div className="chips chips--flush asheet__chips">
          {ACTIVITY_TYPES.map((t) => (
            <button key={t.value} type="button" className="chip" aria-pressed={type === t.value} onClick={() => setType(t.value)}>{t.label}</button>
          ))}
        </div>
      </div>
      <div className="log__group" role="group" aria-label="How did it feel?">
        <span className="log__label">How did it feel?</span>
        <div className="complete__opts">
          {FEELS.map((f) => (
            <button key={f.value} type="button" className="complete__opt" aria-pressed={feel === f.value} onClick={() => setFeel(feel === f.value ? undefined : f.value)}>{f.label}</button>
          ))}
        </div>
      </div>
      <label className="log__group"><span className="log__label">Notes</span>
        <textarea className="log__input log__notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <p className="alocked"><LockIcon />Time, distance, heart rate, route and calories come from your watch and stay as measured.</p>
      <button type="button" className="text-btn text-btn--danger asheet__delete" onClick={() => void remove()}>Delete activity</button>
    </Sheet>
  )
}
