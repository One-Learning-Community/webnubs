@extends('layouts.app')

@section('title', 'Operator view: '.$content->title)

{{--
  Every dynamic value on this page is learner- or widget-controlled and goes through the
  escaping double-brace echo. The page is also under the Grout CSP.
--}}
@push('head')
<style nonce="{{ $cspNonce }}">
  table { border-collapse: collapse; width: 100%; margin: .5rem 0 1.5rem; font-size: 14px; }
  th, td { border: 1px solid #ccc; padding: .3rem .5rem; text-align: left; vertical-align: top; }
  pre { margin: 0; font: 12px/1.4 ui-monospace, monospace; white-space: pre-wrap; word-break: break-all; }
  .disclaimer { border: 1px solid #c90; background: #fff8e6; padding: .5rem .75rem; }
</style>
@endpush

@section('body')
<h1>Operator view: {{ $content->title }}</h1>

<p class="disclaimer">This is a single-learner debug view, not an access-controlled operator console. It shows only what this browser session's anonymous learner has stored. There is no authentication, and there is no view across learners.</p>

<p><a href="{{ route('content.show', $content) }}">Back to {{ $content->title }}</a></p>

<h2>Widget substrates</h2>
<p>The version range this host publishes for each widget substrate it supplies (MODULE-003), and the versions at both ends of it that the conformance suite ran against (MODULE-004).</p>
<table>
  <thead><tr><th>Substrate</th><th>Published range</th><th>Lowest tested</th><th>Highest tested</th></tr></thead>
  <tbody>
  @foreach ($substrates as $substrate)
    <tr data-substrate="{{ $substrate['specifier'] }}">
      <td>{{ $substrate['specifier'] }}</td>
      <td>{{ $substrate['range'] }}</td>
      <td>{{ $substrate['lowest'] }}</td>
      <td>{{ $substrate['highest'] }}</td>
    </tr>
  @endforeach
  </tbody>
</table>

<h2>Learner state</h2>
<p>Whole attempt: <strong>{{ $summary['totalBytes'] }}</strong> of {{ $summary['capacityBytes'] }} bytes ({{ $summary['capacityProvenance'] }})</p>
@if ($summary['hostRecordBytes'] !== null)
<p>The viewer's own record of what it observed, so a container's score and gates survive a reload: <span data-host-record-bytes="{{ $summary['hostRecordBytes'] }}">{{ $summary['hostRecordBytes'] }}</span> bytes, counted in the whole attempt above.</p>
@endif
@if ($summary['rows'] === [])
<p>Nothing stored for this session's learner.</p>
@else
<table>
  <thead><tr><th>Widget</th><th>Bytes</th><th>Stored value</th></tr></thead>
  <tbody>
  @foreach ($summary['rows'] as $row)
    {{-- A row whose widget the PUBLISHED content no longer carries: kept, never deleted (quick task
         260928-g4h, L6), and still counted in the whole-attempt total above (R12). --}}
    @if ($content->hasWidget($row['widgetId']))
    <tr>
      <td>{{ $row['widgetId'] }}</td>
    @else
    <tr data-removed-widget>
      <td>{{ $row['widgetId'] }}<br><small>This widget is no longer in this content. Its stored state is kept, not deleted, and it still counts toward the whole-attempt total.</small></td>
    @endif
      <td data-value-bytes="{{ $row['valueBytes'] }}">{{ $row['valueBytes'] }}</td>
      <td><pre>{{ $row['value'] }}</pre></td>
    </tr>
  @endforeach
  </tbody>
</table>
@endif

@php($containers = $content->containers())
@if ($containers !== [])
<h2>Containers</h2>
{{--
  Every value in this section is author-controlled content. Strings go through the escaping
  echo; anything else is JSON-encoded first and then escaped.
--}}
@php($storedBytes = array_column($summary['rows'], 'valueBytes', 'widgetId'))
@php($show = fn (array $c, string $key) => ! array_key_exists($key, $c) ? 'absent' : (is_string($c[$key]) ? $c[$key] : json_encode($c[$key], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR)))
<p>The container stores no learner state of its own (CONTAINER-022). Each child's state is stored under the child's own widget id, and is listed above. The viewer computes the container's aggregate in the learner's browser and reports it to this host through its onResult, after saving its own record; the latest report is shown under each container.</p>
@foreach ($containers as $container)
<h3>{{ $container['widgetId'] ?? '—' }}</h3>
<p>Aggregation policy: <code>{{ $show($container, 'aggregationPolicy') }}</code>. Unattempted-child policy: <code>{{ $show($container, 'unattemptedChildPolicy') }}</code>.</p>
@php($reported = $summary['results'][$container['widgetId'] ?? ''] ?? null)
@if ($reported === null)
<p>Reported result: nothing reported yet.</p>
@else
{{-- Absent is a real value and is never shown as 0% (CONTAINER-015). --}}
<p @if ($reported->score_state === 'scored') data-reported-score="{{ rtrim(rtrim((string) $reported->score_value, '0'), '.') }}" @endif>Reported result: {{ $reported->score_state === 'scored' ? round(((float) $reported->score_value) * 100, 1).'%' : 'absent' }}{{ $reported->ungradable ? ', ungradable' : '' }} (attempted {{ $reported->attempted ? 'yes' : 'no' }}, responded {{ $reported->responded ? 'yes' : 'no' }}, complete {{ $reported->complete ? 'yes' : 'no' }}).</p>
@endif
<table>
  <thead><tr><th>Slot</th><th>Label</th><th>Child widget</th><th>Child's stored state</th></tr></thead>
  <tbody>
  @foreach ($container['slots'] as $slot)
    <tr data-slot-row><td>{{ $slot['slotId'] ?? '—' }}</td><td>{{ $slot['label'] ?? '—' }}</td><td>{{ $slot['childWidgetId'] ?? '—' }}</td>@if ($slot['childWidgetId'] === null)<td>—</td>@elseif (array_key_exists($slot['childWidgetId'], $storedBytes))<td data-child-bytes="{{ $storedBytes[$slot['childWidgetId']] }}">{{ $storedBytes[$slot['childWidgetId']] }} bytes</td>@else<td>nothing stored</td>@endif</tr>
  @endforeach
  </tbody>
</table>
@if (($container['gates'] ?? null) === null)
<p>Gates: none</p>
@else
<p>Gates:</p>
<pre>{{ $show($container, 'gates') }}</pre>
@endif
@endforeach
@endif

<h2>Events (last 50, newest first)</h2>
@if ($summary['events']->isEmpty())
<p>No events recorded for this session's learner.</p>
@else
<table>
  <thead><tr><th>Time</th><th>Widget</th><th>Verb</th><th>Event</th></tr></thead>
  <tbody>
  @foreach ($summary['events'] as $event)
    <tr data-event-row>
      <td>{{ $event->created_at?->toDateTimeString() }}</td>
      <td>{{ $event->widget_id ?? '—' }}</td>
      <td>{{ $event->verb }}</td>
      <td><pre>{{ $event->event }}</pre></td>
    </tr>
  @endforeach
  </tbody>
</table>
@endif

<h2>Incidents (newest first)</h2>
@if ($summary['incidents']->isEmpty())
<p>No refused writes or discards for this session's learner.</p>
@else
<table>
  <thead><tr><th>Time</th><th>Widget</th><th>Kind</th><th>Code or reason</th><th>Source</th><th>Detail</th></tr></thead>
  <tbody>
  @foreach ($summary['incidents'] as $incident)
    <tr>
      <td>{{ $incident->created_at?->toDateTimeString() }}</td>
      <td>{{ $incident->widget_id }}</td>
      <td>{{ $incident->kind }}</td>
      <td>{{ $incident->code ?? $incident->reason }}</td>
      <td>{{ match (true) {
        $incident->source === \WebNubs\Laravel\Delivery\Models\StateIncident::CLIENT_REPORTED => "client-reported: the viewer in the learner's browser refused this write, and the server never received it",
        $incident->kind === \WebNubs\Laravel\Delivery\Models\StateIncident::DISCARDED => 'reported by the widget',
        default => 'observed by this server',
      } }}</td>
      <td><pre>{{ $incident->detail === null ? '—' : json_encode($incident->detail, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) }}</pre></td>
    </tr>
  @endforeach
  </tbody>
</table>
@endif
@endsection
