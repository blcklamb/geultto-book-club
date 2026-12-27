"use client";

import { useState } from "react";
import { Book } from "lucide-react";
import { cn } from "@/lib/utils";
import { coverSources } from "./layout";

/** 표지 이미지. 주소가 없거나 불러오지 못하면 빈 표지로 대신한다. */
export function BookThumb({ url, className }: { url: string | null | undefined; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const source = coverSources(url).at(-1);
  return source && failedUrl !== source ? (
    // 외부 책 링크에서도 표지를 찾는 프록시라 next/image 최적화를 거치지 않는다.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/book-cover?url=${encodeURIComponent(source)}`}
      alt=""
      loading="lazy"
      // 하이드레이션 전에 실패한 이미지는 onError가 오지 않으므로 붙을 때 한 번 더 확인한다.
      ref={(node) => { if (node?.complete && node.naturalWidth === 0 && node.src) setFailedUrl(source); }}
      onError={() => setFailedUrl(source)}
      className={cn("aspect-[7/10] w-16 shrink-0 rounded-sm object-cover shadow-xs", className)}
    />
  ) : (
    <span aria-hidden="true" className={cn("flex aspect-[7/10] w-16 shrink-0 items-center justify-center rounded-sm bg-secondary text-muted-foreground shadow-xs", className)}>
      <Book className="size-5" strokeWidth={1.5} />
    </span>
  );
}
