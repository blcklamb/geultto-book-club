const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function yearRange(year: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new Error("올바른 연도가 아닙니다.");
  }
  return {
    start: new Date(Date.UTC(year, 0, 1) - KST_OFFSET_MS).toISOString(),
    end: new Date(Date.UTC(year + 1, 0, 1) - KST_OFFSET_MS).toISOString(),
  };
}

export function kstDate(instant: string) {
  const date = new Date(new Date(instant).getTime() + KST_OFFSET_MS);
  return date.toISOString().slice(0, 10);
}

export function currentKstYear() {
  return Number(kstDate(new Date().toISOString()).slice(0, 4));
}
