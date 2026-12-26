---
'@webnubs/host-runtime': minor
---

The runtime's `@webnubs/widget-base` has `assetAddress`, the one rule for an address a widget
loads an image or a recording from: `https`, or plain `http` on this machine only. The audio,
flashcard and image hotspots widgets use it in place of their own copies, which also allowed
plain `http` from anywhere, so they need this runtime or a later one.
