<!doctype html>
{{-- One source for the content language: the viewer reads it from here, and the author page
     resolves its field catalog for the same value (FORM-030). --}}
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>@yield('title') · Grout host</title>
@stack('head')
<style nonce="{{ $cspNonce }}">
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 44rem; margin: 2rem auto; padding: 0 1rem; }
  [data-grout-status] { font: 13px ui-monospace, monospace; padding: .5rem .75rem; border: 1px solid #ccc; }
  [data-grout-status][data-ok="true"] { border-color: #3a7; background: #eff9f4; }
  [data-grout-status][data-ok="false"] { border-color: #c44; background: #fdf0f0; }
</style>
</head>
<body>
@yield('body')
</body>
</html>
