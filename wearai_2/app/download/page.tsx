"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function DownloadPage() {
  const router = useRouter();
  const [instagramName, setInstagramName] = useState("");
  const [error, setError] = useState("");

  function createLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = instagramName.toLowerCase().replace(/[^a-z0-9]/g, "");

    if (!code) {
      setError("لطفاً نام پیجت را وارد کن.");
      return;
    }

    router.push(`/download/seller/${code}`);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-100 px-5 py-12 text-stone-950">
      <section className="w-full max-w-lg rounded-3xl border border-stone-200 bg-white p-7 shadow-xl shadow-stone-900/5 sm:p-10">
        <p className="mb-3 text-sm font-semibold tracking-wide text-stone-500">
          لینک اختصاصی فروشگاه
        </p>
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">
          اسم برند یا پیج اینستاگرامت چیه؟
        </h1>
        <p className="mt-3 leading-7 text-stone-500">
          نام پیجت را وارد کن تا لینک مخصوص خودت ساخته شود.
        </p>

        <form className="mt-8 space-y-4" onSubmit={createLink}>
          <label className="sr-only" htmlFor="instagram-name">
            نام برند یا پیج اینستاگرام
          </label>
          <div className="flex items-center rounded-xl border border-stone-300 bg-stone-50 px-4 focus-within:border-stone-900 focus-within:ring-2 focus-within:ring-stone-900/10">
            <span className="select-none text-stone-400">@</span>
            <input
              id="instagram-name"
              autoComplete="off"
              className="h-14 min-w-0 flex-1 bg-transparent px-3 text-left text-base outline-none placeholder:text-stone-400"
              dir="ltr"
              placeholder="zara"
              value={instagramName}
              onChange={(event) => {
                setInstagramName(event.target.value);
                setError("");
              }}
            />
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button
            className="flex h-14 w-full items-center justify-center rounded-xl bg-stone-950 px-5 font-semibold text-white transition hover:bg-stone-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-950"
            type="submit"
          >
            ساخت لینک مخصوص من
          </button>
        </form>
      </section>
    </main>
  );
}