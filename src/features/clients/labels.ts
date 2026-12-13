import type { ClientStatus, EntityType, RelationshipType } from '../../api/types'

export const CLIENT_STATUS_LABEL: Record<ClientStatus, string> = { PROSPECTIVE: 'Prospective', ACTIVE: 'Active', INACTIVE: 'Inactive', ARCHIVED: 'Archived' }
export const CLIENT_STATUS_COLOR: Record<ClientStatus, string> = { PROSPECTIVE: 'blue', ACTIVE: 'green', INACTIVE: 'orange', ARCHIVED: 'default' }
export const ENTITY_LABEL: Record<EntityType, string> = {
  SOLE_PROP: 'Sole proprietor', SINGLE_MEMBER_LLC: 'Single-member LLC', LLC: 'LLC', S_CORP: 'S corporation', C_CORP: 'C corporation',
  PARTNERSHIP: 'Partnership', TRUST: 'Trust', ESTATE: 'Estate', NONPROFIT: 'Nonprofit', OTHER: 'Other',
}
export const RELATIONSHIP_LABEL: Record<RelationshipType, string> = {
  SPOUSE: 'Spouse', DEPENDENT: 'Dependent', OWNER: 'Owner', OFFICER: 'Officer', PARTNER: 'Partner', PARENT_COMPANY: 'Parent company', SUBSIDIARY: 'Subsidiary', OTHER: 'Other',
}
export const US_STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ')
