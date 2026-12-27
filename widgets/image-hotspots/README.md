# @webnubs/widget-image-hotspots

An image with regions a learner opens to read about them. There is no question and no score:
it is a way to add context to a picture.

It is also the first widget here to ship its own editor control. A region's position is edited
by a placement field that this package supplies in a separate authoring module, which a host
loads only in its editor and learners never download.

## What a learner gets

- The image, with a numbered button on each region. Every region is a real `button` named by
  its number and title, in the author's order.
- Opening a region shows its title and text beside it. One region is open at a time. The same
  button, the popover's close button, or Escape closes it, and focus goes back to the region.
- On a widget narrower than 480 pixels, or when a region leaves no room beside it, what opens
  is placed below the image.
- If the image does not load, the learner gets a line saying so with the author's description,
  and the same regions as a list.
- Each open is announced through the host's live region. The widget has none of its own.

## The three looks

One look for the whole image, chosen by the author. Every look draws from the same placement,
so changing it loses nothing.

| `look`      | What is drawn                                                                 |
| ----------- | ----------------------------------------------------------------------------- |
| `targets`   | A round numbered target at the middle of each region. The box is not drawn.   |
| `boxes`     | Each region outlined, with its number at the corner.                          |
| `spotlight` | The image is dimmed and each region shows the undimmed image through its box. |

## Content

`configVersion` 1. See `form-schema.json`.

| Field                 | Type                              | Notes                                                                     |
| --------------------- | --------------------------------- | ------------------------------------------------------------------------- |
| `image`               | asset, required                   | `{ src, alt }`. A host's picker fills in both; an author can change them. |
| `image.src`           | address, required                 | An absolute `https` address with an attribution entry in the envelope.    |
| `image.alt`           | text, required                    | Describes the whole image.                                                |
| `look`                | `targets`, `boxes` or `spotlight` | Optional. With no look, `targets`.                                        |
| `regions`             | list, at least one                | Order is reading order, tab order and numbering.                          |
| `regions[].title`     | text, required                    | The region's name and the heading of what opens.                          |
| `regions[].text`      | Markdown, optional                | Block Markdown. Raw HTML is never rendered.                               |
| `regions[].placement` | custom field, required            | `{ x, y, width, height, rounding }`.                                      |

A placement is in percentages of the image, so it holds at any size: `x` and `y` are the box's
top-left corner, `width` and `height` its size, and `rounding` its corner radius from 0 to 50,
read as CSS reads a `border-radius` percentage. 50 makes a circle of a square box and an oval of
any other.

No region has an identifier. Nothing an author could type would be a better key than the
region's place in the list.

## The placement control

`webnubs-image-hotspots-placement`, exported from `dist/webnubs-widget-image-hotspots-authoring.js`
as `customFields` and named in `grout.json` under `authoring`. A host's editor imports that
file and registers the class; see the authoring-channel chapter of the specification.

The control shows the image from the config, the other regions faintly, and this region's box.
An author can:

- drag on the image to draw the box, or click to place one of a default size;
- drag the box to move it and a corner to resize it;
- focus the box and use the arrow keys to move it, Shift with the arrow keys to resize it, and
  Alt for steps of a tenth;
- type the five numbers, which are always shown.

It reports only placements the form schema accepts, and it draws no label, description or
error: the host owns those.

## What is remembered and reported

- **Saved state:** `{ "stateVersion": 1, "payload": { "o": [0, 2] } }`, the positions of the
  regions opened, with `"c": 1` added to the payload once completion has been reported. A
  position the content no longer has is dropped. A record of any other shape or version,
  including one saved before the `{ stateVersion, payload }` shape, is discarded. If an author removes the regions a learner had not opened, completion is reported
  the next time that learner comes back.
- **Telemetry:** `attempt.started` on the first open; `progress.changed` with the share of
  regions opened, each time it grows; `result.unscored` once, when every region has been opened.
  Never `item.responded` and never a score.

## Theming

The shared `--wn-*` tokens in `tokens.json`, each with a documented default, plus
`--wn-hotspot-dim`, the veil over the image in the spotlight look. Markers and outlines carry
their own light and dark edges, because the widget cannot know the colours of the image.

Parts: `stage`, `image`, `region`, `marker`, `popover`, `popover-title`, `popover-text`,
`image-unavailable`, and the three `notice` parts.

## Known limits

- **An image needs an attribution record, and the reference host cannot make one yet.** A host
  must refuse an asset address with no attribution entry in the content's `metadata.assets`
  (FORM-025), and the editor writes that entry when a host's asset picker returns an asset. The
  reference Laravel host has no picker, so there an author can type an address and save a draft,
  but publishing is refused. Its seeded demo carries its own record. The gallery app has a picker.
- **The placement control's own words are English in this build.** A host hands a custom
  control a locale but no catalog, so translating the names of its five number inputs and its
  line of help would mean the authoring module carrying its own word tables, which it does not
  yet. The field's label, description and errors are the host's and are translated.
- **Progress is by position.** If an author reorders regions after learners have opened some,
  their ticks follow the positions. Nothing is graded from them.
- **SCORM 1.2** gets progress and completion, and nothing else.
- **A box smaller than 24 pixels** on screen keeps a 24 pixel button so it can be pressed. In
  the spotlight look what shows through is still the true box.
- **A short or small image** leaves little room beside a region, so there a region opens below
  the image, as it does on a narrow screen.

## Examples

`examples/fresh.json` (targets), `examples/part-viewed.json` (boxes, two of five regions
opened) and `examples/spotlight.json`. The drawing in `examples/media/` was made for this
package and is Apache-2.0.
