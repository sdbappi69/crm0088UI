import { lazy, Suspense } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Typography } from 'antd'
import { PageHeader } from '../../components/ui/PageHeader'
import { useTerms } from '../terms/useTerm'
import { useDocument } from './api'
import { ClientPicker } from '../clients/ClientPicker'
import { useClient } from '../clients/api'
import { EmptyState } from '../../components/ui/EmptyState'

const Browser = lazy(() => import('./DocumentsBrowser'))
const Viewer = lazy(() => import('./viewer/DocumentViewer'))

/** R3, R4: documents of one client at a time. /documents/:id opens a file directly (links from notifications). */
export default function DocumentsPage() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const t = useTerms()
  const linked = useDocument(id ?? '')
  const clientId = params.get('clientId') ?? linked.data?.clientId ?? ''
  const client = useClient(clientId)
  return (
    <>
      <PageHeader title="Documents" subtitle={`Folders and files of one ${t.lc.client} at a time.`} />
      <div className="p-card" style={{ marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography.Text strong>{t.client}</Typography.Text>
        <ClientPicker value={clientId || undefined} label={client.data ? `${client.data.clientNumber} ${client.data.displayName}` : undefined} onChange={(v) => setParams(v ? { clientId: v } : {})} style={{ width: 360, maxWidth: '100%' }} />
      </div>
      {clientId ? (
        <Suspense fallback={null}>
          <Browser key={clientId} clientId={clientId} />
        </Suspense>
      ) : (
        <div className="p-card"><EmptyState compact title={`Pick a ${t.lc.client} to see their documents.`} /></div>
      )}
      {id && (
        <Suspense fallback={null}>
          <Viewer id={id} onClose={() => navigate(clientId ? `/documents?clientId=${encodeURIComponent(clientId)}` : '/documents')} />
        </Suspense>
      )}
    </>
  )
}
