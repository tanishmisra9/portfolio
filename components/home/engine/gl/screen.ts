/** What the page (scenes/memory.ts) needs to know of the camera without loading three.js: where it stands, and its screen. */

/** Where the middle of the front glass is, as three.js counts (from the middle of the window, up, towards us), the pixels
    in a unit there, how the camera is turned, and how much of the light hanging behind it shows. */
export interface Pose { x: number; y: number; z: number; R: number; angle: number; tilt: number; roll: number; air: number }

/** The screen on the camera's back, in its own units (gl/camera.ts): its middle and size. */
export const SCREEN_AT = { x: -0.53, y: -0.2, z: -4.86, w: 3.9, h: 2.5 };

/** How far the eye is from the front glass, in units. Long, or the near end of the camera swells as it turns. */
export const FAR = 18;
