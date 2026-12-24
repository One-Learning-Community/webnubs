# acme-swatch

A small hand-written widget whose form has one custom editor control. It proves the custom
control path on this host: the distribution carries an authoring module
(`acme-swatch-authoring.js`), `grout.json` lists the element it supplies, and the form schema
names that element.

```sh
php artisan webnubs:install nubs/acme-swatch --trust-on-first-install
```

The install prints `custom-field tags ["acme-swatch-field"]`. In the author page the Colour
field is the widget's own control, drawn inside the host's label, description and error.
