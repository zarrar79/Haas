import { EventAdWorkspace } from "@/features/attack-defence/event-ad-workspace";

type Props = {
  params: Promise<{ hackathonId: string }>;
};

export default async function EventAttackDefensePage({ params }: Props) {
  const { hackathonId } = await params;
  return <EventAdWorkspace hackathonId={hackathonId} section="overview" />;
}
