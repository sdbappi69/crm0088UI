import { PageHeader } from '../../components/PageHeader'
import { Placeholder } from '../../components/Placeholder'
import { useAuth } from '../../auth/AuthProvider'

/** The staff home. The personal and admin dashboards arrive in Milestone 4. */
export default function Dashboard() {
  const { me } = useAuth()
  return (
    <>
      <PageHeader title={`Welcome, ${me?.user.name.split(' ')[0] ?? ''}`} subtitle={me?.firm?.name} />
      <Placeholder title="Your work" />
    </>
  )
}
