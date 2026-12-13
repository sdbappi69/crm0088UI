import { db, type ClientRec, type UserRec } from '../db'
import { notFound, user } from '../server'

/** The linked client profile for a CLIENT user (R6.1). Any other id is 404, so ids cannot be probed. */
export function portalClient(clientId: string | null | undefined, u: UserRec = user()): ClientRec {
  const c = db().clients.find((x) => x.id === clientId && x.firmId === u.firmId && x.portalUserIds.includes(u.id) && x.status !== 'ARCHIVED')
  return c ?? notFound('Client')
}

/** Every client profile the CLIENT user is linked to. */
export const portalClientIds = (u: UserRec = user()) => new Set(db().clients.filter((c) => c.firmId === u.firmId && c.portalUserIds.includes(u.id)).map((c) => c.id))
