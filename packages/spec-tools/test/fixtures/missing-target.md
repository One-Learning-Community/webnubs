# Fixture: requirement blocks that state no usable conformance target

Every block below is well formed in every other respect — a level-4 identifier
heading, exactly one blockquote immediately after it, exactly one bolded RFC
2119 keyword inside that blockquote. The only rule any of them breaks is the
target rule, so relaxing that rule fails here on the target rule rather than
somewhere earlier for the wrong reason.

Silently skipping any of them costs what skipping costs everywhere else in this
extractor, plus one thing more. The requirement still reads as though it
applies while nothing downstream has heard of it — and the coverage gate, which
joins a requirement to the conformance tier that grades it through exactly this
field, has no way to tell which target the requirement belongs to. A record with
no target is not a partly-populated record; it is a join key with a hole in it.

#### FIXTURE-030

> A conformant widget **MUST** state the conformance target it applies to. This
> block states none: nothing at all follows its blockquote.

#### FIXTURE-031

> A conformant widget **MUST** state a target drawn from the closed set of
> three. This block names a fourth, which is the same failure as naming none —
> a value outside the set identifies no conformance target.

**Target:** studio

#### FIXTURE-032

> A conformant widget **MUST** carry its target as a bolded label. This block
> writes the word as ordinary prose instead.

Target: widget
