// webnubs-true-false's stylesheet, as plain text so both builds of the widget share it: the Lit
// build through `unsafeCSS` (safe here: the text is this file's literal, never authored
// content) and the Solid build as an adopted sheet. No media query anywhere: reduced motion and
// contrast arrive as pushed properties (A11Y-011, A11Y-012).
export const STYLES = `
  :host {
    display: block;
  }
  .root {
    color: var(--wn-fg, inherit);
    background: var(--wn-surface, transparent);
  }
  .statement {
    margin: 0 0 0.75em;
  }
  .attempts {
    margin: 0 0 0.5em;
  }
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5em;
    margin: 0 0 0.75em;
  }
  .option {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    min-block-size: 44px;
    min-inline-size: 44px;
    padding: 0.5em 1em;
    border: var(--wn-border-width, 1px) solid currentColor;
    border-radius: var(--wn-radius, 4px);
    cursor: pointer;
    transition: background-color var(--wn-motion-duration, 150ms);
  }
  .option[aria-checked='true'] {
    border-width: calc(var(--wn-border-width, 1px) + 1px);
    font-weight: bold;
  }
  .option[aria-disabled='true'] {
    cursor: default;
  }
  .mark {
    display: inline-block;
    inline-size: 0.9em;
    block-size: 0.9em;
    border: 2px solid currentColor;
    border-radius: 50%;
    box-sizing: border-box;
  }
  .option[aria-checked='true'] .mark {
    background: currentColor;
    box-shadow: inset 0 0 0 2px var(--wn-surface, #ffffff);
  }
  .action {
    min-block-size: 44px;
    min-inline-size: 44px;
    padding: 0.5em 1em;
    font: inherit;
    color: inherit;
    background: var(--wn-surface, transparent);
    border: var(--wn-border-width, 1px) solid currentColor;
    border-radius: var(--wn-radius, 4px);
    cursor: pointer;
    transition: background-color var(--wn-motion-duration, 150ms);
  }
  .option:focus-visible,
  .action:focus-visible,
  .feedback:focus-visible {
    outline: 3px solid currentColor;
    outline-offset: 2px;
  }
  .needs-answer {
    margin: 0.75em 0 0;
  }
  .feedback {
    margin: 0 0 0.75em;
  }
  .verdict {
    margin: 0 0 0.25em;
    font-weight: bold;
  }
  .choice-feedback {
    margin: 0;
  }
  .notice p {
    margin: 0 0 0.5em;
  }
`;
