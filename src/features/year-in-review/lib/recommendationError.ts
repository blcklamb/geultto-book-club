export function recommendationError(cause: unknown) {
  const error = cause && typeof cause === "object" ? cause as { code?: unknown; status?: unknown; message?: unknown } : null;
  if (error?.code === "credit_balance_exhausted") {
    return { status: 503, message: "OpenAI API 크레딧이 소진되어 추천을 생성할 수 없습니다. 관리자에게 결제 설정을 확인해 달라고 요청해 주세요." };
  }
  if (error?.status === 429) {
    return { status: 503, message: "OpenAI API 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요." };
  }
  if (typeof error?.message === "string" && error.message.includes("분야의 도서를 확인하지 못했습니다")) {
    return { status: 502, message: "일부 분야에서 확인된 추천 도서를 찾지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  return { status: 502, message: "추천을 생성하지 못했습니다. 다시 시도해 주세요." };
}
