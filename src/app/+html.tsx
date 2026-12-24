import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { DEFAULT_PALETTE_ID, Palettes } from '@/constants/theme';

// Web only: the HTML shell for every statically rendered page. It runs in
// Node at build time, never in the browser or in the native apps.

const { light, dark } = Palettes[DEFAULT_PALETTE_ID];

// Page background before the app has loaded, so dark mode doesn't flash white.
const initialBackground = `
body { background-color: ${light.background}; }
@media (prefers-color-scheme: dark) { body { background-color: ${dark.background}; } }
`;

const registerServiceWorker = `
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function (error) {
      console.warn('Service worker registration failed', error);
    });
  });
}
`;

export default function Root({ children }: PropsWithChildren) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();

  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        {/* viewport-fit=cover is what makes safe-area insets non-zero in an
            installed iPhone web app. Pinch-zoom is deliberately left enabled. */}
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="description" content="Shared caregiving, together in one calm place." />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content={light.background} />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content={dark.background} />
        {/* Safari takes the Home Screen icon and name from these. */}
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-title" content="MaddieLog" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: initialBackground }} />
        {process.env.NODE_ENV === 'production' ? (
          <script dangerouslySetInnerHTML={{ __html: registerServiceWorker }} />
        ) : null}
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        <noscript>MaddieLog needs JavaScript to run. Please enable it and reload.</noscript>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
