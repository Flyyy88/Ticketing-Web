"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import {
  OVERVIEW_CAMERA,
  SeatPoint,
  STADIUM_SEATS,
  STAGE_CENTER,
  ZONE_META,
} from "@/lib/stadiumLayout";
import { StadiumZoneCode, TicketTier } from "@/lib/types";

export interface CameraTargetState {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  isSeatView: boolean;
  key: number;
}

interface StadiumSceneProps {
  eventTitle?: string;
  tiersByZone: Partial<Record<StadiumZoneCode, TicketTier>>;
  takenSeats: Set<string>;
  selectedZone: StadiumZoneCode | null;
  selectedSeatId: string | null;
  cameraGoal: CameraTargetState;
  onSelectSeat: (seat: SeatPoint, tier: TicketTier) => void;
  onSelectFestival: (tier: TicketTier) => void;
  onHoverSeat: (seat: SeatPoint | null) => void;
  onHoverFestival: (hovered: boolean) => void;
}

/** Smooth camera + FOV controller dengan dukungan akurat mode View from Seat */
function CameraRig({ cameraGoal }: { cameraGoal: CameraTargetState }) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const desiredPos = useRef(new THREE.Vector3(...OVERVIEW_CAMERA.pos));
  const desiredTarget = useRef(new THREE.Vector3(...OVERVIEW_CAMERA.target));
  const desiredFov = useRef(46);
  const animating = useRef(false);

  useEffect(() => {
    desiredPos.current.set(...cameraGoal.pos);
    desiredTarget.current.set(...cameraGoal.target);
    desiredFov.current = cameraGoal.fov;
    animating.current = true;
  }, [cameraGoal]);

  useFrame((_, delta) => {
    if (!animating.current || !controlsRef.current) return;
    const t = Math.min(1, delta * 5.2);
    camera.position.lerp(desiredPos.current, t);
    controlsRef.current.target.lerp(desiredTarget.current, t);

    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov.current, t);
      camera.updateProjectionMatrix();
    }

    controlsRef.current.update();

    if (
      camera.position.distanceTo(desiredPos.current) < 0.08 &&
      controlsRef.current.target.distanceTo(desiredTarget.current) < 0.08
    ) {
      animating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={cameraGoal.isSeatView ? 1.5 : 8}
      maxDistance={76}
      maxPolarAngle={cameraGoal.isSeatView ? Math.PI * 0.56 : Math.PI / 2.06}
      onStart={() => {
        animating.current = false;
      }}
    />
  );
}

/** Membuat tekstur LED panggung konser secara prosedural (tanpa <Html> DOM portal) */
function useStageLedTexture(title: string) {
  return useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Gradient latar panggung malam
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, "#1e1b4b");
    grad.addColorStop(0.5, "#4338ca");
    grad.addColorStop(1, "#0e7490");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Garis equalizer lembut di bagian bawah
    ctx.fillStyle = "rgba(129, 140, 248, 0.28)";
    for (let i = 0; i < 48; i++) {
      const h = 40 + Math.abs(Math.sin(i * 0.45)) * 120;
      ctx.fillRect(i * 22 + 4, canvas.height - h, 14, h);
    }

    // Lingkaran cahaya panggung
    const radial = ctx.createRadialGradient(512, 160, 20, 512, 160, 320);
    radial.addColorStop(0, "rgba(56, 189, 248, 0.45)");
    radial.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Label kecil atas
    ctx.fillStyle = "#a5f3fc";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("LIVE AT STADION UTAMA GELORA BUNG KARNO", 512, 118);

    // Judul konser
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 50px sans-serif";
    const displayTitle =
      title.length > 28 ? `${title.slice(0, 27).toUpperCase()}…` : title.toUpperCase();
    ctx.fillText(displayTitle || "MAIN STAGE • GBK", 512, 202);

    // Badge bawah
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    ctx.fillRect(352, 246, 320, 44);
    ctx.strokeStyle = "#818cf8";
    ctx.lineWidth = 2;
    ctx.strokeRect(352, 246, 320, 44);
    ctx.fillStyle = "#e0e7ff";
    ctx.font = "bold 20px monospace";
    ctx.fillText("TIKETCHAIN • ANTI-CALO", 512, 275);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [title]);
}

