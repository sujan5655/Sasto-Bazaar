"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";
import { imageUrl } from "../utils/format";

interface ProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
}

// Shows the product photo, or a neutral placeholder if it is missing / fails to load.
export default function ProductImage({ src, alt, className }: ProductImageProps) {
  const resolved = imageUrl(src);
  const [failed, setFailed] = useState<string | null>(null);

  if (!resolved || failed === resolved) {
    return (
      <div
        className={`flex items-center justify-center text-ink-300 ${className ?? ""}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff size={28} />
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(resolved)}
      className={className}
    />
  );
}
