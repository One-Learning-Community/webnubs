# Video with intermissions

Use it when learners should stop and think part-way through a video. It plays a YouTube video, or a
video file of your own with captions, and pauses at the times you set to show another widget. Then
it carries on.

<WidgetExample module="video" />

## Install

```sh
php artisan webnubs:install --package=@webnubs/widget-video
```

Install the widgets you want to show during the video as well. The example uses these two:

```sh
php artisan webnubs:install --package=@webnubs/widget-true-false
php artisan webnubs:install --package=@webnubs/widget-mcq
```

### Allow YouTube

Browsers block a YouTube video unless your page's security policy allows it. Add YouTube's address to
`config/webnubs.php`, and the policy header the package writes will include it:

```php
'delivery' => [
    // ...
    'frame_sources' => ['https://www.youtube-nocookie.com'],
],
```

You don't need this for a video file on your own site.

## Settings

<WidgetSettings module="video" />

## Content

This is the content behind the example above.

<WidgetContent module="video" />

Each time is in the settings, and `slots` says which widget appears then. Both must list the same
slots, in the same order. Each `childWidgetId` is the `widgetId` of another entry in the same content
document.
