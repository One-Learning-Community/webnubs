# Fill in the blanks

Use it for vocabulary, key terms and grammar, where the words around the gap matter. Learners type
each missing word, or choose from a bank of words.

<WidgetExample module="fill-blanks" />

## Install

```sh
php artisan webnubs:install --package=@webnubs/widget-fill-blanks
```

## Settings

<WidgetSettings module="fill-blanks" />

## Content

This is the content behind the example above.

<WidgetContent module="fill-blanks" />

A blank goes in double braces, with its accepted answers separated by a vertical bar, as in the
passage above. Put a backslash in front of the braces when you want to show the braces themselves.

A form schema can't check blanks. If a passage has no blank, or has one that is empty or never
closed, the learner sees a notice in place of the activity. Look at a passage once before you
publish it.
