# Fixture: requirement headings with no blockquote

#### FIXTURE-010

This is an ordinary paragraph. It reads like a requirement, it sits exactly
where a requirement's blockquote would sit, and it is not a blockquote.

Extraction must fail and name both this file and FIXTURE-010. Skipping it
silently is the failure mode that matters: the document still reads as though
the requirement applies, while nothing downstream has ever heard of it.

#### FIXTURE-011

A conformant widget **MUST** treat this paragraph as a requirement — which it is
not, because it is a paragraph. This block exists so that relaxing the
blockquote rule fails on the blockquote rule. FIXTURE-010 alone is not enough:
its paragraph has no bolded keyword, so an extractor that accepted any sibling
node would still reject it, for the wrong reason. Here the only thing standing
between a paragraph and a published requirement is the blockquote check.
