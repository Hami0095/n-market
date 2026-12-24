import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  Card,
  InstagramGlyph,
  Reveal,
  StaggerItem,
} from "@marketplace/ui";
import { ArrowRight, Palette, Receipt, Store, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeader } from "../../components/marketing/section-header";
import { config } from "../../lib/config";

export const metadata: Metadata = {
  title: "Become a seller",
  description:
    "Open your own Trinklin shop, import your Instagram catalogue, and reach customers across the platform.",
};

/**
 * Seller URL lives in the separate seller-portal app. Read through `config`
 * so this page uses the same NEXT_PUBLIC_SELLER_PORTAL_URL as the rest of the
 * app; it previously read NEXT_PUBLIC_SELLER_APP_URL, a name set nowhere,
 * which meant every deployed build sent sellers to localhost:3002.
 */
const SELLER_APP_URL = config.sellerPortalUrl;

const STEPS = [
  {
    icon: Store,
    title: "Tell us about your store",
    body: "A name, a handle and a line about what you make. That is all it takes to open — we set the rest up with you.",
  },
  {
    icon: InstagramGlyph,
    title: "Bring your catalogue",
    body: "Connect Instagram if you want to import existing posts as drafts, then set what a post never contains: price, stock and sizes. Entirely optional.",
  },
  {
    icon: Palette,
    title: "Make it yours",
    body: "Choose a theme, set your colours and type, upload a cover. Your storefront looks like your brand, not ours.",
  },
  {
    icon: Users,
    title: "Start selling",
    body: "Share one link. Take orders, see your customers, and track every delivery from one place.",
  },
] as const;

export default function SellPage() {
  return (
    <div className="pb-10">
      {/* Hero ------------------------------------------------------- */}
      <section className="page-shell pt-12 sm:pt-16 lg:pt-24">
        <div className="max-w-3xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-lime/30 px-3 py-1.5 text-xs font-medium text-ink">
            <InstagramGlyph className="h-3.5 w-3.5" />
            For Instagram businesses and independent makers
          </p>
          <h1 className="mt-5 text-display font-medium">
            Your feed sells.
            <br />
            Give it a checkout.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-neutral-600 text-pretty sm:text-lg">
            Stop running a business out of your DMs. Open a real storefront,
            keep your own brand, and let customers order without asking you for
            a price every time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <a href={`${SELLER_APP_URL}/register`}>
                Open your store
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/stores">See stores already here</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* How it works ---------------------------------------------- */}
      <section className="page-shell mt-24" id="instagram">
        <SectionHeader
          overline="How it works"
          title="Four steps to your store"
        />
        <Reveal className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, body }, index) => (
            <StaggerItem key={title}>
              <Card padding="lg" className="h-full">
                <span className="grid h-9 w-9 place-items-center rounded-md bg-lime/30 text-ink">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <p className="mt-4 text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
                  Step {index + 1}
                </p>
                <h3 className="mt-1.5 text-base font-medium">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-neutral-500">
                  {body}
                </p>
              </Card>
            </StaggerItem>
          ))}
        </Reveal>
      </section>

      {/* Fees -------------------------------------------------------- */}
      <section className="page-shell mt-24" id="pricing">
        <div className="rounded-xl bg-charcoal px-6 py-14 text-canvas sm:px-12">
          <div className="max-w-2xl">
            <Receipt className="h-6 w-6 text-lime" aria-hidden="true" />
            <h2 className="mt-4 text-headline font-medium tracking-tight">
              Fees, stated plainly
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-canvas/70 sm:text-base">
              Commercial terms are not finalised yet, so we are not going to put
              a number here that might change. What we can commit to: no charge
              to open a store, no monthly fee, and nothing deducted until an
              order is actually delivered.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-canvas/70">
              When rates are set, every seller sees them before accepting them.
            </p>
          </div>
        </div>
      </section>

      {/* Questions --------------------------------------------------- */}
      <section className="page-shell mt-24">
        <SectionHeader overline="Questions" title="Before you start" />
        <div className="mt-8 max-w-2xl">
          <Accordion type="single" collapsible>
            <AccordionItem value="instagram">
              <AccordionTrigger>
                Why do I have to connect Instagram?
              </AccordionTrigger>
              <AccordionContent>
                It is how we confirm that a store belongs to a real business
                with a real audience, which keeps Trinklin trustworthy for
                customers. We read your account name and your posts so you can
                import them. We never post on your behalf, and we never ask for
                your password — the connection goes through Meta.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="prices">
              <AccordionTrigger>
                Will importing a post set my prices?
              </AccordionTrigger>
              <AccordionContent>
                No. An Instagram post has a caption and photos; it does not have
                reliable prices, stock counts or sizes, and we will not guess
                them. Imported posts arrive as drafts, and you confirm those
                details before anything goes live.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="own-site">
              <AccordionTrigger>
                Is this a Trinklin listing or my own site?
              </AccordionTrigger>
              <AccordionContent>
                Both. Your products appear across Trinklin so new customers can
                find you, and you also get a storefront at your own handle that
                looks like your brand — your colours, type, cover and layout.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="payments" className="border-b-0">
              <AccordionTrigger>How do I get paid?</AccordionTrigger>
              <AccordionContent>
                Cash on delivery is supported from day one. Online card and
                wallet payments are built but not yet connected to a payment
                provider, so we are not offering them to customers until they
                genuinely work end to end.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </section>

      <section className="page-shell mt-24">
        <div className="rounded-xl border border-neutral-200 bg-surface px-6 py-12 text-center sm:px-12">
          <h2 className="text-headline font-medium tracking-tight text-balance">
            Every seller deserves their own online store.
          </h2>
          <Button asChild size="lg" className="mt-7">
            <a href={`${SELLER_APP_URL}/register`}>
              Get started
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </Button>
        </div>
      </section>
    </div>
  );
}
