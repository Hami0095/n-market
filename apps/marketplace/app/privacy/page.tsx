import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection, Pending } from "../legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "What Trinklin collects, why, who it is shared with, and how to have it deleted.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="2026-12-25"
      intro={
        <p>
          This explains what we collect, why we hold it, and what you can ask us
          to do with it. We have tried to describe what the service actually
          does rather than reserve every right we could.
        </p>
      }
    >
      <LegalSection id="who-we-are" heading="Who we are">
        <p>
          Trinklin is operated by <Pending>registered entity name</Pending>,
          registered at <Pending>registered address</Pending>. We are the data
          controller for the information described here.
        </p>
        <p>
          For anything in this policy, including a request to see or delete your
          data, write to{" "}
          <a href="mailto:support@trinklin.com">support@trinklin.com</a>.
        </p>
      </LegalSection>

      <LegalSection id="what-we-collect" heading="What we collect">
        <p>
          <strong>Your account.</strong> Your email address and a password that
          is stored only as a one-way hash, so nobody at Trinklin can read it.
          If you sign in with Google, we receive your email address and name
          from Google instead.
        </p>
        <p>
          <strong>Orders.</strong> The delivery address, contact number and
          items for each order. Order lines are kept as a fixed record of what
          was bought at the price agreed, which is why an old order still shows
          its original price after a seller changes it.
        </p>
        <p>
          <strong>Sellers.</strong> Shop name, handle, description, images, and
          what is owed to or by the shop.
        </p>
        <p>
          <strong>Instagram, if a seller connects it.</strong> The account name
          and public posts, so they can be imported as draft listings. The
          access token is encrypted before it is stored and is never shown in
          the browser. We never post on a seller&apos;s behalf, and we never ask
          for an Instagram password.
        </p>
        <p>
          <strong>Cookies.</strong> Two, both strictly necessary to keep you
          signed in. See the <Link href="/cookies">cookie policy</Link>.
        </p>
      </LegalSection>

      <LegalSection id="what-we-do-not" heading="What we do not collect">
        <p>
          We run no analytics, no advertising pixels and no third-party
          trackers. We do not build a profile of you across other websites, and
          we do not sell or rent personal information to anybody.
        </p>
        <p>
          We do not store card numbers. Orders are currently settled as cash on
          delivery, so no card details reach us at all. If that changes, this
          policy will be updated before any payment is taken.
        </p>
      </LegalSection>

      <LegalSection id="why" heading="Why we hold it">
        <p>
          To let you sign in, to show a seller their shop, to place and deliver
          orders, to work out what a seller owes in fees, and to answer you when
          you contact support. We hold it because it is needed to provide the
          service you asked for, and in the case of order records, because we
          are required to keep a record of transactions.
        </p>
      </LegalSection>

      <LegalSection id="sharing" heading="Who else sees it">
        <p>
          <strong>Sellers.</strong> A seller sees the delivery address, contact
          number and items for orders placed with their shop. They need it to
          deliver.
        </p>
        <p>
          <strong>Our service providers.</strong> Supabase hosts the database
          and the images, and Vercel hosts the websites. They process this data
          on our instructions in order to run the service, and for no purpose of
          their own. Our database is currently hosted in the Asia Pacific
          (Singapore) region, so data is stored outside Pakistan.
        </p>
        <p>
          <strong>Meta</strong>, only where a seller chooses to connect
          Instagram, and only to the extent needed to read that account.
        </p>
        <p>We disclose information to anybody else only if the law requires it.</p>
      </LegalSection>

      <LegalSection id="retention" heading="How long we keep it">
        <p>
          Account information is kept while your account is open. Order records
          are kept for <Pending>retention period, e.g. 7 years</Pending> because
          they are financial records. Ask us to close your account and we remove
          what we are not required to keep, and disconnect any Instagram account
          immediately.
        </p>
      </LegalSection>

      <LegalSection id="your-rights" heading="What you can ask for">
        <p>
          A copy of what we hold, a correction, or deletion. Write to{" "}
          <a href="mailto:support@trinklin.com">support@trinklin.com</a> and we
          will respond within <Pending>response window, e.g. 30 days</Pending>.
        </p>
        <p>
          If you are in the UK or EU, you also have the right to object to
          processing, to request portability, and to complain to your data
          protection authority. <Pending>Confirm whether UK/EU GDPR applies to
          this business before relying on this paragraph</Pending>.
        </p>
      </LegalSection>

      <LegalSection id="security" heading="How it is protected">
        <p>
          Connections use HTTPS. Passwords are stored as one-way hashes.
          Instagram access tokens are encrypted with AES-256-GCM before storage.
          Session cookies are HTTP-only, so page scripts cannot read them.
        </p>
        <p>
          No service can promise it will never be breached. If one affects your
          information, we will tell you.
        </p>
      </LegalSection>

      <LegalSection id="children" heading="Children">
        <p>
          Trinklin is not intended for anyone under{" "}
          <Pending>minimum age</Pending>, and we do not knowingly collect their
          information.
        </p>
      </LegalSection>

      <LegalSection id="changes" heading="Changes">
        <p>
          If we change this policy we will update the date above, and for
          anything significant we will tell account holders directly rather than
          relying on you to re-read this page.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
