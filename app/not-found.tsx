import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-6 py-24">
      <p className="kicker">404</p>
      <h1 className="mt-3 text-4xl">That view is not on the twin.</h1>
      <Link href="/" className="mt-6 inline-block text-cyan">Return to the overview</Link>
    </div>
  );
}
