/**
 * Demo accounts, the same as the backend's dev seeder (DemoDataSeeder): one per role in the demo firm, a client
 * linked to a personal and a business profile, a platform administrator and the owner of a second firm (to see
 * firm isolation). All people and companies are fictional. Small on purpose: the sign-in page imports it.
 */
export const DEMO_FIRM_NAME = 'Prime Point Tax and Accounting (demo)'
export const SECOND_FIRM_NAME = 'Harbor Law Group (demo)'

export const DEMO_USERS = [
  { email: 'owner@demo.local', name: 'Morgan Reyes', label: 'Firm owner' },
  { email: 'admin@demo.local', name: 'Dana Brooks', label: 'Office administrator' },
  { email: 'supervisor@demo.local', name: 'Sam Patel', label: 'Supervisor' },
  { email: 'caseworker@demo.local', name: 'Chris Nguyen', label: 'Accountant (caseworker)' },
  { email: 'associate@demo.local', name: 'Alex Kim', label: 'Associate' },
  { email: 'intern@demo.local', name: 'Taylor Ross', label: 'Intern' },
  { email: 'client@demo.local', name: 'Jamie Carter', label: 'Client (portal)' },
  { email: 'platform@demo.local', name: 'Pat Quinn', label: 'Platform administrator' },
  { email: 'owner@harbor.local', name: 'Riley Stone', label: 'Second firm owner' },
] as const

export const DEMO_USER = DEMO_USERS[0]
