@extends('layouts.app')

@section('title', "Edit {$content->title}")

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
<h1>Edit {{ $content->title }}</h1>
<p>
  This is an <strong>unauthenticated local authoring surface</strong>. Anyone who can reach this
  host can change this content through it. It is on because <code>grout.authoring.enabled</code>
  is true, which by default means only when APP_ENV is <code>local</code>.
</p>
<p>
  This host has no media library. On an image field, <strong>Choose an asset</strong> offers a
  placeholder image this host draws, at the size you give, and records its attribution. An image
  address you type is refused unless the content already carries its attribution record, because
  nothing here can say who made it. The placeholder is offered only when this page is served
  over https. On an audio field, <strong>Choose an asset</strong> fills in this host's one demo
  recording with its transcript. On a video field it fills in this host's one demo video, with its
  caption files, poster and transcript.
</p>
<p>
  Save draft keeps your changes unpublished; learners see them only after Publish content.
  @if ($hasDraft)
  This content has unpublished changes, and they are what you are editing.
  @endif
</p>
<p><a href="{{ route('content.show', $content) }}">Back to {{ $content->title }}</a> · <a href="{{ route('author.index') }}">All content</a></p>
<div id="studio"></div>

<script type="application/json" id="grout-author-data">@json($data)</script>
<script type="module" src="{{ $studioScript }}"@if ($studioIntegrity !== null) integrity="{{ $studioIntegrity }}"@endif></script>
</main>
@endsection
