import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection, Pending } from "../legal/legal-page";

export const metadata: Metadata = {
  title: "Terms and conditions",
  description:
    "The terms for buying on Trinklin and for running a shop, including what sellers pay.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms and conditions"
      updated="2026-12-25"
      intro={
        <p>
          These terms cover using Trinklin as a buyer and running a shop as a
          seller. The section on seller fees sets out exactly what a shop pays,
          because nobody should discover a charge after the fact.
        </p>
      }
    >
      <LegalSection id="who" heading="Who you are contracting with">
        <p>
          Trinklin is operated by <Pending>registered entity name</Pending>,
          registered at <Pending>registered address</Pending>. These terms are
          governed by the laws of <Pending>governing jurisdiction</Pending>.
        </p>
      </LegalSection>

      <LegalSection id="what-trinklin-is" heading="What Trinklin is">
        <p>
          Trinklin is a marketplace. Shops are run by independent sellers, and
          the contract of sale for anything you buy is between you and that
          seller. We provide the platform, list the products and pass the order
          on; we do not make, stock or own what is sold.
        </p>
        <p>
          This matters for returns and disputes: the seller is responsible for
          the item, its description and its delivery. We will help you reach
          them and will act on a seller who repeatedly fails buyers.
        </p>
      </LegalSection>

      <LegalSection id="buying" heading="Buying">
        <p>
          Prices are shown in Pakistani Rupees and are set by the seller. The
          price and availability confirmed when your order is placed are the
          ones that apply, even if the seller changes them afterwards.
        </p>
        <p>
          <strong>Orders are currently cash on delivery.</strong> No online
          payment is collected, and no card details are taken. You pay the
          seller or their courier when the order arrives.
        </p>
        <p>
          An order can be refused or cancelled if an item is out of stock, the
          address cannot be delivered to, or the order appears fraudulent.
        </p>
      </LegalSection>

      <LegalSection id="selling" heading="Running a shop">
        <p>
          You may open a shop if you can lawfully sell what you list. You are
          responsible for your listings being accurate, your stock being real,
          and for delivering what a buyer ordered.
        </p>
        <p>
          You keep ownership of your images and descriptions. By listing them
          you allow us to show them on Trinklin and to use them to promote the
          marketplace.
        </p>
        <p>
          Connecting Instagram is optional. It imports your existing posts as
          drafts; price, stock and variants are never taken from a post, because
          a post does not contain them.
        </p>
      </LegalSection>

      <LegalSection id="fees" heading="What sellers pay">
        <p>
          <strong>
            A commission of PKR 1 per item sold, charged to the seller.
          </strong>{" "}
          It is calculated on each item when an order is placed and recorded
          against the shop then, so changing the rate later never restates a
          sale that already happened.
        </p>
        <p>
          The commission is capped at the value of the goods, so a shop is never
          billed more than it earned on an order. The delivery fee is retained
          by Trinklin in full and is separate from this commission.
        </p>
        <p>
          A seller can see what they owe at any time on their billing page.
          Payment terms and how fees are settled are{" "}
          <Pending>settlement terms: when fees fall due and how they are
          paid</Pending>.
        </p>
        <p>
          We will give sellers{" "}
          <Pending>notice period, e.g. 30 days</Pending> written notice before
          changing these fees. Continuing to sell after a change takes effect
          means accepting the new rate.
        </p>
      </LegalSection>

      <LegalSection id="conduct" heading="What is not allowed">
        <p>
          Listing counterfeit or illegal goods, misrepresenting what an item is,
          impersonating another shop or person, interfering with the service, or
          attempting to access accounts that are not yours.
        </p>
        <p>
          We may suspend or close an account that breaks these terms. Where we
          can, we will tell you why and give you a chance to put it right first.
        </p>
      </LegalSection>

      <LegalSection id="accounts" heading="Your account">
        <p>
          Keep your password to yourself; you are responsible for what happens
          under your account. Tell us promptly if you think someone else has
          access. You can close your account at any time.
        </p>
      </LegalSection>

      <LegalSection id="liability" heading="Liability">
        <p>
          We provide Trinklin with reasonable care but cannot promise it will
          always be available or error-free. We are not liable for the acts of a
          seller or a buyer, nor for the quality of an item sold through the
          marketplace.
        </p>
        <p>
          Nothing in these terms limits liability that cannot lawfully be
          limited, including for death, personal injury or fraud. Other limits
          of liability are <Pending>liability cap: have a lawyer set
          this</Pending>.
        </p>
      </LegalSection>

      <LegalSection id="privacy" heading="Privacy">
        <p>
          What we collect and why is in the{" "}
          <Link href="/privacy">privacy policy</Link>, and the cookies we set
          are listed in the <Link href="/cookies">cookie policy</Link>.
        </p>
      </LegalSection>

      <LegalSection id="changes" heading="Changes to these terms">
        <p>
          We will update the date above when these change, and tell account
          holders directly about anything significant, fee changes included.
        </p>
      </LegalSection>

      <LegalSection id="contact" heading="Contact">
        <p>
          <a href="mailto:support@trinklin.com">support@trinklin.com</a>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
