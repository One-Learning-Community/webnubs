---
'@webnubs/widget-base': major
---

The Lit base's contract changed: a widget now declares what it is and writes `renderActivity()`, and the base draws the notices and the root. The old `renderWidget()` contract is gone. The Solid adapter is new. A breaking change like this is acceptable only before the first publish (spec, "Breaking the old base class").
