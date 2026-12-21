"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AddressesSection } from "./addresses-section";
import { ContactsSection } from "./contacts-section";
import { OverviewSection } from "./overview-section";
import { ProfileSection } from "./profile-section";
import { SecuritySection } from "./security-section";
import { isAccountSection } from "./account-nav";

export function AccountSections() {
  return (
    <Suspense fallback={null}>
      <SelectedSection />
    </Suspense>
  );
}

function SelectedSection() {
  const searchParams = useSearchParams();
  const param = searchParams.get("section");
  const section = isAccountSection(param) ? param : "overview";

  switch (section) {
    case "profile":
      return <ProfileSection />;
    case "contacts":
      return <ContactsSection />;
    case "addresses":
      return <AddressesSection />;
    case "security":
      return <SecuritySection />;
    default:
      return <OverviewSection />;
  }
}
