import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@supabase/types";

type Attendance = Pick<
  Database["public"]["Tables"]["schedule_attendees"]["Row"],
  | "user_id"
  | "is_attending"
  | "requested_attending"
  | "actual_attended"
  | "fee_paid"
>;

// Call only after checking administrator access.
export async function getActiveScheduleAttendees(
  supabase: SupabaseClient<Database>,
  attendees: Attendance[],
) {
  const { data: users, error } = await supabase
    .from("users")
    .select("id, nickname")
    .eq("is_deactivated", false)
    .in("role", ["member", "admin"])
    .order("nickname", { ascending: true });

  if (error) {
    throw new Error("활성 회원 목록을 불러오지 못했습니다.", { cause: error });
  }

  const attendanceByUserId = new Map(
    attendees.map((attendee) => [attendee.user_id, attendee]),
  );

  return (users ?? []).map((user) => {
    const attendance = attendanceByUserId.get(user.id);
    return {
      user_id: user.id,
      user: { nickname: user.nickname },
      requested_attending:
        attendance?.requested_attending ?? attendance?.is_attending ?? false,
      actual_attended: attendance?.actual_attended ?? false,
      fee_paid: attendance?.fee_paid ?? false,
    };
  });
}
