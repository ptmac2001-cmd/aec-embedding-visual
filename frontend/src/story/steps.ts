/**
 * The scrollytelling story: what each step says, in order. The last step is
 * the free explorer. Inline <em> marks the phrases shown in bold white.
 */
export interface StoryStep {
  kicker: string
  title: string
  body: string[]
}

export const AHU_ID = 'glossary_air_handling_unit_ahu'
export const AIR_HANDLER_ID = 'ifc_ifcunitaryequipmentairhandler'
export const OFFICE_CHAIRS_ID = 'uniclass_pr_40_50_12_57'

export const STEP = {
  numbers: 0,
  similar: 1,
  place: 2,
  zoomOut: 3,
  color: 4,
  tour: 5,
  clusters: 6,
  explore: 7,
} as const

export const STEPS: StoryStep[] = [
  {
    kicker: '1 · Words to numbers',
    title: 'A term becomes a list of numbers',
    body: [
      'To you, <em>“AHU”</em> and <em>“air handler”</em> obviously mean the same thing. A computer only sees letters.',
      'So we hand each term to a language model trained on AEC vocabulary. It reads the term and answers with <em>384 numbers</em>. That list is the term’s <em>embedding</em>.',
    ],
  },
  {
    kicker: '2 · Meaning in the numbers',
    title: 'Similar meanings get similar numbers',
    body: [
      'The numbers aren’t random. Terms that mean similar things get lists that rise and fall in the same places.',
      'Compare two lists and you get a <em>similarity score</em>. AHU vs. air handler: <em>{air}</em>. AHU vs. office chairs: <em>{chairs}</em>.',
    ],
  },
  {
    kicker: '3 · Numbers become a place',
    title: 'Close together means similar',
    body: [
      'Treat each list as a location, and similar terms end up <em>near each other</em>.',
      'Here is the neighborhood around Air Handling Unit. Everything nearby is air‑handling equipment. Office chairs are far away, in a neighborhood of their own.',
    ],
  },
  {
    kicker: '4 · Zoom out',
    title: '16,803 terms, one map',
    body: [
      'Now do that for every term in Uniclass, IFC, MasterFormat and a hand‑written glossary.',
      'Nobody can picture 384 dimensions, so a technique called <em>UMAP</em> squashes them into 3 while keeping neighbors together. Each point of light is one term.',
    ],
  },
  {
    kicker: '5 · Color',
    title: 'The model sorted the disciplines itself',
    body: [
      'Color each point by discipline, and terms from the same discipline <em>cluster together</em>. That makes sense: pipes and valves mean related things, so they land near each other.',
      'Nobody told the model where structural ends and mechanical begins. It learned that from how the terms relate. The <em>guide stars</em> are familiar terms to steer by.',
    ],
  },
  {
    kicker: '6 · Guide star tour',
    title: 'Guide star tour',
    body: ['Each guide star is a stop. We fly in and show its nearest terms, ranked by similarity.'],
  },
  {
    kicker: '7 · Neighborhoods',
    title: '141 neighborhoods, found automatically',
    body: [
      'A clustering algorithm (<em>HDBSCAN</em>) looks for dense clumps without being told what to look for. It found 141.',
      'We named each one from its terms. Points that belong to no clump stay grey: they sit between neighborhoods.',
    ],
  },
  {
    kicker: '8 · Your turn',
    title: 'Explore it yourself',
    body: ['Click any point to see its closest terms, or type your own phrase. The model runs right in your browser.'],
  },
]

/** The tour's stops, in order, with one line about each. */
export const TOUR: { id: string; caption: string }[] = [
  {
    id: OFFICE_CHAIRS_ID,
    caption: 'Office chairs sit among every other kind of chair: meeting room, reception, dining. Same idea, different room.',
  },
  {
    id: 'oc_23_17_00_00',
    caption: 'Interior, access and exterior doors all gather here. The location changes; the idea stays the same.',
  },
  {
    id: 'uniclass_ss_25_10_20',
    caption: 'Unitized and stick curtain walling are two ways of building the same glass facade, so they sit almost on top of it.',
  },
  {
    id: 'mf_03_20_00',
    caption: 'Its closest neighbor, Reinforcing Element, is the IFC name for the same rebar. Two standards, one meaning.',
  },
  {
    id: AHU_ID,
    caption: 'Back where we started. Supply, return and extract air handling units all sit close by.',
  },
  {
    id: 'uniclass_pr_65_54_94',
    caption: 'Valves of every kind: water services, drainage, irrigation. The model groups them by what they are.',
  },
  {
    id: 'mf_26_50_00',
    caption: 'Fixtures, lamps, LEDs and uplights. Even “Light” on its own lands right here.',
  },
  {
    id: 'uniclass_en_80_35_74',
    caption: 'Access roads, private roads, motorways: the whole road network in one spot.',
  },
  {
    id: 'uniclass_te_20_10_60',
    caption: 'Free‑standing, cantilevered and suspended scaffolds, and even the scaffolder who puts them up.',
  },
  {
    id: 'glossary_clash_detection',
    caption: 'A BIM idea with few close relatives: its clash detection report, and not much else. Sparse neighborhoods are worth spotting too.',
  },
]

/** Neighbors shown at a tour stop: close ones only, so every list reads cleanly. */
export const TOUR_MIN_SIMILARITY = 0.6
export const TOUR_MAX_NEIGHBORS = 6
