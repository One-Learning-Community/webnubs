// The video container's timeline, as pure functions over the slot list the host pushes.
//
// ── WHAT THIS FILE KNOWS, AND WHAT IT IS NEVER TOLD ──
//
// It knows each slot's id, label and authored time (ENVELOPE-044), and which slots the host
// says are unavailable. It is never told whether a child has been answered: the specification
// keeps a child's state off a container's surface (GT-3), and blocking is built from the
// host's gates instead. So the one question this file can answer about progress is "where is
// the first slot the host has locked", and that is the fence.
//
// ── TIME ARITHMETIC IS NOT SCORE ARITHMETIC ──
//
// The stepper's package scans for arithmetic because CONTAINER-010 forbids a container
// computing a score. Comparing seconds is not that, and nothing here reads `aggregate`.

/**
 * @typedef {{slotId: string, label: string | null, at: number}} TimedPlace
 */

/**
 * Read an own data property, never an inherited one or a getter.
 *
 * @param {unknown} source
 * @param {string} key
 * @returns {unknown}
 */
function readOwn(source, key) {
  if (source === null || typeof source !== 'object') return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  return descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
}

/**
 * The pushed slot list as timed places.
 *
 * `null` when the value is not a slot list at all (nothing pushed yet, or malformed). The
 * string `'untimed'` when it is a slot list this container cannot present: a slot without a
 * finite, non-negative time, or times that run backwards. A host is required to refuse both
 * at authoring time (ENVELOPE-045, MODULE-040), so meeting one here means a host did not, and
 * the element shows its error notice rather than guessing an order.
 *
 * @param {unknown} slots
 * @returns {ReadonlyArray<TimedPlace> | 'untimed' | null}
 */
export function readTimedSlots(slots) {
  if (!Array.isArray(slots)) return null;

  /** @type {TimedPlace[]} */
  const places = [];
  let untimed = false;
  for (const entry of slots) {
    const slotId = readOwn(entry, 'slotId');
    if (typeof slotId !== 'string' || slotId === '') return null;

    const label = readOwn(entry, 'label');
    const at = readOwn(entry, 'at');
    const before = places.length > 0 ? places[places.length - 1].at : 0;
    if (typeof at !== 'number' || !Number.isFinite(at) || at < 0 || at < before) {
      untimed = true;
      continue;
    }
    places.push(
      Object.freeze({
        slotId,
        label: typeof label === 'string' && label !== '' ? label : null,
        at,
      }),
    );
  }

  return untimed ? 'untimed' : Object.freeze(places);
}

/**
 * The slots playback ran over between two reported times, in slot order.
 *
 * `from` is exclusive and `to` inclusive, so a resume from an intermission's own moment does
 * not reopen it. `ended` counts every remaining time as crossed: an author may place a slot
 * past the video's real end, and the learner still meets it when the video stops. A seek never
 * calls this: jumping over an intermission does not open it.
 *
 * @param {number} from
 * @param {number} to
 * @param {ReadonlyArray<TimedPlace>} places
 * @param {ReadonlySet<string>} fired Slots already opened by playback this session.
 * @param {boolean} ended
 * @returns {string[]}
 */
export function crossed(from, to, places, fired, ended) {
  return places
    .filter((place) => !fired.has(place.slotId))
    .filter((place) => (ended ? place.at > from : place.at > from && place.at <= to))
    .map((place) => place.slotId);
}

/**
 * The authored time of the first slot the host has locked, or `Infinity` when none is.
 *
 * A slot the availability map leaves out is AVAILABLE, as it is to the stepper (`isLocked` in
 * widgets/container/src/steps.js): only an explicit `false` from the host locks a slot, so an
 * ungated container is never fenced by a map that has not arrived yet.
 *
 * @param {ReadonlyArray<TimedPlace>} places
 * @param {unknown} availability The host-pushed `slotAvailability` map.
 * @returns {number}
 */
export function fenceAt(places, availability) {
  const locked = places.find((place) => readOwn(availability, place.slotId) === false);
  return locked === undefined ? Infinity : locked.at;
}

/**
 * Whether one slot is locked, on the same terms as {@link fenceAt}.
 *
 * @param {unknown} availability
 * @param {string} slotId
 * @returns {boolean}
 */
export function isLocked(availability, slotId) {
  return readOwn(availability, slotId) === false;
}

/**
 * A requested position held between the start of the video and the fence.
 *
 * @param {number} t
 * @param {number} fence
 * @returns {number}
 */
export function clampSeek(t, fence) {
  return Math.max(0, Math.min(t, fence));
}

/**
 * Seconds as the learner reads them: `m:ss`, or `h:mm:ss` from an hour. An unknown, negative
 * or non-finite time reads `0:00`, since a readout that said `NaN:NaN` would be unreadable.
 *
 * @param {number | null | undefined} seconds
 * @returns {string}
 */
export function formatTime(seconds) {
  const whole =
    typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
      ? Math.floor(seconds)
      : 0;
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
