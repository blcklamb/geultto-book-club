"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { bookSize, COVER_WIDTH, coverSources } from "./layout";
import { averageColor, clothColor, spineTexture, STAGE_COLORS, titleTexture, wrapperTexture } from "./textures";

export type StageBook = { id: string; title: string; author: string | null; coverUrl: string | null };
export type Pose = { x: number; y: number; z: number; turn: number };

const BOARD = 0.025;

function useCover(url: string | null) {
  const [cover, setCover] = useState<{ url: string; texture: THREE.Texture; color: string } | null>(null);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!url) return;
    let active = true;
    let texture: THREE.Texture | null = null;
    async function load(target: string) {
      const loader = new THREE.TextureLoader();
      for (const source of coverSources(target)) {
        try {
          const loaded = await loader.loadAsync(`/api/book-cover?url=${encodeURIComponent(source)}`);
          if (!active) { loaded.dispose(); return; }
          loaded.colorSpace = THREE.SRGBColorSpace;
          loaded.anisotropy = 8;
          texture = loaded;
          setCover({ url: target, texture: loaded, color: averageColor(loaded.image as HTMLImageElement) });
          invalidate();
          return;
        } catch {
          // 다음 주소를 시도하고, 모두 실패하면 제목을 인쇄한 표지를 쓴다.
        }
      }
    }
    void load(url);
    return () => { active = false; texture?.dispose(); };
  }, [url, invalidate]);

  return cover?.url === url ? cover : null;
}

function useDisposable(texture: THREE.Texture | null) {
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

/**
 * 표지 두 장, 책등, 속지로 이루어진 책 한 권. 목표 자세가 바뀔 때만 프레임을 요청한다.
 * book이 없으면 순위(label)만 적힌 포장된 책으로 그린다.
 */
export function BookMesh({ book, pose, from, label, foot, reducedMotion, onSelect }: {
  book: StageBook | null;
  pose: Pose;
  from?: Pose;
  label?: string;
  foot?: string;
  reducedMotion: boolean;
  onSelect?: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  const placed = useRef(false);
  const [hovered, setHovered] = useState(false);
  const invalidate = useThree((state) => state.invalidate);
  const title = book?.title ?? "";
  const author = book?.author ?? "";
  const cover = useCover(book?.coverUrl ?? null);
  const { height, thickness } = label ? { height: 2, thickness: 0.28 } : bookSize(title);
  const cloth = !book ? STAGE_COLORS.wrapper : cover?.color ?? clothColor(title);
  const hasCover = Boolean(cover);

  const spine = useDisposable(useMemo(() => title ? spineTexture(title, cloth, foot) : null, [title, cloth, foot]));
  const printed = useDisposable(useMemo(() => title && !hasCover ? titleTexture(title, author, cloth) : null, [title, author, cloth, hasCover]));
  const back = useDisposable(useMemo(() => label ? wrapperTexture(label) : null, [label]));
  const front = cover?.texture ?? printed;

  const { x, y, z, turn } = pose;
  const lift = hovered && onSelect ? 0.14 : 0;
  useEffect(() => { invalidate(); }, [x, y, z, turn, lift, invalidate]);

  useFrame((_, delta) => {
    const node = group.current;
    if (!node) return;
    if (!placed.current) {
      placed.current = true;
      const start = reducedMotion ? pose : from ?? pose;
      node.position.set(start.x, start.y, start.z);
      node.rotation.y = start.turn;
    }
    // 멈춰 있던 뒤의 첫 프레임은 delta가 커서 상한을 둔다.
    const step = Math.min(delta, 1 / 30);
    const approach = (value: number, target: number) =>
      reducedMotion || Math.abs(value - target) < 0.001 ? target : THREE.MathUtils.damp(value, target, 9, step);
    const next = [approach(node.position.x, x), approach(node.position.y, y), approach(node.position.z, z + lift), approach(node.rotation.y, turn)];
    node.position.set(next[0], next[1], next[2]);
    node.rotation.y = next[3];
    if (next[0] !== x || next[1] !== y || next[2] !== z + lift || next[3] !== turn) invalidate();
  });

  function hover(event: ThreeEvent<PointerEvent>, value: boolean) {
    if (!onSelect) return;
    event.stopPropagation();
    setHovered(value);
    document.body.style.cursor = value ? "pointer" : "";
  }
  useEffect(() => () => { document.body.style.cursor = ""; }, []);

  return (
    <group
      ref={group}
      onPointerOver={(event) => hover(event, true)}
      onPointerOut={(event) => hover(event, false)}
      onClick={(event) => {
        event.stopPropagation();
        if (event.delta < 8) onSelect?.();
      }}
    >
      <group position={[0, height / 2, 0]}>
        <mesh castShadow receiveShadow position={[0.01, 0, 0]}>
          <boxGeometry args={[COVER_WIDTH - 0.06, height - 0.08, thickness - BOARD * 2]} />
          <meshStandardMaterial color={STAGE_COLORS.paper} roughness={0.95} />
        </mesh>
        {[1, -1].map((side) => (
          <mesh key={side} castShadow position={[0, 0, (side * (thickness - BOARD)) / 2]}>
            <boxGeometry args={[COVER_WIDTH, height, BOARD]} />
            <meshStandardMaterial color={cloth} roughness={0.75} />
          </mesh>
        ))}
        <mesh castShadow position={[-(COVER_WIDTH - BOARD) / 2, 0, 0]}>
          <boxGeometry args={[BOARD, height, thickness]} />
          <meshStandardMaterial color={cloth} roughness={0.75} />
        </mesh>
        {front && <Face texture={front} size={[COVER_WIDTH, height]} position={[0, 0, thickness / 2 + 0.002]} turn={0} />}
        {back && <Face texture={back} size={[COVER_WIDTH, height]} position={[0, 0, -thickness / 2 - 0.002]} turn={Math.PI} />}
        {spine && <Face texture={spine} size={[thickness, height]} position={[-COVER_WIDTH / 2 - 0.002, 0, 0]} turn={-Math.PI / 2} />}
      </group>
    </group>
  );
}

function Face({ texture, size, position, turn }: { texture: THREE.Texture; size: [number, number]; position: [number, number, number]; turn: number }) {
  return (
    <mesh position={position} rotation={[0, turn, 0]} receiveShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial key={texture.uuid} map={texture} roughness={0.7} />
    </mesh>
  );
}
