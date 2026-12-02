import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { drawingFor, type Category } from '../catalog'
import type { KataRoutine } from '../data/routine-types'
import { listRoutines } from '../data/routines'
import { useHomeWeek } from '../history/useHomeWeek'
import { useLatest } from '../history/useLatest'
import { weekColor } from '../history/home-week'
import { formatLength } from '../routines/format'
import { firstExerciseRef, routineTotal, stepCount } from '../routines/model'
import { Drawing } from '../ui/Drawing'
import { PlayIcon, PlusIcon, SettingsIcon, WatchIcon } from '../ui/Icons'
import { KataMark } from '../ui/KataMark'
import { CATEGORY_LABEL } from './exercise-format'
import './exercises.css'
import './home.css'
import './log.css'
import './routines.css'
import { useStarterInstall } from './StarterInstall'

function greeting(d: Date) {
  const h = d.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

const catColor = (c: Category) => `var(--color-category-${c === 'meditation' ? 'mobility' : c})`
const art = (r: KataRoutine) => {
  const ref = firstExerciseRef(r)
  return <Drawing svg={ref ? drawingFor(ref.exerciseId, ref.variantId) : undefined} category={r.category} label={r.name} />
}

export function Home() {
  const now = new Date()
  const date = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const [routines, setRoutines] = useState<KataRoutine[] | null>(null)
  useEffect(() => {
    let live = true
    void listRoutines().then((r) => live && setRoutines(r), () => live && setRoutines([]))
    return () => { live = false }
  }, [])

  const starters = useStarterInstall(() => void listRoutines().then(setRoutines))
  const week = useHomeWeek(now)
  const latest = useLatest(now)
  const pinned = routines?.find((r) => r.pinned)
  const others = (routines ?? []).filter((r) => !r.pinned && stepCount(r) > 0)
  const pinnedTotal = pinned && routineTotal(pinned)
  const moves = pinned ? stepCount(pinned) : 0

  return (
    <>
      <div className="topbar">
        <div className="brand">
          <KataMark />
          <span>Kata</span>
        </div>
        <Link to="/settings" className="icon-btn" aria-label="Settings">
          <SettingsIcon />
        </Link>
      </div>
      <p className="screen-sub">{date}</p>
      <h1 className="screen-title">{greeting(now)}</h1>

      {week && (
        <section className="week" aria-label="This week" data-testid="week">
          <div className="week__head">
            <h2 className="week__h">This week</h2>
            <span className="week__streak" data-testid="streak">{week.streak === 0 ? 'No streak yet' : `${week.streak}-day streak`}</span>
          </div>
          <ol className="week__days">
            {week.days.map((d, i) => {
              const color = weekColor(d.category)
              return (
                <li key={d.date} className="week__day" data-today={d.isToday || undefined}>
                  <span className="week__label" aria-hidden="true">{'MTWTFSS'[i]}</span>
                  <span
                    className="week__dot"
                    style={color ? { background: color } : undefined}
                    role="img"
                    aria-label={`${new Date(`${d.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })}${d.isToday ? ' (today)' : ''}${d.active ? ', active' : ''}`}
                  />
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {latest && latest.length > 0 && (
        <section className="latest" aria-labelledby="latest-h">
          <h2 id="latest-h" className="home__h latest__h">Latest</h2>
          <ul className="latest__grid" data-testid="latest">
            {latest.map((t) => (
              <li key={t.key}>
                <Link
                  to={t.to}
                  className="ltile"
                  aria-label={`${t.label}, ${t.when}: ${t.value}${t.detail ? `, ${t.detail}` : ''}${t.partial ? ', stopped early' : ''}${t.imported ? ', from the watch' : ''}`}
                >
                  <span className="ltile__head">
                    <i className="dot" style={{ background: t.color }} />
                    <span className="ltile__label">{t.label}</span>
                    {t.imported && <span className="ltile__watch"><WatchIcon size={16} /></span>}
                  </span>
                  <span className="ltile__value">{t.value}</span>
                  {t.detail && <span className="ltile__detail">{t.detail}</span>}
                  <span className="ltile__when">{t.when}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {routines === null ? null : pinned && pinnedTotal ? (
        <Link to={`/play/${pinned.id}`} className="pinned" aria-label={`Start ${pinned.name}`} data-testid="pinned">
          <div className="pinned__art">{art(pinned)}</div>
          <div className="pinned__text">
            <span className="pinned__kicker">Pinned</span>
            <span className="pinned__name">{pinned.name}</span>
            <span className="pinned__meta">{moves} {moves === 1 ? 'move' : 'moves'} · {formatLength(pinnedTotal.seconds, pinnedTotal.approximate)}</span>
          </div>
          <span className="pinned__go" aria-hidden="true"><PlayIcon size={26} /></span>
        </Link>
      ) : (
        <div className="home__none">
          <strong>Nothing pinned yet</strong>
          Pin a routine from its screen to start it here in one tap.
        </div>
      )}

      {routines !== null && (
        <>
          <div className="home__head">
            <h2 className="home__h">Quick start</h2>
            <Link to="/routines" className="home__all">All routines</Link>
          </div>
          {others.length === 0 ? (
            routines.length === 0 ? (
              <div className="home__none">
                <strong>No routines yet</strong>
                Add the starter routines to play right away, or build your own in Routines.
                <button type="button" className="btn btn--primary empty__cta" disabled={starters.busy} onClick={() => void starters.install()}>Add starter routines</button>
              </div>
            ) : <p className="no-match">No other routines to start.</p>
          ) : (
            <ul className="qlist" data-testid="quick-start">
              {others.map((r) => {
                const d = routineTotal(r)
                return (
                  <li key={r.id}>
                    <Link to={`/play/${r.id}`} className="qcard" aria-label={`Start ${r.name}`}>
                      <div className="qcard__art">{art(r)}</div>
                      <span className="qcard__name">{r.name}</span>
                      <span className="qcard__meta"><span className="dot" style={{ background: catColor(r.category) }} />{CATEGORY_LABEL[r.category]} · {formatLength(d.seconds, d.approximate)}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
      <Link to="/log" className="homelog"><PlusIcon /> Log activity</Link>
      {starters.sheet}
    </>
  )
}
