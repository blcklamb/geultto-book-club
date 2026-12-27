"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const CONFIRMATION = "초기화";

/** 되돌릴 수 없는 작업이라 확인 문구를 직접 입력해야 실행할 수 있다. */
export function CohortResetSection({ scheduleRegistered, busy, onReset }: { scheduleRegistered: boolean; busy: boolean; onReset: () => void }) {
  const [typed, setTyped] = useState("");
  return <section aria-labelledby="reset-heading" className="border-t border-border pt-5">
    <h3 id="reset-heading" className="font-semibold">투표 초기화</h3>
    {scheduleRegistered ? <p className="mt-1 text-sm text-muted-foreground">모임 일정이 등록되어 초기화할 수 없습니다.</p> : <form onSubmit={(event) => { event.preventDefault(); if (typed.trim() === CONFIRMATION && !busy) onReset(); }}>
      <p className="mt-1 text-sm text-muted-foreground">참여자, 발제한 책, 메모, 보관함, 투표와 결과를 모두 지우고 투표를 만들기 전으로 돌아갑니다. 지운 내용은 복구할 수 없습니다.</p>
      <label className="mt-4 block text-sm">계속하려면 ‘{CONFIRMATION}’를 입력하세요.<Input className="mt-2" name="reset-confirmation" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} /></label>
      <Button type="submit" variant="destructive" className="mt-3 w-full" disabled={busy || typed.trim() !== CONFIRMATION}>{busy ? "초기화 중…" : "6기 투표 초기화"}</Button>
    </form>}
  </section>;
}
