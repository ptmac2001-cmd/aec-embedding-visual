import { useEffect, useMemo, useRef, useState } from 'react'
import type { VizPoint } from '../types'
import type { ScoredPoint } from '../lib/staticData'
import { similarityOfTerms, vectorOfTerm } from '../lib/staticData'
import { DISCIPLINES, getDisciplineColor, getDisciplineLabel } from '../utils/colors'
import { AHU_ID, AIR_HANDLER_ID, OFFICE_CHAIRS_ID, STEP, STEPS, TOUR } from './steps'
import Barcode from './Barcode'

/** One scroll section of the story: a step, or one stop of the tour. */
interface Slot {
  step: number
  stop: number
}

/** Every section in scroll order: steps 1-5, the ten tour stops, neighborhoods, explore. */
const SLOTS: Slot[] = STEPS.flatMap((_, step) =>
  step === STEP.tour ? TOUR.map((_, stop) => ({ step, stop })) : [{ step, stop: 0 }],
)
const slotIndex = (step: number, stop = 0) => SLOTS.findIndex((s) => s.step === step && s.stop === stop)

interface StoryOverlayProps {
  step: number
  stop: number
  /** The landing screen before step 1 is showing. */
  intro: boolean
  /** Called when the landing screen is back at the middle of the screen. */
  onIntro: () => void
  /** Called when scrolling brings another section to the middle of the screen. */
  onSlot: (step: number, stop: number) => void
  onSkipToExplorer: () => void
  pointsById: Map<string, VizPoint>
  /** Nearest terms of the current focus (step 3 and each tour stop). */
  neighbors: ScoredPoint[]
  termCount: number
  clusterCount: number
}

function Rich({ html }: { html: string }) {
  // Story copy is our own static text; <em> marks emphasized phrases.
  return <p className="story-p" dangerouslySetInnerHTML={{ __html: html }} />
}

const fmt = (x: number | null | undefined) => (x == null ? '…' : x.toFixed(2))

/**
 * The story is an ordinary scrolling page: the browser owns scrolling (mouse
 * wheel, trackpad, touch, keyboard, scrollbar), and the section crossing the
 * middle of the screen decides what the 3D view and fixed panels show.
 */
