"use client";

import type { UserSummary } from "@marketplace/types";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Skeleton,
  cn,
  initialsFrom,
} from "@marketplace/ui";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { accountApi } from "../../lib/api";
import { config } from "../../lib/config";
import {
  ACCOUNT_NAV,
  isAccountSection,
  type AccountNavItem,
} from "./account-nav";

/**
 * Account frame: compact header, persistent navigation, single content panel.
 *
 * Motion is deliberately minimal. Navigation is instant — no entrance
 * animation, no sliding indicator — because switching sections is a utility
 * action, not a reveal. Only hover and focus transition.
 */
export function AccountShell({ children }: { children: ReactNode }) {
  const router = useRouter();

  const profile = useQuery({
    queryKey: ["account", "profile"],
    queryFn: accountApi.getProfile,
    retry: false,
  });

  if (profile.isError) {
    if (accountApi.hasStatus(profile.error, 401)) {
      router.replace("/login?next=account");
      return null;
    }
    return (
      <div className="page-shell py-16">
        <p role="alert" className="text-sm text-danger">
          We could not load your account. Please refresh the page.
        </p>
      </div>
    );
  }

  const user = profile.data;

  return (
    <div className="page-shell py-8 sm:py-10">
      <AccountHeader user={user} onSignOut={() => void handleSignOut(router)} />

      <div className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-10">
        {/* The nav reads ?section=, so it is suspended for prerender. */}
        <Suspense fallback={<div className="lg:h-96" />}>
          <AccountNavigation user={user} />
        </Suspense>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

async function handleSignOut(router: ReturnType<typeof useRouter>) {
  try {
    await accountApi.signOut();
  } finally {
    router.replace("/login");
  }
}

function AccountHeader({
  user,
  onSignOut,
}: {
  user: UserSummary | undefined;
  onSignOut: () => void;
}) {
  const [signingOut, setSigningOut] = useState(false);
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ");

  return (
    <header className="flex items-center justify-between gap-4 border-b border-neutral-200 pb-5">
      <div className="flex min-w-0 items-center gap-3.5">
        <Avatar size="lg" shape="squircle">
          {user?.profileImageUrl ? (
            <AvatarImage src={user.profileImageUrl} alt="" />
          ) : null}
          <AvatarFallback>{initialsFrom(name || "Account")}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          {user ? (
            <>
              <h1 className="truncate text-lg font-medium tracking-tight sm:text-xl">
                {name || "Your account"}
              </h1>
              <p className="mt-0.5 truncate text-sm text-neutral-500">
                Manage your details, orders and delivery addresses.
              </p>
            </>
          ) : (
            <>
              <Skeleton className="h-6 w-44 rounded-sm" />
              <Skeleton className="mt-2 h-4 w-60 rounded-sm" />
            </>
          )}
        </div>
      </div>

      <Button
        variant="ghost"
        size="sm"
        className="shrink-0 text-neutral-500"
        loading={signingOut}
        onClick={() => {
          setSigningOut(true);
          onSignOut();
        }}
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Sign out</span>
      </Button>
    </header>
  );
}

function AccountNavigation({ user }: { user: UserSummary | undefined }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sectionParam = searchParams.get("section");
  const section = isAccountSection(sectionParam) ? sectionParam : "overview";
  const isSeller = Boolean(user?.sellerProfile);

  const groups = ACCOUNT_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.sellerOnly || isSeller),
  })).filter((group) => group.items.length > 0);

  const isActive = (item: AccountNavItem) =>
    item.href
      ? pathname === item.href
      : pathname === "/account" && item.section === section;

  const hrefFor = (item: AccountNavItem) => {
    if (item.external) return config.sellerPortalUrl;
    if (item.href) return item.href;
    return item.section === "overview"
      ? "/account"
      : `/account?section=${item.section}`;
  };

  return (
    <>
      {/* Mobile: a single scrollable row, no hidden state to discover. */}
      <nav
        aria-label="Account sections"
        className="scroll-rail -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:hidden"
      >
        {groups.flatMap((group) =>
          group.items.map((item) => (
            <AccountNavChip
              key={item.label}
              item={item}
              href={hrefFor(item)}
              active={isActive(item)}
            />
          )),
        )}
      </nav>

      {/* Desktop: grouped sidebar. */}
      <nav aria-label="Account sections" className="hidden lg:block">
        <div className="sticky top-24 space-y-5">
          {groups.map((group) => (
            <div key={group.title}>
              <h2 className="px-2.5 pb-1.5 text-overline font-medium uppercase tracking-[0.14em] text-neutral-400">
                {group.title}
              </h2>
              <ul className="space-y-px">
                {group.items.map((item) => (
                  <li key={item.label}>
                    <AccountNavLink
                      item={item}
                      href={hrefFor(item)}
                      active={isActive(item)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
    </>
  );
}

function AccountNavLink({
  item,
  href,
  active,
}: {
  item: AccountNavItem;
  href: string;
  active: boolean;
}) {
  const Icon = item.icon;
  const className = cn(
    "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors duration-150",
    active
      ? "bg-neutral-100 font-medium text-ink"
      : "text-neutral-600 hover:bg-neutral-100/70 hover:text-ink",
  );

  const content = (
    <>
      <Icon
        className={cn(
          "h-4 w-4 shrink-0",
          active ? "text-ink" : "text-neutral-400",
        )}
        aria-hidden="true"
      />
      <span className="truncate">{item.label}</span>
      {item.external ? (
        <ChevronRight
          className="ml-auto h-3.5 w-3.5 text-neutral-300"
          aria-hidden="true"
        />
      ) : null}
    </>
  );

  if (item.external) {
    return (
      <a href={href} className={className}>
        {content}
      </a>
    );
  }

  return (
    <Link
      href={href}
      className={className}
      aria-current={active ? "page" : undefined}
    >
      {content}
    </Link>
  );
}

function AccountNavChip({
  item,
  href,
  active,
}: {
  item: AccountNavItem;
  href: string;
  active: boolean;
}) {
  const className = cn(
    "shrink-0 whitespace-nowrap rounded-md border px-3 py-1.5 text-sm transition-colors duration-150",
    active
      ? "border-ink bg-ink font-medium text-canvas"
      : "border-neutral-200 bg-surface text-neutral-600",
  );

  if (item.external) {
    return (
      <a href={href} className={className}>
        {item.label}
      </a>
    );
  }

  return (
    <Link
      href={href}
      className={className}
      aria-current={active ? "page" : undefined}
    >
      {item.label}
    </Link>
  );
}
