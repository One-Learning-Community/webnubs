@if ($withMap)
@include('webnubs::partials.import-map', ['importMap' => $data->importMap(), 'nonce' => $data->nonce()])
@endif
