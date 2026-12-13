/** Plain names for audit actions (R14.3). Unknown actions read as their words: CLIENT_UPDATED -> "Client updated". */
export const AUDIT_ACTIONS: Record<string, string> = {
  DOCUMENT_VIEW: 'Document viewed',
  DOCUMENT_DOWNLOAD: 'Document downloaded',
  DOCUMENT_PRINT: 'Document printed',
  DOCUMENT_UPLOAD: 'Document uploaded',
  DOCUMENT_DELETE: 'Document deleted',
  DOCUMENT_RESTORE: 'Document restored',
  TIN_REVEAL: 'SSN or EIN revealed',
  LOGIN: 'Signed in',
  LOGIN_FAILED: 'Sign-in failed',
  SUSPICIOUS_LOGIN: 'Unusual sign-in',
  USER_STATUS_CHANGED: 'Employee status changed',
  ROLE_CHANGED: 'Role changed',
  WORKFLOW_OVERRIDE: 'Workflow overridden',
  SUPPORT_ACCESS: 'Platform support access',
  EXPORT_STARTED: 'Data export started',
  EXPORT_READY: 'Data export ready',
  EXPORT_DOWNLOADED: 'Data export downloaded',
  ENGAGEMENT_CREATED: 'Engagement created',
  ENGAGEMENT_COMPLETED: 'Engagement completed',
  RETENTION_DISPOSED: 'Documents disposed (retention)',
}

export function actionLabel(action: string): string {
  if (AUDIT_ACTIONS[action]) return AUDIT_ACTIONS[action]
  const words = action.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}
