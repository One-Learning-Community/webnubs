// Whether a mouse button, pen or finger is down right now, and work that waits until it is not.
//
// WHY. Leaving a field validates it, and an error takes up room, so everything below the field
// moves. When the author leaves the field by pressing a button, the blur comes with the press and
// the move comes before the release: the button is no longer under the pointer, the browser sends
// the click to whatever holds both places, and the button is never told. An author pressed Save
// and nothing happened. So a verdict asked for during a press is given when the press is over.

let down = false;
/** @type {Array<() => void>} */
let waiting = [];
let watching = false;

const press = () => {
  down = true;
};

/** The click is sent after the release, in the same task, so what waits runs in the next one. */
const release = () => {
  down = false;
  setTimeout(() => {
    if (down) return; // pressed again already: that press's release runs them
    const ready = waiting;
    waiting = [];
    for (const run of ready) run();
  });
};

/** Start watching the page's presses. Safe to call for every field; the listeners are added once. */
export function watchPresses() {
  if (watching) return;
  watching = true;
  // `mousedown` as well: after a tap the browser sends it, and the blur with it, once the pointer
  // is already up.
  for (const type of ['pointerdown', 'mousedown']) window.addEventListener(type, press, true);
  for (const type of ['pointerup', 'pointercancel', 'mouseup', 'dragend', 'blur']) {
    window.addEventListener(type, (event) => {
      // Every field's own blur is captured here too; only the window's says the press is lost.
      if (type !== 'blur' || event.target === window) release();
    }, true);
  }
}

/**
 * Run now, or once the current press is over.
 *
 * @param {() => void} run
 */
export function afterPress(run) {
  if (down) waiting.push(run);
  else run();
}
