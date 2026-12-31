# Get started

This page takes a Laravel app you already have and puts one working question on a page. The
learner's answer is saved in your database, so it's still there after a reload.

## What you need

- PHP 8.5 and Laravel 13.
- Node, on the machine you develop on. You use it once, to download two packages. The server that
  runs your app doesn't need it.
- An address for your app that starts with `https://`, or one on `localhost`.

::: warning A plain http address won't work
If you open your app at something like `http://my-app.test`, turn on https for it first. With
Laravel Herd that's `herd secure my-app`, and with Valet it's `valet secure my-app`. The part that
loads widgets refuses plain `http` everywhere except `localhost`.
:::

The rest of this page uses `http://localhost:8000`, which is what `php artisan serve` gives you. If
yours is different, use your own address wherever you see it.

## 1. Install the package

```sh walkthrough
composer require webnubs/laravel
php artisan migrate
```

The migration adds the tables for installed widgets and for learners' answers.

## 2. Make its files reachable

Browsers load widgets from your app's public storage, so that folder needs its link:

```sh walkthrough
php artisan storage:link
```

Then set `APP_URL` in your `.env` to the exact address you open your app at, port included. The
page uses it to say where the widgets are.

```ini walkthrough
APP_URL=http://localhost:8000
```

## 3. Turn on the routes

Create `config/webnubs.php`:

<<< @/walkthrough/get-started/config/webnubs.php

## 4. Install the shared code

Every widget on a page shares one copy of the code they have in common, called the runtime. A second
package, the player, starts the widgets. Download both with npm, then hand them to your app:

```sh walkthrough
npm install @webnubs/host-runtime @webnubs/player
php artisan webnubs:runtime --from-package=node_modules/@webnubs/host-runtime
php artisan webnubs:player --from-package=node_modules/@webnubs/player
```

## 5. Install a widget

```sh walkthrough
php artisan webnubs:install --package=@webnubs/widget-true-false
```

A widget is code that will run in your learners' browsers, so the command shows you what it found
and asks before it installs anything. Answer `yes`.

## 6. Write some content

Content has an id, and your app decides what each id means. Here there is one, `lesson-1`, written
out in a class. In a real app it would come from your database.

Create `app/Grout/LessonContent.php`:

<<< @/walkthrough/get-started/app/Grout/LessonContent.php

`widgets` lists what to show, and `config` holds one widget's settings.
[The page for each widget](/widgets/) lists the settings it takes.

## 7. Tell the package about your app

The package asks your app two questions: what does this content id mean, and who is the learner? Your
class answers the first. For the second, the package has an answer to start with, which gives each
browser session its own learner. Add the highlighted lines to `app/Providers/AppServiceProvider.php`:

<<< @/walkthrough/get-started/app/Providers/AppServiceProvider.php{5,7-9,15-16}

A learner's answers last as long as their session. When your learners sign in, write your own
`LearnerResolver` that returns something fixed for each user, such as their id.

## 8. Add the page

Create `resources/views/lesson.blade.php`. The first component goes in the page's head, and the
second goes where the question should appear:

<<< @/walkthrough/get-started/resources/views/lesson.blade.php

Then add its route to `routes/web.php`:

<<< @/walkthrough/get-started/routes/web.php{4,10}

The middleware sends the security policy that lets the page run widgets and nothing else.

## 9. Try it

```sh
php artisan serve
```

Open `http://localhost:8000/lesson`. You should see the statement, with True and False beneath it.
Choose one, press **Check answer**, and reload the page. Your answer is still there.

The small line that says `mounted 1 of 1 widget(s)` is the player's own report. Leave it while you're
setting up, because it's also where problems show. Later you can hide it with a rule in your app's
stylesheet: `[data-grout-status][data-ok='true'] { display: none; }`.

That's the whole path: a widget you approved, content your app owns, and an answer in your database,
in the table `webnubs_learner_states`.

## If it doesn't work

Look at the page first, then at the browser's console.

### `boot failed: boot.js did not load (integrity or network)`

The browser couldn't fetch the files in your public storage. Check these in order:

- `APP_URL` in `.env` must be exactly the address in your browser. `php artisan serve` moves to port
  8001 when 8000 is busy, and `127.0.0.1` is a different address from `localhost`, even though both
  open your app.
- The link has to be there. Run `php artisan storage:link` again.
- If you cache your config, run `php artisan config:clear` after you change `.env`.

### `mounted 0 of 1 widget(s)`

The console says why. If it says the address "resolves to the http scheme", you're on a plain `http`
address. Use `https`, or `localhost`.

### `boot failed: Failed to resolve module specifier '@webnubs/viewer'`

The page has a security policy that blocks the widgets' import map. Check that the route has the
`PlayerPolicyHeader` middleware. If your app already sets a `Content-Security-Policy` header of its
own, [add the package's rules to it](https://github.com/One-Learning-Community/webnubs/blob/main/php/laravel/README.md#the-content-security-policy).

### `Route [webnubs.state.show] not defined.`

The package's routes are off. Check `config/webnubs.php` from step 3, then run
`php artisan config:clear` and `php artisan route:clear`.

### An error page

Laravel's error page looks unstyled here, because the lesson's security policy covers it too. The
message is still at the top:

| The message starts                               | What to do                                     |
| ------------------------------------------------ | ---------------------------------------------- |
| `No runtime is installed`                        | Run the `webnubs:runtime` command from step 4. |
| `No player is installed`                         | Run the `webnubs:player` command from step 4.  |
| `The true or false widget is not installed yet.` | Run step 5, and answer `yes`.                  |
| `webnubs/laravel has no default ContentResolver` | Add the lines from step 7.                     |

### Something else

[Open an issue](https://github.com/One-Learning-Community/webnubs/issues). Say what you did, what the
page and the console showed, and which versions you have: `php artisan --version` and
`composer show webnubs/laravel`.

## Next

- [Pick another widget](/widgets/) and install it. Then add an entry for it to the `widgets` list in
  `LessonContent`, with its own `widgetId`. Look the new widget up by its own package name, as the
  class does for true or false, and use that for the entry's `module`. The widget's page has the
  `config` and `configVersion` to start from.
- [The package's reference](https://github.com/One-Learning-Community/webnubs/blob/main/php/laravel/README.md)
  has every setting and command.
