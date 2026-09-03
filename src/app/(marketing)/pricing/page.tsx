import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing",
};

export default function PricingPage() {
  return (
    <section className="mx-auto max-w-5xl px-6 py-24">
      <div className="text-center">
        <h1 className="text-4xl font-semibold">Simple pricing</h1>
        <p className="mt-4 text-zinc-400">
          Start free and upgrade when your team grows.
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-2">
        <article className="rounded-2xl border border-white/10 p-8">
          <h2 className="text-xl font-semibold">Free</h2>
          <p className="mt-4 text-4xl font-semibold">$0</p>
          <p className="mt-6 text-zinc-400">Up to three projects.</p>
        </article>

        <article className="rounded-2xl border border-violet-500/60 bg-violet-500/5 p-8">
          <h2 className="text-xl font-semibold">Pro</h2>
          <p className="mt-4 text-4xl font-semibold">
            $19
            <span className="text-base font-normal text-zinc-400">
              {" "}
              / month
            </span>
          </p>
          <p className="mt-6 text-zinc-400">
            Unlimited projects, versions, and private review links.
          </p>
        </article>
      </div>
    </section>
  );
}
