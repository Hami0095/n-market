# Error handling

Return NestJS HTTP errors with a stable public code, human-readable message and optional field details. Do not leak stack traces or provider secrets. Log only correlation metadata and sanitized errors.

Validation failures are 400-level responses. Authentication failures are 401; authorization failures are 403; missing resources are 404. Conflicts and overselling return explicit conflict responses.
