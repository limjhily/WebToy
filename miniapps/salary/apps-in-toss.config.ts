import { defineConfig } from '@apps-in-toss/web-framework/config';
import { APP_NAME } from './src/config.js';

export default defineConfig({
  appName: APP_NAME,
  navigationBar: { withBackButton: true, withHomeButton: false },
  permissions: [],
  webBundleDir: 'dist',
});
