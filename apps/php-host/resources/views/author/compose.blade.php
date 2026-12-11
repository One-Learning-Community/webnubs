@extends('layouts.app')

@section('title', 'Compose '.$content->title)

{{--
  One content instance's widget list (quick task 260928-g4h). It lists the AUTHORING COPY (the
  draft when one exists); learners see the published copy until Publish.

  Every author value (title, widgetId, module title) goes through the escaping double-brace
  echo, in text and in attributes. The data block is inert JSON read with textContent (@json
  escapes <, >, & and quotes). One module script, compose.js, with its integrity, after the render
  path's own import map, nonced: Publish imports the runtime viewer to ask each widget about its
  config before posting (LIFECYCLE-031).
--}}
@push('head')
<script type="importmap" nonce="{{ $cspNonce }}">@json($importMap)</script>
<style nonce="{{ $cspNonce }}">
  .disclaimer { border: 1px solid #c90; background: #fff8e6; padding: .5rem .75rem; }
  .refusal { border: 2px solid #c44; background: #fdf0f0; padding: .5rem .75rem; margin: 1rem 0; }
  .refusal:focus, [data-focus-target]:focus, h1:focus, h2:focus { outline: 3px solid #1a4fa0; outline-offset: 2px; }
  .visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
  #widget-list > li { border: 1px solid #ccc; padding: .25rem .75rem .75rem; margin: .5rem 0; }
  #widget-list h3 { margin: .5rem 0 .25rem; font-size: 1.05rem; }
  .controls { display: flex; flex-wrap: wrap; gap: .5rem; align-items: flex-start; }
  .warning { font-size: 14px; color: #6b4a00; }
</style>
@endpush

@section('body')
<main>
<h1 id="compose-heading" tabindex="-1">Compose {{ $content->title }}</h1>
<p class="disclaimer">
  This is an <strong>unauthenticated local authoring surface</strong>: anyone who can reach this
  host can change this content through it. It is on because <code>grout.authoring.enabled</code>
  is true, which by default means only when APP_ENV is <code>local</code>. There is no
  multi-author concurrency: the last write wins. Changes are saved as unpublished until you
  publish them. Asset picking, import and export are unavailable here.
</p>
<p><a href="{{ route('author.index') }}">All content</a></p>

<div id="compose-refusal" tabindex="-1" hidden class="refusal">
  <h2 id="compose-refusal-heading">Not saved</h2>
  <p id="compose-refusal-message"></p>
  <ul id="compose-refusal-problems"></ul>
</div>

<section aria-labelledby="publish-heading">
  <h2 id="publish-heading" tabindex="-1">Publish</h2>
  @if ($hasDraft)
  <p>This content has unpublished changes. Learners see the published version until you publish.</p>
  <div class="controls">
    <button type="button" data-op="publish">Publish</button>
    <button type="button" data-op="discard">Discard unpublished changes</button>
  </div>
  @else
  <p>Everything listed here is published.</p>
  @endif
  <p><a href="{{ route('content.show', $content) }}">Open the content page</a> (what learners see).</p>
</section>

<section aria-labelledby="widgets-heading">
  <h2 id="widgets-heading" tabindex="-1">Widgets</h2>
  @if ($items === [])
  <p>No widgets yet. Add one below.</p>
  @else
  <ol id="widget-list">
    @foreach ($items as $item)
    <li data-widget-id="{{ $item['widgetId'] }}">
      <h3 tabindex="-1" data-focus-target>{{ $item['widgetId'] }} (position {{ $item['position'] }} of {{ $item['count'] }})</h3>
      <p>{{ $item['moduleTitle'] }} (<code>{{ $item['modulePath'] }}</code>)</p>
      @if ($item['placement'] !== null)
      <p>In container {{ $item['placement']['container'] }}, slot "{{ $item['placement']['slot'] }}" (its position in this list does not change where it appears).</p>
      @endif
      @if ($item['containerUrl'] !== null)
      <p>A container holding {{ $item['slotCount'] }} {{ $item['slotCount'] === 1 ? 'slot' : 'slots' }}. <a href="{{ $item['containerUrl'] }}">Edit container<span class="visually-hidden"> {{ $item['widgetId'] }}</span></a></p>
      @endif
      @if ($item['editUrl'] !== null)
      <p><a href="{{ $item['editUrl'] }}">Edit config<span class="visually-hidden"> of {{ $item['widgetId'] }}</span></a></p>
      @else
      <p>This module ships no form schema, so it offers no editor here (FORM-001).</p>
      @endif
      <p>{{ $item['learners'] }} {{ $item['learners'] === 1 ? 'learner has' : 'learners have' }} stored state for this widget.</p>
      {{-- A control that can do nothing is not offered; the server still refuses the boundary. --}}
      <div class="controls">
        @if ($item['position'] > 1)
        <button type="button" data-op="move" data-direction="up">Move up<span class="visually-hidden"> {{ $item['widgetId'] }}</span></button>
        @endif
        @if ($item['position'] < $item['count'])
        <button type="button" data-op="move" data-direction="down">Move down<span class="visually-hidden"> {{ $item['widgetId'] }}</span></button>
        @endif
        <button type="button" data-op="duplicate">Duplicate<span class="visually-hidden"> {{ $item['widgetId'] }}</span></button>
        <button type="button" data-op="remove">Remove<span class="visually-hidden"> {{ $item['widgetId'] }}</span></button>
      </div>
      <p class="warning">Removing a widget keeps any learner state stored for it. That state is not deleted, and it stays listed on the operator page as belonging to a removed widget. Discard undoes a removal until you publish.</p>
      <details>
        <summary>Rename<span class="visually-hidden"> {{ $item['widgetId'] }}</span></summary>
        <form data-op="rename">
          <p class="warning">Stored learner state is keyed by this id (ENVELOPE-011). After a rename, state stored under the old id will no longer be found by this widget; it stays stored, and the operator page lists it.</p>
          <p><label>New widget id <input type="text" name="newWidgetId" value="{{ $item['widgetId'] }}" maxlength="100" autocomplete="off" spellcheck="false"></label></p>
          <button type="submit">Rename<span class="visually-hidden"> {{ $item['widgetId'] }}</span></button>
        </form>
      </details>
    </li>
    @endforeach
  </ol>
  @endif
</section>

<section aria-labelledby="add-heading">
  <h2 id="add-heading">Add a widget</h2>
  <form data-op="add">
    <p>
      <label>Module
        <select name="module">
          @foreach ($leafModules as $module)
          <option value="{{ $module['path'] }}">{{ $module['title'] }} ({{ $module['path'] }})</option>
          @endforeach
        </select>
      </label>
    </p>
    <p><label>Name (optional; the widget's id is made from it) <input type="text" name="name" maxlength="200" autocomplete="off"></label></p>
    <button type="submit">Add widget</button>
  </form>
  @if ($unauthorableModules !== [])
  <p>Not offered: {{ collect($unauthorableModules)->map(fn ($m) => "{$m['title']} ({$m['path']})")->join(', ') }}. {{ count($unauthorableModules) === 1 ? 'It was' : 'They were' }} installed without an authoring form, so {{ count($unauthorableModules) === 1 ? 'it' : 'they' }} can't be configured here.</p>
  @endif
</section>

<section aria-labelledby="add-container-heading">
  <h2 id="add-container-heading">Add a container</h2>
  @if ($containerModules === [])
  <p>No installed module declares slots in its element manifest, so none can hold other widgets.</p>
  @else
  <p>A container holds other widgets of this content in named, labelled slots. Choose both of its policies; there is no default (ENVELOPE-033, ENVELOPE-034). After adding it, fill its slots in its editor.</p>
  <form data-op="add" data-container>
    <p>
      <label>Container module
        <select name="module">
          @foreach ($containerModules as $module)
          <option value="{{ $module['path'] }}">{{ $module['title'] }} ({{ $module['path'] }})</option>
          @endforeach
        </select>
      </label>
    </p>
    <p><label>Container name (optional; its id is made from it) <input type="text" name="name" maxlength="200" autocomplete="off"></label></p>
    <p>
      <label>Aggregation policy
        <select name="aggregationPolicy">
          <option value="">Choose…</option>
          @foreach ($aggregationPolicies as $policy)
          <option value="{{ $policy }}">{{ $policy }}</option>
          @endforeach
        </select>
      </label>
      <label>Unattempted-child policy
        <select name="unattemptedChildPolicy">
          <option value="">Choose…</option>
          @foreach ($unattemptedPolicies as $policy)
          <option value="{{ $policy }}">{{ $policy }}</option>
          @endforeach
        </select>
      </label>
    </p>
    <button type="submit">Add container</button>
  </form>
  @endif
</section>

<noscript><p>Composing content needs JavaScript: every operation on this page is sent as JSON.</p></noscript>
<script type="application/json" id="grout-compose-data">@json($data)</script>
<script type="module" src="{{ $composeScript }}" integrity="{{ $composeIntegrity }}"></script>
</main>
@endsection
