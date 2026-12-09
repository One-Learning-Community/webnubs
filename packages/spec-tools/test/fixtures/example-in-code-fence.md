# Fixture: a requirement block inside a fenced code block

The block below is illustration. A real specification document contains exactly
this shape, because an author needs to see the markup they are meant to write —
which is precisely why the extractor walks the parsed tree instead of matching
lines.

```markdown
#### FENCED-001

> A widget module **MUST NOT** be extracted from inside a fenced code block,
> because a fenced block is a single node in the tree and its contents are
> never parsed as Markdown.
```

#### REAL-001

> A requirement written outside any fence **MUST** be extracted.

**Target:** widget
