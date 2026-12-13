# webnubs/laravel

A Grout host for Laravel. Grout is an open protocol for interactive learning content: a widget
is a custom element, and a piece of content is plain JSON that says which widgets to show and
with what settings. This package gives a PHP host the checks it runs on that material, with the
same verdicts the browser reaches, and with no Node anywhere on the server.

This is part 1 of the package: **validation**. The widget registry (installing widgets) and
learner delivery (serving them to learners) come next.

## What it checks

There are four checks. Each is a plain class with no state, so you can construct it with `new`
or take it from Laravel's container (the service provider binds each one as a singleton).

| Check | What it decides | Call |
| --- | --- | --- |
| `SettingsCheck` | Whether one widget's settings satisfy the widget's form schema. | `check(mixed $value, object $schema, ?object $metadata = null): SettingsVerdict` |
| `EnvelopeCheck` | Whether a content document's containers hold together: each slot names exactly one other widget, no widget is claimed twice, no container sits inside a container, and each gate names its own container's slots. | `check(mixed $envelope): EnvelopeVerdict` |
| `FormSchemaCheck` | Whether you may install a widget's `form-schema.json`. | `check(string $bytes): FormSchemaVerdict` |
| `NeedsAttention` | Which required fields have no value and no default. You refuse to publish content while any remain. | `derive(mixed $config, mixed $formSchema): list<NeedsAttentionEntry>` |

The classes live under `WebNubs\Laravel\Validation`.

### The settings check in more detail

`SettingsCheck` runs the JSON Schema 2020-12 keywords, then the protocol's own field checks on
top:

- A `url` field must hold an absolute `https` URL.
- An `asset-ref` field must hold an absolute `https` URL. The content's `metadata.assets` must
  also have an entry whose `source` is exactly that URL, which is why you pass the metadata in.
- In a `markdown` or `markdown-inline` field, every link, image and link reference definition
  must point at an absolute `https` URL.

URLs are parsed the way browsers parse them, by PHP 8.5's built-in WHATWG URL parser. Markdown is
parsed by `league/commonmark`, set up with raw HTML and autolinks switched off, the same as the
browser's parser.

### Decode JSON in object mode

Every check expects JSON decoded with `json_decode($text, false)`. That keeps `{}` as an object
(`stdClass`) and `[]` as a list. If you decode into associative arrays, an empty object becomes
an empty array, and a check reading it can't tell the two apart.

The checks never throw on a decoded JSON value, and they never change the value you pass in.

## An example

```php
use WebNubs\Laravel\Validation\NeedsAttention;
use WebNubs\Laravel\Validation\Settings\SettingsCheck;

$schema = json_decode($formSchemaJson, false);
$config = json_decode($request->getContent(), false);

$missing = app(NeedsAttention::class)->derive($config, $schema);
$verdict = app(SettingsCheck::class)->check($config, $schema, $envelope->metadata ?? null);

if ($missing !== [] || ! $verdict->valid) {
    // Each error has a JSON Pointer into the config, and a message.
    return response()->json(['missing' => $missing, 'errors' => $verdict->errors], 422);
}
```

Every refusal carries a JSON Pointer (RFC 6901) to where the problem sits, so you can point the
author at the field. Install refusals also name the requirement in the Grout specification that
the document breaks, such as `FORM-041`.

## How you know it agrees with the browser

The Grout specification publishes shared test cases in `spec/cases/`. Each case is a schema or
document, an input, and the verdict a conformant host must reach. This package's test suite runs
every one of them, and so does the reference JavaScript implementation, so the two can't drift
apart without a test failing. A test also fails if a new case file appears that nothing runs.

To run the tests from this folder:

```bash
composer install
vendor/bin/phpunit
```

The tests read the cases from this repository's `spec/cases/`, two folders up.

## A known difference

PHP's WHATWG URL parser and the browser's disagree on a few rare hosts: one containing a
zero-width joiner, and an empty Punycode label such as `https://xn--.com`. PHP accepts them and
browsers refuse them. Nothing unsafe reaches a learner, because the browser refuses the widget
when it renders. But an author can save a link here that the learner's page then won't accept.

## Requirements

- PHP 8.5 or later. The package relies on PHP 8.5's built-in WHATWG URL parser (`Uri\WhatWg\Url`)
  so that URLs are judged exactly as a browser judges them.
- Laravel 13.
- `opis/json-schema` and `league/commonmark`, which Composer installs. Laravel already depends on
  `league/commonmark`.

## Licence

Apache-2.0.
