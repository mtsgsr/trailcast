import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: ({ browser }) => ({
    name: 'Trailcast',
    description: 'Fast, customizable mouse gestures for your browser.',
    permissions:
      browser === 'firefox'
        ? ['storage', 'tabs', 'sessions']
        : ['storage', 'tabs', 'sessions', 'scripting'],
    ...(browser === 'firefox' ? {} : { host_permissions: ['<all_urls>'] }),
    commands: {
      'toggle-site-pause': {
        suggested_key: {
          default: 'Alt+Shift+P',
          mac: 'Alt+Shift+P',
        },
        description: 'Pause or resume Trailcast on the current site',
      },
    },
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'trailcast@trailcast.dev',
              strict_min_version: '121.0',
              data_collection_permissions: {
                required: ['none'],
              },
            },
          },
        }
      : {}),
  }),
});
