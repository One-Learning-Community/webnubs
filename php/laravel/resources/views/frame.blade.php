{{-- The framed content page: sandboxed, opaque origin, reaching the host only through the port
     grout-embed.js hands it. No token and no endpoint appear here. --}}
<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{ $title }}</title>
<style nonce="{{ $frame['nonce'] }}">
  html, body { margin: 0; overflow: hidden; }
  .grout-clip { position: absolute; inline-size: 1px; block-size: 1px; margin: -1px; padding: 0; border: 0;
                overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
@include('webnubs::partials.import-map', ['importMap' => $frame['importMap'], 'nonce' => $frame['nonce']])
</head>
<body>
<main tabindex="-1">
<h1 class="grout-clip">{{ $title }}</h1>
<div data-grout-placement>
  <script type="application/json" data-grout-data>{!! $json !!}</script>
  <p data-grout-status class="grout-clip">booting…</p>
  <div data-grout-viewer></div>
</div>
<span id="grout-end" tabindex="-1"></span>
</main>
@include('webnubs::partials.boot-failure', ['nonce' => $frame['nonce'], 'src' => $frame['bootUrl'], 'file' => 'frame-boot.js'])
<script type="module" nonce="{{ $frame['nonce'] }}" src="{{ $frame['bootUrl'] }}" integrity="{{ $frame['bootIntegrity'] }}"></script>
</body>
</html>
