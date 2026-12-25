/**
 * How the satellite page brings in the Google map. The one place to change it when map loads get close to the free
 * monthly limit (70,000 in India).
 *
 *   'live'    the live map opens by itself, FIELD_MAP_DELAY_MS after the page (one billed load per app session)
 *   'on_tap'  a still photo is shown first (Static Maps, a separate free limit and a lower price); the live map is made
 *             only when the farmer taps the picture
 *
 * VITE_FIELD_MAP_START can set it at build time without a code change.
 */
export type FieldMapStart = 'live' | 'on_tap';
export const FIELD_MAP_START: FieldMapStart = import.meta.env.VITE_FIELD_MAP_START === 'on_tap' ? 'on_tap' : 'live';

/** The field and its satellite picture show at once from our own data; a farmer who leaves within this time costs no map load. */
export const FIELD_MAP_DELAY_MS = 1000;
