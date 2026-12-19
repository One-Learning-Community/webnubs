@extends('layouts.app')

@section('title', 'Compose content')

{{--
  The author's content list. Every author value goes through
  the escaping double-brace echo, and the data block is inert JSON read with textContent
  (@json escapes <, >, & and quotes). One module script, author-index.js, with its integrity, and no import map.
--}}
@push('head')
<style nonce="{{ $cspNonce }}">
  .disclaimer { border: 1px solid #c90; background: #fff8e6; padding: .5rem .75rem; }
  .refusal { border: 2px solid #c44; background: #fdf0f0; padding: .5rem .75rem; margin: 1rem 0; }
  .refusal:focus { outline: 3px solid #1a4fa0; outline-offset: 2px; }
  .visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
  form.inline { display: inline; }
</style>
@endpush

@section('body')
<main>
<h1 id="compose-heading" tabindex="-1">Compose content</h1>
<p class="disclaimer">
  This is an <strong>unauthenticated local authoring surface</strong>: anyone who can reach this
  host can change its content through it. It is on because <code>grout.authoring.enabled</code> is
  true, which by default means only when APP_ENV is <code>local</code>. There is no multi-author
  concurrency: the last write wins. Changes are saved as unpublished until you publish them.
  A copy gets a new content id and keeps its widget ids; no learner state is copied, and it is
  not listed for learners until it is published.
</p>

<p><a href="{{ route('author.widgets') }}">Widgets: the host's theme values</a></p>

<div id="compose-refusal" tabindex="-1" hidden class="refusal">
  <h2 id="compose-refusal-heading">Not created</h2>
  <p id="compose-refusal-message"></p>
  <ul id="compose-refusal-problems"></ul>
</div>

<section aria-labelledby="new-heading">
  <h2 id="new-heading">New content</h2>
  @if ($rootModules === [])
  <p>No widget with a form schema is installed, so there is nothing to start new content from.</p>
  @else
  <form data-op="create">
    <label>Title <input type="text" name="title" maxlength="200" autocomplete="off"></label>
    <label>Starts with
      <select name="module">
        @foreach ($rootModules as $module)
        <option value="{{ $module['path'] }}">{{ $module['title'] }}</option>
        @endforeach
      </select>
    </label>
    <button type="submit">Create content</button>
  </form>
  @endif
</section>

<section aria-labelledby="list-heading">
  <h2 id="list-heading">Content</h2>
  @if ($contents === [])
  <p>No content yet.</p>
  @else
  <ul id="content-list">
    @foreach ($contents as $content)
    <li data-content-id="{{ $content['publicId'] }}">
      <a href="{{ $content['url'] }}">{{ $content['title'] }}</a>
      (<code>{{ $content['publicId'] }}</code>):
      {{ $content['published'] }} published widget(s)@if ($content['pending']), with unpublished changes @endif
      <form data-op="create">
        <input type="hidden" name="copyOf" value="{{ $content['publicId'] }}">
        <label>Title of the copy <input type="text" name="title" value="Copy of {{ $content['title'] }}" maxlength="200" autocomplete="off"></label>
        <button type="submit">Copy<span class="visually-hidden"> {{ $content['title'] }}</span></button>
      </form>
    </li>
    @endforeach
  </ul>
  @endif
</section>

<noscript><p>Creating content needs JavaScript.</p></noscript>
<script type="application/json" id="grout-compose-data">@json($data)</script>
<script type="module" src="{{ $indexScript }}" integrity="{{ $indexIntegrity }}"></script>
</main>
@endsection
