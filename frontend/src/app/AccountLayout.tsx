import type { ReactNode } from "react";
import { Brand } from "./Brand";
import { PageArtwork } from "./PageArtwork";
import "./account.css";

export function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="sd-home sd-account">
      {/* Only the static workspace HTML. Private data loads after navigation. */}
      <link rel="prefetch" href="/workspace" as="document" />
      <header className="head-in">
        <Brand />
      </header>
      <main>
        <PageArtwork />
        {children}
      </main>
    </div>
  );
}
