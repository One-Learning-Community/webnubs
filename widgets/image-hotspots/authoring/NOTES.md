# Notes on the author's catalog

Why `en.json`'s strings read as they do.

## Look

The three values are shown to the author as written (`targets`, `boxes`, `spotlight`): the form
schema has no per-option labels. The description explains each, and says that changing the look
loses nothing, because every look draws from the same placement.

## Placement

The label and description are the host's to draw. The control itself carries a few words of its
own (the names of the five number inputs and one line when no image is chosen). Those are English
in this build: the host hands a custom control a locale but no catalog, and the module does
not carry word tables of its own yet.
