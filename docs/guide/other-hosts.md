# Not using Laravel?

The widgets don't depend on Laravel. Any app that can serve files and write JSON into a page can
show them. There's no ready-made package for other platforms yet, so this page lists what yours
would have to do. It isn't a walkthrough.

## What your app has to do

1. **Serve the shared code.** Every widget on a page shares one copy of Lit and a few other modules.
   They come ready built in `@webnubs/host-runtime`. Copy its `dist` folder somewhere your pages can
   reach, and read `runtime.json` to write the page's import map.
2. **Serve the player.** `@webnubs/player` is the script that finds each piece of content on the page
   and starts it. Copy its `dist` folder too. `player.json` says what to put on the page.
3. **Install widgets.** Get a widget's files, check them against a hash you decided to trust, and
   serve them from an address that never changes. The page tells the viewer which hash to expect, and
   the viewer refuses a file that doesn't match.
4. **Check content before you store it.** Each widget ships a form schema that says what its settings
   may be. Check content against it when an author saves.
5. **Write the page.** One import map, one script, and a block of JSON for each piece of content.
6. **Keep learners' answers.** The player saves and loads each widget's state over HTTP with a token
   you issue. Your app stores it.

Two rules catch people out. The page has to be on `https` or on `localhost`: the viewer refuses
plain `http` anywhere else. And the page needs exactly one import map.

## Where the details are

- [The runtime's README](https://github.com/One-Learning-Community/webnubs/blob/main/packages/host-runtime/README.md)
  explains `runtime.json`.
- [The player's README](https://github.com/One-Learning-Community/webnubs/blob/main/packages/player/README.md)
  has the exact markup and JSON for a page, and the requests your app has to answer.
- [The Grout specification](https://github.com/One-Learning-Community/webnubs/tree/main/spec) says what
  a host must do. [The conformance suite](https://github.com/One-Learning-Community/webnubs/blob/main/packages/conformance/README.md)
  can test one. It isn't on npm yet, so run it from a checkout of the repository.
- [The Laravel package](https://github.com/One-Learning-Community/webnubs/tree/main/php/laravel) is a
  complete host you can read alongside.
