"use client";

import { memo, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { BookMesh, type StageBook } from "./BookMesh";
import { alignRow, bookSize, COVER_WIDTH, fitDistance, rowPositions, shelfPositions } from "./layout";
import { STAGE_COLORS } from "./textures";

const FOV = 18;
const SPINE_OUT = Math.PI / 2;
const VISIBLE_EACH_SIDE = 32;

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function FitCamera({ width, height, centerY }: { width: number; height: number; centerY: number }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    const distance = fitDistance(width, height, size.width / Math.max(1, size.height), FOV) + 1;
    camera.position.set(0, centerY + distance * 0.09, distance);
    camera.lookAt(0, centerY, 0);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, width, height, centerY, invalidate]);
  return null;
}

function Stage({ width, height, centerY, children }: { width: number; height: number; centerY: number; children: ReactNode }) {
  return (
    <Canvas flat frameloop="demand" shadows dpr={[1, 2]} camera={{ fov: FOV }} style={{ touchAction: "pan-y" }}>
      <FitCamera width={width} height={height} centerY={centerY} />
      <ambientLight intensity={1.9} />
      <directionalLight position={[-4, 7, 8]} intensity={1.7} castShadow shadow-mapSize={[2048, 2048]} shadow-radius={6} shadow-bias={-0.0005} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-9, 9, 6, -4, 0.5, 26]} />
      </directionalLight>
      <mesh receiveShadow castShadow position={[0, -0.06, 0]}>
        <boxGeometry args={[60, 0.12, 2.4]} />
        <meshStandardMaterial color={STAGE_COLORS.shelf} roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.06, 1.201]}>
        <planeGeometry args={[60, 0.12]} />
        <meshStandardMaterial color={STAGE_COLORS.shelfEdge} roughness={0.85} />
      </mesh>
      {children}
    </Canvas>
  );
}

type ShelfProps = { books: (StageBook & { foot?: string })[]; active: number; onSelect: (index: number) => void };
const SHELF_VIEW = { width: 3.4, height: 2.9 };

function ShelfRow({ books, active, onSelect }: ShelfProps) {
  const reducedMotion = useReducedMotion();
  const size = useThree((state) => state.size);
  const thickness = books.map((book) => bookSize(book.title).thickness);
  const positions = shelfPositions(thickness, active);
  const cover = COVER_WIDTH / 2;
  const left = active === 0 ? -cover : positions[0] - thickness[0] / 2;
  const right = active === books.length - 1 ? cover : positions[books.length - 1] + thickness[books.length - 1] / 2;
  const visible = Math.max(SHELF_VIEW.width, (SHELF_VIEW.height * size.width) / Math.max(1, size.height)) - 0.4;
  const offset = alignRow(left, right, visible);
  return books.map((book, index) => Math.abs(index - active) <= VISIBLE_EACH_SIDE && (
    <BookMesh
      key={book.id}
      book={book}
      foot={book.foot}
      pose={index === active ? { x: offset, y: 0, z: 0.45, turn: 0.32 } : { x: positions[index] + offset, y: 0, z: 0, turn: SPINE_OUT }}
      reducedMotion={reducedMotion}
      onSelect={index === active ? undefined : () => onSelect(index)}
    />
  ));
}

/** 읽은 순서대로 꽂힌 책장. 고른 책만 앞으로 나와 표지를 보인다. */
export function ShelfScene(props: ShelfProps) {
  return <Stage {...SHELF_VIEW} centerY={0.95}><ShelfRow {...props} /></Stage>;
}

/** 투표 화면은 2초마다 새 객체로 다시 그려지므로 내용이 같으면 씬을 건드리지 않는다. */
const sameData = (before: object, after: object) => JSON.stringify(before) === JSON.stringify(after);

/** 고른 책이 위에서 내려와 빈 자리에 꽂히는 선반. */
export const SlotScene = memo(function SlotScene({ books, seats }: { books: StageBook[]; seats: number }) {
  const reducedMotion = useReducedMotion();
  const spacing = COVER_WIDTH + 0.3;
  const positions = rowPositions(seats, spacing);
  return (
    <Stage width={seats * spacing + 0.2} height={2.5} centerY={0.98}>
      {positions.map((x) => (
        <mesh key={x} position={[x, 0.004, 0.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[COVER_WIDTH, 0.4]} />
          <meshStandardMaterial color={STAGE_COLORS.shelfSlot} roughness={1} />
        </mesh>
      ))}
      {books.slice(0, seats).map((book, index) => {
        const pose = { x: positions[index], y: 0, z: 0.2, turn: 0.18 };
        return <BookMesh key={book.id} book={book} pose={pose} from={{ ...pose, y: 1.6 }} reducedMotion={reducedMotion} />;
      })}
    </Stage>
  );
}, sameData);

/** 순위가 적힌 포장 상태로 서 있다가, 공개되면 돌아서며 표지를 보이는 책들. */
export const RevealScene = memo(function RevealScene({ slots }: { slots: (StageBook | null)[] }) {
  const reducedMotion = useReducedMotion();
  const spacing = COVER_WIDTH + 0.3;
  const positions = rowPositions(slots.length, spacing);
  return (
    <Stage width={slots.length * spacing + 0.2} height={2.9} centerY={1}>
      {slots.map((book, index) => (
        <BookMesh
          key={index}
          book={book}
          label={String(index + 1)}
          pose={{ x: positions[index], y: 0, z: 0, turn: book ? 0.14 : Math.PI }}
          reducedMotion={reducedMotion}
        />
      ))}
    </Stage>
  );
}, sameData);
