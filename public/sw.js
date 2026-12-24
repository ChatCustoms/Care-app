// Deliberately tiny: when a page can't be reached, show a calm message instead
// of the browser's own error page. It caches nothing — no app code (so a new
// deploy is picked up on the next load) and no care data (so nothing private
// or out of date is left on the device).
const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>You're offline · MaddieLog</title>
    <style>
      :root { color-scheme: light dark; }
      body {
        margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
        font: 16px/1.5 system-ui, sans-serif; background: #FBFAF6; color: #2B2A25;
      }
      main { max-width: 26rem; padding: 24px; }
      h1 { font-size: 1.75rem; line-height: 1.25; margin: 0 0 8px; }
      p { margin: 0 0 24px; }
      button {
        font: inherit; font-weight: 700; min-height: 44px; padding: 8px 24px;
        border: 0; border-radius: 8px; background: #4F7A5B; color: #FFFFFF;
      }
      @media (prefers-color-scheme: dark) {
        body { background: #1B1D18; color: #F3F1E9; }
        button { background: #7FAE8C; color: #000000; }
      }
    </style>
  </head>
  <body>
    <main>
      <h1>You're offline</h1>
      <p>MaddieLog needs a connection to show and save care records. Please check your connection and try again.</p>
      <button type="button" onclick="location.reload()">Try again</button>
    </main>
  </body>
</html>`;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(OFFLINE_HTML, {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        })
    )
  );
});
