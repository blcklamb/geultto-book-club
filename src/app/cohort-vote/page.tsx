import { ensureRole } from "@/lib/auth";
import { CohortVoteView } from "@/features/cohort-vote/CohortVoteView";

export default async function CohortVotePage() {
  await ensureRole(["member", "admin"]);
  return <CohortVoteView />;
}
