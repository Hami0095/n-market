import { describe, expect, it } from "vitest";
import {
  delegatedAccessApprovalSchema,
  delegatedAccessRequestSchema,
  onboardingBusinessSchema,
  storefrontHomepageSchema,
  storefrontThemeSchema,
} from "../storefront";
import { defaultConfig } from "../storefront-defaults";

/**
 * Storefront configuration is seller input that ends up on a public page, so
 * these tests are mostly about what the schemas REFUSE: no markup, no script,
 * no off-site links, no colours that are not colours.
 */

const theme = defaultConfig("Sana Threadworks").theme;

describe("storefrontThemeSchema", () => {
  it("accepts the defaults a new store is created with", () => {
    expect(storefrontThemeSchema.safeParse(theme).success).toBe(true);
  });

  it("rejects a colour that is not a hex colour", () => {
    const result = storefrontThemeSchema.safeParse({
      ...theme,
      colors: { ...theme.colors, primary: "red; background: url(x)" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown preset rather than passing it through", () => {
    expect(
      storefrontThemeSchema.safeParse({ ...theme, preset: "CUSTOM" }).success,
    ).toBe(false);
  });

  it("keeps typography independent of the preset", () => {
    // Every preset is created on DEFAULT; nothing in the schema ties the two.
    expect(theme.font).toBe("DEFAULT");
  });
});

describe("storefrontHomepageSchema", () => {
  const section = {
    id: "hero",
    kind: "HERO" as const,
    enabled: true,
    content: { heading: "New season" },
  };

  it("accepts a plain section", () => {
    expect(
      storefrontHomepageSchema.safeParse({ sections: [section] }).success,
    ).toBe(true);
  });

  it("rejects a javascript: link in a call to action", () => {
    const result = storefrontHomepageSchema.safeParse({
      sections: [
        {
          ...section,
          content: { ...section.content, ctaHref: "javascript:alert(1)" },
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("rejects an off-site call to action", () => {
    const result = storefrontHomepageSchema.safeParse({
      sections: [
        {
          ...section,
          content: { ...section.content, ctaHref: "https://example.com" },
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a data: image address", () => {
    const result = storefrontHomepageSchema.safeParse({
      sections: [
        {
          ...section,
          content: {
            ...section.content,
            imageUrl: "data:text/html;base64,PHNjcmlwdD4=",
          },
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("rejects duplicate section ids", () => {
    const result = storefrontHomepageSchema.safeParse({
      sections: [section, section],
    });
    expect(result.success).toBe(false);
  });
});

describe("onboardingBusinessSchema", () => {
  it("requires only a name and a handle", () => {
    const result = onboardingBusinessSchema.safeParse({
      storeName: "Sana Threadworks",
      username: "sanathreadworks",
    });
    expect(result.success).toBe(true);
  });

  it("does not block on a missing Instagram username", () => {
    const result = onboardingBusinessSchema.safeParse({
      storeName: "Sana Threadworks",
      username: "sanathreadworks",
      instagramUsername: null,
      description: null,
      contactEmail: null,
      contactPhone: null,
    });
    expect(result.success).toBe(true);
  });

  it("rejects a handle that would not be safe in a URL", () => {
    expect(
      onboardingBusinessSchema.safeParse({
        storeName: "Sana Threadworks",
        username: "sana threadworks!",
      }).success,
    ).toBe(false);
  });
});

describe("delegated access", () => {
  it("caps a requested window at 72 hours", () => {
    const base = {
      sellerProfileId: "11111111-1111-4111-8111-111111111111",
      permissions: ["STORE_THEME_MANAGE"],
      reason: "To set up your theme and homepage for you.",
    };
    expect(
      delegatedAccessRequestSchema.safeParse({ ...base, hours: 72 }).success,
    ).toBe(true);
    expect(
      delegatedAccessRequestSchema.safeParse({ ...base, hours: 500 }).success,
    ).toBe(false);
  });

  it("refuses an approval that grants nothing", () => {
    expect(
      delegatedAccessApprovalSchema.safeParse({ permissions: [] }).success,
    ).toBe(false);
  });

  it("refuses a permission outside the delegable set", () => {
    expect(
      delegatedAccessApprovalSchema.safeParse({
        // There is deliberately no permission for payouts or credentials.
        permissions: ["PAYOUT_MANAGE"],
      }).success,
    ).toBe(false);
  });
});
