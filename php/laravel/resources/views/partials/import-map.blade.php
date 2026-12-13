{{--
  The import map is an inline script and needs the response's CSP nonce, or the browser drops it
  silently. @json escapes <, >, & and quotes, so nothing in the map can close the element early.
--}}
<script type="importmap" nonce="{{ $nonce }}">@json($importMap)</script>
