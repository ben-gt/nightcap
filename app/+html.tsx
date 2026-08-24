import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';
import { ThemePalettes, paletteToCssVars } from '@/constants/theme';

// Decide the theme BEFORE first paint so neither mode ever flashes the other:
// the user's saved choice wins, otherwise the OS preference, otherwise dark.
// The same key is read/written by contexts/theme.tsx (hand-rolled
// localStorage — see store/index.ts for why zustand's persist is off-limits).
const THEME_BOOT_SCRIPT = `
(function () {
  var theme = 'dark';
  try {
    var stored = localStorage.getItem('nightcap.theme.v1');
    if (stored === 'light' || stored === 'dark') theme = stored;
    else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) theme = 'light';
  } catch (e) {}
  document.documentElement.setAttribute('data-rr-theme', theme);
})();
`;

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />

        {/* PWA. theme-color is kept in sync with the active theme at runtime
            by contexts/theme.tsx; these are the pre-hydration defaults. */}
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content={ThemePalettes.light.bg} />
        <meta name="theme-color" content={ThemePalettes.dark.bg} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Roadside Rooms" />

        {/* Icons */}
        <link rel="icon" type="image/png" sizes="32x32" href="/assets/images/favicon.png" />
        <link rel="apple-touch-icon" href="/assets/images/icon.png" />

        {/* Leaflet CSS */}
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
          crossOrigin=""
        />

        <ScrollViewStyleReset />

        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: `
          :root { ${paletteToCssVars(ThemePalettes.dark)} }
          html[data-rr-theme="light"] { ${paletteToCssVars(ThemePalettes.light)} }
          html { color-scheme: var(--rr-colorScheme); }
          html, body, #root {
            height: 100%;
            margin: 0;
            padding: 0;
            background-color: var(--rr-bg);
          }
          .rr-marker {
            background: none !important;
            border: none !important;
          }
        `}} />
      </head>
      <body>{children}</body>
    </html>
  );
}
