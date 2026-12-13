@extends('layouts.app')

@section('title', $content->title)

{{--
  The player is webnubs/laravel's: its import map and boot script carry the response's CSP nonce
  (the browser drops a nonce-less map silently, F-07), and the content's data block is inert JSON
  that cannot close its own element early. A placement refused for its module or its
  configVersion says so in its own status line.
--}}
@section('body')
{{-- One main landmark around everything the page is for, the viewer's region included, so a
     widget's content is never outside a landmark (axe `region`). --}}
<main>
<h1>{{ $content->title }}</h1>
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
<x-webnubs::player :contents="[$content->public_id]" />
</main>
@endsection
