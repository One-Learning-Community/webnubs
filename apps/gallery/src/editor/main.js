// The editor page: mount the Vue app.
//
// `data-webnubs-host-expected` tells a widget that a host will answer its discovery
// request, so the preview's widget waits for the studio's preview host instead of
// falling back to having none. The studio harness plants it the same way.

import { createApp } from 'vue';
import Editor from './Editor.vue';

document.documentElement.setAttribute('data-webnubs-host-expected', '');

createApp(Editor).mount('#editor');
