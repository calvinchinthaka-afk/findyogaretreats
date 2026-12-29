"use client";
import { useEffect } from "react";

/** Shown if a page fails to load, instead of a blank screen. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="wrap app-page" style={{ maxWidth: 640, textAlign: "center" }}>
      <h1>This page didn’t load</h1>
      <p className="muted">Something went wrong on our side. Please try again. If it keeps happening, tell us and we’ll fix it.</p>
      <div className="row mt-2" style={{ justifyContent: "center" }}>
        <button type="button" className="btn btn-primary" onClick={reset}>Try again</button>
        <a className="btn btn-outline" href="/">Home page</a><a className="btn btn-outline" href="/contact">Contact us</a>
      </div>
    </main>
  );
}
