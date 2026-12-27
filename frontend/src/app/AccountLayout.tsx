import type { ReactNode } from "react";
import { Brand } from "./Brand";
import { PageArtwork } from "./PageArtwork";
import "./account.css";

export function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="sd-home sd-account">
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
