import { Placeholder } from '../components/Placeholder'
import { useTerms } from '../features/terms/useTerm'

/** Routed pages whose screens arrive in later milestones. Each is replaced by its feature page. */
export function EngagementsPage() {
  const t = useTerms()
  return <Placeholder title={t.engagements} />
}
export const TasksPage = () => <Placeholder title="My Tasks" />
