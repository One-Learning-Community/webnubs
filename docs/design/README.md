# Design contracts

These five documents are the visual and interaction contracts the reference implementation was
built against. Each was written before its component, and the code follows it. When a comment
says a value is "transcribed from `04-UI-SPEC.md`", or cites a rule such as "UI-SPEC A-18", this
is where to look.

| Contract                             | Covers                                                                                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`03-UI-SPEC.md`](03-UI-SPEC.md)     | The studio: the schema-driven authoring form and its editor.                                                                                                                       |
| [`04-UI-SPEC.md`](04-UI-SPEC.md)     | The multiple-choice widget, the viewer's notices, and the host-owned live region. It also sets the design tokens (spacing, type, colour, motion) that every later widget inherits. |
| [`05-UI-SPEC.md`](05-UI-SPEC.md)     | The flashcard widget.                                                                                                                                                              |
| [`05.1-UI-SPEC.md`](05.1-UI-SPEC.md) | Host-supplied preferences, and the studio's live preview panel.                                                                                                                    |
| [`05.4-UI-SPEC.md`](05.4-UI-SPEC.md) | The container widget.                                                                                                                                                              |

The number in each name is the stage of the project that produced it. A rule ID like `A-18` or
`L-1` belongs to the contract for the component the citing file is part of. For a widget's
design tokens, that's `04-UI-SPEC.md`.

The contracts are kept as they were written, including rows marked resolved during the work.
Some mention decisions (`D-20`) and project requirements (`WIDG-01`) from the project's own
planning, which isn't published. The protocol's normative requirements (`MODULE-020`,
`A11Y-004` and the rest) are in [`spec/protocol/`](../../spec/protocol/).
