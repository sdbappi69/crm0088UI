/**
 * Pure mapping functions between Spring Boot DTOs (./backend.ts) and the frontend types (../types.ts).
 * endpoints.ts applies them only when a request goes to the live backend, so mock mode is unchanged.
 */
export * from './tenancy'
export * from './notes'
