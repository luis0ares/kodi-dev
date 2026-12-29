import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'kodi board',
  description: 'kodi.dev board — local ticket board UI.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // The kodi server's shell: its colors and sidebar, and the script that sets the theme
  // (data-theme on <html>) before the page paints, so the attribute is expected to
  // differ from the server render.
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="/__kodi/shell.css" />
        <script src="/__kodi/shell.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
