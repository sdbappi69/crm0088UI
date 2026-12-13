import type { NotificationType } from '../../api/types'

/** R13.1 notification types, in plain words. Shared by the mock server and the preferences screen. */
export const NOTIFICATION_LABEL: Record<NotificationType, string> = {
  CLIENT_REGISTERED: 'New client registration',
  DOCUMENT_UPLOADED: 'New document uploaded',
  CLIENT_MESSAGE: 'New message',
  TASK_ASSIGNED: 'Work assigned to you',
  TASK_TRANSFERRED: 'Work transferred to you',
  TASK_REASSIGNED: 'Work reassigned',
  DEADLINE_UPCOMING: 'Deadline coming up',
  TASK_OVERDUE: 'Task overdue',
  DOCUMENT_REQUESTED: 'Documents requested',
  REQUESTED_DOCUMENT_RECEIVED: 'Requested document received',
  REVIEW_REQUESTED: 'Review requested',
  SIGNATURE_REQUESTED: 'Signature requested',
  SIGNATURE_COMPLETED: 'Signature completed',
  ENGAGEMENT_COMPLETED: 'Engagement completed',
  SUSPICIOUS_LOGIN: 'Unusual sign-in',
}

export const NOTIFICATION_TYPES = Object.keys(NOTIFICATION_LABEL) as NotificationType[]

/** Types clients receive (the portal); the rest are staff-only. */
export const CLIENT_TYPES: NotificationType[] = ['DOCUMENT_REQUESTED', 'SIGNATURE_REQUESTED', 'CLIENT_MESSAGE', 'SUSPICIOUS_LOGIN']
