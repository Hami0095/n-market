# API conventions

The API uses REST, JSON and the `/v1` prefix. Use domain-oriented resource routes and stable, explicit response shapes. Pagination should use cursor or offset conventions agreed per endpoint. Dates are ISO 8601 UTC strings.

External provider credentials never appear in API responses. All mutations require server authorization and validation.

## Identity endpoints

Authentication endpoints use `/v1/auth`: register, login, refresh, logout, verify-email, verify-phone, resend-verification, forgot-password, reset-password and me. Access and rotating refresh tokens are set as `HttpOnly`, `SameSite=Strict` cookies; API clients may also send an access token in the `Authorization: Bearer` header.

User identity and addresses use `/v1/users/me`, `/contacts` and `/addresses`. Contact and address mutations are scoped to the authenticated user. Registration requires email, phone and password; each contact is verified independently. Contact values are normalized before global uniqueness checks. Database partial unique indexes enforce one primary contact per user/type and one default address per user. The API returns mock verification preview codes only in development/test mode. Registration and reset responses identify unconfigured delivery; resend responses remain generic outside development/test. A real email/SMS adapter must be configured before production onboarding.

## Sellers and storefronts

Authenticated customers create their seller profile and initial store with `POST /v1/seller/onboarding`. Seller-only endpoints are `GET /v1/seller/me`, `PATCH /v1/seller/store` and `POST /v1/seller/store/logo` (multipart field `file`, PNG/JPEG/WebP, up to 5 MB). Ownership is resolved from the authenticated user; seller roles alone do not grant access without a seller profile.

`GET /v1/stores/:slug` is public and returns only storefront branding and the currently empty products list. Seller contact details are excluded. The development image adapter stores logos under `apps/api/uploads`; configure `API_PUBLIC_URL` to the API's externally reachable base URL. Replace local disk storage with durable object storage before production deployment.
