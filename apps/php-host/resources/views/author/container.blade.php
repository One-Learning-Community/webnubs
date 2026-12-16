@extends('layouts.app')

@section('title', "Edit container {$widgetId}")

{{--
  One container's editor (quick task 260928-g4h, L5): its slots (a child, a label, the order), its
  two policies and its gates. Every author value (title, widgetId, label, slotId) goes through
  the escaping double-brace echo, in text, attributes and <option>s. Inputs use implicit <label>
  wrapping, so a row cloned from a <template> needs no generated id. The server checks the whole
  result on Save (ContentComposer::editContainer); this page decides nothing.
--}}
@push('head')
<style nonce="{{ $cspNonce }}">
  .disclaimer { border: 1px solid #c90; background: #fff8e6; padding: .5rem .75rem; }
  .refusal { border: 2px solid #c44; background: #fdf0f0; padding: .5rem .75rem; margin: 1rem 0; }
  .refusal:focus, h1:focus { outline: 3px solid #1a4fa0; outline-offset: 2px; }
  fieldset { margin: 1rem 0; }
  .rows { padding-left: 1.5rem; }
  .rows > li { border: 1px solid #ccc; padding: .5rem .75rem; margin: .5rem 0; }
  .rows label, fieldset > p > label { display: inline-block; margin: 0 .75rem .25rem 0; }
</style>
@endpush

@section('body')
<main>
<h1 id="container-heading" tabindex="-1">Edit container {{ $widgetId }} in {{ $content->title }}</h1>
<p class="disclaimer">
  This is an <strong>unauthenticated local authoring surface</strong>: anyone who can reach this
  host can change this content through it. There is no multi-author concurrency: the last write
  wins. Changes are saved as unpublished until you publish them on the composition page.
</p>
<p><a href="{{ route('author.compose', $content) }}">Back to the composition page</a></p>

<div id="compose-refusal" tabindex="-1" hidden class="refusal">
  <h2 id="compose-refusal-heading">Not saved</h2>
  <p id="compose-refusal-message"></p>
  <ul id="compose-refusal-problems"></ul>
</div>

<form data-op="container">
  <fieldset>
    <legend>Slots</legend>
    @if ($timed)
    <p>Each slot holds one widget of this content, shown when the video reaches the slot's time (minutes and seconds, like 1:30). Slots are kept in time order when you save. Its label names it for a reader (ENVELOPE-032). A widget can be in one slot of one container.</p>
    @else
    <p>Each slot holds one widget of this content, in the order listed here. Its label names that step for a reader (ENVELOPE-032). A widget can be in one slot of one container.</p>
    @endif
    <ol class="rows" id="slot-rows">
      @foreach ($slots as $slot)
      <li data-slot-row>
        <input type="hidden" name="slotId" value="{{ $slot['slotId'] }}">
        <label>Child widget
          <select name="childWidgetId">
            <option value="">Choose a widget…</option>
            @foreach ($children as $child)
            <option value="{{ $child['widgetId'] }}" @selected($child['widgetId'] === $slot['childWidgetId'])>{{ $child['widgetId'] }}@if ($child['heldBy'] !== null) (in container {{ $child['heldBy'] }})@endif</option>
            @endforeach
          </select>
        </label>
        <label>Label <input type="text" name="label" value="{{ $slot['label'] }}" maxlength="200" autocomplete="off"></label>
        @if ($timed)
        <label>Time <input type="text" name="at" value="{{ $slot['at'] }}" placeholder="m:ss" inputmode="numeric" size="8" autocomplete="off"></label>
        @endif
        <button type="button" data-row="up">Move slot up</button>
        <button type="button" data-row="down">Move slot down</button>
        <button type="button" data-row="remove">Remove slot</button>
      </li>
      @endforeach
    </ol>
    <template id="slot-template">
      <li data-slot-row>
        <label>Child widget
          <select name="childWidgetId">
            <option value="">Choose a widget…</option>
            @foreach ($children as $child)
            <option value="{{ $child['widgetId'] }}">{{ $child['widgetId'] }}@if ($child['heldBy'] !== null) (in container {{ $child['heldBy'] }})@endif</option>
            @endforeach
          </select>
        </label>
        <label>Label <input type="text" name="label" value="" maxlength="200" autocomplete="off"></label>
        @if ($timed)
        <label>Time <input type="text" name="at" value="" placeholder="m:ss" inputmode="numeric" size="8" autocomplete="off"></label>
        @endif
        <button type="button" data-row="up">Move slot up</button>
        <button type="button" data-row="down">Move slot down</button>
        <button type="button" data-row="remove">Remove slot</button>
      </li>
    </template>
    <button type="button" data-row="add" data-template="slot-template" data-rows="slot-rows">Add a slot</button>
  </fieldset>

  <fieldset>
    <legend>Policies</legend>
    <p>Both are the author's choice; there is no default (ENVELOPE-033, ENVELOPE-034).</p>
    <p>
      <label>Aggregation policy
        <select name="aggregationPolicy">
          <option value="">Choose…</option>
          @foreach ($aggregationPolicies as $policy)
          <option value="{{ $policy }}" @selected($policy === $aggregationPolicy)>{{ $policy }}</option>
          @endforeach
        </select>
      </label>
      <label>Unattempted-child policy
        <select name="unattemptedChildPolicy">
          <option value="">Choose…</option>
          @foreach ($unattemptedPolicies as $policy)
          <option value="{{ $policy }}" @selected($policy === $unattemptedChildPolicy)>{{ $policy }}</option>
          @endforeach
        </select>
      </label>
    </p>
  </fieldset>

  @if ($timed)
  <fieldset>
    <legend>Answers</legend>
    <p><label><input type="checkbox" name="requireAnswers" @checked($requireAnswers) @disabled($customGates)> Require answers to continue</label></p>
    <p>When this is on, the video won't play past a slot until the slot before it is complete. Saving writes that as gates, one per slot after the first.</p>
    @if ($customGates)
    <p data-custom-gates>This container has custom gates. Remove them below to use this option instead.</p>
    @endif
  </fieldset>
  @endif

  <fieldset>
    <legend>Gates</legend>
    <p>A gate makes one slot available only when another slot's aspect equals a value (ENVELOPE-035). Gates name saved slots, so save new slots before gating them.</p>
    <ol class="rows" id="gate-rows">
      @foreach ($gates as $gate)
      <li data-gate-row>
        @include('author.partials.gate-row', ['gate' => $gate])
      </li>
      @endforeach
    </ol>
    <template id="gate-template">
      <li data-gate-row>
        @include('author.partials.gate-row', ['gate' => ['slotId' => '', 'observedSlotId' => '', 'aspect' => '', 'equals' => 'true']])
      </li>
    </template>
    <button type="button" data-row="add" data-template="gate-template" data-rows="gate-rows">Add a gate</button>
  </fieldset>

  <button type="submit">Save container</button>
</form>

<noscript><p>Editing a container needs JavaScript: saving sends it as JSON.</p></noscript>
<script type="application/json" id="grout-compose-data">@json($data)</script>
<script type="module" src="{{ $composeScript }}" integrity="{{ $composeIntegrity }}"></script>
</main>
@endsection
