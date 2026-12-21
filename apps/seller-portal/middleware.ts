import { NextRequest, NextResponse } from "next/server";

const marketplaceUrl =
  process.env.NEXT_PUBLIC_MARKETPLACE_URL ?? "http://localhost:3000";
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/v1";

export async function middleware(request: NextRequest) {
  const accessToken = request.cookies.get("access_token")?.value;
  if (!accessToken) return redirectToSignIn(request);

  let response: Response;
  try {
    response = await fetch(`${apiUrl}/auth/me`, {
      headers: { authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { message: "Seller portal sign-in is temporarily unavailable." },
      { status: 503 },
    );
  }

  if (response.status === 401) return redirectToSignIn(request);
  if (!response.ok) {
    return NextResponse.json(
      { message: "Seller portal sign-in is temporarily unavailable." },
      { status: 503 },
    );
  }

  const user = (await response.json()) as {
    roles?: unknown;
    sellerProfile?: unknown;
    status?: unknown;
  };
  const hasSellerRole =
    Array.isArray(user.roles) && user.roles.includes("SELLER");
  const hasSellerProfile =
    typeof user.sellerProfile === "object" && user.sellerProfile !== null;

  if (user.status !== "ACTIVE") return redirectToSignIn(request);
  if (hasSellerRole && hasSellerProfile) {
    if (request.nextUrl.pathname === "/onboarding") {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }
  if (
    request.nextUrl.pathname === "/onboarding" &&
    Array.isArray(user.roles) &&
    user.roles.includes("CUSTOMER")
  ) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/onboarding", request.url));
}

function redirectToSignIn(request: NextRequest) {
  const loginUrl = new URL("/login", marketplaceUrl);
  loginUrl.searchParams.set("next", "seller");
  loginUrl.searchParams.set(
    "returnPath",
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.).*)"],
};
