import { useEffect, useRef, useState } from 'react'
import type { VizPoint } from '../types'
import type { ScoredPoint } from '../lib/staticData'
import { similarityOfTerms, vectorOfTerm } from '../lib/staticData'
import { DISCIPLINES, getDisciplineColor, getDisciplineLabel } from '../utils/colors'
import { AHU_ID, AIR_HANDLER_ID, OFFICE_CHAIRS_ID, STEP, STEPS, TOUR } from './steps'
import Barcode from './Barcode'

interface StoryOverlayProps {
  step: number
  stop: number
  onNext: () => void
  onPrev: () => void
  onGoToStep: (step: number) => void
  onGoToStop: (stop: number) => void
  onSkipTour: () => void
  onSkipToExplorer: () => void
  pointsById: Map<string, VizPoint>
  /** Nearest terms of the current focus (step 3 and each tour stop). */
  neighbors: ScoredPoint[]
  termCount: number
  clusterCount: number
}

/** Wheel distance (px) that counts as one "scroll" to the next step. */
const WHEEL_THRESHOLD = 40
/** After a step change, ignore further wheel input for this long (trackpad inertia). */
const WHEEL_LOCK_MS = 850
const SWIPE_THRESHOLD = 50

function Rich({ html }: { html: string }) {
  // Story copy is our own static text; <em> marks emphasized phrases.
  return <p className="story-p" dangerouslySetInnerHTML={{ __html: html }} />
}

const fmt = (x: number | null | undefined) => (x == null ? '…' : x.toFixed(2))

