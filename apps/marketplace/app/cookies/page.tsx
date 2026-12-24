import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "../legal/legal-page";

export const metadata: Metadata = {
  title: "Cookie policy",
  description:
    "Trinklin sets two cookies, both needed to keep you signed in. No tracking or advertising cookies.",
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookie policy"
      updated="2026-12-25"
      intro={
        <p>
          Trinklin sets two cookies. Both exist to keep you signed in, and there
          are no others — no analytics, no advertising, no third-party trackers.
        </p>
      }
    >
      <LegalSection id="what-we-set" heading="The cookies we set">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-2 pr-4 font-semibold">Name</th>
                <th className="py-2 pr-4 font-semibold">Purpose</th>
                <th className="py-2 font-semibold">Expires</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className="py-2 pr-4 font-mono text-xs">access_token</td>
                <td className="py-2 pr-4">
                  Keeps you signed in between page loads.
                </td>
                <td className="py-2">Minutes</td>
              </tr>
              <tr>
                <td className="py-2 pr-4 font-mono text-xs">refresh_token</td>
                <td className="py-2 pr-4">
                  Renews that session so you are not signed out while using the
                  site.
                </td>
                <td className="py-2">Weeks</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Both are HTTP-only, so page scripts cannot read them; sent only over
          HTTPS in production; and marked <code>SameSite=Strict</code>, so they
          are not sent when another website links to us.
        </p>
      </LegalSection>

      <LegalSection id="why-no-banner" heading="Why we do not ask you to accept">
        <p>
          Consent is required for cookies that are not essential — analytics,
          advertising, anything that follows you between sites. We set none of
          those, so there is no choice to present. Asking you to accept cookies
          that are required for signing in anyway would be a pointless click.
        </p>
        <p>
          If we ever add anything beyond the two above, we will ask first, and
          it will be off until you agree.
        </p>
      </LegalSection>

      <LegalSection id="controlling" heading="Turning them off">
        <p>
          Your browser can block or delete cookies for this site. Blocking these
          two means you will not be able to sign in, because there is nothing to
          carry your session between pages. Browsing, searching and viewing
          shops all work without signing in.
        </p>
      </LegalSection>

      <LegalSection id="more" heading="More">
        <p>
          What else we collect is in the{" "}
          <Link href="/privacy">privacy policy</Link>. Questions to{" "}
          <a href="mailto:support@trinklin.com">support@trinklin.com</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
