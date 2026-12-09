@extends('layouts.app')

@section('title', "Edit {$widgetId}")

{{--
  The render path's own import map, nonced exactly as the content page's (F-07), so the
  preview's `@webnubs/viewer` is the runtime's viewer.js and nothing else (D-03).

  The data block is inert JSON read with textContent. @json escapes <, >, & and quotes, so an
  authored `</script>` inside a config cannot close the element early.
--}}
@push('head')
<script type="importmap" nonce="{{ $nonce }}">@json($importMap)</script>
<link rel="stylesheet" href="{{ $studioStyle }}"@if ($studioStyleIntegrity !== null) integrity="{{ $studioStyleIntegrity }}"@endif>
@endpush

@section('body')
<main>
<h1>Edit {{ $widgetId }} in {{ $content->title }}</h1>
<p>
  This is an <strong>unauthenticated local authoring surface</strong>. Anyone who can reach this
  host can change this content through it. It is on because <code>grout.authoring.enabled</code>
  is true, which by default means only when APP_ENV is <code>local</code>.
</p>
<p>
  Asset picking is unavailable here. The asset field's pick control is disabled, and nothing on
  this page grants <code>pickAsset</code>; an asset is referenced by typing its address.
</p>
@if ($hasDraft)
<p>
  This content has unpublished changes. This edit joins the unpublished changes: learners see it
  only after you publish on the <a href="{{ route('author.compose', $content) }}">composition page</a>.
</p>
@endif
<p><a href="{{ route('content.show', $content) }}">Back to {{ $content->title }}</a> ({{ $moduleTitle }})</p>
<div id="studio"></div>

<script type="application/json" id="grout-author-data">@json($data)</script>
<script type="module" src="{{ $studioScript }}"@if ($studioIntegrity !== null) integrity="{{ $studioIntegrity }}"@endif></script>
</main>
@endsection
