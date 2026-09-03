import Link from "next/link";

export default function HomePage() {
  return (
    <section className="mx-auto flex max-w-6xl flex-col items-center px-6 py-32 text-center">
      <p className="mb-5 text-sm font-medium uppercase tracking-[0.25em] text-violet-400">
        Collaborative 3D review
      </p>

      <h1 className="max-w-4xl text-5xl font-semibold tracking-tight sm:text-7xl">
        Give feedback directly on the model.
      </h1>

      <p className="mt-7 max-w-2xl text-lg leading-8 text-zinc-400">
        Upload 3D assets, place precise annotations, discuss revisions, and get
        client approval in one workspace.
      </p>

      <div className="mt-10 flex flex-col gap-4 sm:flex-row">
        <Link
          href="/dashboard"
          className="rounded-lg bg-violet-500 px-6 py-3 font-medium hover:bg-violet-400"
        >
          Start reviewing
        </Link>

        <Link
          href="/pricing"
          className="rounded-lg border border-white/15 px-6 py-3 font-medium hover:bg-white/5"
        >
          View pricing
        </Link>
      </div>
    </section>
  );
}
