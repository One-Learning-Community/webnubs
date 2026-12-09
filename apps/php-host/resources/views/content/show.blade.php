@extends('layouts.app')

@section('title', $content->title)

{{--
  The import map is an inline script and needs the response's CSP nonce, or the
  browser drops it silently (F-07). See GroutContentSecurityPolicy.

  @json escapes <, >, & and quotes, so author-supplied content inside the JSON
  block cannot close the <script> element early. That escaping is the boundary
  between "inert JSON" and "a way to inject markup".
--}}
@push('head')
<script type="importmap" nonce="{{ $nonce }}">@json($importMap)</script>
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

<script type="application/json" id="grout-data">@json($viewer)</script>
@include('content.partials.boot-failure', ['src' => $bootUrl, 'file' => 'boot.js'])
<script type="module" src="{{ $bootUrl }}" integrity="{{ $bootIntegrity }}"></script>
@endsection
