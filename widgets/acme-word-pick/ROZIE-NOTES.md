# Using Rozie to write WebNubs widgets: what we tried, what got in the way, what would help

## Update, 16 December 2026: Rozie 0.14, and Solid only

After reading the first version of these notes, we decided that Solid is the right target for
nubs written in Rozie. The Lit build was removed from the spike. Its problems are still recorded
below, in case anyone wants to revisit it.

Rozie 0.14 then fixed every Solid problem in the list, so `acme-word-pick` now uses Rozie 0.14:

- **Styles now go into the widget's shadow root.** The build passes
  `solid: { styleTarget: 'root' }`. The view's `<style>` block lands in the nub's own shadow root
  as an adopted stylesheet, and nothing is added to the page's `<head>`. The look of the passage,
  the words and the Check button now lives in `WordPick.rozie`. `styles.css` only styles the
  outer box and the prompt. Two tests check this: one that the head gains no `<style>`, and one
  that a rule from the `.rozie` file reaches the words. This was problem 6.
- **No more type file in `src/`.** The build passes `sidecar: false`, so the `.d.rozie.ts` file
  isn't written. We removed its `.gitignore`, ESLint and Prettier entries. This was problem 8.
- **Enter in an `r-keynav` group** is now left to the browser when there's no
  `@keynav-commit`. We bind `@keynav-commit` anyway, so nothing changed for us. This was
  problem 10.
- **Importing a `.rozie` file from another package** now works (problem 9). We don't need it
  any more, because the Lit build that used it is gone.

**Found in grout-host, not by the tests: every mouse click toggled a word twice.** When a
group binds `@keynav-commit`, `r-keynav` treats a real pointer press on an item as a commit. Our
button also had `@click`, so a mouse click ran the toggle twice and the word ended up unpicked.
The tests missed it because a script's `.click()` fires no pointer events. Since 0.14 no longer
swallows Enter, we removed `@keynav-commit`. The button's own click is now the one path for
the mouse, Enter, Space and assistive technology. Two new tests click with real pointer events.
Rozie's docs should say that `@keynav-commit` also fires on a pointer press, so it shouldn't
sit beside an `@click` that does the same thing.

We still pre-bundle `@rozie/runtime-solid` in the test config (problem 7). That one is about
Vite, not Rozie.

One change on our side came with this. The kit's check that `tokens.json` lists every custom
property a widget's CSS reads only looked at `.css` files. It now also reads the `<style>` blocks
in `.rozie` files under `src/`.

Results with 0.14: 30 behaviour tests pass from a cold cache, twice in a row. Conformance passes
in Chromium, Firefox and WebKit, plain and isolated, and so do the packaging and accessibility
checks. Two builds are byte-for-byte identical. The bundle is 70.2 kB, or 19.5 kB gzipped. That
is about 1 kB gzipped more than before, mostly the new styles.

## Update, later on 16 December: the whole nub in Rozie

In the spike only the view was in Rozie. The state, scoring and telemetry were hand-written Solid
in `index.jsx`, which is the part Rozie should make safe. So widget-base gained a shared bridge,
`defineRozieWidget()` in `@webnubs/widget-base/rozie`, and acme-word-pick moved onto it.

- `WordPick.rozie` is now the whole nub. It gets `config`, `text`, a two-way `state`,
  `reducedMotion` and `contrast` as props.
- It reports through events: `record`, `announce`, `finish` and `focus`.
- Writing `$model.state` saves, and the first write begins the attempt.
- `src/index.js` is 37 lines of declaration. There's no `createSignal` anywhere.
- `new-nub --framework rozie` now generates a nub built the same way.

Three things about Rozie came out of this, for its own list:

1. **`<components>` can't name a `.rozie` file in another workspace package.** Rozie reads a
   package path there as a separately published compiled package (`@webnubs/markdown-dom-solid`),
   and a component imported in `<script>` can't be used as a template tag (ROZ920). We work around
   it with an `@/markdown-dom` alias, which Rozie leaves to the bundler. A Rozie option, or
   resolving package paths through the bundler as script imports now do, would remove the alias.
2. **A loop keyed by its own value imports `@solid-primitives/keyed`** on the Solid target. A
   consumer without that package fails to build. Keying by index avoids it, with a ROZ301
   warning.
3. **`@keynav-commit` fires on `pointerdown`**, not on `click`, as described above. The
   template's comment tells authors not to bind it next to `@click`.

Everything below is the original write-up, against Rozie 0.13.1.

## What we're trying to do

WebNubs widgets ("nubs") are custom elements that follow the Grout protocol. A host page
loads a nub's module, gives the element a config, and talks to it through a small set of
services (saving state, recording events, announcing to screen readers). WebNubs already has
two ways to write one:

- **Lit:** a class that extends our `WebNubsElement` base and implements `renderActivity()`.
- **Solid:** a plain Solid component handed to our `defineSolidWidget()` adapter.

