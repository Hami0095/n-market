import type { Metadata } from "next";
import { AccountSections } from "../../components/account/account-sections";

export const metadata: Metadata = { title: "Overview" };

/**
 * Account sections.
 *
 * The visible section comes from `?section=`, so a section can be linked to
 * directly and browser back and forward move between them.
 */
export default function AccountPage() {
  return <AccountSections />;
}
