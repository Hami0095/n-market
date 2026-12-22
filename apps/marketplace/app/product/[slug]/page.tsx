import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Separator,
} from "@marketplace/ui";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGallery } from "../../../components/commerce/product-gallery";
import { ProductPurchasePanel } from "../../../components/commerce/product-purchase-panel";
import { ProductRail } from "../../../components/marketing/product-rail";
import { SectionHeader } from "../../../components/marketing/section-header";
import { productsApi, settled } from "../../../lib/api";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const product = await productsApi.getProduct(slug);
    return {
      title: product.name,
      description: product.description.slice(0, 160),
    };
  } catch {
    return { title: "Product" };
  }
}

export default async function ProductPage({ params }: PageProps) {
  const { slug } = await params;

  let product;
  try {
    product = await productsApi.getProduct(slug);
  } catch {
    notFound();
  }

  const related = await settled(
    productsApi.listRelatedProducts(slug, 8),
    [],
    "related products",
  );

  return (
    <div className="page-shell py-8 sm:py-12">
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-neutral-500">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/products" className="transition-colors hover:text-ink">
              Products
            </Link>
          </li>
          {product.categoryName ? (
            <>
              <li aria-hidden="true">/</li>
              <li>
                <Link
                  href={`/products?category=${encodeURIComponent(
                    product.categoryName
                      .toLowerCase()
                      .replace(/\s+&?\s*/g, "-"),
                  )}`}
                  className="transition-colors hover:text-ink"
                >
                  {product.categoryName}
                </Link>
              </li>
            </>
          ) : null}
          <li aria-hidden="true">/</li>
          <li className="text-ink">{product.name}</li>
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <ProductGallery images={product.images} productName={product.name} />

        <div>
          <ProductPurchasePanel product={product} />

          <Accordion
            type="multiple"
            defaultValue={["description"]}
            className="mt-8"
          >
            <AccordionItem value="description">
              <AccordionTrigger>Description</AccordionTrigger>
              <AccordionContent>
                {product.description.split("\n\n").map((paragraph, index) => (
                  <p key={index} className={index > 0 ? "mt-3" : undefined}>
                    {paragraph}
                  </p>
                ))}
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="seller">
              <AccordionTrigger>About the seller</AccordionTrigger>
              <AccordionContent>
                <div className="flex items-center gap-3">
                  <Avatar size="lg" shape="squircle">
                    {product.store.logoUrl ? (
                      <AvatarImage src={product.store.logoUrl} alt="" />
                    ) : null}
                    <AvatarFallback>
                      {product.store.name
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((w) => w[0] ?? "")
                        .join("")}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      {product.store.name}
                    </p>
                    <p className="text-xs text-neutral-500">
                      @{product.store.username}
                    </p>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <Link href={`/creator/${product.store.username}`}>
                    Visit storefront
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="delivery" className="border-b-0">
              <AccordionTrigger>Delivery and returns</AccordionTrigger>
              <AccordionContent>
                <p className="leading-relaxed">
                  Delivery is arranged by the seller and the exact charge is
                  confirmed at checkout once you enter your city. Return and
                  exchange terms are set by each seller and shown on their
                  storefront.
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </div>

      {related.length > 0 ? (
        <section className="mt-20">
          <Separator className="mb-12" />
          <SectionHeader
            overline="You may also like"
            title="Related products"
          />
          <div className="mt-8">
            <ProductRail products={related} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
