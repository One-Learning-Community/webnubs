---
'@webnubs/telemetry-scorm12': minor
---

The adapter keeps the viewer's record of what it observed in `cmi.suspend_data`, under
`host:<len>:<contentInstanceId>`. That key cannot collide with a widget's, whose keys all begin
with a digit, so the stored layout is unchanged. New members `readHostRecord` and
`writeHostRecord`; `hostBookkeepingBytes(entries, {hostRecord})` counts the record's key.
