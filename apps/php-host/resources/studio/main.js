// The author page's one entry point: read the inert data block the server rendered, mount.
//
// The block is `<script type="application/json" id="grout-author-data">`, read with
// textContent and parsed as data. Nothing here evaluates page data or builds a module from it.

import { createApp } from 'vue';
import AuthorPage from './AuthorPage.vue';
import { PublishRefused } from './save.js';

const data = JSON.parse(document.getElementById('grout-author-data').textContent);

const app = createApp(AuthorPage, { data });

// A refused publish is thrown so FormRoot announces nothing (R5). The page has already rendered
// the refusal, so that one brand is swallowed here; anything else is a real error.
app.config.errorHandler = (error) => {
  if (error instanceof PublishRefused) return;
  console.error(error);
};

app.mount('#studio');
