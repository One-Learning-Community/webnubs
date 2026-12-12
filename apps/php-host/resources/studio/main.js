// The studio pages' one entry point: read the inert data block the server rendered, mount.
//
// The block is `<script type="application/json" id="grout-author-data">` on the author page and
// `id="grout-widgets-data"` on the Widgets page, read with textContent and parsed as data.
// Nothing here evaluates page data or builds a module from it.

import { createApp } from 'vue';
import AuthorPage from './AuthorPage.vue';
import WidgetsPage from './WidgetsPage.vue';
import { PublishRefused } from './save.js';

const widgetsBlock = document.getElementById('grout-widgets-data');
const block = widgetsBlock ?? document.getElementById('grout-author-data');
const data = JSON.parse(block.textContent);

const app = createApp(widgetsBlock === null ? AuthorPage : WidgetsPage, { data });

// A refused publish is thrown so FormRoot announces nothing (R5). The page has already rendered
// the refusal, so that one brand is swallowed here; anything else is a real error.
app.config.errorHandler = (error) => {
  if (error instanceof PublishRefused) return;
  console.error(error);
};

app.mount('#studio');
