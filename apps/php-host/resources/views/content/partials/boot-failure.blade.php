{{--
  A module script whose own bytes fail integrity (or that fails to load at all) never runs, so its
  try/catch cannot report it (F-102 covers only what it imports). The element still receives an
  `error` event, which does not bubble, so this listens in the capture phase on the document and
  keys on the script's src. It is placed BEFORE the module script, so it is listening before that
  script's fetch can finish. Classic and nonced; it reads no page data and builds no markup.
--}}
<script nonce="{{ $nonce }}">
document.addEventListener('error', (event) => {
  if (!(event.target instanceof HTMLScriptElement) || event.target.src !== @json($src)) return;
  const status = document.getElementById('status');
  if (status === null) return;
  status.textContent = @json("boot failed: {$file} did not load (integrity or network)");
  status.dataset.ok = 'false';
}, true);
</script>
