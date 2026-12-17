// next/image for the portal: a plain <img> (no optimisation); `fill` covers the parent as Next does
import * as React from "react";

export type ImageProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string | { src: string }; alt: string; fill?: boolean; priority?: boolean; quality?: number; placeholder?: string; blurDataURL?: string; unoptimized?: boolean; sizes?: string;
};
export default function Image({ src, fill, priority, quality: _q, placeholder: _p, blurDataURL: _b, unoptimized: _u, style, ...rest }: ImageProps) {
  return <img src={typeof src === "string" ? src : src.src} loading={priority ? "eager" : "lazy"} decoding="async"
    style={fill ? { position: "absolute", inset: 0, width: "100%", height: "100%", ...style } : style} {...rest} />;
}