export default function StoryOverlay(props: StoryOverlayProps) {
  const { step, stop, onNext, onPrev, pointsById, neighbors } = props

  // --- input: wheel, touch and keyboard all move one step at a time ---
  const lock = useRef(0)
  const acc = useRef(0)
  const handlers = useRef({ onNext, onPrev, onSkipToExplorer: props.onSkipToExplorer })
  useEffect(() => {
    handlers.current = { onNext, onPrev, onSkipToExplorer: props.onSkipToExplorer }
  })

  useEffect(() => {
    const go = (dir: 1 | -1) => {
      lock.current = performance.now() + WHEEL_LOCK_MS
      acc.current = 0
      if (dir > 0) handlers.current.onNext()
      else handlers.current.onPrev()
    }
    const onWheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest?.('[data-story-scrollable]')) return
      if (performance.now() < lock.current) {
        // Keep extending the lock while inertia is still arriving
        lock.current = performance.now() + 120 + (lock.current - performance.now()) * 0.5
        return
      }
      acc.current += e.deltaY
      if (Math.abs(acc.current) > WHEEL_THRESHOLD) go(acc.current > 0 ? 1 : -1)
    }
    let touchY: number | null = null
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? null
    }
    const onTouchEnd = (e: TouchEvent) => {
      if (touchY === null) return
      const dy = touchY - (e.changedTouches[0]?.clientY ?? touchY)
      touchY = null
      if (Math.abs(dy) > SWIPE_THRESHOLD) go(dy > 0 ? 1 : -1)
    }
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (['ArrowDown', 'PageDown', ' ', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        go(1)
      } else if (['ArrowUp', 'PageUp', 'ArrowLeft'].includes(e.key)) {
        e.preventDefault()
        go(-1)
      } else if (e.key === 'Escape' || e.key === 'End') {
        handlers.current.onSkipToExplorer()
      }
    }
    window.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // --- data for steps 1-3: real vectors and similarity scores ---
  const [vecs, setVecs] = useState<{ ahu: Float32Array; air: Float32Array; chair: Float32Array } | null>(null)
  const [sims, setSims] = useState<{ air: number | null; chair: number | null }>({ air: null, chair: null })
  useEffect(() => {
    Promise.all([vectorOfTerm(AHU_ID), vectorOfTerm(AIR_HANDLER_ID), vectorOfTerm(OFFICE_CHAIRS_ID)]).then(
      ([ahu, air, chair]) => {
        if (ahu && air && chair) setVecs({ ahu, air, chair })
      },
    )
    Promise.all([similarityOfTerms(AHU_ID, AIR_HANDLER_ID), similarityOfTerms(AHU_ID, OFFICE_CHAIRS_ID)]).then(
      ([air, chair]) => setSims({ air, chair }),
    )
  }, [])

  const s = STEPS[step]
  const isTour = step === STEP.tour
  const tourStar = isTour ? pointsById.get(TOUR[stop].id) : undefined
  const fill = (html: string) => html.replace('{air}', fmt(sims.air)).replace('{chairs}', fmt(sims.chair))

  const title = isTour ? `Stop ${stop + 1} of ${TOUR.length}: ${tourStar?.text ?? ''}` : s.title
  const body = isTour ? [...s.body, TOUR[stop].caption] : s.body
  const prevText =
    step === 0 ? null : step - 1 === STEP.tour ? TOUR[TOUR.length - 1].caption : STEPS[step - 1].body.at(-1)!
  const nextTitle =
    isTour && stop < TOUR.length - 1
      ? `Stop ${stop + 2}: ${pointsById.get(TOUR[stop + 1].id)?.text ?? ''}`
      : step + 1 === STEP.tour
        ? `Stop 1 of ${TOUR.length}: ${pointsById.get(TOUR[0].id)?.text ?? ''}`
        : STEPS[step + 1]?.title

  return (
    <div className="story-root" aria-live="polite">
      {/* Text column */}
      <div className="story-col">
        <div className="story-brand">
          <span className="text-white font-semibold">AEC Constellation</span>
          <span className="story-brand-sub">
            <span className="text-slate-500 mx-2">·</span>
            How embeddings work
          </span>
          <button className="glass-chip ml-3 pointer-events-auto" onClick={props.onSkipToExplorer}>
            Skip to explorer ⇥
          </button>
        </div>

        <nav className="story-rail" aria-label="Story steps">
          {STEPS.map((st, i) => (
            <button
              key={i}
              className={`story-dot ${i === step ? 'story-dot--on' : i < step ? 'story-dot--done' : ''}`}
              style={{ top: `${(i / (STEPS.length - 1)) * 100}%` }}
              onClick={() => props.onGoToStep(i)}
              title={st.title}
              aria-label={`Step ${i + 1}: ${st.title}`}
              aria-current={i === step ? 'step' : undefined}
            />
          ))}
        </nav>

        {prevText && <div className="story-ghost story-ghost--prev" dangerouslySetInnerHTML={{ __html: fill(prevText) }} />}

        <div className="story-card" key={`${step}-${isTour ? stop : 0}`}>
          <div className="story-kicker">{s.kicker}</div>
          <h2 className="story-title font-display">{title}</h2>
          {body.map((b, i) => (
            <Rich key={i} html={fill(b)} />
          ))}
        </div>

        {nextTitle && (
          <div className="story-ghost story-ghost--next">
            <div className="story-kicker !mb-1 !text-slate-600">Next</div>
            {nextTitle}
          </div>
        )}
        <div className="story-hint">Scroll, swipe or use the arrow keys ↓</div>
      </div>

      {/* Visuals for the first two steps (the 3D cloud is hidden behind them) */}
      {step === STEP.numbers && (
        <div className="story-visual">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="glass-panel px-5 py-3 text-2xl font-semibold text-white">Air Handling Unit (AHU)</div>
            <div className="text-3xl text-slate-500">→</div>
            <div className="glass-panel px-4 py-2 text-sm text-slate-300 text-center leading-snug">
              AEC‑trained
              <br />
              language model
            </div>
          </div>
          <div className="text-3xl text-slate-500 my-4 ml-1 max-md:my-1">↓</div>
          <div className="font-mono text-[15px] text-slate-200 leading-relaxed mb-8">
            [{' '}
            {vecs
              ? Array.from(vecs.ahu.slice(0, 10), (x) => x.toFixed(3)).join(',  ')
              : '…'}
            , … {vecs ? vecs.ahu.length - 10 : 374} more ]
          </div>
          <div className="text-sm font-semibold text-slate-400 mb-2">The same 384 numbers as a barcode</div>
          {vecs && <Barcode values={vecs.ahu} height={90} />}
          <div className="text-xs text-slate-400 mt-3">
            <span className="text-[#ff9f43]">■</span> positive &nbsp;&nbsp;
            <span className="text-[#4dc3ff]">■</span> negative &nbsp;&nbsp; brighter = bigger
          </div>
          <div className="story-footnote text-xs text-slate-600 mt-3">
            Real values from this site’s model (bge‑small fine‑tuned on 21,624 AEC term pairs).
          </div>
        </div>
      )}

      {step === STEP.similar && (
        <div className="story-visual">
          {vecs && (
            <div className="space-y-8">
              <BarRow label="Air Handling Unit (AHU)" color="#ff9f43" values={vecs.ahu} badge={<span className="text-slate-400 text-[13px]">reference term</span>} />
              <BarRow
                label="Unitary Equipment: Air Handler"
                color="#ff9f43"
                values={vecs.air}
                badge={
                  <>
                    <b className="text-white text-xl">{fmt(sims.air)}</b> <span className="text-slate-400 text-[13px]">similar</span>
                  </>
                }
              />
              <BarRow
                label="Office chairs"
                color="#b6f04a"
                values={vecs.chair}
                badge={
                  <>
                    <b className="text-slate-300 text-xl">{fmt(sims.chair)}</b> <span className="text-slate-400 text-[13px]">unrelated</span>
                  </>
                }
              />
            </div>
          )}
          <SimilarityScale air={sims.air} chair={sims.chair} />
        </div>
      )}

      {/* Right-hand info cards */}
      {step === STEP.place && (
        <div className="story-side story-side--desktop glass-panel">
          <div className="story-kicker">Closest terms</div>
          {neighbors.slice(0, 6).map((n) => (
            <div key={n.point.id} className="flex justify-between gap-4 text-[13px] py-0.5 text-slate-200">
              <span className="truncate">{n.point.text}</span>
              <span className="text-[#ff9f43] tabular-nums">{n.similarity.toFixed(2)}</span>
            </div>
          ))}
          <div className="flex justify-between text-[13px] text-slate-500 border-t border-white/10 mt-2 pt-2">
            <span>Office chairs</span>
            <span className="tabular-nums">{fmt(sims.chair)}</span>
          </div>
        </div>
      )}

      {step === STEP.zoomOut && (
        <div className="story-side glass-panel">
          <div className="text-2xl font-bold text-white">{props.termCount.toLocaleString()}</div>
          <div className="text-[13px] text-slate-300">terms · 384 dimensions → 3 with UMAP</div>
        </div>
      )}

      {step === STEP.color && (
        <div className="story-legend">
          {DISCIPLINES.map((d) => (
            <span key={d} className="glass-chip !cursor-default">
              <span style={{ color: getDisciplineColor(d) }}>●</span> {getDisciplineLabel(d)}
            </span>
          ))}
        </div>
      )}

      {isTour && tourStar && (
        <div className="story-side glass-panel pointer-events-auto">
          <div className="story-kicker" style={{ color: getDisciplineColor(tourStar.discipline) }}>
            Guide star · {getDisciplineLabel(tourStar.discipline)}
          </div>
          <div className="text-lg font-bold text-white mb-2">{tourStar.text}</div>
          {neighbors.map((n) => (
            <div key={n.point.id} className="story-side-list flex justify-between gap-4 text-[13px] py-0.5 text-slate-200">
              <span className="truncate">{n.point.text}</span>
              <span className="tabular-nums" style={{ color: getDisciplineColor(tourStar.discipline) }}>
                {n.similarity.toFixed(2)}
              </span>
            </div>
          ))}
          <div className="flex items-center gap-2 mt-3">
            <button className="glass-chip" onClick={onPrev} aria-label="Previous stop">
              ←
            </button>
            {stop < TOUR.length - 1 ? (
              <button
                className="glass-chip !text-white !border-white/30 whitespace-nowrap truncate max-w-[200px]"
                onClick={onNext}
                title={`Next: ${pointsById.get(TOUR[stop + 1].id)?.text}`}
              >
                Next: {pointsById.get(TOUR[stop + 1].id)?.text} →
              </button>
            ) : (
              <button className="glass-chip !text-white !border-white/30" onClick={onNext}>
                Continue →
              </button>
            )}
            <button className="glass-chip ml-auto whitespace-nowrap" onClick={props.onSkipTour}>
              Skip tour ↓
            </button>
          </div>
          <div className="flex gap-1.5 mt-3">
            {TOUR.map((t, i) => (
              <button
                key={t.id}
                className="h-[3px] w-5 rounded-full cursor-pointer"
                style={{ background: i === stop ? '#fff' : i < stop ? '#5a6488' : '#2a3150' }}
                onClick={() => props.onGoToStop(i)}
                title={pointsById.get(t.id)?.text}
                aria-label={`Stop ${i + 1}: ${pointsById.get(t.id)?.text}`}
              />
            ))}
          </div>
        </div>
      )}

      {step === STEP.clusters && (
        <div className="story-side glass-panel">
          <div className="text-2xl font-bold text-white">{props.clusterCount}</div>
          <div className="text-[13px] text-slate-300">
            clusters · <span className="text-slate-500">grey = between neighborhoods</span>
          </div>
        </div>
      )}
    </div>
  )
}

