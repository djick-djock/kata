import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { loadRoutine, setPinned } from '../data/routines'
import type { KataRoutine, RoutineBlock } from '../data/routine-types'
import { formatTotal } from '../routines/format'
import { infoParam, parseInfoParam, routineTotal, type InfoTarget } from '../routines/model'
import { BackIcon, InfoIcon, PinIcon, PlayIcon, RepeatIcon, StepByStepIcon } from '../ui/Icons'
import { CATEGORY_LABEL } from './exercise-format'
import { blockMeta, catColor, InfoLayer, StepDrawing, StepPills } from './routine-parts'
import './exercises.css'
import './routines.css'

/** A routine read-only: what it holds, then Play or Edit. Editing lives at `/routines/:id/edit`. */
export function RoutineView() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const info = parseInfoParam(searchParams.get('info'))
  const [routine, setRoutine] = useState<KataRoutine | null | undefined>(undefined)

  useEffect(() => {
    let live = true
    void loadRoutine(id).then((r) => live && setRoutine(r ?? null))
    return () => { live = false }
  }, [id])

  const openInfo = (t: InfoTarget) => setSearchParams({ info: infoParam(t) }, { state: { fromInfo: true } })
  const closeInfo = () => {
    if ((location.state as { fromInfo?: boolean } | null)?.fromInfo) navigate(-1)
    else setSearchParams({}, { replace: true })
  }
  const edit = (replace = false) => navigate(`/routines/${id}/edit`, { replace, state: { fromView: true } })
  // Back to wherever the user came from; straight to the list when the view was opened first (a reload, a link).
  const back = () => (location.key === 'default' ? navigate('/routines') : navigate(-1))

  if (routine === undefined) return null
  if (routine === null) {
    return (
      <div className="detail">
        <div className="detail__scroll">
          <Link to="/routines" className="icon-btn" aria-label="Back"><BackIcon /></Link>
          <p className="no-match">This routine does not exist.</p>
        </div>
      </div>
    )
  }

  const total = routineTotal(routine)
  const togglePin = async () => {
    const pinned = !routine.pinned
    await setPinned(routine.id, pinned)
    setRoutine({ ...routine, pinned })
  }

  return (
    <div className="detail builder rview">
      <div className="detail__scroll">
        <div className="builder__bar">
          <button type="button" className="icon-btn" aria-label="Back" onClick={back}><BackIcon /></button>
          <span className="spacer" />
          <button type="button" className={`icon-btn pin-btn${routine.pinned ? ' is-on' : ''}`} aria-label={routine.pinned ? 'Unpin routine' : 'Pin routine'} aria-pressed={routine.pinned} onClick={() => void togglePin()}><PinIcon /></button>
          <button type="button" className="text-btn" onClick={() => edit()}>Edit</button>
        </div>
        <p className="builder__cat"><span className="dot" style={{ background: catColor(routine.category) }} />{CATEGORY_LABEL[routine.category]}</p>
        <h1 className="builder__title">{routine.name}</h1>
        <p className="builder__meta">
          {routine.blocks.length} {routine.blocks.length === 1 ? 'block' : 'blocks'} · total <strong data-testid="total">{formatTotal(total.seconds, total.approximate)}</strong>{total.approximate ? ' · reps add time' : ''}
        </p>
        {routine.blocks.map((block, i) => (
          <ViewBlock key={block.id} block={block} isLast={i === routine.blocks.length - 1} onInfo={(stepId) => openInfo({ type: 'step', stepId })} />
        ))}
      </div>

      <div className="builder__cta">
        <Link to={`/play/${routine.id}?mode=step`} className="btn btn--secondary"><StepByStepIcon /> Step by step</Link>
        <Link to={`/play/${routine.id}`} className="btn btn--primary btn--play"><PlayIcon /> Play all</Link>
      </div>

      {info && <InfoLayer info={info} routine={routine} fromPicker={false} onClose={closeInfo} onEditStep={() => edit(true)} />}
    </div>
  )
}

function ViewBlock({ block, isLast, onInfo }: { block: RoutineBlock; isLast: boolean; onInfo: (stepId: string) => void }) {
  const rests = [
    !block.warmUp && block.repeat > 1 && block.restBetweenRoundsSeconds ? `${block.restBetweenRoundsSeconds}s rest between rounds` : '',
    !isLast && block.restAfterBlockSeconds ? `${block.restAfterBlockSeconds}s rest after` : '',
  ].filter(Boolean)
  return (
    <section className={`block${block.warmUp ? ' block--warmup' : ''}`} aria-label={block.name}>
      <div className="block__head block__head--static">
        <span className="block__titles">
          <span className="block__name">{block.name}</span>
          <span className="block__meta">{blockMeta(block)}</span>
          {rests.length > 0 && <span className="block__meta">{rests.join(' · ')}</span>}
        </span>
        {block.repeat > 1 && !block.warmUp ? <span className="repeat-pill"><RepeatIcon />×{block.repeat}</span> : null}
      </div>
      {block.steps.length === 0 && <p className="block__empty">No exercises yet.</p>}
      <ul className="steps">
        {block.steps.map((s) => (
          <li key={s.id} className="step">
            <button type="button" className="step__main step__main--view" aria-label={`Details: ${s.name}`} onClick={() => onInfo(s.id)}>
              <span className="thumb"><StepDrawing step={s} /></span>
              <span className="step__name">{s.name}{s.perSide && <span className="step__side">per side</span>}</span>
              <StepPills step={s} warmUp={!!block.warmUp} />
              <span className="step__info" aria-hidden="true"><InfoIcon /></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
