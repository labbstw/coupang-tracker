"use client";

import { useState } from "react";

/** Pixel art from DOTOWN (https://dotown.maeda-design-room.net/), self-hosted in /public/pixel. */
export type PixelIconName = "hero" | "crown" | "thunder" | "coins" | "cart" | "sparkle" | "moneybag";

const PALETTE: Record<string, string> = {
  k: "#222222",
  r: "#FF4B4B",
  y: "#FFB800",
  o: "#E8890C",
  g: "#2ECC71",
  b: "#3B82F6",
  w: "#FFFFFF",
  s: "#F2C189",
  e: "#9CA3AF",
};

// 8x8 maps drawn on a 16x16 grid (2 units per pixel). Used only if the PNG fails to load.
const FALLBACK: Record<PixelIconName, string[]> = {
  hero: ["..rrr...", ".rrrrr..", "..sss..e", "..sks..e", ".bbbbbse", "s.bbb...", "..b.b...", "..k.k..."],
  crown: ["y..yy..y", "yy.yy.yy", "yyyyyyyy", "yryyyyry", "yyyyyyyy", "oooooooo", "........", "........"],
  thunder: ["...yyyy.", "..yyyy..", ".yyyy...", "yyyyyyy.", "...yyy..", "..yyy...", ".yy.....", "y......."],
  coins: ["..yyyy..", ".yyyyyy.", "yyyoyyyy", "yyoyyyyy", "yyyyyyyy", "yyyyyyyo", ".yyyyyo.", "..oooo.."],
  cart: ["k.....yy", ".kkkkkk.", ".kwewek.", ".kkkkkk.", "..k...k.", "........", "..k..k..", "........"],
  sparkle: ["...y....", "...y....", "..yyy...", "yyyyyyy.", "..yyy...", "...y....", "...y....", "........"],
  moneybag: ["...kk...", "..yyyy..", "...yy...", ".yyyyyy.", "yyykyyyy", "yykkkyyy", "yyyykyyy", ".yyyyyy."],
};

function FallbackSvg({ name, size, label }: { name: PixelIconName; size: number; label?: string }) {
  const rows = FALLBACK[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {rows.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === "." ? null : <rect key={`${x}-${y}`} x={x * 2} y={y * 2} width={2} height={2} fill={PALETTE[c]} />,
        ),
      )}
    </svg>
  );
}

export default function PixelIcon({
  name,
  size = 16,
  label,
  className = "",
}: {
  name: PixelIconName;
  size?: number;
  label?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <FallbackSvg name={name} size={size} label={label} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/pixel/${name}.png`}
      width={size}
      height={size}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      className={`pixelated inline-block shrink-0 object-contain ${className}`}
      onError={() => setFailed(true)}
    />
  );
}
