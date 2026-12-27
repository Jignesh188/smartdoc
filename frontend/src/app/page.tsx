"use client";

import React, { useEffect, useRef, useState } from "react";
import { getApiUrl } from "@/lib/auth";
import { BrandMark } from "./Brand";
import { PolicyLinks } from "./PolicyLinks";
import { mountLanding } from "./landing-motion";
import { PageArtwork } from "./PageArtwork";

export default function LandingPage() {
  const landing = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (landing.current) return mountLanding(landing.current);
  }, []);

  const [signed, setSigned] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${getApiUrl()}/api/v1/auth/session`, {
      credentials: "include",
    })
      .then(async (res) => {
        const signedIn = res.ok && (await res.json()).authenticated === true;
        if (!cancelled) setSigned(signedIn);
      })
      .catch(() => {
        if (!cancelled) setSigned(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const entry = signed ? "/workspace" : "/register";
  const action = signed ? "Open workspace" : "Get started";
  return (
    <div className="sd-home" id="top" ref={landing}>

      <svg width="0" height="0" style={{"position": "absolute"} as React.CSSProperties} aria-hidden="true" focusable={false}>
        <defs>

          <symbol id="h1-mark" viewBox="0 0 12 12" shapeRendering="crispEdges">
            <rect x="0" y="1" width="2" height="9" fill="#1F4BFF"/>
            <rect x="2" y="0" width="3" height="10" fill="#FF4612"/>
            <rect x="5" y="1" width="2" height="9" fill="#1F4BFF"/>
            <rect x="7" y="0" width="4" height="8" fill="#0F1B2D"/>
            <rect x="8" y="7" width="2" height="3" fill="#C2410C"/>
            <rect x="0" y="10" width="11" height="1" fill="#0F1B2D"/>
          </symbol>

          <symbol id="px-avatar" viewBox="0 0 10 10" shapeRendering="crispEdges">
            <rect x="2" y="0" width="6" height="1" fill="#0F1B2D"/>
            <rect x="1" y="1" width="8" height="1" fill="#0F1B2D"/>
            <rect x="1" y="2" width="2" height="3" fill="#0F1B2D"/>
            <rect x="7" y="2" width="2" height="3" fill="#0F1B2D"/>
            <rect x="3" y="2" width="4" height="5" fill="#F4F0E7"/>
            <rect x="3" y="3" width="1" height="1" fill="#0F1B2D"/>
            <rect x="6" y="3" width="1" height="1" fill="#0F1B2D"/>
            <rect x="4" y="5" width="2" height="1" fill="#C2410C"/>
            <rect x="2" y="7" width="6" height="1" fill="#0F1B2D"/>
            <rect x="2" y="8" width="6" height="2" fill="#FF4612"/>
            <rect x="1" y="8" width="1" height="2" fill="#0F1B2D"/>
            <rect x="8" y="8" width="1" height="2" fill="#0F1B2D"/>
          </symbol>

          <symbol id="px-arch" viewBox="0 0 10 10" shapeRendering="crispEdges">
            <rect x="1" y="1" width="8" height="2" fill="#C9D8FF"/>
            <rect x="2" y="4" width="8" height="2" fill="#1F4BFF"/>
            <rect x="1" y="7" width="8" height="2" fill="#FF4612"/>
          </symbol>

          <symbol id="px-shield" viewBox="0 0 10 10" shapeRendering="crispEdges">
            <rect x="2" y="0" width="6" height="1" fill="#C9D8FF"/>
            <rect x="1" y="1" width="8" height="4" fill="#C9D8FF"/>
            <rect x="2" y="5" width="6" height="2" fill="#1F4BFF"/>
            <rect x="4" y="7" width="2" height="2" fill="#FF4612"/>
            <rect x="4" y="2" width="2" height="3" fill="#0A1F4D"/>
          </symbol>

          <symbol id="px-api" viewBox="0 0 10 10" shapeRendering="crispEdges">
            <rect x="0" y="2" width="10" height="6" fill="#C9D8FF"/>
            <rect x="1" y="3" width="8" height="4" fill="#0A1F4D"/>
            <rect x="2" y="5" width="2" height="1" fill="#FF4612"/>
            <rect x="6" y="4" width="2" height="2" fill="#1F4BFF"/>
          </symbol>

          <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></symbol>
          <symbol id="i-arrow-ur" viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></symbol>
          <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></symbol>
          <symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7"/></symbol>
          <symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
          <symbol id="i-scale" viewBox="0 0 24 24"><path d="M12 4v16M8 20h8M5 7h14M5 7l-2.2 5.5a2.8 2.8 0 0 0 4.4 0L5 7zM19 7l-2.2 5.5a2.8 2.8 0 0 0 4.4 0L19 7z"/></symbol>
          <symbol id="i-bank" viewBox="0 0 24 24"><path d="M3 9.5 12 4l9 5.5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 19h18"/></symbol>
          <symbol id="i-wrench" viewBox="0 0 24 24"><path d="M14.5 6.5a4 4 0 0 0-5.2 5.2L4 17l3 3 5.3-5.3a4 4 0 0 0 5.2-5.2l-2.4 2.4-2.2-.4-.4-2.2z"/></symbol>
          <symbol id="i-truck" viewBox="0 0 24 24"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></symbol>
          <symbol id="i-chat" viewBox="0 0 24 24"><path d="M4 6h16v10H9l-5 4z"/></symbol>
        </defs>
      </svg>

      <a className="skip" href="#main">Skip to content</a>

      <header className="site-head" id="siteHead">
        <div className="head-in">
          <a className="brand" href="#top" aria-label="SmartDoc — home">
            <BrandMark size={26} />
            <span>smartdoc</span>
          </a>

          <div className="head-actions">
            <a className="link-btn" href="/login" hidden={signed}>Sign in</a>
            <a className="btn-ember btn-sm" href={entry}>{action} <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow-ur"/></svg></a>
          </div>
        </div>
      </header>

      <main id="main">

      <section className="hero" id="hero">

        <PageArtwork />
        <div className="hero-in">
          <h1 className="h1 reveal" style={{"--rd": ".08s"} as React.CSSProperties}>
            Ask your <svg className="h1-mark" viewBox="0 0 12 12" aria-hidden="true" focusable={false}><use href="#h1-mark"/></svg> PDFs.<br />See the sources.
          </h1>
        </div>
      </section>

      <section className="strip" id="formats" aria-label="Formats SmartDoc reads">

        <div className="strip-grid">
          <article className="mod">
            <p className="mod-top"><span>01 / PDFs</span><i>page by page</i></p>
            <h3>Documents</h3>
            <p className="mod-fmt">PDF · up to 4.5 MB</p>
            <p>Upload a report or manual. Ask a question and follow the citation back to the page.</p>
          </article>
          <article className="mod">
            <p className="mod-top"><span>02 / Tables</span><i>by row</i></p>
            <h3>Tables in PDFs</h3>
            <p className="mod-fmt">Headers · rows · cells</p>
            <p>Look up a figure in a table and read it alongside the column headings.</p>
          </article>
          <article className="mod">
            <p className="mod-top"><span>03 / Images</span><i>visuals</i></p>
            <h3>Charts & diagrams</h3>
            <p className="mod-fmt">Figures · scans · charts</p>
            <p>Search descriptions of visuals and open the original image to check the details.</p>
          </article>
          <article className="mod">
            <p className="mod-top"><span>04 / Links</span><i>web pages</i></p>
            <h3>Web sources</h3>
            <p className="mod-fmt">Public URLs · Markdown</p>
            <p>Paste a public link into chat. Read the saved page or browse the links it contains.</p>
          </article>
          <article className="mod">
            <p className="mod-top"><span>05 / Evidence</span><i>inline</i></p>
            <h3>Citations</h3>
            <p className="mod-fmt">Excerpts · page previews</p>
            <p>Select a citation to see the passage behind an answer, right where you’re reading.</p>
          </article>
        </div>
      </section>

      <section className="statement" id="why">

        <div className="statement-track" id="statementTrack">
          <div className="statement-sticky">
            <svg className="fan" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true" focusable={false}>
              <line x1="735" y1="1010" x2="-40" y2="-20"/>
              <line x1="735" y1="1010" x2="180" y2="-20"/>
              <line x1="735" y1="1010" x2="430" y2="-20"/>
              <line x1="735" y1="1010" x2="650" y2="-20"/>
              <line x1="735" y1="1010" x2="800" y2="-20"/>
              <line x1="735" y1="1010" x2="1020" y2="-20"/>
              <line x1="735" y1="1010" x2="1250" y2="-20"/>
              <line x1="735" y1="1010" x2="1500" y2="-20"/>
              <line x1="735" y1="1010" x2="-40" y2="260"/>
              <line x1="735" y1="1010" x2="1480" y2="220"/>
              <line x1="735" y1="1010" x2="-40" y2="690"/>
              <line x1="735" y1="1010" x2="1480" y2="660"/>
            </svg>

            <div className="chips" aria-hidden="true">
              <span className="chip" style={{"--x": "8%", "--y": "17%", "--k": "-26px"} as React.CSSProperties}><i></i>PDF · page preview</span>
              <span className="chip alt" style={{"--x": "61%", "--y": "13%", "--k": "-44px"} as React.CSSProperties}><i></i>Table · column headings</span>
              <span className="chip" style={{"--x": "76%", "--y": "27%", "--k": "-16px"} as React.CSSProperties}><i></i>Figure · caption</span>
              <span className="chip alt" style={{"--x": "6%", "--y": "69%", "--k": "-34px"} as React.CSSProperties}><i></i>Web page · Markdown</span>
              <span className="chip" style={{"--x": "22%", "--y": "82%", "--k": "-12px"} as React.CSSProperties}><i></i>Chat · citations</span>
              <span className="chip alt" style={{"--x": "67%", "--y": "76%", "--k": "-38px"} as React.CSSProperties}><i></i>Workspace · sources</span>
            </div>

            <h2 className="statement-copy" id="statementTitle" aria-label="Follow each answer back to the original source.">
              <span aria-hidden="true">Follow each answer back to the original  <span className="rot" id="rotor"><span className="rot-w is-on">page.</span><span className="rot-w">table.</span><span className="rot-w">figure.</span><span className="rot-w">source.</span></span></span>
            </h2>

            <p className="statement-hint" aria-hidden="true">Scroll to explore</p>
          </div>
        </div>
      </section>

      <section className="system" id="system">

        <div className="wrap">
          <div className="sec-head center">
            <p className="kicker">The system</p>
            <h2 className="h2">From a source to an answer you can check.</h2>
            <p className="lede">Follow an example through smartdoc. Each step keeps the source close at hand.</p>
          </div>

          <div className="system-grid">
            <aside className="sys-tabs" aria-label="Jump to a pipeline stage">
              <button className="sys-tab is-active" type="button" data-sys="ingest" aria-current="true">
                <span className="n">01</span><span className="sys-tab-t">Ingest</span><span className="sys-tab-d">PDFs and web pages</span>
              </button>
              <button className="sys-tab" type="button" data-sys="retrieve">
                <span className="n">02</span><span className="sys-tab-t">Retrieve</span><span className="sys-tab-d">Hybrid search + rerank</span>
              </button>
              <button className="sys-tab" type="button" data-sys="reason">
                <span className="n">03</span><span className="sys-tab-t">Answer</span><span className="sys-tab-d">Text, tables and figures</span>
              </button>
              <button className="sys-tab" type="button" data-sys="verify">
                <span className="n">04</span><span className="sys-tab-t">Inspect</span><span className="sys-tab-d">Citations and previews</span>
              </button>
            </aside>

            <div className="sys-rows">

              <article className="sys-row" id="sys-ingest" data-sys-panel="ingest">
                <div className="sys-copy reveal">
                  <p className="kicker kicker--blue">01 — Ingest</p>
                  <h3 className="h3">Bring the page into your workspace.</h3>
                  <p>Upload a PDF or paste a public web address into chat. Smartdoc extracts text and tables from PDFs, describes images and saves web pages as Markdown.</p>
                  <a className="btn-line" href="#pipeline" data-open-pipe="ingest">Explore ingestion <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
                </div>

                <div className="viz viz-ingest reveal" style={{"--rd": ".08s"} as React.CSSProperties}>
                  <div className="vz-head"><span>Example · reading a source</span><span className="vz-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>
                  <div className="ingest-flow">
                    <ul className="file-stack" aria-hidden="true">
                      <li className="file-tile" style={{"--i": "0"} as React.CSSProperties}><b className="ft-ext">PDF</b><span className="ft-name">Guide</span><span className="ft-meta">Pages</span></li>
                      <li className="file-tile" style={{"--i": "1"} as React.CSSProperties}><b className="ft-ext">TXT</b><span className="ft-name">Paragraphs</span><span className="ft-meta">Text</span></li>
                      <li className="file-tile" style={{"--i": "2"} as React.CSSProperties}><b className="ft-ext">TBL</b><span className="ft-name">Table rows</span><span className="ft-meta">Cells</span></li>
                      <li className="file-tile is-media" style={{"--i": "3"} as React.CSSProperties}><b className="ft-ext">IMG</b><span className="ft-name">Figures</span><span className="ft-meta">Visual</span></li>
                      <li className="file-tile is-media" style={{"--i": "4"} as React.CSSProperties}><b className="ft-ext">URL</b><span className="ft-name">Web page</span><span className="ft-meta">Link</span></li>
                      <li className="file-tile is-media" style={{"--i": "5"} as React.CSSProperties}><b className="ft-ext">MD</b><span className="ft-name">Page content</span><span className="ft-meta">Text</span></li>
                    </ul>
                    <div className="ingest-mid" aria-hidden="true">
                      <svg className="ic" viewBox="0 0 24 24"><use href="#i-arrow"/></svg>
                      <span>PARSE</span>
                    </div>
                    <div className="vz-card chunk">
                      <div className="chunk-k"><span>PDF EVIDENCE</span><span>Text</span></div>
                      <p className="chunk-src">Example · smartdoc guide</p>
                      <p className="chunk-text">“Upload  <mark>one PDF</mark> at a time, up to  <mark>4.5 MB</mark>. Sources expire after  <mark>7 days</mark>.”</p>
                      <div className="chunk-tags"><span>source</span><span>page</span><span className="alt">text</span></div>
                    </div>
                  </div>
                </div>
              </article>

              <article className="sys-row is-flip" id="sys-retrieve" data-sys-panel="retrieve">
                <div className="sys-copy reveal">
                  <p className="kicker kicker--blue">02 — Retrieve</p>
                  <h3 className="h3">Find a phrase or search by meaning.</h3>
                  <p>Keyword search looks for the terms you typed. Semantic search finds related passages even when the words differ. Smartdoc combines the results and ranks them against your question.</p>
                  <a className="btn-line" href="#pipeline" data-open-pipe="retrieve">Explore retrieval <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
                </div>

                <div className="viz viz-retrieve reveal" style={{"--rd": ".08s"} as React.CSSProperties}>
                  <div className="vz-head"><span>Example · retrieval</span><span className="vz-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>
                  <p className="vz-card ret-q"><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-search"/></svg><span>“How big can my document be?”</span></p>
                  <div className="ret-grid">
                    <div className="ret-col">
                      <p className="ret-cl"><span>Candidates</span><span>two searches</span></p>
                      <div className="cand"><p className="cand-t">PDF upload<i>text</i></p><div className="bars"><i style={{"--v": ".92", "--d": ".10s"} as React.CSSProperties}></i><i style={{"--v": ".71", "--d": ".16s"} as React.CSSProperties}></i></div></div>
                      <div className="cand"><p className="cand-t">Source retention<i>text</i></p><div className="bars"><i style={{"--v": ".84", "--d": ".18s"} as React.CSSProperties}></i><i style={{"--v": ".66", "--d": ".24s"} as React.CSSProperties}></i></div></div>
                      <div className="cand"><p className="cand-t">File size<i>table</i></p><div className="bars"><i style={{"--v": ".79", "--d": ".26s"} as React.CSSProperties}></i><i style={{"--v": ".52", "--d": ".32s"} as React.CSSProperties}></i></div></div>
                      <div className="cand"><p className="cand-t">Public links<i>text</i></p><div className="bars"><i style={{"--v": ".71", "--d": ".34s"} as React.CSSProperties}></i><i style={{"--v": ".63", "--d": ".40s"} as React.CSSProperties}></i></div></div>
                    </div>
                    <div className="ret-col">
                      <p className="ret-cl"><span>After ranking</span><span>relevance</span></p>
                      <div className="rank is-top"><b>1</b><div><p className="rank-t">PDF upload</p><p className="rank-s">Maximum file size</p></div></div>
                      <div className="rank"><b>2</b><div><p className="rank-t">File size</p><p className="rank-s">Upload limits</p></div></div>
                      <div className="rank"><b>3</b><div><p className="rank-t">Source retention</p><p className="rank-s">PDF storage</p></div></div>
                    </div>
                  </div>
                  <p className="ret-foot">Keyword + vector search → rank fusion → reranking</p>
                </div>
              </article>

              <article className="sys-row" id="sys-reason" data-sys-panel="reason">
                <div className="sys-copy reveal">
                  <p className="kicker kicker--blue">03 — Answer</p>
                  <h3 className="h3">Ask a question in your own words.</h3>
                  <p>Compare a passage with a table, or ask what a diagram shows. Smartdoc sends selected excerpts and image descriptions along with your question to the language model.</p>
                  <a className="btn-line" href="#pipeline" data-open-pipe="generate">Explore generation <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
                </div>

                <div className="viz viz-reason reveal" style={{"--rd": ".08s"} as React.CSSProperties}>
                  <div className="vz-head"><span>Example · answer context</span><span className="vz-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>
                  <div className="rz">
                    <div className="vz-card rz-box rz-q">
                      <span className="rz-k">Question</span>
                      <p>“What can I add to my workspace, and how long does it stay there?”</p>
                    </div>
                    <span className="rz-wire" aria-hidden="true"><i></i><i></i></span>
                    <div className="vz-card rz-box rz-router">
                      <span className="rz-k">Retrieved evidence</span>
                      <div className="rz-nodes">
                        <div className="rz-node" style={{"--n": "0"} as React.CSSProperties}><b>TEXT</b><i>Upload guide</i><em>PDF</em></div>
                        <div className="rz-node" style={{"--n": "1"} as React.CSSProperties}><b>IMAGE</b><i>Figure caption</i><em>PDF</em></div>
                        <div className="rz-node" style={{"--n": "2"} as React.CSSProperties}><b>LINK</b><i>Web page</i><em>URL</em></div>
                        <div className="rz-node" style={{"--n": "3"} as React.CSSProperties}><b>TABLE</b><i>File limits</i><em>PDF</em></div>
                      </div>
                    </div>
                    <span className="rz-wire" aria-hidden="true"><i></i><i></i></span>
                    <div className="vz-card rz-box rz-a">
                      <span className="rz-k">Example answer</span>
                      <p>“You can add PDFs up to 4.5 MB and public web pages. Sources expire after seven days.”</p>
                    </div>
                  </div>
                </div>
              </article>

              <article className="sys-row is-flip" id="sys-verify" data-sys-panel="verify">
                <div className="sys-copy reveal">
                  <p className="kicker kicker--blue">04 — Inspect</p>
                  <h3 className="h3">Read the passage behind the answer.</h3>
                  <p>Select a numbered citation to see the excerpt. For a PDF, open the page preview and compare the answer with the surrounding text, tables and images.</p>
                  <a className="btn-line" href="#pipeline" data-open-pipe="verify">Explore citations <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
                </div>

                <div className="viz viz-verify reveal" style={{"--rd": ".08s"} as React.CSSProperties}>
                  <div className="vz-head"><span>Example · inspect citations</span><span className="vz-dots" aria-hidden="true"><i></i><i></i><i></i></span></div>
                  <div className="vf-grid">
                    <div className="vf-col">
                      <div className="vz-card vf-card">
                        <span className="chunk-k"><span>ANSWER</span><span>select a citation</span></span>
                        <p className="vf-text">“Upload  <mark>one PDF</mark>  at a time  <button className="cite" type="button" data-ev="e1" aria-label="Example citation 1">1</button>, up to  <mark>4.5 MB</mark> <button className="cite" type="button" data-ev="e2" aria-label="Example citation 2">2</button>. Sources expire after seven days  <button className="cite" type="button" data-ev="e3" aria-label="Example citation 3">3</button>.”</p>
                      </div>
                    </div>
                    <div className="vf-col">
                      <div className="ev" data-ev="e1"><p className="ev-s"><span>[1] Upload guide</span><span>Text</span></p><p>“Choose one PDF at a time.”</p></div>
                      <div className="ev" data-ev="e2"><p className="ev-s"><span>[2] File limits</span><span>Table</span></p><p>“Maximum PDF size · 4.5 MB”</p></div>
                      <div className="ev" data-ev="e3"><p className="ev-s"><span>[3] Retention</span><span>Text</span></p><p>“Sources expire seven days after indexing.”</p></div>
                    </div>
                  </div>
                  <p className="vf-foot"><span><b>3</b>  citations</span><span><b>1</b>  example</span><span className="flag">PDF guide</span></p>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section className="difference" id="difference">

        <div className="wrap">
          <div className="sec-head center">
            <p className="kicker">Search methods</p>
            <h2 className="h2">The right words. Or the right idea.</h2>
            <p className="lede">Smartdoc runs two searches together. Each one catches something the other can miss.</p>
          </div>

          <div className="cmp reveal">
            <div className="cmp-col cmp-yes">
              <div className="cmp-head">
                <span className="cmp-brand"><BrandMark size={26} />smartdoc</span>
                <span className="cmp-tag">Hybrid search</span>
              </div>
              <ul className="cmp-list">
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Looks for related ideas across your sources.</span></li>
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Searches for the words in your question.</span></li>
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Combines both sets of results.</span></li>
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Ranks passages by relevance.</span></li>
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Keeps source references attached to the answer.</span></li>
              </ul>
            </div>
            <div className="cmp-col cmp-no">
              <div className="cmp-head">
                <span className="cmp-brand">Keyword search</span>
                <span className="cmp-tag">On its own</span>
              </div>
              <ul className="cmp-list">
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-x"/></svg></span><span>Depends on the words in the indexed text.</span></li>
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-x"/></svg></span><span>Can miss a passage that uses a synonym.</span></li>
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-x"/></svg></span><span>Can return the same term in a different context.</span></li>
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-x"/></svg></span><span>Does not compare the meaning of two phrases.</span></li>
                <li><span className="mark" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-x"/></svg></span><span>Leaves you to read through the matches.</span></li>
              </ul>
            </div>
          </div>

          <div className="duel">
            <div className="duel-q reveal">
              <span className="mono">One question, two approaches</span>
              <p>“How big can my document be?”</p>
            </div>

            <div className="duel-grid">
              <article className="duel-card duel-rag reveal">
                <div className="duel-k">
                  <span className="who"><BrandMark size={26} />smartdoc</span>
                  <span className="duel-time">Example · upload guide</span>
                </div>
                <ol className="steps">
                  <li style={{"--i": "0"} as React.CSSProperties}><span className="st-ic" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Searches  <span data-count="2">2</span>  ways, by meaning and by keyword.</span></li>
                  <li style={{"--i": "1"} as React.CSSProperties}><span className="st-ic" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Connects “how big” with “file size”.</span></li>
                  <li style={{"--i": "2"} as React.CSSProperties}><span className="st-ic" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Finds the PDF upload instructions.</span></li>
                  <li style={{"--i": "3"} as React.CSSProperties}><span className="st-ic" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Keeps the passage with its source.</span></li>
                  <li style={{"--i": "4"} as React.CSSProperties}><span className="st-ic" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-check"/></svg></span><span>Uses the passage to draft an answer.</span></li>
                </ol>
                <div className="duel-res">
                  <span className="duel-num" aria-hidden="true">4.5</span>
                  <div>
                    <p>MB is the maximum size for a single PDF.</p>
                    <div className="cite-row"><span>PDF</span><span>File size</span><span>Upload guide</span><span>Example</span></div>
                  </div>
                </div>
              </article>

              <article className="duel-card duel-chat reveal" style={{"--rd": ".1s"} as React.CSSProperties}>
                <div className="duel-k">
                  <span className="who"><svg className="ic" viewBox="0 0 24 24" aria-hidden="true" style={{"width": "20px", "height": "20px"} as React.CSSProperties}><use href="#i-chat"/></svg>Keyword search</span>
                  <span className="duel-time">Example · exact wording</span>
                </div>
                <ol className="steps">
                  <li><span className="st-ic" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-x"/></svg></span><span>Looks for “big” and “document”.</span></li>
                  <li><span className="st-ic" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-x"/></svg></span><span>The guide says “maximum PDF size”.</span></li>
                  <li><span className="st-ic" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><use href="#i-x"/></svg></span><span>Neither search term appears in the passage.</span></li>
                </ol>
                <div className="chat-answer">
                  “Maximum PDF size is 4.5 MB.”
                </div>
                <p className="chat-note">The answer is there, in different words.</p>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section className="pipeline" id="pipeline">

        <div className="wrap">
          <div className="sec-head center">
            <p className="kicker kicker--blue">How it works</p>
            <h2 className="h2">Five steps from a file to a citation.</h2>
            <p className="lede">Choose a step to see what smartdoc does with your sources and your question.</p>
          </div>

          <div className="pipe-rail" role="tablist" aria-label="Pipeline stages">
            <button className="pipe-node is-active" type="button" role="tab" id="pipe-tab-ingest" aria-selected="true" aria-controls="pipe-panel-ingest" data-pipe="ingest" tabIndex={0}>
              <span className="n">01</span><b>Ingest</b><i>read &amp; preserve</i>
            </button>
            <button className="pipe-node" type="button" role="tab" id="pipe-tab-index" aria-selected="false" aria-controls="pipe-panel-index" data-pipe="index" tabIndex={-1}>
              <span className="n">02</span><b>Index</b><i>vectors + keywords</i>
            </button>
            <button className="pipe-node" type="button" role="tab" id="pipe-tab-retrieve" aria-selected="false" aria-controls="pipe-panel-retrieve" data-pipe="retrieve" tabIndex={-1}>
              <span className="n">03</span><b>Retrieve</b><i>hybrid + rerank</i>
            </button>
            <button className="pipe-node" type="button" role="tab" id="pipe-tab-generate" aria-selected="false" aria-controls="pipe-panel-generate" data-pipe="generate" tabIndex={-1}>
              <span className="n">04</span><b>Generate</b><i>grounded drafting</i>
            </button>
            <button className="pipe-node" type="button" role="tab" id="pipe-tab-verify" aria-selected="false" aria-controls="pipe-panel-verify" data-pipe="verify" tabIndex={-1}>
              <span className="n">05</span><b>Inspect</b><i>open citations</i>
            </button>
          </div>

          <div className="pipe-panel" id="pipe-panel-ingest" role="tabpanel" aria-labelledby="pipe-tab-ingest" data-pipe-panel="ingest" tabIndex={0}>
            <div className="pipe-copy">
              <h3>Read the source.</h3>
              <p>Smartdoc separates PDF text, tables and visual descriptions into searchable pieces. For a public web page, it groups the saved text by section.</p>
              <dl className="io">
                <div><dt>In</dt><dd>A PDF upload or a public web address.</dd></div>
                <div><dt>Out</dt><dd>Short passages linked to their source.</dd></div>
                <div><dt>Details</dt><dd>Page numbers stay with PDF passages.</dd></div>
              </dl>
            </div>
            <div className="pipe-viz">
              <p className="pv-head"><span>Reading a source</span><span>formats</span></p>
              <div className="pv-row"><b>PDF</b><span>Page text</span></div>
              <div className="pv-row"><b>Table</b><span>Headers and rows</span></div>
              <div className="pv-row"><b>Image</b><span>Visual description</span></div>
              <div className="pv-row"><b>URL</b><span>Web page content</span></div>
              <div className="pv-row"><b>Markdown</b><span>Sections and links</span></div>
      <div className="pv-bar" style={{"--v": "20%"} as React.CSSProperties}><i></i></div>
      <p className="pv-head"><span>Pipeline</span><span>Step 1 of 5</span></p>
            </div>
          </div>

          <div className="pipe-panel" id="pipe-panel-index" role="tabpanel" aria-labelledby="pipe-tab-index" data-pipe-panel="index" tabIndex={0} hidden>
            <div className="pipe-copy">
              <h3>Index the passages.</h3>
              <p>Smartdoc creates a numerical representation of each passage for semantic search. It also stores the text so you can find specific words and return to the original evidence.</p>
              <dl className="io">
                <div><dt>In</dt><dd>Text, table rows and image descriptions.</dd></div>
                <div><dt>Out</dt><dd>Searchable text and vectors.</dd></div>
                <div><dt>Scope</dt><dd>Each workspace has its own vector namespace.</dd></div>
              </dl>
            </div>
            <div className="pipe-viz">
              <p className="pv-head"><span>Index structure</span><span>storage</span></p>
              <div className="pv-row"><b>Vectors</b><span>Pinecone</span></div>
              <div className="pv-row"><b>Keywords</b><span>MongoDB text index</span></div>
              <div className="pv-row"><b>Metadata</b><span>Page and source IDs</span></div>
              <div className="pv-row"><b>Originals</b><span>PDF and image data</span></div>
              <div className="pv-row"><b>Web pages</b><span>Saved Markdown</span></div>
      <div className="pv-bar" style={{"--v": "40%"} as React.CSSProperties}><i></i></div>
      <p className="pv-head"><span>Pipeline</span><span>Step 2 of 5</span></p>
            </div>
          </div>

          <div className="pipe-panel" id="pipe-panel-retrieve" role="tabpanel" aria-labelledby="pipe-tab-retrieve" data-pipe-panel="retrieve" tabIndex={0} hidden>
            <div className="pipe-copy">
              <h3>Find the relevant passages.</h3>
              <p>Smartdoc searches the indexed sources in your workspace. It combines the two result lists and gives more weight to passages that cover the words in your question.</p>
              <dl className="io">
                <div><dt>In</dt><dd>Your question and eligible sources.</dd></div>
                <div><dt>Out</dt><dd>Ranked excerpts with source references.</dd></div>
                <div><dt>Focus</dt><dd>Use @ to select a source in the prompt.</dd></div>
              </dl>
            </div>
            <div className="pipe-viz">
              <p className="pv-head"><span>Retrieval</span><span>search</span></p>
              <div className="pv-row pv-row--plain"><b>scope</b><span>Workspace or selected source</span></div>
              <div className="pv-row pv-row--plain"><b>filter</b><span>Indexed and unexpired</span></div>
              <div className="pv-row pv-row--plain"><b>search</b><span>Vectors and text</span></div>
              <div className="pv-row pv-row--plain"><b>combine</b><span>Reciprocal rank fusion</span></div>
              <div className="pv-row pv-row--plain"><b>rerank</b><span>Term coverage and image intent</span></div>
      <div className="pv-bar" style={{"--v": "60%"} as React.CSSProperties}><i></i></div>
      <p className="pv-head"><span>Pipeline</span><span>Step 3 of 5</span></p>
            </div>
          </div>

          <div className="pipe-panel" id="pipe-panel-generate" role="tabpanel" aria-labelledby="pipe-tab-generate" data-pipe-panel="generate" tabIndex={0} hidden>
            <div className="pipe-copy">
              <h3>Write an answer.</h3>
              <p>The model receives your question and selected evidence. It streams the answer back to chat. Recent messages help it understand follow-up questions.</p>
              <dl className="io">
                <div><dt>In</dt><dd>Your question, conversation context and excerpts.</dd></div>
                <div><dt>Out</dt><dd>A streamed response with numbered references.</dd></div>
                <div><dt>Limits</dt><dd>Check important details against the source.</dd></div>
              </dl>
            </div>
            <div className="pipe-viz">
              <p className="pv-head"><span>Example response</span><span>chat</span></p>
              <div className="pv-answer">
                <span className="mono">Answer · upload guide</span>
                “You can upload one PDF at a time<b>1</b> , up to 4.5 MB.<b>2</b>”
              </div>
              <div className="pv-insuff"><b>No matches?</b>  Try a more specific question or  <b>check the source status</b>  in your workspace.</div>
      <div className="pv-bar" style={{"--v": "80%"} as React.CSSProperties}><i></i></div>
      <p className="pv-head"><span>Pipeline</span><span>Step 4 of 5</span></p>
            </div>
          </div>

          <div className="pipe-panel" id="pipe-panel-verify" role="tabpanel" aria-labelledby="pipe-tab-verify" data-pipe-panel="verify" tabIndex={0} hidden>
            <div className="pipe-copy">
              <h3>Check the original.</h3>
              <p>Open a reference and read the excerpt in context. For PDFs, inspect the page, zoom in on a figure or compare a table with the answer.</p>
              <dl className="io">
                <div><dt>In</dt><dd>A numbered reference in chat.</dd></div>
                <div><dt>Out</dt><dd>The corresponding source evidence.</dd></div>
                <div><dt>Review</dt><dd>Check numbers, names and dates directly.</dd></div>
              </dl>
            </div>
            <div className="pipe-viz">
              <p className="pv-head"><span>Example references</span><span>guide</span></p>
              <div className="pv-claim ok"><p>“One PDF at a time”</p><span>Text</span><small>Upload instructions</small></div>
              <div className="pv-claim ok"><p>“Up to 4.5 MB”</p><span>Table</span><small>File limits</small></div>
              <div className="pv-claim ok"><p>“Seven days”</p><span>Text</span><small>Source retention</small></div>
      <div className="pv-bar" style={{"--v": "100%"} as React.CSSProperties}><i></i></div>
      <p className="pv-head"><span>Pipeline</span><span>Step 5 of 5</span></p>
            </div>
          </div>

        </div>
      </section>

      <section className="usecases" id="use-cases">

        <div className="wrap">
          <div className="uc-head">
            <div>
              <p className="kicker">Use cases</p>
              <h2>What would you ask?</h2>
            </div>
          </div>

          <div className="uc-grid">
            <div className="uc-tabs" role="tablist" aria-label="Use cases" aria-orientation="vertical">
              <button className="uc-tab is-active" type="button" role="tab" id="uc-tab-legal" aria-controls="uc-panel-legal" aria-selected="true" tabIndex={0} data-uc="legal">
                <span className="ut"><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-scale"/></svg>Legal</span>
                <em>Renewal clauses</em>
              </button>
              <button className="uc-tab" type="button" role="tab" id="uc-tab-finance" aria-controls="uc-panel-finance" aria-selected="false" tabIndex={-1} data-uc="finance">
                <span className="ut"><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-bank"/></svg>Finance</span>
                <em>Annual reports</em>
              </button>
              <button className="uc-tab" type="button" role="tab" id="uc-tab-engineering" aria-controls="uc-panel-engineering" aria-selected="false" tabIndex={-1} data-uc="engineering">
                <span className="ut"><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-wrench"/></svg>Engineering</span>
                <em>Technical diagrams</em>
              </button>
              <button className="uc-tab" type="button" role="tab" id="uc-tab-operations" aria-controls="uc-panel-operations" aria-selected="false" tabIndex={-1} data-uc="operations">
                <span className="ut"><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-truck"/></svg>Operations</span>
                <em>Supplier policies</em>
              </button>
            </div>

            <div className="uc-panel" id="uc-panel-legal" role="tabpanel" aria-labelledby="uc-tab-legal" data-uc-panel="legal" tabIndex={0}>
              <article className="uc-case">
                <p className="mono">Example workflow · Legal</p>
                <h3>Find the renewal terms.</h3>
                <p>Upload an agreement and ask about renewal, notice periods and cancellation. Open the cited page to check the original wording.</p>
                <ul className="uc-meta"><li>Contract PDF</li><li>Clause search</li><li>Page preview</li></ul>
                <a className="btn-line" href={entry}>{action} <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
              </article>
              <figure className="uc-quote">
                <div className="q-top">
                  <span className="q-mark" aria-hidden="true">“</span>
                  <svg className="q-avatar" viewBox="0 0 10 10" aria-hidden="true"><use href="#px-avatar"/></svg>
                </div>
                <blockquote>“How much notice do we need to give before the agreement renews?”</blockquote>
                <figcaption><b>Example question</b><span>Contract review</span></figcaption>
              </figure>
            </div>

            <div className="uc-panel" id="uc-panel-finance" role="tabpanel" aria-labelledby="uc-tab-finance" data-uc-panel="finance" tabIndex={0} hidden>
              <article className="uc-case">
                <p className="mono">Example workflow · Finance</p>
                <h3>Read a financial table.</h3>
                <p>Bring an annual report into your workspace. Ask about a change in expenses, then compare the answer with the original table and notes.</p>
                <ul className="uc-meta"><li>Annual report</li><li>PDF table</li><li>Source excerpt</li></ul>
                <a className="btn-line" href={entry}>{action} <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
              </article>
              <figure className="uc-quote">
                <div className="q-top">
                  <span className="q-mark" aria-hidden="true">“</span>
                  <svg className="q-avatar" viewBox="0 0 10 10" aria-hidden="true"><use href="#px-avatar"/></svg>
                </div>
                <blockquote>“Which expenses increased most compared with last year?”</blockquote>
                <figcaption><b>Example question</b><span>Financial review</span></figcaption>
              </figure>
            </div>

            <div className="uc-panel" id="uc-panel-engineering" role="tabpanel" aria-labelledby="uc-tab-engineering" data-uc-panel="engineering" tabIndex={0} hidden>
              <article className="uc-case">
                <p className="mono">Example workflow · Engineering</p>
                <h3>Make sense of a diagram.</h3>
                <p>Upload a technical manual and ask about a figure. Use the image gallery to inspect the drawing alongside its generated description.</p>
                <ul className="uc-meta"><li>Manual</li><li>Figure description</li><li>Image gallery</li></ul>
                <a className="btn-line" href={entry}>{action} <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
              </article>
              <figure className="uc-quote">
                <div className="q-top">
                  <span className="q-mark" aria-hidden="true">“</span>
                  <svg className="q-avatar" viewBox="0 0 10 10" aria-hidden="true"><use href="#px-avatar"/></svg>
                </div>
                <blockquote>“What does the diagram show between the inlet and the filter?”</blockquote>
                <figcaption><b>Example question</b><span>Technical reading</span></figcaption>
              </figure>
            </div>

            <div className="uc-panel" id="uc-panel-operations" role="tabpanel" aria-labelledby="uc-tab-operations" data-uc-panel="operations" tabIndex={0} hidden>
              <article className="uc-case">
                <p className="mono">Example workflow · Operations</p>
                <h3>Check the supplier’s policy.</h3>
                <p>Paste a supplier’s public policy page into chat. Ask about returns and inspect the saved wording before replying to a customer.</p>
                <ul className="uc-meta"><li>Public link</li><li>Saved page</li><li>Citations</li></ul>
                <a className="btn-line" href={entry}>{action} <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
              </article>
              <figure className="uc-quote">
                <div className="q-top">
                  <span className="q-mark" aria-hidden="true">“</span>
                  <svg className="q-avatar" viewBox="0 0 10 10" aria-hidden="true"><use href="#px-avatar"/></svg>
                </div>
                <blockquote>“Which items are excluded from the return policy?”</blockquote>
                <figcaption><b>Example question</b><span>Policy lookup</span></figcaption>
              </figure>
            </div>
          </div>
        </div>
      </section>

      <section className="deep" id="deep">

        <div className="wrap">
          <h2>Go deeper.</h2>
          <div className="deep-grid">
            <a className="deep-card" href="#pipeline">
              <svg className="px-ic" viewBox="0 0 10 10" aria-hidden="true"><use href="#px-arch"/></svg>
              <h3>How it works</h3>
              <p>Follow a PDF from the first page through search, generation and citations.</p>
              <span className="go">Explore the pipeline <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></span>
            </a>
            <a className="deep-card" href="#faq">
              <svg className="px-ic" viewBox="0 0 10 10" aria-hidden="true"><use href="#px-shield"/></svg>
              <h3>Sources and access</h3>
              <p>Learn how workspaces separate sources and what happens when a document expires.</p>
              <span className="go">Read the FAQ <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></span>
            </a>
            <a className="deep-card" href="#use-cases">
              <svg className="px-ic" viewBox="0 0 10 10" aria-hidden="true"><use href="#px-api"/></svg>
              <h3>Example questions</h3>
              <p>Try a question about a contract, an annual report, a diagram or a web page.</p>
              <span className="go">Browse use cases <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow-ur"/></svg></span>
            </a>
          </div>
        </div>
      </section>

      <section className="faq" id="faq">

        <div className="wrap faq-grid">
          <div className="faq-intro">
            <p className="kicker">FAQ</p>
            <h2 className="h2">Common questions.</h2>
            <p className="lede">A quick guide to adding sources, asking questions and checking answers.</p>
            <a className="btn-line" href="#pipeline">Explore the pipeline <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg></a>
          </div>

          <div className="faq-list" id="faqList">
            <div className="faq-item is-open">
              <h3><button className="faq-q" type="button" id="faq-q1" aria-expanded="true" aria-controls="faq-a1"><span>What can I add to smartdoc?</span><span className="faq-ic" aria-hidden="true"></span></button></h3>
              <div className="faq-a" id="faq-a1" role="region" aria-labelledby="faq-q1"><div className="faq-a-in"><p>Upload one PDF at a time, up to 4.5 MB each. You can also paste a public web address into chat to save a single page.</p></div></div>
            </div>
            <div className="faq-item">
              <h3><button className="faq-q" type="button" id="faq-q2" aria-expanded="false" aria-controls="faq-a2"><span>How does smartdoc read images?</span><span className="faq-ic" aria-hidden="true"></span></button></h3>
              <div className="faq-a" id="faq-a2" role="region" aria-labelledby="faq-q2" inert><div className="faq-a-in"><p>Smartdoc extracts images from PDFs and generates descriptions for search. Open the image gallery to compare a description with its original figure.</p></div></div>
            </div>
            <div className="faq-item">
              <h3><button className="faq-q" type="button" id="faq-q3" aria-expanded="false" aria-controls="faq-a3"><span>Can I ask about just one source?</span><span className="faq-ic" aria-hidden="true"></span></button></h3>
              <div className="faq-a" id="faq-a3" role="region" aria-labelledby="faq-q3" inert><div className="faq-a-in"><p>Type @ in the chat box and select a source. Keep the inserted title in your question to search that source.</p></div></div>
            </div>
            <div className="faq-item">
              <h3><button className="faq-q" type="button" id="faq-q4" aria-expanded="false" aria-controls="faq-a4"><span>Who can see my workspace?</span><span className="faq-ic" aria-hidden="true"></span></button></h3>
              <div className="faq-a" id="faq-a4" role="region" aria-labelledby="faq-q4" inert><div className="faq-a-in"><p>Your workspaces are tied to your signed-in account. Search is limited to the selected workspace and its indexed sources.</p></div></div>
            </div>
            <div className="faq-item">
              <h3><button className="faq-q" type="button" id="faq-q5" aria-expanded="false" aria-controls="faq-a5"><span>What happens to my files after seven days?</span><span className="faq-ic" aria-hidden="true"></span></button></h3>
              <div className="faq-a" id="faq-a5" role="region" aria-labelledby="faq-q5" inert><div className="faq-a-in"><p>Expired sources leave search and are queued for deletion. Chat messages remain until you delete the chat, workspace or account.</p></div></div>
            </div>
            <div className="faq-item">
              <h3><button className="faq-q" type="button" id="faq-q6" aria-expanded="false" aria-controls="faq-a6"><span>Why does a source say processing?</span><span className="faq-ic" aria-hidden="true"></span></button></h3>
              <div className="faq-a" id="faq-a6" role="region" aria-labelledby="faq-q6" inert><div className="faq-a-in"><p>Smartdoc is still preparing the source for search. Some images may need another attempt even after the document text is available.</p></div></div>
            </div>
            <div className="faq-item">
              <h3><button className="faq-q" type="button" id="faq-q7" aria-expanded="false" aria-controls="faq-a7"><span>Can I change how much evidence is used?</span><span className="faq-ic" aria-hidden="true"></span></button></h3>
              <div className="faq-a" id="faq-a7" role="region" aria-labelledby="faq-q7" inert><div className="faq-a-in"><p>Choose Quick, Balanced or Deep in chat. These settings adjust how many excerpts smartdoc can include in an answer.</p></div></div>
            </div>
            <div className="faq-item">
              <h3><button className="faq-q" type="button" id="faq-q8" aria-expanded="false" aria-controls="faq-a8"><span>How do I check an answer?</span><span className="faq-ic" aria-hidden="true"></span></button></h3>
              <div className="faq-a" id="faq-a8" role="region" aria-labelledby="faq-q8" inert><div className="faq-a-in"><p>Open the numbered references to inspect the supporting evidence. AI answers can contain mistakes, so compare important details with the original page.</p></div></div>
            </div>
          </div>
        </div>
      </section>

      <section className="start" id="start">

        <div className="wrap">
          <div className="start-frame">
            <svg className="sprite start-sprite start-sprite--l" viewBox="0 0 12 12" aria-hidden="true"><use href="#sprite-doc"/></svg>
            <svg className="sprite start-sprite start-sprite--r" viewBox="0 0 12 12" aria-hidden="true"><use href="#sprite-img"/></svg>

            <p className="kicker">Your workspace</p>
            <h2>Bring a source.<br />Ask a question.</h2>
            <p className="lede">Start with a PDF or a public link. Follow the answer back to the passage, table or figure it came from.</p>

            <div className="start-cta">
              <a className="btn-ember btn-lg" href={entry}>{action} <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow-ur"/></svg></a>
              <a className="btn-ghost" href="#use-cases">See example questions </a>
            </div>

          </div>
        </div>
      </section>

      </main>

      <footer className="foot">
        <div className="wrap foot-bottom">
          <span>© smartdoc</span>
          <span className="foot-legal">
            <PolicyLinks />

          </span>
        </div>

        <div className="foot-mark" aria-hidden="true">SMARTDOC</div>
      </footer>
    </div>
  );
}
