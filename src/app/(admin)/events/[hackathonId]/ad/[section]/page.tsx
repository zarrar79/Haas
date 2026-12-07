import { notFound } from "next/navigation";

import { adSectionFromSegment } from "@/features/attack-defence/ad-nav";
import { EventAdWorkspace } from "@/features/attack-defence/event-ad-workspace";

type Props = {
  params: Promise<{ hackathonId: string; section: string }>;
};

export default async function EventAttackDefenseSectionPage({ params }: Props) {
  const { hackathonId, section } = await params;
  const sectionId = adSectionFromSegment(section);
  if (!sectionId) notFound();
  return <EventAdWorkspace hackathonId={hackathonId} section={sectionId} />;
}
