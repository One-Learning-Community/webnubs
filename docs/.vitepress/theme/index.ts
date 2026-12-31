import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';

import WidgetContent from './WidgetContent.vue';
import WidgetExample from './WidgetExample.vue';
import WidgetSettings from './WidgetSettings.vue';
import './custom.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('WidgetContent', WidgetContent);
    app.component('WidgetExample', WidgetExample);
    app.component('WidgetSettings', WidgetSettings);
  },
} satisfies Theme;