function BarRow({
  label,
  color,
  values,
  badge,
}: {
  label: string
  color: string
  values: Float32Array
  badge: React.ReactNode
}) {
  return (
    <div>
      <div className="flex items-end justify-between mb-2">
        <span className="text-[15px] font-semibold" style={{ color }}>
          {label}
        </span>
        <span className="glass-panel !rounded-lg px-3 py-1">{badge}</span>
      </div>
      <Barcode values={values} height={64} />
    </div>
  )
}

function SimilarityScale({ air, chair }: { air: number | null; chair: number | null }) {
  const marks: [number | null, string, string][] = [
    [chair, 'office chairs', '#b6f04a'],
    [air, 'air handler', '#ff9f43'],
    [1, 'AHU vs. itself', '#ffffff'],
  ]
  return (
    <div className="relative mt-16 h-14">
      <div className="absolute left-0 right-0 top-6 h-1.5 rounded-full bg-gradient-to-r from-[#1b2034] to-white" />
      {marks.map(([v, label, color]) =>
        v == null ? null : (
          <div
            key={label}
            className={`absolute top-0 flex flex-col ${v === 1 ? 'items-end -translate-x-full' : 'items-center -translate-x-1/2'}`}
            style={{ left: `${Math.max(0, v) * 100}%` }}
          >
            <span className="text-[13px] whitespace-nowrap mb-1" style={{ color }}>
              {label} {v.toFixed(2)}
            </span>
            <span className="w-3.5 h-3.5 rounded-full" style={{ background: color }} />
          </div>
        ),
      )}
      <div className="absolute left-0 top-10 text-xs text-slate-500">0 · nothing in common</div>
      <div className="absolute right-0 top-10 text-xs text-slate-500">1 · identical</div>
    </div>
  )
}
