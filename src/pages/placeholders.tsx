import { Placeholder } from '../components/Placeholder'
import { useTerms } from '../features/terms/useTerm'

/** Routed pages whose screens arrive in later milestones. Each is replaced by its feature page. */
export function ClientsPage() {
  const t = useTerms()
  return <Placeholder title={t.clients} />
}
export function EngagementsPage() {
  const t = useTerms()
  return <Placeholder title={t.engagements} />
}
export const TasksPage = () => <Placeholder title="My Tasks" />
export const DocumentsPage = () => <Placeholder title="Documents" />
export const MessagesPage = () => <Placeholder title="Messages" />
export const RequestsPage = () => <Placeholder title="Document Requests" />
export const SignaturesPage = () => <Placeholder title="E-Signatures" />
export const OnboardingPage = () => <Placeholder title="Onboarding" />
export const PortalHome = () => <Placeholder title="Home" />
export const PortalDocuments = () => <Placeholder title="Documents" />
export const PortalRequests = () => <Placeholder title="Requests" />
export const PortalMessages = () => <Placeholder title="Messages" />
export const PortalSignatures = () => <Placeholder title="Signatures" />
export const PortalProfilePage = () => <Placeholder title="Profile" />
export const PortalOnboarding = () => <Placeholder title="Onboarding" />
export const PublicOnboarding = () => <Placeholder title="Welcome" />
