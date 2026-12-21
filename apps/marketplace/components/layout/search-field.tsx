"use client";

import { Input, cn } from "@marketplace/ui";
import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

/**
 * Search input that widens on focus.
 *
 * Width is animated with a CSS transition on `width` only at the navbar's
 * fixed size, which the browser can handle without reflowing the page, and
 * submitting navigates to `/search` so results are shareable and survive a
 * refresh.
 */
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
  const inputRef = useRef<HTMLInputElement>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const term = value.trim();
    router.push(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
    inputRef.current?.blur();
    onSubmitted?.();
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={cn(
        "transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        expandOnFocus &&
          (focused || value ? "w-full lg:w-80" : "w-full lg:w-56"),
        !expandOnFocus && "w-full",
        className,
      )}
    >
      <label className="sr-only" htmlFor="site-search">
        Search products or stores
      </label>
      <Input
        id="site-search"
        ref={inputRef}
        type="search"
        inputMode="search"
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        inputSize={size}
        className="rounded-full bg-neutral-100 border-transparent hover:bg-neutral-200/70 focus:bg-surface"
        leading={<Search className="h-4 w-4" aria-hidden="true" />}
        trailing={
          value ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setValue("");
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
  );
}