In both cases our base code owns the custom element and its shadow root. The widget author
only draws what goes inside it.

We wanted to know whether a nub's view could be written once in a `.rozie` file and compiled
to either framework. That would make Rozie a real authoring path for nubs, which the WebNubs
plan has always promised but nobody had tried.

## What we built

A new nub called `acme-word-pick`. The learner sees a prompt such as "Pick every verb" and a
passage. Every word is a toggle button. The learner picks words, then presses Check, and each
word is marked as correct, missed or wrong.

The whole view lives in one file, `src/WordPick.rozie`: the word buttons, the Check button and
the result line. It uses `r-for`, `r-if`, `$emit`, and `r-keynav` for arrow-key movement
between words. The view knows nothing about Grout. It takes words and labels as props and
emits `toggle` and `check`. Our wrapper code handles state, saving and telemetry.

We compiled that one file two ways:

- `widgets/acme-word-pick` uses Rozie's Solid target inside `defineSolidWidget`.
- `widgets/acme-word-pick-lit` uses Rozie's Lit target inside a `WebNubsElement`.

One set of 27 behaviour tests runs against both builds. Both builds also have to pass our
conformance suite in Chromium, Firefox and WebKit, our packaging checks, and a check that two
builds of the same source are byte-for-byte identical.

We used Rozie 0.13.1 from npm.

## How it went

**Solid worked almost out of the box.** Rozie's Solid output is an ordinary Solid component,
which is exactly what our adapter expects. Rozie's runtime added about 2.5 kB gzipped, mostly
the keyboard handling. The one real problem was styles (see below), and we worked around it by
leaving out the `<style>` block.

**Lit passes too, but only because our build rewrites Rozie's output.** The workarounds sit in
`widgets/acme-word-pick-lit/vite.config.js` and `src/index.js`. A third-party author would never
find them, so as things stand Rozie's Lit target isn't a practical way to write a nub.

Some things were genuinely good:

- The compiler caught both of my mistakes before anything ran. It told me a template needs a
  single root element to pass attributes through. It also told me a prop named `before`
  would clash with a DOM method on the Lit target.
- `r-keynav` gave us a single tab stop with arrow keys, Home and End, and no keyboard code to
  write. Its focus tracking already works inside shadow roots.
- Rozie's Solid `onClick` handlers work inside a shadow root.

## What we ran into

### On the Lit target

1. **The element registers itself as soon as the module is imported.** Rozie's output has
   `@customElement('rozie-word-pick')` on the class. Grout forbids a widget module from
   registering any element while it loads, and the conformance suite fails it for that in
   every browser. The tag name is also fixed and global, so two versions of the same nub on
   one page would collide. Our workaround strips the decorator during the build. The nub then
   registers the element itself the first time it's connected.

2. **The output imports parts of Lit that hosts don't provide.** A Grout host supplies one
   copy of `lit` to every nub on the page. It doesn't supply deeper paths. Rozie's output and
   `@rozie/runtime-lit` import six of them: `lit/decorators.js`, `lit/directives/repeat.js`,
   `lit/directive.js`, `lit/async-directive.js`, `lit/html.js` and
   `lit/directives/style-map.js`. Our workaround bundles those modules into the nub. A small
   resolver plugin then sends any import of Lit's core back to the host's `lit`, so the page
   still ends up with only one copy of Lit.

3. **The output uses decorators, which no browser can run.** It uses TypeScript's legacy
   decorators (`@customElement`, `@property`) with class field initialisers. To work, they
   need `experimentalDecorators` together with `useDefineForClassFields: false`. Otherwise the
   class fields hide Lit's reactive properties. We couldn't set that in a `tsconfig.json`. The
   compiled module's virtual path sits next to the `.rozie` file in another package, so our
   package's tsconfig never applies. Our workaround sets the decorator options directly in the
   Vite config.

4. **The element renders into its own shadow root.** Inside a nub, that means a second shadow
   root nested in ours. That causes two problems:
   - Our stylesheet doesn't reach inside it, so the nub copies its stylesheet into the inner
     shadow root after each render.
   - The protocol's `focus()` reports whether focus actually landed. Our base code checks this
     by looking at the outer shadow root's `activeElement`. From there, a focused word inside
     the inner root looks like the inner element itself, so the check failed. We worked
     around that in the focus target.

5. **It adds a Labs package.** The output uses `@lit-labs/preact-signals` and
   `@preact/signals-core` for `<data>` state. The Lit build ends up 23.7 kB gzipped against
   18.5 kB for Solid. Most of both is a content validator every nub carries, so the gap is
   about 5 kB, and it comes from depending on a Labs package.

### On the Solid target

6. **Styles are injected into the page's `<head>`.** `__rozieInjectStyle` adds a `<style>`
   element to `document.head`. Head styles can't get into a shadow root, so they never reach
   the nub. Worse, they apply to the host page, which a nub mustn't touch.

