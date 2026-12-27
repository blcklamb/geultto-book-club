"use client";

import { Component, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";

const load = () => import("./scenes");
export const ShelfScene = dynamic(() => load().then((mod) => mod.ShelfScene), { ssr: false });
export const SlotScene = dynamic(() => load().then((mod) => mod.SlotScene), { ssr: false });
export const RevealScene = dynamic(() => load().then((mod) => mod.RevealScene), { ssr: false });

let supported: boolean | undefined;
function supportsWebGL() {
  if (supported === undefined) {
    const context = typeof WebGL2RenderingContext === "undefined" ? null : document.createElement("canvas").getContext("webgl2");
    supported = Boolean(context);
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return supported;
}
const subscribe = () => () => {};

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/**
 * 3D 씬 자리. 같은 정보가 옆의 HTML에도 있으므로 보조기기에는 숨긴다.
 * WebGL을 쓸 수 없거나 씬을 불러오지 못하면 fallback을 보여준다.
 */
export function BookStage({ className, fallback = null, children }: { className: string; fallback?: ReactNode; children: ReactNode }) {
  const webgl = useSyncExternalStore<boolean | null>(subscribe, supportsWebGL, () => null);
  if (webgl === false) return fallback;
  return <SceneBoundary fallback={fallback}><div aria-hidden="true" className={className}>{webgl ? children : null}</div></SceneBoundary>;
}
