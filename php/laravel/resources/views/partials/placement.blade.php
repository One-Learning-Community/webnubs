@if ($placement->block === null)
<div data-grout-placement data-grout-refused>
  <p data-grout-status data-ok="false">{{ $placement->message }}</p>
</div>
@else
<div data-grout-placement>
  <script type="application/json" data-grout-data>{!! $placement->json() !!}</script>
  <p data-grout-status>booting…</p>
  <div data-grout-viewer></div>
</div>
@endif
