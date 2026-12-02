import { findExercise, drawingFor, type Category } from '../catalog'
import type { KataRoutine, RoutineBlock, RoutineStep } from '../data/routine-types'
import { formatTotal } from '../routines/format'
import { blockTotal, type InfoTarget } from '../routines/model'
import { Drawing } from '../ui/Drawing'
import { BackIcon } from '../ui/Icons'
import { ExerciseInfo } from './ExerciseDetail'
import { formatMeasure } from './exercise-format'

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

