import { findExercise, drawingFor, type Category } from '../catalog'
import type { KataRoutine, RoutineBlock, RoutineStep } from '../data/routine-types'
import { formatTotal } from '../routines/format'
import { blockTotal, routineTotal, type InfoTarget } from '../routines/model'
import { Drawing } from '../ui/Drawing'
import { BackIcon, InfoIcon, RepeatIcon } from '../ui/Icons'
import { ExerciseInfo } from './ExerciseDetail'
import { CATEGORY_LABEL, formatMeasure } from './exercise-format'

/** Pieces the routine view and the builder share. */

export const catColor = (c: Category) => `var(--color-category-${c === 'meditation' ? 'mobility' : c})`

/** "4 moves · 2 rounds · 3:00", or "no rest" for a warm-up block. */
export function blockMeta(block: RoutineBlock): string {
  const dur = blockTotal(block)
  const moves = `${block.steps.length} ${block.steps.length === 1 ? 'move' : 'moves'}`
  return block.warmUp
    ? `${moves} · no rest · ${formatTotal(dur.seconds, dur.approximate)}`
    : `${moves} · ${block.repeat} ${block.repeat === 1 ? 'round' : 'rounds'} · ${formatTotal(dur.seconds, dur.approximate)}`
}

/** Work pill and, outside warm-ups, the rest pill of a step. */
export function StepPills({ step, warmUp }: { step: RoutineStep; warmUp: boolean }) {
  return (
    <>
      <span className="pill-work">{step.measure.type === 'time' ? `${step.measure.seconds}s` : `×${step.measure.reps}`}</span>
      {!warmUp && step.restAfterSeconds > 0 && <span className="pill-rest">{step.restAfterSeconds}s</span>}
    </>
  )
}

export function InfoLayer({ info, routine, fromPicker, onClose, onEditStep }: { info: InfoTarget; routine: KataRoutine; fromPicker: boolean; onClose: () => void; onEditStep: (blockId: string, stepId: string) => void }) {
  const backBtn = (label: string) => <button type="button" className="btn btn--primary btn--block btn--tall" onClick={onClose}>{label}</button>
  let body: React.ReactNode
  if (info.type === 'exercise') {
    body = <ExerciseInfo exerciseId={info.exerciseId} initialVariantId={info.variantId} onBack={onClose} footer={backBtn(fromPicker ? 'Back to the picker' : 'Back to the routine')} />
  } else {
    let owner: RoutineBlock | undefined
    let step: RoutineStep | undefined
    for (const b of routine.blocks) { const s = b.steps.find((x) => x.id === info.stepId); if (s) { owner = b; step = s } }
    if (!owner || !step) {
      body = <div className="detail"><div className="detail__scroll"><button type="button" className="icon-btn" aria-label="Back" onClick={onClose}><BackIcon /></button><p className="no-match">This step is no longer in the routine.</p></div></div>
    } else if (step.ref.type === 'exercise') {
      body = <ExerciseInfo exerciseId={step.ref.exerciseId} initialVariantId={step.ref.variantId} onBack={onClose} footer={backBtn('Back to the routine')} />
    } else {
      const details = step.details?.trim()
      const blockId = owner.id
      const stepId = step.id
      body = (
        <div className="detail">
          <div className="detail__scroll">
            <div className="detail__bar"><button type="button" className="icon-btn" aria-label="Back" onClick={onClose}><BackIcon /></button></div>
            <div className="detail__art"><Drawing category="mobility" label={step.name} /></div>
            <h1 className="detail__title">{step.name}</h1>
            <p className="step-info__meta">{formatMeasure(step.measure.type === 'time' ? { type: 'time', value: step.measure.seconds } : { type: 'reps', value: step.measure.reps }, !!step.perSide)}</p>
            <h2 className="section">Details</h2>
            {details ? <p className="step-info__text">{details}</p> : (
              <>
                <p className="step-info__hint">No details yet. Add a few notes on how to do this step.</p>
                <button type="button" className="btn" onClick={() => onEditStep(blockId, stepId)}>Add details</button>
              </>
            )}
          </div>
          <div className="detail__cta">
            {details ? <button type="button" className="btn btn--block" onClick={() => onEditStep(blockId, stepId)}>Edit step</button> : null}
            {backBtn('Back to the routine')}
          </div>
        </div>
      )
    }
  }
  return <div className="info-layer" role="dialog" aria-modal="true" aria-label="Details">{body}</div>
}

export function StepDrawing({ step }: { step: RoutineStep }) {
  if (step.ref.type === 'exercise') {
    const ex = findExercise(step.ref.exerciseId)
    if (ex) return <Drawing svg={drawingFor(ex.id, step.ref.variantId)} category={ex.category} label={step.name} />
  }
  return <Drawing category="mobility" label={step.name} />
}


/** The routine's blocks, read-only; tapping a step asks to show its details. */
export function RoutineBlocks({ routine, onInfo }: { routine: KataRoutine; onInfo: (stepId: string) => void }) {
  return (
    <>
      {routine.blocks.map((block, i) => (
        <ViewBlock key={block.id} block={block} isLast={i === routine.blocks.length - 1} onInfo={onInfo} />
      ))}
    </>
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

/** Full-screen, read-only look at a routine (no Play buttons), opened over another screen. */
export function RoutineDetailsLayer({ routine, onClose, onInfo }: { routine: KataRoutine; onClose: () => void; onInfo: (stepId: string) => void }) {
  const total = routineTotal(routine)
  return (
    <div className="info-layer" role="dialog" aria-modal="true" aria-label="Routine details">
      <div className="detail builder rview">
        <div className="detail__scroll">
          <div className="builder__bar">
            <button type="button" className="icon-btn" aria-label="Back" onClick={onClose}><BackIcon /></button>
          </div>
          <p className="builder__cat"><span className="dot" style={{ background: catColor(routine.category) }} />{CATEGORY_LABEL[routine.category]}</p>
          <h2 className="builder__title">{routine.name}</h2>
          <p className="builder__meta">
            {routine.blocks.length} {routine.blocks.length === 1 ? 'block' : 'blocks'} · total <strong>{formatTotal(total.seconds, total.approximate)}</strong>{total.approximate ? ' · reps add time' : ''}
          </p>
          <RoutineBlocks routine={routine} onInfo={onInfo} />
        </div>
      </div>
    </div>
  )
}
