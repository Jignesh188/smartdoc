import Link from "next/link";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./studio.css";

export const studio =
  "studio " + GeistSans.className + " " + GeistMono.variable;

export function BrandMark({
  size = 24,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      style={{ flex: "none", display: "block" }}
    >
      <path
        fill="var(--accent, #F43E01)"
        d="M5 2h14l8 8v20a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V2z"
      />
      <path fill="#FFB597" d="M19 2v6a2 2 0 0 0 2 2h6z" />
      <path
        stroke="#FAFAF8"
        strokeWidth="2.4"
        strokeLinecap="round"
        d="M10 16h12M10 22h8"
      />
    </svg>
  );
}

export function Brand() {
  return (
    <Link className="brand" href="/">
      <BrandMark size={25} />
      smartdoc
    </Link>
  );
}
