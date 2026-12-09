@extends('layouts.app')

@section('title', $content->title)

{{--
  Frame mode (GROUT_ISOLATION=frame): the viewer runs in /content/{id}/frame, a sandboxed,
  opaque-origin document; this page only mounts it, through grout-embed.js, exactly as a third
  party's page would. No viewer; one import map, of one entry: grout-embed, with its integrity. The bearer token is in the grout-embed block, which
  @json escapes, and never reaches the frame.
--}}

@push('head')
<script type="importmap" nonce="{{ $nonce }}">@json($embedMap)</script>
@endpush

@section('body')
{{-- One main landmark around everything the page is for, the viewer's region included, so a
     widget's content is never outside a landmark (axe `region`). --}}
<main>
<h1>{{ $content->title }}</h1>
<p id="status">booting…</p>
<p><a href="{{ route('operator.content', $content) }}">Operator view for this session's learner</a></p>
@if ($composeUrl !== null)
<nav aria-label="Author this content">
  <ul>
    <li><a href="{{ $composeUrl }}">Compose this content (unauthenticated, local)</a></li>
    @foreach ($authorLinks as $link)
    <li><a href="{{ $link['url'] }}">Edit {{ $link['widgetId'] }} (unauthenticated, local)</a></li>
    @endforeach
  </ul>
</nav>
@endif
<div id="viewer"></div>
</main>

<script type="application/json" id="grout-embed">@json($embed)</script>
@include('content.partials.boot-failure', ['src' => $embedPageUrl, 'file' => 'embed-page.js'])
<script type="module" nonce="{{ $nonce }}" src="{{ $embedPageUrl }}" integrity="{{ $embedPageIntegrity }}"></script>
@endsection
