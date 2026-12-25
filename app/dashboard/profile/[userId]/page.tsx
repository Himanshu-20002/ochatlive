import { PublicUserProfile } from '@/components/ochat/dashboard/public-user-profile'

type PublicProfilePageProps = {
  params: Promise<{ userId: string }>
}

export default async function PublicProfilePage({ params }: PublicProfilePageProps) {
  const { userId } = await params
  return <PublicUserProfile userId={userId} />
}
