"use client";
import { useState } from "react";
import { downloadBlob } from "@/features/summer-palette/hooks/useImageExport";
import type { YearBook } from "../types";

export function useYearReviewExport() {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  async function exportReview(year: number, nickname: string, books: YearBook[]) {
    setExporting(true); setError("");
    try {
      await document.fonts?.ready;
      const canvas = document.createElement("canvas");
      canvas.width = 1080; canvas.height = 1280;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.fillStyle = "#f4f1eb"; ctx.fillRect(0, 0, 1080, 1280);
      ctx.fillStyle = "#fbfaf7"; ctx.fillRect(56, 56, 968, 1168);
      ctx.fillStyle = "#8b4b35"; ctx.font = "600 28px sans-serif"; ctx.fillText("글또 북클럽 · 연말 독서 결산", 104, 140);
      ctx.fillStyle = "#1f1c18"; ctx.font = "700 64px sans-serif"; ctx.fillText(`${year}년, ${books.length}권의 책`, 104, 244);
      ctx.font = "400 30px sans-serif"; ctx.fillText(`${nickname}의 독서 기록`, 104, 305);
      ctx.fillStyle = "#8b4b35"; ctx.fillRect(104, 356, 872, 3);
      const shown = books.slice(0, 15);
      shown.forEach((book, index) => {
        const y = 423 + index * 48;
        ctx.fillStyle = "#8b4b35"; ctx.font = "600 23px sans-serif"; ctx.fillText(String(index + 1).padStart(2, "0"), 104, y);
        ctx.fillStyle = "#1f1c18"; ctx.font = "500 25px sans-serif"; ctx.fillText(book.title.slice(0, 34), 164, y);
      });
      if (books.length > shown.length) { ctx.fillStyle = "#7a7166"; ctx.font = "24px sans-serif"; ctx.fillText(`외 ${books.length - shown.length}권`, 164, 1170); }
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("blob");
      downloadBlob(blob, `reading-review-${year}.png`);
    } catch { setError("이미지를 저장하지 못했습니다."); }
    finally { setExporting(false); }
  }
  return { exportReview, exporting, error };
}
