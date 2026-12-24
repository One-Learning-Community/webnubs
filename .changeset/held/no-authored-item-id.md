---
'@webnubs/widget-ordering': patch
'@webnubs/widget-rating': patch
'@webnubs/widget-short-answer': patch
---

The author is no longer asked for a Question ID. The `itemId` of the `item.responded` payload is the
fixed `'question'`, as true/false sends `'statement'`; a host tells one question from another by the
placement it already knows. A config that still carries `itemId` is refused.
