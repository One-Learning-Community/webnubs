---
'@webnubs/host-runtime': minor
---

The runtime's viewer reports each placement's result through `createViewer({onResult})`, and
keeps its record of what it observed through the adapter's optional `readHostRecord` and
`writeHostRecord`, so a container's running score and open gates survive a reload.
