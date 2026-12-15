/**
 * Demo personas of the API's demo data (Azure demo, VITE_DEMO_BANNER=true). Source: crm0088API
 * docs/demo/DEMO_LOGINS.md, written by the API's demo seeder (scripts/demo.sh, scripts/demo-azure.sh). Every person
 * and company is fictional. Keep this list in step with that file; the mock API has its own users
 * (src/mocks/demoUsers.ts).
 */
export interface DemoPersona {
  email: string
  name: string
  label: string
}

export const DEMO_PERSONAS: readonly DemoPersona[] = [
  { email: 'owner@primepoint.example.com', name: 'Elaine Porter', label: 'Firm owner' },
  { email: 'admin@primepoint.example.com', name: 'Rachel Dunmore', label: 'Office administrator' },
  { email: 'supervisor@primepoint.example.com', name: 'Gordon Albright', label: 'Supervisor' },
  { email: 'caseworker@primepoint.example.com', name: 'Nina Castellano', label: 'Caseworker' },
  { email: 'associate@primepoint.example.com', name: 'Kevin Tran', label: 'Associate' },
  { email: 'intern@primepoint.example.com', name: 'Sophie Marsh', label: 'Intern' },
  { email: 'seasonal@primepoint.example.com', name: 'Darnell Price', label: 'Seasonal preparer (custom role)' },
  { email: 'owner@peachtreelegal.example.com', name: 'Peachtree Legal owner', label: 'Second firm owner (Peachtree Legal)' },
  { email: 'client@example.com', name: 'Dana Whitfield', label: 'Client (portal)' },
]
