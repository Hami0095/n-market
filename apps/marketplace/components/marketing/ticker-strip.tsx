"use client";

const ITEMS = [
  "Women's Fashion",
  "Lawn & Unstitched",
  "Fragrances & Attar",
  "Designer Collections",
  "Jewellery",
  "Handmade Goods",
  "Beauty & Skincare",
  "Khussa & Shoes",
  "Home Decor",
  "Art & Prints",
  "Gifting",
  "Men's Fashion",
];

const STAR = (
  <span
    aria-hidden="true"
    className="mx-7 sm:mx-10 inline-block shrink-0 align-middle text-[#dcff59]"
    style={{ fontSize: "1.15em", lineHeight: 1 }}
  >
    ✳
  </span>
);

export function TickerStrip() {
  const doubled = [...ITEMS, ...ITEMS];

  return (
    <div
      className="overflow-hidden select-none"
      style={{ background: "#251337", padding: "clamp(1rem, 1.6vw, 1.5rem) 0" }}
    >
      <div
        className="tr-ticker flex w-max whitespace-nowrap"
        style={{ animation: "ticker 56s linear infinite" }}
      >
        {doubled.map((item, i) => (
          <span
            key={i}
            className="inline-flex items-center text-lg font-bold tracking-[-0.045em] sm:text-2xl"
            style={{ color: "#fcf9f2" }}
          >
            {item}
            {STAR}
          </span>
        ))}
      </div>

      <style>{`
        @keyframes ticker {
          from { transform: translateX(0); }
          to   { transform: translateX(-50%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .tr-ticker { animation: none !important; }
        }
      `}</style>
    </div>
  );
}
