import * as THREE from "three";
import { hashText, spineLetters } from "./layout";

/** globals.css의 웜 그레이·러스트 토큰에 맞춘 재질 색. Three.js는 oklch()를 읽지 못해 hex로 둔다. */
export const STAGE_COLORS = {
  shelf: "#b08d6e",
  shelfEdge: "#8a6a50",
  shelfSlot: "#9a7859",
  paper: "#f3ede1",
  wrapper: "#d9cdb8",
  ink: "#2b2622",
  onCloth: "#f7f1e6",
  cloth: ["#7d3f2a", "#4a433c", "#8b7a66", "#5f5248", "#a08d77"],
};

const FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

export const clothColor = (title: string) => STAGE_COLORS.cloth[hashText(title) % STAGE_COLORS.cloth.length];

function textColorOn(background: string) {
  const { r, g, b } = new THREE.Color(background).convertLinearToSRGB();
  return r * 0.299 + g * 0.587 + b * 0.114 > 0.58 ? STAGE_COLORS.ink : STAGE_COLORS.onCloth;
}

function draw(width: number, height: number, background: string, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = textColorOn(background);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    paint(ctx);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function spineTexture(title: string, background: string, foot?: string) {
  return draw(96, 704, background, (ctx) => {
    if (/[가-힣]/.test(title)) {
      ctx.font = `600 46px ${FONT}`;
      let y = 64;
      for (const letter of spineLetters(title, 11)) {
        if (letter === " ") { y += 20; continue; }
        ctx.fillText(letter, 48, y);
        y += 49;
      }
    } else {
      ctx.save();
      ctx.translate(48, 40);
      ctx.rotate(Math.PI / 2);
      ctx.textAlign = "left";
      ctx.font = `600 44px ${FONT}`;
      ctx.fillText(spineLetters(title, 26).join("").replace("⋮", "…"), 0, 0, 530);
      ctx.restore();
    }
    if (foot) {
      ctx.globalAlpha = 0.75;
      ctx.font = `400 30px ${FONT}`;
      ctx.fillText(foot, 48, 660);
    }
  });
}

export function titleTexture(title: string, author: string, background: string) {
  return draw(560, 800, background, (ctx) => {
    ctx.textAlign = "left";
    ctx.font = `600 60px ${FONT}`;
    const lines: string[] = [""];
    for (const word of title.split(" ")) {
      const joined = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (ctx.measureText(joined).width <= 440) { lines[lines.length - 1] = joined; continue; }
      if (lines.at(-1)) lines.push("");
      for (const letter of word) {
        if (ctx.measureText(lines.at(-1) + letter).width > 440) lines.push("");
        lines[lines.length - 1] += letter;
      }
    }
    lines.slice(0, 6).forEach((line, index) => ctx.fillText(line, 60, 130 + index * 78));
    ctx.fillRect(60, 670, 48, 3);
    ctx.font = `400 32px ${FONT}`;
    ctx.fillText(author, 60, 718, 440);
  });
}

export function wrapperTexture(label: string) {
  return draw(560, 800, STAGE_COLORS.wrapper, (ctx) => {
    ctx.font = `600 200px ${FONT}`;
    ctx.fillText(label, 280, 400);
  });
}

/** 표지의 평균색을 책등에 쓴다. 표지는 같은 출처 프록시로 받아 픽셀을 읽을 수 있다. */
export function averageColor(image: CanvasImageSource) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return STAGE_COLORS.wrapper;
  ctx.drawImage(image, 0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
}
