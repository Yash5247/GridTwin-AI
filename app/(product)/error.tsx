"use client";

export default function ProductError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="panel max-w-xl p-6">
      <p className="kicker">Something interrupted this view</p>
      <h1 className="mt-2 text-2xl">The page could not finish rendering.</h1>
      <p className="mt-3 text-sm text-muted">{error.message}</p>
      <button className="mt-5 rounded-full bg-cyan px-4 py-2 text-sm font-medium text-ink" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
