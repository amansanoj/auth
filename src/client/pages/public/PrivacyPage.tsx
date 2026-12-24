import { Link } from "react-router-dom";
import { PublicShell } from "../../components/Layout";
import policy from "../../generated/privacy.json";
import { usePublicMetadata } from "./usePublicMetadata";

export function PrivacyPage() {
  usePublicMetadata("Privacy policy | Auth", policy.description);
  return (
    <PublicShell>
      <article className="mx-auto w-full max-w-[70ch] space-y-8 leading-[1.65]">
        <link rel="canonical" href="https://auth.amansanoj.com/privacy" />
        <header className="space-y-3 border-b border-[var(--border)] pb-6">
          <h1 className="text-[2rem] font-bold leading-[1.2]">Privacy policy</h1>
          <p>{policy.intro}</p>
        </header>
        {policy.sections.map(({ heading, paragraphs }, index) => (
          <section key={heading} className="space-y-3">
            <h2 className="flex items-baseline gap-3 text-2xl font-semibold leading-[1.3]">
              <span
                aria-hidden="true"
                className="font-mono text-sm tabular-nums text-[var(--brand-gold-ink)]"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              {heading}
            </h2>
            {paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>
        ))}
        <p className="border-t border-[var(--border)] pt-5">
          To export your data or delete your account, open{" "}
          <Link
            to="/profile"
            className="font-medium text-[var(--primary)] underline underline-offset-4"
          >
            Profile
          </Link>
          .
        </p>
      </article>
    </PublicShell>
  );
}
