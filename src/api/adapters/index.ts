/**
 * Pure mapping functions between Spring Boot DTOs (./backend.ts) and the frontend types (../types.ts). The Phase 1
 * contract uses the same shapes on both sides, so only null handling lives here. endpoints.ts applies them only
 * when a request goes to the live backend, so mock mode is unchanged.
 */
export * from './tenancy'
