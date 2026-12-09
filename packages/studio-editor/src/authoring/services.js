// The authoring channel's vocabulary. Two constants, no behaviour, no dependencies.
//
// THIS SET IS CLOSED. ADDING A MEMBER IS A SPECIFICATION MINOR (AUTHORING-027) AND NOT AN
// EDIT TO THIS FILE. It is frozen so that the edit fails at the point it is attempted
// rather than at the point a host and a field turn out to disagree about what is legal.
// The concrete failure that prevents: a name added here and nowhere else is a name a field
// can declare, a host has never heard of, and no test covers — it resolves to `undefined`
// at the call site and reads as a defect in the field.
//
// THIS IS `codes.js`'s ARRANGEMENT AND ITS ARGUMENT, APPLIED TO A SECOND SURFACE. It is a
// second surface rather than four more members of the first, and that separation is worth
// stating because the cheaper-looking alternative is wrong. The runtime host service
// surface is closed at six by LIFECYCLE-016 and `12-authoring-channel.md` opens by saying
// that nothing in it adds to that count. Folding the authoring services into `DECLARABLE`
// would put them on every widget's nominal surface — a flashcard rendering on a learner's
// page would carry, in its contract, a service that only means anything inside an
// authoring tool, and an implementer reading LIFECYCLE-016 would find seven things to
// implement where six are actually required. "Implement six things and you are done" is
// the sentence the element contract is sold on, and it stops being true the first time a
// service is added for the benefit of a tool the widget will never meet.
//
// ONE MEMBER, AND THE ABSENCES ARE THE INTERESTING PART.
//
// SIBLING VALUES ARE NOT HERE. They are a property under AUTHORING-014, and routing them
// through a service would put a round trip back inside a keystroke — a field whose
// presentation depends on what an author typed into the field above it is the ordinary
// case, and it has to resolve in the same task.
//
// VALIDATION IS NOT HERE. The host owns every verdict under AUTHORING-016, so there is
// nothing for a field to ask: the answer is computed from the field's own subschema by a
// party that already has it. A field that decided its own validity would be a second
// engine with a second opinion, running on exactly one of the two sides FORM-026 requires
// to agree.
//
// THE ACTIVE LOCALE IS NOT HERE, and neither are the motion and contrast preferences. All
// three are pushed under AUTHORING-021, on A11Y-010 through A11Y-012's reasoning, and a
// service returning them would be a second source for a fact the host already delivered.
//
// What survives that is asynchronous authoring work a field cannot perform for itself, and
// this phase has exactly one firm example: choosing an asset. That is a dialogue with a
// media library, a permissions model, and a person, none of which a field element has or
// should have.
//
// ONE RATHER THAN SEVERAL IS A DELIBERATE LOW GUESS, and the asymmetry justifying it is
// worth stating. A service in this set is a service EVERY conformant host must implement:
// AUTHORING-025 closes the set and CHANNEL-012 makes a declaration a ceiling rather than a
// floor, so there is no partial grant and no negotiation in which a host may decline.
// Guessing high therefore imposes real work on every implementer for a member nobody has
// needed yet, and the work cannot be withdrawn once published, because CONFORM-003 makes
// the identifier permanent. Guessing low costs a specification minor, later, once somebody
// has an actual field that needs one.
//
// This module has no imports. Everything downstream of it in the authoring surface depends
// on it, so anything it depended on would be a dependency of the whole surface.

/**
 * The one authoring service (AUTHORING-025).
 *
 * Named separately as well as listed, so that a caller referring to it does so through a
 * constant rather than through an index into the array — a positional reference is a
 * reference that keeps compiling after somebody reorders the list.
 */
export const PICK_ASSET = 'pickAsset';

/**
 * The complete set of authoring services a custom field may declare and call.
 *
 * Order is significant and is the order of a grant's own keys, exactly as `DECLARABLE`'s
 * is. A test asserts it, so a reordering here is a failing test rather than a surprise in
 * a debugger — which matters more than it looks, because with one member the property is
 * invisible and the day it gains a second is the day nobody is watching.
 *
 * @type {ReadonlyArray<string>}
 */
export const AUTHORING_SERVICES = Object.freeze([PICK_ASSET]);

/**
 * How a `pickAsset` call ended, when it ended successfully.
 *
 * TWO OUTCOMES, AND CANCELLATION IS ONE OF THEM RATHER THAN A FAILURE (AUTHORING-028). A
 * person who opens an asset picker and closes it again has done nothing wrong, and a
 * picker that reported that as an error would hand a field a failure code to branch on for
 * the ordinary case. It is also, deliberately, NOT a rejection: CHANNEL-015 forbids a
 * service call rejecting or throwing at all, and cancellation is precisely the case a
 * developer would otherwise expect an `AbortError` for.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const PICK_OUTCOME = Object.freeze({
  chosen: 'chosen',
  cancelled: 'cancelled',
});
