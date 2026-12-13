/** Placeholders a message template may use (R7.9). The server fills them for one client and engagement. */
export const PLACEHOLDERS: { token: string; label: string }[] = [
  { token: '{{client.name}}', label: 'Client name' },
  { token: '{{client.firstName}}', label: 'Client first name' },
  { token: '{{client.number}}', label: 'Client number' },
  { token: '{{firm.name}}', label: 'Firm name' },
  { token: '{{engagement.number}}', label: 'Engagement number' },
  { token: '{{engagement.title}}', label: 'Engagement title' },
  { token: '{{staff.name}}', label: 'Your name' },
]
export const PLACEHOLDER_TOKENS = PLACEHOLDERS.map((p) => p.token)

/** Tokens in a body that are not known placeholders. */
export const unknownPlaceholders = (body: string) => [...body.matchAll(/\{\{\s*[^}]+\s*\}\}/g)].map((m) => m[0].replace(/\s/g, '')).filter((p) => !PLACEHOLDER_TOKENS.includes(p))
