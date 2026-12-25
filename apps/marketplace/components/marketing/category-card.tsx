import type { Category } from "@marketplace/types";
import { cn } from "@marketplace/ui";
import {
  Apple,
  Baby,
  BookOpen,
  Briefcase,
  Coffee,
  Cookie,
  Crown,
  Droplets,
  Dumbbell,
  Flame,
  Gem,
  Gift,
  Glasses,
  Home,
  Laptop,
  type LucideIcon,
  Palette,
  Scissors,
  ShoppingBag,
  Shirt,
  Sparkles,
  Watch,
  Wind,
} from "lucide-react";
import Link from "next/link";
import { pluralize } from "../../lib/format";

type Visual = { Icon: LucideIcon; bg: string; fg: string };

const VISUALS: Record<string, Visual> = {
  "womens-fashion":           { Icon: Shirt,       bg: "#dccbff", fg: "#251337" },
  "unstitched-lawn":          { Icon: Scissors,    bg: "#dcff59", fg: "#251337" },
  "pret-ready-to-wear":       { Icon: Shirt,       bg: "#ff795f", fg: "#251337" },
  "eastern-formals-bridal":   { Icon: Gem,         bg: "#ff795f", fg: "#251337" },
  "abayas-modest-wear":       { Icon: Shirt,       bg: "#dccbff", fg: "#251337" },
  "winterwear":               { Icon: Wind,        bg: "#dcff59", fg: "#251337" },
  "mens-fashion":             { Icon: Shirt,       bg: "#fce7f3", fg: "#251337" },
  "mens-shalwar-kameez":      { Icon: Shirt,       bg: "#ff795f", fg: "#251337" },
  "kids-baby":                { Icon: Baby,        bg: "#fce7f3", fg: "#251337" },
  "footwear":                 { Icon: Sparkles,    bg: "#dcff59", fg: "#251337" },
  "khussa-traditional-shoes": { Icon: Sparkles,    bg: "#dcff59", fg: "#251337" },
  "accessories":              { Icon: Sparkles,    bg: "#dccbff", fg: "#251337" },
  "bags-handbags":            { Icon: ShoppingBag, bg: "#ff795f", fg: "#251337" },
  "jewellery":                { Icon: Gem,         bg: "#fce7f3", fg: "#251337" },
  "watches":                  { Icon: Watch,       bg: "#251337", fg: "#dcff59" },
  "sunglasses-eyewear":       { Icon: Glasses,     bg: "#dccbff", fg: "#251337" },
  "beauty-skincare":          { Icon: Sparkles,    bg: "#fce7f3", fg: "#251337" },
  "fragrances-attar":         { Icon: Droplets,    bg: "#251337", fg: "#dcff59" },
  "hair-care":                { Icon: Scissors,    bg: "#dccbff", fg: "#251337" },
  "sports-fitness":           { Icon: Dumbbell,    bg: "#dcff59", fg: "#251337" },
  "designer-collections":     { Icon: Crown,       bg: "#251337", fg: "#dcff59" },
  "leather-goods":            { Icon: Briefcase,   bg: "#dcff59", fg: "#251337" },
  "home-decor":               { Icon: Home,        bg: "#dccbff", fg: "#251337" },
  "home-ceramics":            { Icon: Coffee,      bg: "#dcff59", fg: "#251337" },
  "candles-lifestyle":        { Icon: Flame,       bg: "#dcff59", fg: "#251337" },
  "gifting-gift-sets":        { Icon: Gift,        bg: "#dccbff", fg: "#251337" },
  "pantry":                   { Icon: Apple,       bg: "#ff795f", fg: "#251337" },
  "handmade-artisan-food":    { Icon: Cookie,      bg: "#dccbff", fg: "#251337" },
  "art-prints":               { Icon: Palette,     bg: "#fce7f3", fg: "#251337" },
  "stationery":               { Icon: BookOpen,    bg: "#ff795f", fg: "#251337" },
  "tech-desk":                { Icon: Laptop,      bg: "#dcff59", fg: "#251337" },
  "clothing":                 { Icon: Shirt,       bg: "#dcff59", fg: "#251337" },
};

const FALLBACKS: Visual[] = [
  { Icon: ShoppingBag, bg: "#dccbff", fg: "#251337" },
  { Icon: Sparkles,    bg: "#dcff59", fg: "#251337" },
  { Icon: Gift,        bg: "#ff795f", fg: "#251337" },
  { Icon: Gem,         bg: "#dcff59", fg: "#251337" },
];

function getVisual(slug: string, index: number): Visual {
  return VISUALS[slug] ?? FALLBACKS[index % FALLBACKS.length]!;
}

export function CategoryCard({
  category,
  index = 0,
  className,
}: {
  category: Category;
  index?: number;
  className?: string;
}) {
  const { Icon, bg, fg } = getVisual(category.slug, index);

  return (
    <Link
      href={`/products?category=${encodeURIComponent(category.slug)}`}
      className={cn("group block min-w-0 text-center", className)}
    >
      {/* Coloured tile */}
      <div
        className="tr-category relative flex aspect-[1.25] items-center justify-center rounded-[1.3rem] border-2 border-ink transition-transform duration-300 motion-safe:group-hover:-translate-y-1"
        style={{
          background: bg,
          color: fg,
          boxShadow: "2px 3px 0 #251337",
        }}
      >
        <Icon
          strokeWidth={1.6}
          className="-rotate-6 transition-transform duration-300 motion-safe:group-hover:rotate-0 motion-safe:group-hover:scale-110"
          style={{ width: "37%", height: "46%", color: fg }}
          aria-hidden="true"
        />
      </div>

      {/* Label */}
      <div className="mt-4 px-0.5">
        <p className="text-sm font-bold leading-tight tracking-tight sm:text-base text-ink">
          {category.name}
        </p>
        <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
          {pluralize(category.productCount, "product")}
        </p>
      </div>
    </Link>
  );
}
