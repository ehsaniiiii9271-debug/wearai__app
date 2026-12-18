import Document, { Html, Head, Main, NextScript } from 'next/document';
import Script from 'next/script';

/**
 * The SPA shell is emitted from here rather than from public/index.html.
 *
 * Why: with only a static public/index.html, "/" depended on Vercel's static
 * index handling, and rewriting "/" to "/index.html" does not resolve on
 * Vercel once a page claims "/" -- the site returned 404 at the root. Emitting
 * the shell from the document makes "/" a real Next route, so it renders the
 * same way locally and on Vercel.
 */

// Every deploy must produce a new URL for the app bundle.
//
// /webapp/app.js is served with `Cache-Control: public, max-age=300`, and a
// browser that has the site added to the home screen (or any mobile browser
// that ignores a normal reload) keeps the old copy long past that. The seller
// dashboard then shows a screen that no longer exists in the repo -- which is
// exactly what happened when the codes list was split: the server was serving
// the new file while the phone still ran the old one.
//
// Stamping the build id onto the query string makes each deploy a cache miss.
// VERCEL_GIT_COMMIT_SHA is set during the build; the fallback keeps local dev
// working.
const BUILD_ID = String(process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 10);

// Order matters: the compat SDKs build on each other, then the project config,
// then the app bundle. beforeInteractive keeps them blocking and ordered.
const BOOT_SCRIPTS = [
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage-compat.js',
  '/webapp/firebase-config.js',
  `/webapp/app.js?v=${BUILD_ID}`
];

// Applied before first paint so the saved theme does not flash. The Android app
// reads the same preference from SharedPreferences.
const THEME_BOOTSTRAP =
  "try{document.documentElement.dataset.theme=" +
  "localStorage.getItem('wearai_dark_theme')==='1'?'dark':'light'}" +
  "catch(e){document.documentElement.dataset.theme='light'}";

export default class WearAiDocument extends Document {
  render() {
    // Only the home page is the SPA shell. Next's own 404 must not boot the app.
    const isShell = this.props.__NEXT_DATA__.page === '/';

    return (
      <Html lang="en">
        <Head>
          {isShell ? (
            <>
              <meta
                name="description"
                content="WearAI on the web — the same AI virtual try-on as the Android app, built for iPhone, iPad and desktop."
              />
              <meta name="theme-color" content="#0D0D0F" />
              <meta name="apple-mobile-web-app-capable" content="yes" />
              <meta name="mobile-web-app-capable" content="yes" />
              <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
              <meta name="apple-mobile-web-app-title" content="WearAI" />
              <link rel="manifest" href="/manifest.webmanifest" />
              <link rel="apple-touch-icon" href={`/webapp/apple-touch-icon.png?v=${BUILD_ID}`} />
              <link rel="icon" href={`/webapp/icon-192.png?v=${BUILD_ID}`} />
              <link rel="stylesheet" href={`/webapp/app.css?v=${BUILD_ID}`} />
              <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
            </>
          ) : null}
        </Head>
        <body>
          {isShell ? (
            <>
              <div id="apk-banner-root" />
              <div id="app" />
              <div id="toast" />
              <div id="modal-root" />
            </>
          ) : null}
          <Main />
          {isShell
            ? BOOT_SCRIPTS.map((src) => (
                <Script key={src} src={src} strategy="beforeInteractive" />
              ))
            : null}
          <NextScript />
        </body>
      </Html>
    );
  }
}
