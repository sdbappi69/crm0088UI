import { lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router'
import { Card, Skeleton, Tabs } from 'antd'
import { PageHeader } from '../../components/ui/PageHeader'
import { AiIcon } from '../../components/Ai'
import { useAiStatus } from '../../api/hooks'
import { usePermissionCheck } from '../../auth/permissions'
import { Forbidden } from '../../auth/RequirePermission'
import { RequireAvailable } from '../../auth/RequireAvailable'
import { TAB_PERMISSIONS } from '../../auth/routePermissions'
import { unavailableKeyForUrl } from '../../config/availability'
import { env } from '../../config/env'
import { FirmTab } from '../../features/settings/FirmTab'
import { RolesTab } from '../../features/settings/RolesTab'
import { CustomFieldsTab, MessageTemplatesTab, QuestionnairesTab, RequestTemplatesTab, ServiceTypesTab, WorkflowTemplatesTab } from '../../features/settings/TemplateTabs'
import { FolderTemplatesTab } from '../../features/settings/FolderTemplatesTab'
import { AuditTab, DocTypesTab, SecurityTab, SupportTab } from '../../features/settings/AdminTabs'

const AiSettingsTab = lazy(() => import('./AiSettingsTab'))
const DataTab = lazy(() => import('../../features/settings/DataTab'))

/**
 * Firm settings. Each tab needs its own permission (TAB_PERMISSIONS); the page shows the tabs the user may open
 * and a 403 for a ?tab= they may not. The AI tab appears only while the AI module is on (never in Phase 1).
 */
export default function Settings() {
  const [params, setParams] = useSearchParams()
  const can = usePermissionCheck()
  const ai = useAiStatus()
  const aiModule = env.aiEnabled && ai.data?.moduleEnabled === true
  const allowed = (key: string) => can(TAB_PERMISSIONS['/settings'][key] ?? []) && !unavailableKeyForUrl(`/settings?tab=${key}`) && (key !== 'ai' || aiModule)
  const lazyTab = (el: React.ReactNode) => <Suspense fallback={<Skeleton active />}>{el}</Suspense>
  const items = [
    { key: 'firm', label: 'Firm', children: <FirmTab /> },
    { key: 'roles', label: 'Roles', children: <RolesTab /> },
    { key: 'fields', label: 'Custom fields', children: <CustomFieldsTab /> },
    { key: 'services', label: 'Service types', children: <ServiceTypesTab /> },
    { key: 'folders', label: 'Folder templates', children: <FolderTemplatesTab /> },
    { key: 'workflows', label: 'Workflow templates', children: <WorkflowTemplatesTab /> },
    { key: 'requests', label: 'Request templates', children: <RequestTemplatesTab /> },
    { key: 'messages', label: 'Message templates', children: <MessageTemplatesTab /> },
    { key: 'questionnaires', label: 'Questionnaires', children: <QuestionnairesTab /> },
    { key: 'doctypes', label: 'Document types', children: <DocTypesTab /> },
    { key: 'support', label: 'Support access', children: <SupportTab /> },
    { key: 'security', label: 'Sign-ins', children: <SecurityTab /> },
    { key: 'audit', label: 'Audit log', children: <AuditTab /> },
    { key: 'data', label: 'Data', children: lazyTab(<DataTab />) },
    { key: 'ai', label: <span><AiIcon /> AI</span>, children: lazyTab(<AiSettingsTab />) },
  ].filter((t) => allowed(t.key))
  const tab = params.get('tab') ?? items[0]?.key ?? 'firm'
  const blockedKey = unavailableKeyForUrl(`/settings?tab=${tab}`)
  return (
    <>
      <PageHeader eyebrow="Firm" title="Settings" subtitle="How your firm works: people's roles, templates, security and data." />
      <Card>
        {blockedKey && can(TAB_PERMISSIONS['/settings'][tab] ?? []) ? (
          <RequireAvailable k={blockedKey}>{null}</RequireAvailable>
        ) : allowed(tab) && items.some((t) => t.key === tab) ? (
          <Tabs activeKey={tab} onChange={(k) => setParams({ tab: k })} items={items} className="p-settings-tabs" destroyOnHidden />
        ) : (
          <Forbidden />
        )}
      </Card>
    </>
  )
}
