# Grout and WebNubs

**Grout** is an open protocol for interactive learning content: quizzes, flashcards, ordering
tasks and the like. A Grout widget is a custom element, shipped as an ES module. Anyone can write
one, with any toolchain or with none. Content is plain JSON. It never carries code, so a course
can store and move content without trusting it.

**WebNubs** is the reference implementation of Grout. It's the code in this repository:

- a viewer that renders content in a page;
- the shared libraries widgets build on;
- a conformance suite that checks any widget against the protocol;
- twelve widgets;
- an editor for writing content;
- a Laravel package that ties them to an app.

The protocol is the main product. WebNubs exists to show it works, and to give you something to
test your own widgets against. The two have different names because a conformance claim is a
claim about the protocol, not about our code.

## Use it in your app

This is an early beta. What you can install today:

| Package | Where | What it is |
| --- | --- | --- |
| [`webnubs/laravel`](php/laravel/README.md) | Packagist | Installs widgets, checks content, shows it to learners and keeps their answers. |
| [`@webnubs/host-runtime`](packages/host-runtime/README.md) | npm | The code every widget on a page shares, and the viewer. |
| [`@webnubs/player`](packages/player/README.md) | npm | The script that starts the widgets on a learner's page. |
| [`@webnubs/editor`](packages/editor/README.md) | npm | The editor, as a Vue component. |

**The widgets aren't on npm yet.** They're next, and the documentation is written for when they are.
Until then you can build them from this repository.

The documentation is in [`docs/`](docs). It takes a Laravel app from nothing to a working widget with
saved answers, and has a page for each widget with a live example and all its settings. It isn't
published yet either. [CONTRIBUTING.md](CONTRIBUTING.md#the-docs-site) says how to run it.

A widget doesn't run on its own. It imports `lit`, `@webnubs/widget-base` and `@webnubs/markdown` by
name, and the page that hosts it supplies those through an import map. `@webnubs/host-runtime` is that
supply, ready built.

## The widgets

| Package | What the learner does |
| --- | --- |
| `@webnubs/widget-mcq` | Picks one or several answers to a multiple-choice question. |
| `@webnubs/widget-true-false` | Judges whether a statement is true or false. |
| `@webnubs/widget-short-answer` | Types a short written answer. |
| `@webnubs/widget-fill-blanks` | Fills in the blanks in a passage. |
| `@webnubs/widget-matching` | Matches each item in one list to one in another. |
| `@webnubs/widget-ordering` | Puts a list of items in order. |
| `@webnubs/widget-flashcard` | Flips through cards. |
| `@webnubs/widget-rating` | Gives a rating on a scale. |
| `@webnubs/widget-image-hotspots` | Opens regions of an image to read about them. |
| `@webnubs/widget-audio` | Plays a recording, with a transcript. |
| `@webnubs/widget-container` | Works through a group of other widgets, in steps. |
| `@webnubs/widget-video` | Watches a video that pauses to show other widgets. |

`@webnubs/widget-true-false-solid` is true or false again, written with Solid instead of Lit. It's
there to show that a widget can use another framework.

The nub kit in `packages/nub-kit` generates a new widget that already builds and passes the
conformance suite. True or false, fill in the blanks and matching were made with it.

## Check your own widget

The conformance suite runs your widget in Chromium, Firefox and WebKit and reports a result for each
requirement in the protocol. Your widget needs nothing from this repository. The suite isn't on npm
yet, so run it from a checkout, after the install steps in [CONTRIBUTING.md](CONTRIBUTING.md#install):

```sh
node packages/conformance/bin/cli.js path/to/my-widget.js
```

Once it's on npm, this will do the same with no checkout:

```sh
npx -p @webnubs/conformance playwright install chromium firefox webkit
npx -p @webnubs/conformance webnubs-conformance ./dist/my-widget.js
```

Add `--help` for the options. The suite's own README, in `packages/conformance`, explains them, and
the second command there, which checks a host.

## What's in the repository

- `spec/` is the protocol itself: the text in `spec/protocol/` and the requirements as data in
  `spec/requirements.json`.
- `packages/` holds the libraries, the viewer, the studio editor and the conformance suite.
- `widgets/` holds the widgets.
- `php/laravel` is the Laravel package.
- `docs/` is the documentation site.
- `apps/` holds demonstration hosts. `apps/php-host` is a Laravel host that installs widgets and
  serves content end to end.
- `proofs/` holds widgets written by an outside developer from the published protocol and suite
  alone. CI grades every one of them on every run.

To build, test or change anything here, read [CONTRIBUTING.md](CONTRIBUTING.md). It covers the
Node version you need, the test suite and the checks every change has to pass.

## Licences

The protocol text in `spec/` is licensed under CC BY 4.0. Everything else is licensed under the
Apache License 2.0, which includes a patent grant. Widgets you write yourself can use any licence
you like, including a closed one.
