// The workbench page: mount the Vue app. The workbench's chrome has its own values
// (`workbench.css`); `FormRoot` brings the studio's tokens, scoped to its own forms, and the
// widget stage inherits neither, so a widget there shows its own defaults or the chosen theme.
import '@webnubs/demo-host/themes.css';
import './workbench.css';

import { createApp } from 'vue';

import App from './App.vue';

createApp(App).mount('#workbench');
