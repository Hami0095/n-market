# API conventions

The API uses REST, JSON and the `/v1` prefix. Use domain-oriented resource routes and stable, explicit response shapes. Pagination should use cursor or offset conventions agreed per endpoint. Dates are ISO 8601 UTC strings.

External provider credentials never appear in API responses. All mutations require server authorization and validation.
