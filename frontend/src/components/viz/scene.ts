/** Shared camera and display settings for the 3D view. */

// Close enough that the whole cloud fills the view
export const START_CAMERA: [number, number, number] = [11, 8, 5.5]
/** Camera distance from the origin that shows the whole cloud. */
export const OVERVIEW_DISTANCE = Math.hypot(...START_CAMERA)

/**
 * How points are colored. `discipline` is the normal view; `white` shows every
 * term in neutral white (highlighted terms keep their discipline color);
 * `cluster` gives each HDBSCAN cluster its own hue and greys out unclustered terms.
 */
export type ColorMode = 'discipline' | 'white' | 'cluster'

/** Which labels float over the cloud. `points` labels the selection and its neighbors. */
export type LabelMode = 'guideStars' | 'clusters' | 'points' | 'none'

/** Where the camera should fly: an orbit target and, optionally, a fixed viewing distance. */
export interface CameraGoal {
  target: [number, number, number]
  distance?: number
}

