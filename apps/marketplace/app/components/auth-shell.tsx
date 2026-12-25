import { Gem, Gift, ShoppingBag, Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      {/* Left brand panel — hidden on mobile */}
      <div className="auth-brand" aria-hidden="true">
        <div className="auth-brand-inner">
          <Link
            href="/"
            className="auth-logo"
            tabIndex={-1}
            aria-hidden="true"
          >
            Trinklin
          </Link>
          <p className="auth-tagline">
            Independent brands.
            <br />
            <em>Buy direct.</em>
          </p>

          {/* Decorative tiles */}
          <div className="auth-tiles">
            <span style={{ background: "#dccbff" }}>
              <ShoppingBag size={20} strokeWidth={1.6} color="#251337" />
            </span>
            <span style={{ background: "#dcff59" }}>
              <Sparkles size={20} strokeWidth={1.6} color="#251337" />
            </span>
            <span style={{ background: "#ff795f" }}>
              <Gem size={20} strokeWidth={1.6} color="#251337" />
            </span>
            <span style={{ background: "#fce7f3" }}>
              <Gift size={20} strokeWidth={1.6} color="#251337" />
            </span>
          </div>

          <p className="auth-brand-sub">
            Hundreds of Pakistani makers and Instagram businesses, each with
            their own shop.
          </p>
        </div>
      </div>

      {/* Right form panel */}
      <div className="auth-form-side">
        <div className="auth-form-inner">{children}</div>
      </div>
    </div>
  );
}
