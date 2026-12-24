import { useEffect } from 'react';

// Carries the in-app palette and appearance out to what the browser draws
// itself: the page behind the app, the toolbar / installed-app title bar, and
// native scrollbars. app/+html.tsx sets the values used before this runs.
export function useSyncDocumentTheme(background: string, scheme: 'light' | 'dark'): void {
  useEffect(() => {
    document.documentElement.style.colorScheme = scheme;
    document.body.style.backgroundColor = background;
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute('content', background));
  }, [background, scheme]);
}
