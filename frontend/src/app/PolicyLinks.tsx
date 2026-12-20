const policies = [
  ["Privacy policy", process.env.NEXT_PUBLIC_PRIVACY_URL],
  ["Terms of use", process.env.NEXT_PUBLIC_TERMS_URL],
] as const;

export function PolicyLinks() {
  return policies.map(([label, href]) => {
    if (!href || !URL.canParse(href) || new URL(href).protocol !== "https:") return null;
    return (
      <a key={label} href={href} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    );
  });
}
