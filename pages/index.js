import Head from 'next/head';

/**
 * Home is the WearAI SPA.
 *
 * The shell itself (mount points, stylesheet, boot scripts) is emitted by
 * pages/_document.js, so this page only supplies the title. It used to redirect
 * to /index.html, which looped once the page claimed "/" — Vercel does not serve
 * a static public/index.html at that path when a route already owns it.
 */
export default function Home() {
  return (
    <Head>
      <title>WearAI · AI Virtual Try-On</title>
    </Head>
  );
}
