{{--
  A module script whose own bytes fail integrity (or that fails to load at all) never runs, so its
  try/catch cannot report it. The element still receives an `error` event, which does not bubble,
  so this listens in the capture phase on the document and keys on the script's src. Place it
  BEFORE the module script. Classic and nonced; it reads no page data and builds no markup.
--}}
<script nonce="{{ $nonce }}">
document.addEventListener('error', (event) => {
  if (!(event.target instanceof HTMLScriptElement) || event.target.src !== @json($src)) return;
  const message = @json("boot failed: {$file} did not load (integrity or network)");
  for (const status of document.querySelectorAll('[data-grout-status]')) {
    status.textContent = message;
    status.dataset.ok = 'false';
  }
}, true);
</script>
