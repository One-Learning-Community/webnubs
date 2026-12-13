@if ($withMap)
@include('webnubs::partials.import-map', ['importMap' => $data->importMap(), 'nonce' => $data->nonce()])
@endif
@foreach ($data->placements() as $placement)
@include('webnubs::partials.placement', ['placement' => $placement])
@endforeach
@include('webnubs::partials.boot-failure', ['nonce' => $data->nonce(), 'src' => $data->bootUrl(), 'file' => 'boot.js'])
<script type="module" nonce="{{ $data->nonce() }}" src="{{ $data->bootUrl() }}" integrity="{{ $data->bootIntegrity() }}"></script>
