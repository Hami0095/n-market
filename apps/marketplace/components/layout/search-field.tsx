"use client";

import { Input, cn } from "@marketplace/ui";
import { Search, X, Tag, Store, Package } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  useRef,
  useState,
  useEffect,
  useCallback,
  type FormEvent,
} from "react";
import {
  fetchSuggestions,
  type SearchSuggestions,
} from "../../lib/api/products";

export function SearchField({
  defaultValue = "",
  placeholder = "Search products or stores",
  expandOnFocus = true,
  autoFocus = false,
  size = "md",
  className,
  onSubmitted,
}: {
  defaultValue?: string;
  placeholder?: string;
  expandOnFocus?: boolean;
  autoFocus?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  onSubmitted?: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestions | null>(
    null,
  );
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasSuggestions =
    suggestions &&
    (suggestions.products.length > 0 ||
      suggestions.stores.length > 0 ||
      suggestions.categories.length > 0);

  const showDropdown = focused && hasSuggestions;

  // Flattened list for keyboard navigation
  const allItems: Array<{ href: string; label: string }> = suggestions
    ? [
        ...suggestions.categories.map((c) => ({
          href: `/search?q=${encodeURIComponent(c.name)}`,
          label: c.name,
        })),
        ...suggestions.stores.map((s) => ({
          href: `/creator/${s.slug}`,
          label: s.name,
        })),
        ...suggestions.products.map((p) => ({
          href: `/products/${p.slug}`,
          label: p.name,
        })),
      ]
    : [];

  const fetchDebounced = useCallback((term: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (term.length < 2) {
      setSuggestions(null);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      try {
        const data = await fetchSuggestions(term);
        setSuggestions(data);
        setActiveIndex(-1);
      } catch {
        setSuggestions(null);
      }
    }, 180);
  }, []);

  useEffect(() => {
    fetchDebounced(value);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value, fetchDebounced]);

  function navigate(href: string) {
    setSuggestions(null);
    setFocused(false);
    inputRef.current?.blur();
    router.push(href);
    onSubmitted?.();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (activeIndex >= 0 && allItems[activeIndex]) {
      navigate(allItems[activeIndex].href);
      return;
    }
    const term = value.trim();
    router.push(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
    setSuggestions(null);
    inputRef.current?.blur();
    onSubmitted?.();
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (!showDropdown) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, allItems.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (event.key === "Escape") {
      setSuggestions(null);
      setActiveIndex(-1);
    }
  }

  // Build a flat index offset per section for keyboard highlighting
  const catCount = suggestions?.categories.length ?? 0;
  const storeCount = suggestions?.stores.length ?? 0;

  return (
    <div
      className={cn(
        "relative transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        expandOnFocus &&
          (focused || value ? "w-full lg:w-80" : "w-full lg:w-56"),
        !expandOnFocus && "w-full",
        className,
      )}
    >
      <form role="search" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="site-search">
          Search products or stores
        </label>
        <Input
          id="site-search"
          ref={inputRef}
          type="search"
          inputMode="search"
          autoFocus={autoFocus}
          autoComplete="off"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          inputSize={size}
          aria-autocomplete="list"
          aria-expanded={showDropdown ? "true" : "false"}
          aria-controls="search-suggestions"
          className="rounded-full bg-neutral-100 border-transparent hover:bg-neutral-200/70 focus:bg-surface"
          leading={<Search className="h-4 w-4" aria-hidden="true" />}
          trailing={
            value ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setValue("");
                  setSuggestions(null);
                  inputRef.current?.focus();
                }}
                className="grid h-6 w-6 place-items-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-200 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null
          }
        />
      </form>

      {showDropdown ? (
        <div
          ref={dropdownRef}
          id="search-suggestions"
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-neutral-200 bg-surface shadow-lg"
        >
          {suggestions!.categories.length > 0 ? (
            <section>
              <p className="px-3 pb-1 pt-2.5 text-[10px] font-medium uppercase tracking-widest text-neutral-400">
                Categories
              </p>
              {suggestions!.categories.map((cat, i) => (
                <button
                  key={cat.id}
                  role="option"
                  aria-selected={activeIndex === i}
                  onMouseDown={() =>
                    navigate(`/search?q=${encodeURIComponent(cat.name)}`)
                  }
                  className={cn(
                    "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors",
                    activeIndex === i
                      ? "bg-neutral-100 text-ink"
                      : "hover:bg-neutral-50",
                  )}
                >
                  <Tag className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
                  {cat.name}
                </button>
              ))}
            </section>
          ) : null}

          {suggestions!.stores.length > 0 ? (
            <section>
              <p className="px-3 pb-1 pt-2.5 text-[10px] font-medium uppercase tracking-widest text-neutral-400">
                Stores
              </p>
              {suggestions!.stores.map((store, i) => (
                <button
                  key={store.id}
                  role="option"
                  aria-selected={activeIndex === catCount + i}
                  onMouseDown={() => navigate(`/creator/${store.slug}`)}
                  className={cn(
                    "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors",
                    activeIndex === catCount + i
                      ? "bg-neutral-100 text-ink"
                      : "hover:bg-neutral-50",
                  )}
                >
                  {store.logoUrl ? (
                    <Image
                      src={store.logoUrl}
                      alt=""
                      width={20}
                      height={20}
                      className="h-5 w-5 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <Store className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
                  )}
                  <span>{store.name}</span>
                  <span className="text-xs text-neutral-400">@{store.slug}</span>
                </button>
              ))}
            </section>
          ) : null}

          {suggestions!.products.length > 0 ? (
            <section>
              <p className="px-3 pb-1 pt-2.5 text-[10px] font-medium uppercase tracking-widest text-neutral-400">
                Products
              </p>
              {suggestions!.products.map((product, i) => (
                <button
                  key={product.id}
                  role="option"
                  aria-selected={activeIndex === catCount + storeCount + i}
                  onMouseDown={() => navigate(`/products/${product.slug}`)}
                  className={cn(
                    "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors",
                    activeIndex === catCount + storeCount + i
                      ? "bg-neutral-100 text-ink"
                      : "hover:bg-neutral-50",
                  )}
                >
                  {product.imageUrl ? (
                    <Image
                      src={product.imageUrl}
                      alt=""
                      width={28}
                      height={28}
                      className="h-7 w-7 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <Package className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
                  )}
                  {product.name}
                </button>
              ))}
            </section>
          ) : null}

          <div className="border-t border-neutral-100 px-3 py-2">
            <button
              onMouseDown={handleSubmit as unknown as React.MouseEventHandler}
              className="text-xs text-neutral-500 hover:text-ink"
            >
              Search for &ldquo;{value}&rdquo; &rarr;
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
