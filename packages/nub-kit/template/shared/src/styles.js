// __NUB_NAME__'s stylesheet as plain text, so both builds can use it: Lit through `unsafeCSS`
// (safe here, the text is this file's literal and never authored content) and Solid as an
// adopted sheet. No media query: reduced motion and contrast arrive as pushed properties
// (A11Y-011, A11Y-012), applied as classes on `.root`.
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
  .options {
    display: flex;
    gap: 0.5em;
    margin: 0 0 0.75em;
  }
  .option {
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
  .option[aria-pressed='true'] {
    font-weight: bold;
    border-width: calc(var(--wn-border-width, 1px) + 1px);
  }
  .option:focus-visible {
    outline: 3px solid currentColor;
    outline-offset: 2px;
  }
  .status {
    margin: 0;
  }
`;
