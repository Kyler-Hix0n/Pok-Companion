"use client";
import { useState } from "react";

/** Artwork with a clear fallback when the image is missing or offline. */
export function PokemonImg({ src, alt, size = 64, className = "" }: { src: string | null | undefined; alt: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(!src);
  if (failed)
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg bg-border text-center text-[10px] leading-tight text-muted ${className}`}
        style={{ width: size, height: size }}
        title="Artwork unavailable"
      >
        No art
      </div>
    );
  return (
    <img src={src!} alt={alt} width={size} height={size} loading="lazy" onError={() => setFailed(true)} className={`shrink-0 object-contain ${className}`} style={{ width: size, height: size }} />
  );
}
