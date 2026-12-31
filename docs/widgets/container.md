# Container

Use it to put several widgets in one place and show them one at a time, as steps. It shows a running
score made from the scores of the widgets inside.

<WidgetExample module="container" />

## Install

```sh
php artisan webnubs:install --package=@webnubs/widget-container
```

The container only holds other widgets. Install the ones you want to put inside it as well. The
example uses these three:

```sh
php artisan webnubs:install --package=@webnubs/widget-mcq
php artisan webnubs:install --package=@webnubs/widget-true-false
php artisan webnubs:install --package=@webnubs/widget-rating
```

## Settings

<WidgetSettings module="container" />

## Content

This is the content behind the example above.

<WidgetContent module="container" />

The steps are named in two places. The settings give their order, and `slots` says which widget fills
each one and what the step is called. Both must list the same slots, in the same order. Each
`childWidgetId` is the `widgetId` of another entry in the same content document.
