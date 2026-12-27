export const COVER_WIDTH = 1.4;

/** 고른 책을 가운데 두고 나머지를 책등 두께만큼 양옆으로 늘어놓는다. */
export function shelfPositions(thickness: number[], active: number, coverWidth = COVER_WIDTH, gap = 0.03) {
  const clearance = coverWidth / 2 + 0.28;
  const positions = thickness.map(() => 0);
  let edge = clearance;
  for (let index = active + 1; index < thickness.length; index++) {
    positions[index] = edge + thickness[index] / 2;
    edge += thickness[index] + gap;
  }
  edge = -clearance;
  for (let index = active - 1; index >= 0; index--) {
    positions[index] = edge - thickness[index] / 2;
    edge -= thickness[index] + gap;
  }
  return positions;
}

/** 줄 전체가 보이면 가운데로, 넘치면 양 끝에 빈 곳이 생기지 않을 만큼만 옮길 거리. */
export function alignRow(left: number, right: number, visibleWidth: number) {
  if (right - left <= visibleWidth) return -(left + right) / 2;
  return Math.min(Math.max(0, visibleWidth / 2 - right), -visibleWidth / 2 - left);
}

export function rowPositions(count: number, spacing: number) {
  return Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * spacing);
}

/** 공개된 순위 그룹을 1위부터 시작하는 자리로 옮긴다. 공개 전 자리는 null. */
export function resultSlots(groups: { rank: number; ids: string[] }[], seats: number) {
  const slots: (string | null)[] = Array(seats).fill(null);
  for (const group of groups) {
    group.ids.forEach((id, index) => {
      const slot = group.rank - 1 + index;
      if (slot < seats) slots[slot] = id;
    });
  }
  return slots;
}

/** 주어진 너비와 높이가 모두 화면에 들어오는 카메라 거리. */
export function fitDistance(width: number, height: number, aspect: number, fov: number) {
  return Math.max(height, width / aspect) / (2 * Math.tan((fov * Math.PI) / 360));
}

export function hashText(text: string) {
  let hash = 0;
  for (const letter of text) hash = (hash * 31 + letter.codePointAt(0)!) >>> 0;
  return hash;
}

export function bookSize(title: string) {
  const hash = hashText(title);
  return { height: 1.9 + (hash % 5) * 0.05, thickness: 0.24 + (hash % 6) * 0.02 };
}

export function spineLetters(title: string, limit: number) {
  const letters = [...title.split(/[:(]/)[0].trim()];
  return letters.length > limit ? [...letters.slice(0, limit - 1), "⋮"] : letters;
}

const toHttps = (url: string) => url.replace(/^http:/i, "https:");

/** 먼저 시도할 표지 주소부터 나열한다. 카카오 썸네일은 120px라 원본을 우선한다. */
export function coverSources(url: string | null | undefined) {
  if (!url || !URL.canParse(url)) return [];
  const parsed = new URL(url);
  const original = parsed.hostname.endsWith("kakaocdn.net") ? parsed.searchParams.get("fname") : null;
  return [...(original && URL.canParse(original) ? [toHttps(original)] : []), toHttps(url)];
}
