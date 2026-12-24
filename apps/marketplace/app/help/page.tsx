import type { Metadata } from "next";
import { HelpCentre } from "./help-centre";

export const metadata: Metadata = {
  title: "Help centre",
  description:
    "Answers to common questions about orders, payments, selling on Trinklin and account safety.",
};

export default function HelpPage() {
  return (
    <main id="main" className="page">
      <HelpCentre />
    </main>
  );
}
