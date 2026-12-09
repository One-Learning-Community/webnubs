{{-- The framed content page: sandboxed, opaque origin, reaching the host only through the port
     grout-embed.js hands it. No token and no persistence endpoints appear here. --}}
<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{ $content->title }}</title>
<style nonce="{{ $nonce }}">
  html, body { margin: 0; overflow: hidden; }
  .grout-clip { position: absolute; inline-size: 1px; block-size: 1px; margin: -1px; padding: 0; border: 0;
                overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
<script type="importmap" nonce="{{ $nonce }}">@json($importMap)</script>
</head>
<body>
<main tabindex="-1">
<h1 class="grout-clip">{{ $content->title }}</h1>
<p id="status" class="grout-clip">booting…</p>
<div id="viewer"></div>
<span id="grout-end" tabindex="-1"></span>
</main>
<script type="application/json" id="grout-data">@json($viewer)</script>
@include('content.partials.boot-failure', ['src' => $bootUrl, 'file' => 'frame-boot.js'])
<script type="module" nonce="{{ $nonce }}" src="{{ $bootUrl }}" integrity="{{ $bootIntegrity }}"></script>
</body>
</html>
