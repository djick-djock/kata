import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { loadRoutine, setPinned } from '../data/routines'
import type { KataRoutine } from '../data/routine-types'
import { formatTotal } from '../routines/format'
import { infoParam, parseInfoParam, routineTotal, type InfoTarget } from '../routines/model'
import { BackIcon, PinIcon, PlayIcon, StepByStepIcon } from '../ui/Icons'
import { CATEGORY_LABEL } from './exercise-format'
import { catColor, InfoLayer, RoutineBlocks } from './routine-parts'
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
        <RoutineBlocks routine={routine} onInfo={(stepId) => openInfo({ type: 'step', stepId })} />
      </div>

      <div className="builder__cta">
        <Link to={`/play/${routine.id}?mode=step`} className="btn btn--secondary"><StepByStepIcon /> Step by step</Link>
        <Link to={`/play/${routine.id}`} className="btn btn--primary btn--play"><PlayIcon /> Play all</Link>
      </div>

      {info && <InfoLayer info={info} routine={routine} fromPicker={false} onClose={closeInfo} onEditStep={() => edit(true)} />}
    </div>
  )
}
