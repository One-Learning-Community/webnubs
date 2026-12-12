---
'@webnubs/studio-editor': patch
---

The Theme section gives every colour token a text field, so any CSS colour can be typed and the
field shows what the author set. The colour picker beside it appears only while the colour in
force is six-digit hex: a picker can show nothing else, and used to show `transparent` as black.

The picker comes before the text field in the document, so pressing Tab after typing a colour
no picker can show reaches Reset instead of dropping focus to the page. Its label leaves out the
description's full stop.
