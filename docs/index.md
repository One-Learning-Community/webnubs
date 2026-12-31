---
layout: home

hero:
  name: WebNubs
  text: Interactive learning widgets for your own app
  tagline: Questions, flashcards, hotspots, video with checks. Install the ones you want, put them on a page, and keep each learner's answers in your own database.
  actions:
    - theme: brand
      text: Get started
      link: /guide/get-started
    - theme: alt
      text: See the widgets
      link: /widgets/
---

## Try one

<WidgetExample module="true-false" />

## What this is

**Grout** is an open protocol for interactive learning content. A Grout widget is a custom element,
and a piece of content is plain JSON that says which widgets to show and with what settings. Content
never carries code, so you can store it, copy it and move it without having to trust it.

**WebNubs** is the reference implementation of Grout: twelve widgets, the viewer that runs them, an
editor for writing content, and a Laravel package that ties them to your app. It's in early beta. If
something breaks, [tell us](https://github.com/One-Learning-Community/webnubs/issues).

## Where to go next

- [Get started](/guide/get-started) takes a Laravel app from nothing to one working widget with
  saved answers.
- [Widgets](/widgets/) has a page for each widget, with a live example and every setting.
- [Not using Laravel?](/guide/other-hosts) says what another kind of app would have to do.