export default function StoryOverlay(props: StoryOverlayProps) {
  const { step, stop, intro, pointsById, neighbors, onSlot, onSkipToExplorer, onIntro } = props
  const scroller = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const sections = useRef<(HTMLElement | null)[]>([])
  const introRef = useRef<HTMLElement>(null)

  const scrollToSlot = (i: number) => {
    const el = sections.current[i]
    if (!el) return
    // Land the section's text just above the middle trigger line
    const offset = -window.innerHeight * (window.innerWidth <= 860 ? 0.62 : 0.3)
    const sc = scroller.current
    if (!sc) return
    const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop + offset
    sc.scrollTo({ top, behavior: 'smooth' })
  }

  // Focus the scroller so arrow keys, Page Down and Space scroll it natively
  useEffect(() => {
    scroller.current?.focus({ preventScroll: true })
  }, [])

  // The section crossing the middle line is the current one
  const callbacks = useRef({ onSlot, onSkipToExplorer, onIntro })
  useEffect(() => {
    callbacks.current = { onSlot, onSkipToExplorer, onIntro }
  })
  useEffect(() => {
    const root = scroller.current
    if (!root) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          if ((e.target as HTMLElement).dataset.slot === 'intro') {
            callbacks.current.onIntro()
            continue
          }
          const slot = SLOTS[Number((e.target as HTMLElement).dataset.slot)]
          if (slot.step === STEP.explore) callbacks.current.onSkipToExplorer()
          else callbacks.current.onSlot(slot.step, slot.stop)
        }
      },
      // The trigger line sits at 45% of the height; on phones the text lives in
      // the lower part of the screen, under the cloud, so the line is at 72%
      { root, rootMargin: window.innerWidth <= 860 ? '-72% 0px -28% 0px' : '-45% 0px -55% 0px' },
    )
    sections.current.forEach((el) => el && io.observe(el))
    if (introRef.current) io.observe(introRef.current)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') callbacks.current.onSkipToExplorer()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      io.disconnect()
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

  const isTour = step === STEP.tour
  const tourStar = isTour ? pointsById.get(TOUR[stop].id) : undefined
  const fill = (html: string) => html.replace('{air}', fmt(sims.air)).replace('{chairs}', fmt(sims.chair))
  const current = slotIndex(step, isTour ? stop : 0)
  const onPrev = () => scrollToSlot(Math.max(0, current - 1))
  const onNext = () => scrollToSlot(current + 1)

  const cards = useMemo(
    () =>
      SLOTS.map(({ step: st, stop: sp }) => {
        const s = STEPS[st]
        if (st !== STEP.tour) return { kicker: s.kicker, title: s.title, body: s.body }
        const name = pointsById.get(TOUR[sp].id)?.text ?? ''
        return {
          kicker: s.kicker,
          title: `Stop ${sp + 1} of ${TOUR.length}: ${name}`,
          body: sp === 0 ? [...s.body, TOUR[sp].caption] : [TOUR[sp].caption],
        }
      }),
    [pointsById],
  )

  return (
    <div className={`story-scroller ${intro ? 'story-scroller--intro' : ''}`} ref={scroller} tabIndex={-1} aria-label="How embeddings work">
      {/* Fixed chrome: the text column's backdrop, title, skip button and step rail */}
      <div className="story-col" />
      <div className="story-topfade" />
      <div className="story-brand">
        <span className="text-white font-semibold">AEC Constellation</span>
        <span className="story-brand-sub">
          <span className="text-slate-500 mx-2">·</span>
          How embeddings work
        </span>
        <button className="glass-chip ml-3" onClick={onSkipToExplorer}>
          Skip to explorer ⇥
        </button>
      </div>
      <nav className="story-rail" aria-label="Story steps">
        {STEPS.map((st, i) => (
          <button
            key={i}
            className={`story-dot ${i === step ? 'story-dot--on' : i < step ? 'story-dot--done' : ''}`}
            style={{ top: `${(i / (STEPS.length - 1)) * 100}%` }}
            onClick={() => scrollToSlot(slotIndex(i))}
            title={st.title}
            aria-label={`Step ${i + 1}: ${st.title}`}
            aria-current={i === step ? 'step' : undefined}
          />
        ))}
      </nav>

      {/* The scrolling text: one section per step or tour stop */}
      <div ref={track} className="story-track">
      {/* Landing screen: what this is, before the story starts */}
      <section ref={introRef} data-slot="intro" className="story-intro">
        <div className="story-intro-inner">
          <div className="story-intro-eyebrow">AEC Constellation</div>
          <h1 className="story-intro-title font-display">Your AI still hasn’t found what it’s looking for.</h1>
          <p className="story-intro-sub">Fine-tuning a model to learn industry terms can help. Scroll to see how.</p>
          <p className="story-intro-p">
            Each point <span className="story-intro-where-wide">on the right</span><span className="story-intro-where-narrow">above</span> is one of <b>{(props.termCount || 16803).toLocaleString('en-US')}</b> building
            industry terms, from products and systems to spaces and roles. Similar meanings sit close together.
          </p>
          <div className="story-intro-btns">
            <button className="story-intro-btn story-intro-btn--primary" onClick={() => scrollToSlot(0)}>
              Start the story ↓
            </button>
            <button className="story-intro-btn" onClick={onSkipToExplorer}>
              Skip to the explorer ⇥
            </button>
          </div>
          <div className="story-intro-foot">Runs entirely in your browser.</div>
        </div>
        <div className="story-intro-hint" aria-hidden="true">
          Scroll to begin
          <i />
        </div>
      </section>
      {cards.map((c, i) => (
        <section
          key={i}
          data-slot={i}
          ref={(el) => {
            sections.current[i] = el
          }}
          className={`story-section ${SLOTS[i].step === STEP.tour && SLOTS[i].stop > 0 ? 'story-section--short' : ''}`}
        >
          <div className={`story-card ${i === current ? 'story-card--on' : ''}`}>
            <div className="story-kicker">{c.kicker}</div>
            <h2 className="story-title font-display">{c.title}</h2>
            {c.body.map((b, j) => (
              <Rich key={j} html={fill(b)} />
            ))}
          </div>
        </section>
      ))}
      </div>

      {/* Fixed visuals for the current section */}
      {step === STEP.numbers && (
        <div className="story-visual story-fixed">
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
        <div className="story-visual story-fixed">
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
        <div className="story-side story-fixed story-side--desktop glass-panel">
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
        <div className="story-side story-fixed glass-panel">
          <div className="text-2xl font-bold text-white">{props.termCount.toLocaleString()}</div>
          <div className="text-[13px] text-slate-300">terms · 384 dimensions → 3 with UMAP</div>
        </div>
      )}

      {step === STEP.color && (
        <div className="story-legend story-fixed">
          {DISCIPLINES.map((d) => (
            <span key={d} className="glass-chip !cursor-default">
              <span style={{ color: getDisciplineColor(d) }}>●</span> {getDisciplineLabel(d)}
            </span>
          ))}
        </div>
      )}

      {isTour && tourStar && (
        <div className="story-side story-fixed glass-panel pointer-events-auto">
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
            <button className="glass-chip ml-auto whitespace-nowrap" onClick={() => scrollToSlot(slotIndex(STEP.clusters))}>
              Skip tour ↓
            </button>
          </div>
          <div className="flex gap-1.5 mt-3">
            {TOUR.map((t, i) => (
              <button
                key={t.id}
                className="h-[3px] w-5 rounded-full cursor-pointer"
                style={{ background: i === stop ? '#fff' : i < stop ? '#5a6488' : '#2a3150' }}
                onClick={() => scrollToSlot(slotIndex(STEP.tour, i))}
                title={pointsById.get(t.id)?.text}
                aria-label={`Stop ${i + 1}: ${pointsById.get(t.id)?.text}`}
              />
            ))}
          </div>
        </div>
      )}

      {step === STEP.clusters && (
        <div className="story-side story-fixed glass-panel">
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
              {v === 1 ? '\u00a0' : `${label} ${v.toFixed(2)}`}
            </span>
            <span className="w-3.5 h-3.5 rounded-full" style={{ background: color }} />
          </div>
        ),
      )}
      <div className="absolute left-0 top-10 text-xs text-slate-500">0 · nothing in common</div>
      <div className="absolute right-0 top-10 text-xs text-slate-500">1 · identical (AHU vs. itself)</div>
    </div>
  )
}
