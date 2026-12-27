import type { SVGProps } from "react";
import { siGithub } from "simple-icons";

const BRAND_ICONS = {
  github: siGithub,
} as const;

export type BrandIconName = keyof typeof BRAND_ICONS;

export function BrandIcon({
  brand,
  size = 16,
  ...props
}: { brand: BrandIconName; size?: number } & Omit<SVGProps<SVGSVGElement>, "children">) {
  const icon = BRAND_ICONS[brand];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      {...props}
    >
      <path d={icon.path} />
    </svg>
  );
}
