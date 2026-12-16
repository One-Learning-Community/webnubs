# Held changesets

Changesets for packages that are in `ignore` in `../config.json` and not yet published. They sit
here because `changesets/action` looks for any `.changeset/*.md` file, ignored package or not, and
while one exists it opens a Version PR and never publishes.

When a package leaves `ignore`, move its changesets back up to `.changeset/`.
