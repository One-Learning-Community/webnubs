@extends('layouts.app')

@section('title', 'Content')

@section('body')
<h1>Content</h1>
@if ($contents->isEmpty())
  <p>No content yet. Run <code>php artisan db:seed</code> for the demo.</p>
@else
  <ul>
    @foreach ($contents as $content)
      <li><a href="{{ route('content.show', $content) }}">{{ $content->title }}</a></li>
    @endforeach
  </ul>
@endif
@endsection
