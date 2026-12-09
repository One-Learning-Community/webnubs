# Fixture: blockquotes with no usable RFC 2119 keyword

#### FIXTURE-020

> A widget should probably behave itself here. Nothing in this blockquote is
> bolded at all, so there is no keyword to find.

#### FIXTURE-021

> A widget **ought to** avoid doing this. That phrase is bolded, so a keyword
> check implemented as "is there any strong node" would accept it, and it is not
> one of the ten recognised RFC 2119 keywords.