7. **Vite has to pre-bundle the runtime.** This is really a Vite issue, but anyone using Rozie
   with Solid will hit it, so it's worth a docs note. Vite only discovered
   `@rozie/runtime-solid` partway through the test run. It then re-optimised and loaded a
   second copy of Solid. Rozie's keyboard code was registered with the other copy, so it
   silently never ran. The tests failed every time from a cold cache. Adding
   `@rozie/runtime-solid` to `optimizeDeps.include` fixed it.

### On both targets

8. **Every build writes a `.d.rozie.ts` file into `src/`.** The unplugin writes this type file
   next to the `.rozie` source at the start of every build, and there's no option to turn it
   off. In a repo that lints and formats everything it tracks, that file fails both, so we had
   to untrack it and add it to the ignore lists. It's also a build writing into the source
   tree, which our reproducibility check doesn't like.

9. **A `.rozie` file can't be imported from another package.** The unplugin only handles
   imports whose path ends in `.rozie`, and it resolves them relative to the importing file.
   An import by package name, such as `acme-word-pick/view`, never reaches it. The Lit
   package had to use `../../acme-word-pick/src/WordPick.rozie` instead.

10. **An `r-keynav` trap worth documenting.** `r-keynav` treats Enter as "commit" and calls
    `preventDefault()` on it. If you write the toggle with `@click` and don't add
    `@keynav-commit`, the button's native Enter-to-click never fires, so Enter does nothing.
    Adding `@keynav-commit` fixed it, and a click still toggled exactly once.

## Compiler options that would help

These are suggestions about what we need, not finished designs. The names are placeholders.
Each would replace one of the workarounds above.

### Lit target

- **Don't register the element** (something like `lit: { register: false }`). Export the class
  without `@customElement`, and let the consumer call `customElements.define()` with a name it
  chooses. That fixes problem 1, and it means the name doesn't have to be the fixed global
  `rozie-<name>`.

- **Emit plain JavaScript instead of decorators** (something like `lit: { decorators: false }`).
  Declare reactive properties with `static properties = { … }` and set defaults in the
  constructor. That removes the need for any special decorator settings (problem 3). It also
  drops the `lit/decorators.js` import (part of problem 2). Lit's own docs recommend this style
  for code meant to be copied without a build setup.

- **Import only from `lit`** (something like `lit: { imports: 'lit-only' }`). Keep the emitted
  code, and the parts of `@rozie/runtime-lit` it uses, to what `lit`'s main entry exports. For
  example, render loops with `.map()` instead of the `repeat` directive. Some runtime helpers,
  such as attribute spreading, are Lit directives today, which only exist under `lit/...`
  paths. If those can't be avoided, a list of the exact sub-paths the output needs would let a
  host like ours decide whether to provide them. That fixes problem 2.

- **Render without a shadow root** (something like `lit: { shadow: false }`, emitting
  `createRenderRoot() { return this; }`). The view would then draw straight into the nub's own
  shadow root. Our styles would reach it and focus would work normally (problem 4). This needs
  a styles option (below), because `static styles` only applies to a shadow root.

- **Use plain Lit state instead of signals** (something like `lit: { state: 'lit' }`). Back
  `<data>` with Lit's own reactive properties (`static properties` with `state: true`) instead
  of `@lit-labs/preact-signals`. That drops the Labs dependency and the 5 kB (problem 5).

### Solid target

- **Let the consumer decide where styles go** (something like
  `styles: 'inject' | 'export' | 'none'`).
  - `inject` is today's behaviour.
  - `export` would export the scoped CSS as a string, for example `export const styles`, so a
    shadow-DOM host can adopt it into its own root.
  - Another option is to inject into the component root's `getRootNode()` instead of
    `document.head`. That would put the styles in the shadow root when there is one.

  Either fixes problem 6. The same option would serve the Lit target when it renders
  without a shadow root.

### Unplugin, both targets

- **Turn the type sidecar off, or send it elsewhere** (something like `sidecar: false` or
  `sidecarDir: '…'`). That fixes problem 8.

- **Resolve `.rozie` files through package exports.** When an import doesn't end in `.rozie`,
  ask the bundler to resolve it (`this.resolve`), and take it over if the result is a `.rozie`
  file. That lets one package share its `.rozie` view with another (problem 9).

### Docs only

- Add `@rozie/runtime-<target>` to `optimizeDeps.include` in the Vite setup instructions for
  Solid, and probably for every target (problem 7).
- Note in the `r-keynav` guide that Enter only does something if `@keynav-commit` is set
  (problem 10).

## Which matter most

For WebNubs, in order:

1. Don't register the element.
2. No decorators.
3. Import only from `lit`.
4. A styles option.
5. No shadow root.

With those five, the Lit nub would need no build workarounds at all. With the styles option
alone, the Solid nub could keep its styles in the `.rozie` file. The sidecar and package-export
fixes are smaller conveniences.
