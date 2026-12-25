"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getApiUrl } from "@/lib/auth";
import { BrandMark } from "./Brand";
import { PolicyLinks } from "./PolicyLinks";
import { BlurHighlight } from "@/components/rb/BlurHighlight";
import { AsciiRipple } from "@/components/rb/AsciiRipple";
import SwarmCursor from "@/components/rb/SwarmCursor";

export default function LandingPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${getApiUrl()}/api/v1/auth/session`, {
      credentials: "include",
    })
      .then(async (res) => {
        const signedIn = res.ok && (await res.json()).authenticated === true;
        if (!cancelled) setIsLoggedIn(signedIn);
      })
      .catch(() => {
        if (!cancelled) setIsLoggedIn(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden" style={{ background: "var(--paper)", color: "var(--ink)" }}>
      {/* Header — SmartDoc Style */}
      <header className="flex items-center justify-between gap-4 px-[clamp(16px,4vw,32px)] py-5 border-b" style={{ borderColor: "var(--line)" }}>
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 no-underline border-0 outline-none focus:outline-none focus-visible:outline-none"
          style={{ color: "var(--ink)", textDecoration: "none" }}
        >
          <BrandMark size={24} />
          <span className="font-semibold text-2xl tracking-[-0.045em]">smartdoc</span>
        </Link>

        <Link
          href={isLoggedIn ? "/workspace" : "/login"}
          className="pill"
          style={{
            position: "relative",
            isolation: "isolate",
            overflow: "hidden",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            padding: "10px 14px",
            border: `1px solid var(--accent-text)`,
            borderRadius: "1000px",
            background: "transparent",
            color: "var(--accent-text)",
            font: "400 14px/1.3 ui-monospace, Menlo, Consolas, monospace",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            textDecoration: "none",
            cursor: "pointer",
            transition: "color 0.2s",
          }}
        >
          {isLoggedIn ? "Open Workspace" : "Sign in"}
        </Link>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <SwarmCursor
          count={520}
          size={2.2}
          spread={88}
          swirl={0.55}
          speed={0.9}
          tail={0.45}
          lightMode
          color="#302B28"
          accentColor="#F43E01"
          clickEffect="burst"
          idle="roam"
        >
        <section
          className="flex flex-col md:flex-row items-end justify-between gap-8 px-[clamp(16px,4vw,32px)] pt-[clamp(48px,9vw,120px)] pb-[clamp(32px,5vw,56px)]"
        >
          <h1
            className="flex-1 font-medium tracking-[-0.045em] leading-[0.88]"
            style={{
              fontSize: "clamp(46px, 11.2vw, 132px)",
              color: "var(--ink)",
            }}
          >
            Ask your documents
            <span
              className="inline-block w-[0.3em] h-[0.3em] ml-[0.1em] rounded-full"
              style={{ background: "var(--accent)" }}
              aria-hidden="true"
            />
            <br />
            See the evidence
          </h1>

          <div className="flex flex-col gap-6 max-w-[46ch]">
            <BlurHighlight delay={0.08}>
              <p
                className="font-normal leading-[1.55] tracking-[-0.02em]"
                style={{
                  fontSize: "15px",
                  color: "var(--ink-80)",
                  fontFamily: "var(--mono)",
                }}
              >
                SmartDoc reads a PDF the way a person does:{" "}
                <BlurHighlight inline>paragraphs, tables and figures</BlurHighlight>.
                Every answer arrives with the{" "}
                <BlurHighlight inline>exact chunks</BlurHighlight> it used, scored
                and cited by page.
              </p>
            </BlurHighlight>

            <div className="flex flex-wrap gap-3">
              <Link
                href={isLoggedIn ? "/workspace" : "/register"}
                className="pill-lg pill-solid"
                style={{
                  position: "relative",
                  isolation: "isolate",
                  overflow: "hidden",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  padding: "16px 24px",
                  border: `1px solid var(--accent-text)`,
                  borderRadius: "1000px",
                  background: "var(--accent-text)",
                  color: "var(--paper)",
                  font: "400 18px/1.3 ui-monospace, Menlo, Consolas, monospace",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  textDecoration: "none",
                  cursor: "pointer",
                  transition: "color 0.2s",
                }}
              >
                Start free
              </Link>

              <Link
                href="#pipeline"
                className="pill-lg"
                style={{
                  position: "relative",
                  isolation: "isolate",
                  overflow: "hidden",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  padding: "16px 24px",
                  border: `1px solid var(--ink)`,
                  borderRadius: "1000px",
                  background: "transparent",
                  color: "var(--ink)",
                  font: "400 18px/1.3 ui-monospace, Menlo, Consolas, monospace",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  textDecoration: "none",
                  cursor: "pointer",
                  transition: "color 0.2s",
                }}
              >
                How it works
              </Link>
            </div>
          </div>
        </section>
        </SwarmCursor>

        {/* Pipeline Steps */}
        <ol
          id="pipeline"
          className="pipeline-grid border-t"
          style={{ borderColor: "var(--line)", listStyle: "none", margin: 0, padding: 0 }}
        >
          {[
            {
              dots: 1,
              title: "Extract",
              desc: "Text, Markdown tables, embedded images and vector figures from every page.",
            },
            {
              dots: 2,
              title: "Caption",
              desc: "A vision model describes each figure, so charts become searchable.",
            },
            {
              dots: 3,
              title: "Index",
              desc: "Chunks are embedded into a private namespace for each workspace.",
            },
            {
              dots: 4,
              title: "Answer",
              desc: "Grounded replies with numbered citations, scores and page numbers.",
            },
          ].map((step, i) => (
            <li
              key={i}
              className="flex flex-col gap-3 min-h-[200px] p-[clamp(16px,4vw,32px)] border-b pipeline-item"
              style={{
                borderColor: "var(--line)",
              }}
            >
              <span className="flex gap-0" aria-hidden="true">
                {Array.from({ length: step.dots }).map((_, d) => (
                  <i
                    key={d}
                    className="inline-block w-[22px] h-[22px] rounded-full"
                    style={{ background: "var(--accent)" }}
                  />
                ))}
              </span>
              <h3
                className="mt-auto font-medium tracking-[-0.03em] leading-[0.95]"
                style={{ fontSize: "clamp(28px, 4vw, 44px)" }}
              >
                {step.title}
              </h3>
              <p
                className="font-normal leading-[1.45] tracking-[-0.02em]"
                style={{
                  fontSize: "15px",
                  color: "var(--ink-80)",
                  fontFamily: "ui-monospace, Menlo, Consolas, monospace",
                }}
              >
                {step.desc}
              </p>
            </li>
          ))}
        </ol>
      </main>

      <details id="faq" className="mx-6 mb-10 border-t py-5" style={{borderColor:"var(--line)"}}>
        <summary className="cursor-pointer font-medium">Which PDFs can I upload?</summary>
        <p className="mt-3 max-w-2xl">Upload PDFs up to 4.5 MB each. There’s no page count limit. Documents and extracted evidence expire after seven days. Open a citation to check the original page.</p>
      </details>
      {/* Footer */}
      <footer
        className="flex flex-col gap-[clamp(24px,5vw,56px)] px-[clamp(16px,4vw,32px)] py-12 border-t"
        style={{ borderColor: "var(--line)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 no-underline border-0 outline-none focus:outline-none focus-visible:outline-none"
            style={{ color: "var(--ink)", textDecoration: "none" }}
          >
            <BrandMark size={20} />
            <span className="font-semibold text-2xl tracking-[-0.045em]">smartdoc</span>
          </Link>

          <div className="flex flex-wrap gap-4">
            <PolicyLinks />
            <Link
              href="#pipeline"
              className="no-underline uppercase tracking-[0.08em] transition-colors"
              style={{
                fontSize: "14px",
                fontFamily: "ui-monospace, Menlo, Consolas, monospace",
                color: "var(--ink-80)",
              }}
            >
              Pipeline
            </Link>
            <Link
              href="#faq"
              className="no-underline uppercase tracking-[0.08em] transition-colors"
              style={{
                fontSize: "14px",
                fontFamily: "ui-monospace, Menlo, Consolas, monospace",
                color: "var(--ink-80)",
              }}
            >
              Upload limits
            </Link>
          </div>
        </div>

        <div
          className="flex flex-col font-medium uppercase tracking-[-0.035em] leading-[0.98]"
          style={{ fontSize: "9.6cqw", containerType: "inline-size" }}
          aria-label="Text, tables, figures. One answer."
        >
          <span className="flex justify-between" aria-hidden="true">
            <AsciiRipple text="Text," />
            <AsciiRipple text="Tables," />
            <AsciiRipple text="Figures" />
          </span>
          <span className="flex justify-between" aria-hidden="true">
            <AsciiRipple text="One" />
            <AsciiRipple text="Answer" />
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="#faq"
            className="no-underline uppercase tracking-[0.08em]"
            style={{
              fontSize: "14px",
              fontFamily: "ui-monospace, Menlo, Consolas, monospace",
              color: "var(--ink-80)",
            }}
          >
            Data retention
          </Link>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="#pipeline"
              className="no-underline uppercase tracking-[0.08em]"
              style={{
                fontSize: "14px",
                fontFamily: "ui-monospace, Menlo, Consolas, monospace",
                color: "var(--ink-80)",
              }}
            >
              How it works
            </Link>
            <Link
              href="/register"
              className="pill"
              style={{
                position: "relative",
                isolation: "isolate",
                overflow: "hidden",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                padding: "10px 14px",
                border: `1px solid var(--accent-text)`,
                borderRadius: "1000px",
                background: "transparent",
                color: "var(--accent-text)",
                font: "400 14px/1.3 ui-monospace, Menlo, Consolas, monospace",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                textDecoration: "none",
                cursor: "pointer",
                transition: "color 0.2s",
              }}
            >
              Get started
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
