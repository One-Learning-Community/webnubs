// Every example file the gallery shows, by gallery id (`<widget>/<example id>`). The files are
// the widgets' own (`widgets/<name>/examples/<id>.json`), shared with the kit's checks,
// grout-host's demos and the workbench; this module only gathers them. JSON modules rather than
// a Vite glob, because the end-to-end spec imports the catalog under plain Node.

import mcqFresh from '../../../widgets/mcq/examples/fresh.json' with { type: 'json' };
import mcqAnsweredRight from '../../../widgets/mcq/examples/answered-right.json' with { type: 'json' };
import mcqMultiplePartRight from '../../../widgets/mcq/examples/multiple-part-right.json' with { type: 'json' };
import trueFalseFresh from '../../../widgets/true-false/examples/fresh.json' with { type: 'json' };
import trueFalseAnsweredWrong from '../../../widgets/true-false/examples/answered-wrong.json' with { type: 'json' };
import trueFalseSolidFresh from '../../../widgets/true-false-solid/examples/fresh.json' with { type: 'json' };
import trueFalseSolidAnsweredWrong from '../../../widgets/true-false-solid/examples/answered-wrong.json' with { type: 'json' };
import shortAnswerFresh from '../../../widgets/short-answer/examples/fresh.json' with { type: 'json' };
import shortAnswerAnswered from '../../../widgets/short-answer/examples/answered.json' with { type: 'json' };
import fillBlanksFresh from '../../../widgets/fill-blanks/examples/fresh.json' with { type: 'json' };
import fillBlanksPartFilled from '../../../widgets/fill-blanks/examples/part-filled.json' with { type: 'json' };
import fillBlanksCheckedOneWrong from '../../../widgets/fill-blanks/examples/checked-one-wrong.json' with { type: 'json' };
import matchingFresh from '../../../widgets/matching/examples/fresh.json' with { type: 'json' };
import matchingCheckedRight from '../../../widgets/matching/examples/checked-right.json' with { type: 'json' };
import orderingFresh from '../../../widgets/ordering/examples/fresh.json' with { type: 'json' };
import orderingRearranged from '../../../widgets/ordering/examples/rearranged.json' with { type: 'json' };
import audioFresh from '../../../widgets/audio/examples/fresh.json' with { type: 'json' };
import audioPartListened from '../../../widgets/audio/examples/part-listened.json' with { type: 'json' };
import flashcardFresh from '../../../widgets/flashcard/examples/fresh.json' with { type: 'json' };
import flashcardPartWay from '../../../widgets/flashcard/examples/part-way.json' with { type: 'json' };
import flashcardWithRecordings from '../../../widgets/flashcard/examples/with-recordings.json' with { type: 'json' };
import imageHotspotsFresh from '../../../widgets/image-hotspots/examples/fresh.json' with { type: 'json' };
import imageHotspotsPartViewed from '../../../widgets/image-hotspots/examples/part-viewed.json' with { type: 'json' };
import imageHotspotsSpotlight from '../../../widgets/image-hotspots/examples/spotlight.json' with { type: 'json' };
import ratingFresh from '../../../widgets/rating/examples/fresh.json' with { type: 'json' };
import ratingRated from '../../../widgets/rating/examples/rated.json' with { type: 'json' };

/** @type {Readonly<Record<string, {label: string, config: object, savedState?: unknown, expect?: object, credits?: Record<string, {title: string, author: string, license: string}>}>>} */
export const EXAMPLE_FILES = Object.freeze({
  'mcq/fresh': mcqFresh,
  'mcq/answered-right': mcqAnsweredRight,
  'mcq/multiple-part-right': mcqMultiplePartRight,
  'true-false/fresh': trueFalseFresh,
  'true-false/answered-wrong': trueFalseAnsweredWrong,
  'true-false-solid/fresh': trueFalseSolidFresh,
  'true-false-solid/answered-wrong': trueFalseSolidAnsweredWrong,
  'short-answer/fresh': shortAnswerFresh,
  'short-answer/answered': shortAnswerAnswered,
  'fill-blanks/fresh': fillBlanksFresh,
  'fill-blanks/part-filled': fillBlanksPartFilled,
  'fill-blanks/checked-one-wrong': fillBlanksCheckedOneWrong,
  'matching/fresh': matchingFresh,
  'matching/checked-right': matchingCheckedRight,
  'ordering/fresh': orderingFresh,
  'ordering/rearranged': orderingRearranged,
  'flashcard/fresh': flashcardFresh,
  'flashcard/part-way': flashcardPartWay,
  'flashcard/with-recordings': flashcardWithRecordings,
  'rating/fresh': ratingFresh,
  'rating/rated': ratingRated,
  'image-hotspots/fresh': imageHotspotsFresh,
  'image-hotspots/part-viewed': imageHotspotsPartViewed,
  'image-hotspots/spotlight': imageHotspotsSpotlight,
  'audio/fresh': audioFresh,
  'audio/part-listened': audioPartListened,
});

/**
 * One example as the gallery holds it: the file's content under its gallery id, with the saved
 * record as `seed`.
 *
 * @param {string} id A gallery id, `<widget>/<example id>`.
 * @returns {import('./catalog.js').Example}
 */
export function fromFile(id) {
  const file = EXAMPLE_FILES[id];
  if (file === undefined) throw new Error(`no example file for ${id}`);
  return {
    id,
    label: file.label,
    config: file.config,
    ...(file.savedState === undefined ? {} : { seed: file.savedState }),
    ...(file.expect === undefined ? {} : { expect: file.expect }),
  };
}
