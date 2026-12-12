@extends('layouts.app')

@section('title', 'Widgets')

{{--
  The Widgets page (WidgetThemeController). The studio bundle's one entry mounts WidgetsPage.vue
  when it finds the grout-widgets-data block. The render path's import map is here, nonced, for
  the same reason as on the author page: the bundle names the runtime viewer.

  The data block is inert JSON read with textContent. @json escapes <, >, & and quotes.
--}}
@push('head')
<script type="importmap" nonce="{{ $nonce }}">@json($importMap)</script>
<link rel="stylesheet" href="{{ $studioStyle }}"@if ($studioStyleIntegrity !== null) integrity="{{ $studioStyleIntegrity }}"@endif>
@endpush

@section('body')
<main>
<h1>Widgets</h1>
<p>
  This is an <strong>unauthenticated local authoring surface</strong>, with no authentication:
  anyone who can reach this host can change these settings. It is on because
  <code>grout.authoring.enabled</code> is true, which by default means only when APP_ENV is
  <code>local</code>.
</p>
<p>
  Values set here theme a widget everywhere it is used, under any values an author sets for one
  use of it. Turn off "Let authors theme this widget" to keep only these. A learner who asks for
  more contrast gets the widget's own colours either way.
</p>
<p><a href="{{ route('author.index') }}">Back to Compose content</a></p>
<div id="studio"></div>

<script type="application/json" id="grout-widgets-data">@json($data)</script>
<script type="module" src="{{ $studioScript }}"@if ($studioIntegrity !== null) integrity="{{ $studioIntegrity }}"@endif></script>
</main>
@endsection