/** Membuat tekstur lantai Festival Standing (tanpa <Html>) */
function useFestivalPadTexture() {
  return useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#0e7490";
    ctx.fillRect(0, 0, 512, 256);

    // Pola grid lembut
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    for (let x = 0; x <= 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Border neon dalam
    ctx.strokeStyle = "rgba(165, 243, 252, 0.7)";
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 488, 232);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 40px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("FESTIVAL", 256, 122);
    ctx.fillStyle = "#cffafe";
    ctx.font = "bold 22px monospace";
    ctx.fillText("STANDING AREA • KLIK UNTUK PILIH", 256, 164);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

/** Arsitektur Stadion Utama GBK — Atap Temu Gelang, Tribun Bertingkat, Panggung + Spotlight */
function GBKArchitecture({ eventTitle }: { eventTitle: string }) {
  const ledTexture = useStageLedTexture(eventTitle);

  const roofRibs = useMemo(() => {
    const items: { angle: number }[] = [];
    const count = 24;
    for (let i = 0; i < count; i++) {
      items.push({ angle: (i / count) * Math.PI * 2 });
    }
    return items;
  }, []);

  return (
    <group>
      {/* Dasar stadion */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 1]}>
        <circleGeometry args={[36, 64]} />
        <meshStandardMaterial color="#070b14" roughness={0.95} />
      </mesh>

      {/* Lapangan tengah konser oval */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0.5]} scale={[1.08, 1, 1]}>
        <circleGeometry args={[15.4, 64]} />
        <meshStandardMaterial color="#0f172a" roughness={0.85} />
      </mesh>

      {/* Ring lintasan atletik gelap */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 1.8]} scale={[1.08, 1, 1]}>
        <ringGeometry args={[14.7, 15.8, 64]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} />
      </mesh>

      {/* Tribun Bawah Bertingkat (CAT 1: 3 deck melingkar berongga tepat di bawah kursi) */}
      {[0, 1, 2].map((step) => {
        const radiusZ = 15.2 + step * 1.65;
        const radiusX = 16.6 + step * 1.65;
        const scaleX = radiusX / radiusZ;
        const rowY = 2.0 + step * 1.2;
        const innerR = radiusZ - 0.85;
        const outerR = radiusZ + 0.85;
        return (
          <group key={`cat1-step-${step}`} position={[0, 0, 2.0]}>
            {/* Lantai pijakan kursi (hollow ring, tidak menutupi bagian tengah) */}
            <mesh
              position={[0, rowY - 0.03, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[scaleX, 1, 1]}
            >
              <ringGeometry
                args={[innerR, outerR, 56, 1, -1.12 * Math.PI, 1.24 * Math.PI]}
              />
              <meshStandardMaterial
                color={step % 2 === 0 ? "#1e293b" : "#172033"}
                roughness={0.88}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Dinding anak tangga depan (open-ended cylinder ke bawah) */}
            <mesh
              position={[0, rowY - 0.63, 0]}
              scale={[scaleX, 1, 1]}
            >
              <cylinderGeometry
                args={[
                  innerR,
                  innerR,
                  1.2,
                  56,
                  1,
                  true,
                  -0.62 * Math.PI,
                  1.24 * Math.PI,
                ]}
              />
              <meshStandardMaterial
                color="#0f172a"
                roughness={0.9}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        );
      })}

      {/* Railing neon pembatas tribun bawah */}
      <mesh
        position={[0, 2.05, 2.0]}
        rotation={[Math.PI / 2, 0, -0.12 * Math.PI]}
        scale={[1.09, 1, 1]}
      >
        <torusGeometry args={[14.35, 0.07, 8, 56, 1.24 * Math.PI]} />
        <meshBasicMaterial color="#38bdf8" />
      </mesh>

      {/* Tribun Atas Bertingkat (CAT 2: 3 deck melingkar berongga tepat di bawah kursi) */}
      {[0, 1, 2].map((step) => {
        const radiusZ = 21.4 + step * 1.75;
        const radiusX = 23.0 + step * 1.75;
        const scaleX = radiusX / radiusZ;
        const rowY = 7.2 + step * 1.4;
        const innerR = radiusZ - 0.9;
        const outerR = radiusZ + 0.9;
        return (
          <group key={`cat2-step-${step}`} position={[0, 0, 2.0]}>
            <mesh
              position={[0, rowY - 0.03, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[scaleX, 1, 1]}
            >
              <ringGeometry
                args={[innerR, outerR, 56, 1, -1.16 * Math.PI, 1.32 * Math.PI]}
              />
              <meshStandardMaterial
                color={step % 2 === 0 ? "#172033" : "#111827"}
                roughness={0.9}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh
              position={[0, rowY - 0.73, 0]}
              scale={[scaleX, 1, 1]}
            >
              <cylinderGeometry
                args={[
                  innerR,
                  innerR,
                  1.4,
                  56,
                  1,
                  true,
                  -0.66 * Math.PI,
                  1.32 * Math.PI,
                ]}
              />
              <meshStandardMaterial
                color="#0c1322"
                roughness={0.92}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        );
      })}

      {/* Railing pembatas tribun atas */}
      <mesh
        position={[0, 7.25, 2.0]}
        rotation={[Math.PI / 2, 0, -0.16 * Math.PI]}
        scale={[1.075, 1, 1]}
      >
        <torusGeometry args={[20.5, 0.08, 8, 56, 1.32 * Math.PI]} />
        <meshBasicMaterial color="#2dd4bf" />
      </mesh>

      {/* Dinding luar stadion */}
      <mesh position={[0, 6.8, 1.0]} scale={[1.07, 1, 1]}>
        <cylinderGeometry args={[32.2, 30.8, 13.8, 56, 1, true]} />
        <meshStandardMaterial
          color="#0f172a"
          side={THREE.DoubleSide}
          roughness={0.85}
          transparent
          opacity={0.78}
        />
      </mesh>

      {/* === ATAP TEMU GELANG GBK === */}
      <mesh
        position={[0, 15.0, 1.0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[1.08, 1, 0.3]}
      >
        <torusGeometry args={[28.4, 4.1, 14, 72]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.42}
          metalness={0.4}
          emissive="#1e293b"
          emissiveIntensity={0.22}
        />
      </mesh>

      {/* Cincin lampu neon & cincin dalam atap GBK */}
      <mesh position={[0, 13.7, 1.0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.08, 1, 1]}>
        <torusGeometry args={[24.8, 0.18, 8, 72]} />
        <meshBasicMaterial color="#60a5fa" />
      </mesh>

      {/* Pilar + Rusuk Rangka Baja Radial Atap GBK */}
      {roofRibs.map((rib, idx) => {
        const px = Math.cos(rib.angle) * 31.8;
        const pz = Math.sin(rib.angle) * 29.8 + 1.0;
        const rx = Math.cos(rib.angle) * 28.0;
        const rz = Math.sin(rib.angle) * 26.2 + 1.0;
        return (
          <group key={idx}>
            <mesh position={[px, 7.5, pz]}>
              <cylinderGeometry args={[0.24, 0.34, 15.0, 8]} />
              <meshStandardMaterial color="#334155" metalness={0.55} roughness={0.45} />
            </mesh>
            <mesh
              position={[rx, 14.1, rz]}
              rotation={[0, -rib.angle, Math.PI / 2.2]}
            >
              <boxGeometry args={[0.22, 6.8, 0.22]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.35} />
            </mesh>
          </group>
        );
      })}

      {/* 4 Lampu Sorot Stadion (Floodlights) */}
      {[
        [-19, 13.5, -16],
        [19, 13.5, -16],
        [-21, 13.5, 18],
        [21, 13.5, 18],
      ].map(([x, y, z], idx) => (
        <mesh key={`flood-${idx}`} position={[x, y, z]}>
          <boxGeometry args={[3.4, 0.7, 0.7]} />
          <meshBasicMaterial color="#f8fafc" />
        </mesh>
      ))}

      {/* Barikade pembatas antara VIP dan Festival Standing */}
      <mesh position={[0, 0.45, -0.35]}>
        <boxGeometry args={[18.2, 0.9, 0.16]} />
        <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
      </mesh>

      {/* === PANGGUNG UTAMA (MAIN STAGE) === */}
      <group position={[0, 0, -13.5]}>
        {/* Lantai panggung utama */}
        <mesh position={[0, 0.95, 0]}>
          <boxGeometry args={[17.2, 1.9, 6.8]} />
          <meshStandardMaterial color="#1e1b4b" metalness={0.45} roughness={0.45} />
        </mesh>
        {/* Strip LED depan panggung */}
        <mesh position={[0, 1.92, 3.42]}>
          <boxGeometry args={[17.2, 0.12, 0.08]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>

        {/* Catwalk menjorok ke zona VIP */}
        <mesh position={[0, 0.7, 6.8]}>
          <boxGeometry args={[2.2, 1.4, 8.2]} />
          <meshStandardMaterial color="#312e81" metalness={0.45} roughness={0.38} />
        </mesh>
        <mesh position={[0, 1.42, 6.8]}>
          <boxGeometry args={[2.26, 0.08, 8.24]} />
          <meshBasicMaterial color="#818cf8" />
        </mesh>

        {/* Layar LED Utama dengan CanvasTexture Konser */}
        <mesh position={[0, 4.9, -2.6]}>
          <boxGeometry args={[15.0, 5.8, 0.38]} />
          <meshStandardMaterial
            map={ledTexture ?? undefined}
            emissive="#4f46e5"
            emissiveMap={ledTexture ?? undefined}
            emissiveIntensity={0.95}
            roughness={0.25}
          />
        </mesh>

        {/* Sayap LED / Line Array Speaker Kiri & Kanan */}
        <mesh position={[-9.4, 4.2, -1.6]} rotation={[0, 0.28, 0]}>
          <boxGeometry args={[3.0, 4.6, 0.42]} />
          <meshStandardMaterial
            color="#0ea5e9"
            emissive="#0284c7"
            emissiveIntensity={0.7}
          />
        </mesh>
        <mesh position={[9.4, 4.2, -1.6]} rotation={[0, -0.28, 0]}>
          <boxGeometry args={[3.0, 4.6, 0.42]} />
          <meshStandardMaterial
            color="#0ea5e9"
            emissive="#0284c7"
            emissiveIntensity={0.7}
          />
        </mesh>

        {/* Menara & Truss Atas Panggung */}
        <mesh position={[0, 8.2, -1.2]}>
          <boxGeometry args={[17.8, 0.5, 3.4]} />
          <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.3} />
        </mesh>
        {[-8.4, 8.4].map((tx, idx) => (
          <mesh key={`tower-${idx}`} position={[tx, 4.5, -1.4]}>
            <boxGeometry args={[0.55, 7.6, 0.55]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
          </mesh>
        ))}

        {/* Berkas Sorotan Lampu Panggung (Volumetric Light Cones) */}
        {[
          { x: -5.5, rotZ: 0.25, color: "#6366f1" },
          { x: -1.8, rotZ: 0.08, color: "#06b6d4" },
          { x: 1.8, rotZ: -0.08, color: "#a855f7" },
          { x: 5.5, rotZ: -0.25, color: "#38bdf8" },
        ].map((beam, idx) => (
          <mesh
            key={`beam-${idx}`}
            position={[beam.x, 4.6, 1.5]}
            rotation={[0.35, 0, beam.rotZ]}
          >
            <coneGeometry args={[2.6, 9.5, 16, 1, true]} />
            <meshBasicMaterial
              color={beam.color}
              transparent
              opacity={0.11}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Area Festival Standing di tengah lapangan dengan tekstur lantai WebGL murni */
function FestivalStandingPad({
  tier,
  isSelected,
  onSelect,
  onHover,
}: {
  tier?: TicketTier;
  isSelected: boolean;
  onSelect: (tier: TicketTier) => void;
  onHover: (hovered: boolean) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const padTexture = useFestivalPadTexture();
  const available = Boolean(tier && tier.sold < tier.maxSupply);

  const tintColor = !tier
    ? "#334155"
    : !available
      ? "#475569"
      : isSelected
        ? "#10b981"
        : hovered
          ? "#22d3ee"
          : "#ffffff";

  return (
    <group position={[0, 0.12, 4.9]}>
      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(true);
          if (available) {
            setHovered(true);
            document.body.style.cursor = "pointer";
          }
        }}
        onPointerOut={() => {
          setHovered(false);
          onHover(false);
          document.body.style.cursor = "auto";
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (tier && available) {
            onSelect(tier);
          }
        }}
      >
        <boxGeometry args={[17.8, 0.18, 9.2]} />
        <meshStandardMaterial
          map={padTexture ?? undefined}
          color={tintColor}
          emissive={isSelected ? "#059669" : hovered ? "#0891b2" : "#000000"}
          emissiveIntensity={isSelected ? 0.45 : hovered ? 0.25 : 0}
          roughness={0.6}
        />
      </mesh>
    </group>
  );
}

/**
 * 3-Part Realistic Stadium Chairs menggunakan 3 InstancedMesh tersinkronisasi:
 * 1. Rangka / Kaki Metalik
 * 2. Dudukan Kursi (Seat Cushion)
 * 3. Sandaran Punggung Miring (Backrest) menghadap panggung
 */
function InstancedSeats({
  tiersByZone,
  takenSeats,
  selectedSeatId,
  onSelectSeat,
  onHoverSeat,
}: {
  tiersByZone: Partial<Record<StadiumZoneCode, TicketTier>>;
  takenSeats: Set<string>;
  selectedSeatId: string | null;
  onSelectSeat: (seat: SeatPoint, tier: TicketTier) => void;
  onHoverSeat: (seat: SeatPoint | null) => void;
}) {
  const frameRef = useRef<THREE.InstancedMesh>(null);
  const cushionRef = useRef<THREE.InstancedMesh>(null);
  const backrestRef = useRef<THREE.InstancedMesh>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const parentObj = useMemo(() => new THREE.Object3D(), []);
  const childObj = useMemo(() => new THREE.Object3D(), []);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const colorObj = useMemo(() => new THREE.Color(), []);

  // Setup static transforms untuk 3 bagian kursi
  useEffect(() => {
    const frame = frameRef.current;
    const cushion = cushionRef.current;
    const backrest = backrestRef.current;
    if (!frame || !cushion || !backrest) return;

    STADIUM_SEATS.forEach((seat, idx) => {
      parentObj.position.set(...seat.position);
      parentObj.rotation.set(0, seat.rotationY, 0);
      parentObj.scale.set(1, 1, 1);
      parentObj.updateMatrix();

      // 1. Frame / Pedestal base
      childObj.position.set(0, 0.16, 0);
      childObj.rotation.set(0, 0, 0);
      childObj.updateMatrix();
      matrix.multiplyMatrices(parentObj.matrix, childObj.matrix);
      frame.setMatrixAt(idx, matrix);

      // 2. Seat Cushion (dudukan sedikit maju ke arah panggung +Z)
      childObj.position.set(0, 0.36, 0.08);
      childObj.rotation.set(0, 0, 0);
      childObj.updateMatrix();
      matrix.multiplyMatrices(parentObj.matrix, childObj.matrix);
      cushion.setMatrixAt(idx, matrix);

      // 3. Tilted Backrest (sandaran di belakang -Z, miring ergonomis)
      childObj.position.set(0, 0.68, -0.24);
      childObj.rotation.set(-0.18, 0, 0);
      childObj.updateMatrix();
      matrix.multiplyMatrices(parentObj.matrix, childObj.matrix);
      backrest.setMatrixAt(idx, matrix);
    });

    frame.instanceMatrix.needsUpdate = true;
    cushion.instanceMatrix.needsUpdate = true;
    backrest.instanceMatrix.needsUpdate = true;
  }, [parentObj, childObj, matrix]);

  // Update warna kursi secara reaktif
  useEffect(() => {
    const cushion = cushionRef.current;
    const backrest = backrestRef.current;
    if (!cushion || !backrest) return;

    STADIUM_SEATS.forEach((seat, idx) => {
      const tier = tiersByZone[seat.zoneCode];
      const isTaken = takenSeats.has(seat.id);
      const isSoldOut = tier ? tier.sold >= tier.maxSupply : true;
      const isSelected = selectedSeatId === seat.id;
      const isHovered = hoveredIdx === idx;

      if (!tier) {
        colorObj.set("#1e293b");
      } else if (isTaken || isSoldOut) {
        colorObj.set("#475569");
      } else if (isSelected) {
        colorObj.set("#10b981");
      } else if (isHovered) {
        colorObj.set("#facc15");
      } else {
        colorObj.set(ZONE_META[seat.zoneCode].color);
      }

      cushion.setColorAt(idx, colorObj);
      backrest.setColorAt(idx, colorObj);
    });

    if (cushion.instanceColor) cushion.instanceColor.needsUpdate = true;
    if (backrest.instanceColor) backrest.instanceColor.needsUpdate = true;
  }, [tiersByZone, takenSeats, selectedSeatId, hoveredIdx, colorObj]);

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    const seat = STADIUM_SEATS[e.instanceId];
    const tier = tiersByZone[seat.zoneCode];
    const clickable =
      Boolean(tier) &&
      !takenSeats.has(seat.id) &&
      (tier ? tier.sold < tier.maxSupply : false);
    setHoveredIdx(e.instanceId);
    onHoverSeat(seat);
    document.body.style.cursor = clickable ? "pointer" : "not-allowed";
  };

  const handlePointerOut = () => {
    setHoveredIdx(null);
    onHoverSeat(null);
    document.body.style.cursor = "auto";
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.instanceId === undefined) return;
    const seat = STADIUM_SEATS[e.instanceId];
    const tier = tiersByZone[seat.zoneCode];
    if (!tier || takenSeats.has(seat.id) || tier.sold >= tier.maxSupply) return;
    onSelectSeat(seat, tier);
  };

  const selectedSeat = selectedSeatId
    ? STADIUM_SEATS.find((s) => s.id === selectedSeatId) ?? null
    : null;

  return (
    <group>
      {/* 1. Rangka metalik kursi */}
      <instancedMesh
        ref={frameRef}
        frustumCulled={false}
        args={[undefined, undefined, STADIUM_SEATS.length]}
      >
        <boxGeometry args={[0.72, 0.28, 0.56]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.45} />
      </instancedMesh>

      {/* 2. Dudukan kursi */}
      <instancedMesh
        ref={cushionRef}
        frustumCulled={false}
        args={[undefined, undefined, STADIUM_SEATS.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <boxGeometry args={[0.76, 0.16, 0.58]} />
        <meshStandardMaterial roughness={0.42} metalness={0.12} />
      </instancedMesh>

      {/* 3. Sandaran punggung miring */}
      <instancedMesh
        ref={backrestRef}
        frustumCulled={false}
        args={[undefined, undefined, STADIUM_SEATS.length]}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <boxGeometry args={[0.74, 0.58, 0.14]} />
        <meshStandardMaterial roughness={0.42} metalness={0.12} />
      </instancedMesh>

      {/* Pin neon di atas kursi yang sedang dipilih */}
      {selectedSeat && (
        <mesh
          position={[
            selectedSeat.position[0],
            selectedSeat.position[1] + 1.55,
            selectedSeat.position[2],
          ]}
        >
          <octahedronGeometry args={[0.36, 0]} />
          <meshStandardMaterial
            color="#34d399"
            emissive="#10b981"
            emissiveIntensity={1.5}
          />
        </mesh>
      )}
    </group>
  );
}

export default function StadiumScene({
  eventTitle = "Konser GBK",
  tiersByZone,
  takenSeats,
  selectedZone,
  selectedSeatId,
  cameraGoal,
  onSelectSeat,
  onSelectFestival,
  onHoverSeat,
  onHoverFestival,
}: StadiumSceneProps) {
  return (
    <Canvas
      camera={{ position: OVERVIEW_CAMERA.pos, fov: 46, near: 0.2, far: 260 }}
      dpr={[1, 2]}
      gl={{ antialias: true }}
    >
      <color attach="background" args={["#070b14"]} />
      <fog attach="fog" args={["#070b14", 68, 138]} />

      {/* Pencahayaan Stadion & Panggung */}
      <ambientLight intensity={0.65} />
      <directionalLight position={[18, 38, 22]} intensity={1.15} color="#f1f5f9" />
      <directionalLight position={[-20, 28, -16]} intensity={0.6} color="#818cf8" />
      <pointLight position={STAGE_CENTER} intensity={3.5} distance={42} color="#6366f1" />
      <pointLight position={[-9, 7, -12]} intensity={2.0} distance={26} color="#06b6d4" />
      <pointLight position={[9, 7, -12]} intensity={2.0} distance={26} color="#a855f7" />

      <GBKArchitecture eventTitle={eventTitle} />

      <FestivalStandingPad
        tier={tiersByZone.FESTIVAL}
        isSelected={selectedZone === "FESTIVAL"}
        onSelect={onSelectFestival}
        onHover={onHoverFestival}
      />

      <InstancedSeats
        tiersByZone={tiersByZone}
        takenSeats={takenSeats}
        selectedSeatId={selectedSeatId}
        onSelectSeat={onSelectSeat}
        onHoverSeat={onHoverSeat}
      />

      <CameraRig cameraGoal={cameraGoal} />
    </Canvas>
  );
}
