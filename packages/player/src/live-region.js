// The page's ONE live region, and the one writer that feeds it (A11Y-004; plan §1.9: a live region
// inside an iframe is unreliable). boot.js hands every inline viewer a stand-in for it; grout-embed.js
// writes a frame's announcements into the same element. Both are bundled separately, so the
// element itself is the meeting point: the region is found by its attribute before one is made,
// and the writer hangs off the element under a global symbol, so two bundles still queue through one.

const WRITER = Symbol.for('webnubs.player.live-region-writer');

/**
 * One writer per region, shared by everything that writes to it.
 *
 * ONE WRITE PER TASK, AND A BLANK BEFORE A REPEAT. Each viewer's announcer already separates its
 * own writes and blanks its own repeats, but it compares against its own last text, not the
 * region's: viewer A saying "Correct" and then viewer B saying "Correct" would rewrite the region
 * with the text it already holds, which the accessibility tree does not see as a change, so the
 * second is never spoken (A11Y-007; packages/viewer/src/announce.js measured this). So the page
 * keeps the same discipline for the region it owns: writes are queued, one per task, and a text
 * equal to what the region holds is preceded by a blank in a task of its own.
 *
 * @param {{textContent: string | null}} region
 * @param {{setTimeout: (fn: () => void, ms: number) => unknown}} view
 * @returns {(text: string) => void}
 */
export function writerFor(region, view) {
  let write = region[WRITER];
  if (write === undefined) {
    const queue = [];
    let scheduled = false;
    const step = () => {
      scheduled = false;
      const next = queue.shift();
      if (next === undefined) return;
      if (next !== '' && region.textContent === next) {
        queue.unshift(next);
        region.textContent = '';
      } else {
        region.textContent = next;
      }
      if (queue.length > 0) schedule();
    };
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      view.setTimeout(step, 0);
    };
    write = (text) => {
      queue.push(text);
      schedule();
    };
    region[WRITER] = write;
  }
  return write;
}

/**
 * The document's one region: the one already there, else a visually hidden polite one.
 *
 * @param {Document} doc
 * @param {Element} [adopted] a region the embedder owns, used as given
 * @returns {Element}
 */
export function regionFor(doc, adopted) {
  if (adopted !== undefined) return adopted;
  let region = doc.querySelector('[data-grout-live-region]');
  if (region === null) {
    region = doc.createElement('div');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    region.setAttribute('data-grout-live-region', '');
    for (const [property, value] of [
      ['position', 'absolute'], ['inline-size', '1px'], ['block-size', '1px'], ['margin', '-1px'],
      ['padding', '0'], ['border', '0'], ['overflow', 'hidden'], ['clip-path', 'inset(50%)'], ['white-space', 'nowrap'],
    ]) region.style.setProperty(property, value);
    doc.body.append(region);
  }
  return region;
}

/**
 * What a page hands its viewers: each gets a `{textContent}` whose writes go through the
 * page's one writer into the page's one region. The region is made on the first request.
 *
 * @param {Document} doc
 * @returns {{forViewer: () => {textContent: string}}}
 */
export function createSharedLiveRegion(doc) {
  return {
    forViewer() {
      const region = regionFor(doc);
      const write = writerFor(region, doc.defaultView);
      return {
        get textContent() {
          return region.textContent ?? '';
        },
        set textContent(text) {
          write(String(text));
        },
      };
    },
  };
}
