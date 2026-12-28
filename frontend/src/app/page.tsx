"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpen, FileText, Globe, Image as Picture, Plus, Table2, TextSearch } from "lucide-react";
import { getApiUrl } from "@/lib/auth";
import { BrandMark } from "./Brand";
import { PolicyLinks } from "./PolicyLinks";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import "./landing.css";
import "./home.css";

const questions = [
  ["What can I add to smartdoc?", "Upload one PDF at a time, up to 4.5 MB each. You can also paste a public web address into chat to save a single page."],
  ["How does smartdoc read images?", "Smartdoc extracts images from PDFs and generates descriptions for search. Open the image gallery to compare a description with its original figure."],
  ["Can I ask about just one source?", "Type @ in the chat box and select a source. Keep the inserted title in your question to search that source."],
  ["Who can see my workspace?", "Your workspaces are tied to your signed-in account. Search is limited to the selected workspace and its indexed sources."],
  ["What happens to my files after seven days?", "Expired sources leave search and are queued for deletion. Chat messages remain until you delete the chat, workspace or account."],
  ["Why does a source say processing?", "Smartdoc is still preparing the source for search. Some images may need another attempt even after the document text is available."],
  ["Can I change how much evidence is used?", "Choose Quick, Balanced or Deep in chat. These settings adjust how many excerpts smartdoc can include in an answer."],
  ["How do I check an answer?", "Open the numbered references to inspect the supporting evidence. AI answers can contain mistakes, so compare important details with the original page."],
];

export default function LandingPage() {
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
    <div className="sd-home editorial" id="top">
      <header className="mast">
        <div className="measure">
          <a className="brand" href="/" aria-label="SmartDoc home">
            <BrandMark size={25} />smartdoc
          </a>
          <nav aria-label="Account">
            {!signed && <a href="/login">Sign in</a>}
            <a className="entry" href={entry}>{action}</a>
          </nav>
        </div>
      </header>

      <main className="measure">
        <section className="intro">
          <div className="intro-copy">
            <h1>Ask your PDFs.<br />See the sources.</h1>
            <p>Ask questions about documents and web pages. SmartDoc shows you the passages, tables and figures behind each answer.</p>
            <div className="actions">
              <a className="entry" href={entry}>{action} <ArrowUpRight size={15} /></a>
              <a href="#examples">Explore examples</a>
            </div>
          </div>
          <Preview />
        </section>

        <ul className="formats" aria-label="What you can work with">
          {formats.map(([Icon, name]) => (
            <li key={name}><Icon size={19} aria-hidden="true" />{name}</li>
          ))}
        </ul>

        <section className="source-note" id="why">
          <h2>Follow an answer back<br />to its source.</h2>
          <div>
            <p>Select a citation in chat to read the original passage. Open the PDF page to check a number in a table or look at a figure in context.</p>
            <a href="#pipeline">How it works <ArrowUpRight size={16} /></a>
          </div>
        </section>

        <section className="examples" id="examples">
          <h2>Questions to try</h2>
          <div className="pair" id="use-cases">
            {examples.map(([Icon, title, question, tip]) => (
              <article key={title}>
                <h3><Icon size={20} aria-hidden="true" />{title}</h3>
                <p>{question}</p>
                <small>{tip}</small>
              </article>
            ))}
          </div>
        </section>

        <section className="process" id="pipeline">
          <h2>How it works</h2>
          <ol id="system">
            {steps.map(([title, body], i) => (
              <li key={title}>
                <span>0{i + 1}</span>
                <div><h3>{title}</h3><p>{body}</p></div>
              </li>
            ))}
          </ol>
        </section>

        <section className="answers" id="faq">
          <h2>Common questions</h2>
          <div>
            {questions.map(([q, answer]) => (
              <details name="questions" key={q}>
                <summary>{q}<Plus size={18} aria-hidden="true" /></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="close" id="start">
          <h2>Bring a source. Ask a question.</h2>
          <a className="entry" href={entry}>{action} <ArrowUpRight size={15} /></a>
        </section>
      </main>
      <footer>
        <div className="measure">
          <span>© smartdoc</span>
          <a href="https://www.linkedin.com/in/jignesh-prajapati-865719258" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a href="https://github.com/Jignesh188" target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href="http://jignesh-prajapati.web.app/" target="_blank" rel="noopener noreferrer">Portfolio</a>
          <PolicyLinks />
        </div>
        <div className="signature" aria-hidden="true">SMARTDOC</div>
      </footer>
    </div>
  );
}

const formats = [
  [FileText, "PDF documents"], [Table2, "Tables"], [Picture, "Figures"],
  [Globe, "Web pages"], [BookOpen, "Citations"],
] as const;

const examples = [
  [FileText, "Contracts", "How much notice do we need to give before renewal?", "Check the clause on the cited page."],
  [Table2, "Annual reports", "Which expenses increased most compared with last year?", "Compare the numbers in the original table."],
  [Picture, "Technical manuals", "What does the diagram show between the inlet and the filter?", "Inspect the figure in the image gallery."],
  [Globe, "Supplier policies", "Which items are excluded from the return policy?", "Read the wording on the saved web page."],
] as const;

const steps = [
  ["Add a source", "Upload a PDF or paste a public link into chat. SmartDoc indexes the text and tables and creates descriptions of PDF images."],
  ["Ask your question", "Search by meaning and by keyword across the workspace. Type @ to focus on a single source."],
  ["Review the evidence", "Read the answer as it streams in. Use its numbered references to check the excerpts before relying on a detail."],
];

const previews = [
  { tab: "Document", question: "Where does the trail start?", answer: "The route starts at the north shore of Pine Lake.", source: "Page 2", excerpt: "From the north shore of Pine Lake, follow the ridge path to the lookout." },
  { tab: "Table", question: "Which route is shorter?", answer: "The lakeside loop is 3 km shorter than the ridge path.", source: "Page 4", excerpt: "Lakeside loop: 5 km. Ridge path: 8 km." },
  { tab: "Figure", question: "What lies below the ridge?", answer: "The illustration shows a lake bordered by pine trees.", source: "Page 6", excerpt: "Figure 1. Pine Lake and the surrounding mountains." },
  { tab: "Web page", question: "Where can I refill my bottle?", answer: "Drinking water is available at the visitor centre.", source: "Visitor guide", excerpt: "Fill your water bottle at the visitor centre before setting out." },
];

function Preview() {
  const [index, select] = useState(0);
  const item = previews[index];
  return (
    <figure className="source-demo" aria-label="Illustrative SmartDoc example">
      <div className="desk">
        <div className="desk-top">
          <span>{index === 3 ? <Globe size={15} /> : <FileText size={15} />}
            {index === 3 ? "Visitor guide" : "Alpine trails.pdf"}
          </span>
          <span>Example</span>
        </div>
        <div className="spread" aria-live="polite">
          <div className="guide">
            <span>Field guide</span>
            <h3>{index === 3 ? "Pine Lake" : "Alpine trails"}</h3>
            {index === 1 ? (
              <table><thead><tr><th>Route</th><th>Distance</th></tr></thead>
                <tbody><tr><td>Ridge path</td><td>8 km</td></tr><tr><td>Lakeside loop</td><td>5 km</td></tr></tbody>
              </table>
            ) : <Landscape />}
            <p>{item.excerpt}</p>
          </div>
          <div className="conversation">
            <h3>{item.question}</h3>
            <BrandMark size={21} />
            <p>{item.answer} <sup>[1]</sup></p>
            <span><TextSearch size={16} />{item.source}</span>
          </div>
        </div>
      </div>
      <figcaption>
        {previews.map(({tab}, i) => (
          <button key={tab} type="button" aria-pressed={i === index} onClick={() => select(i)}>{tab}</button>
        ))}
      </figcaption>
    </figure>
  );
}

function Landscape() {
  return (
    <svg viewBox="0 0 360 210" role="img" aria-label="A mountain ridge above a pine-fringed lake">
      <path fill="#f4dfbf" d="M0 0h360v210H0z" />
      <circle cx="253" cy="63" r="37" fill="#ed5320" />
      <path fill="#879bd8" d="M0 96 54 52 80 74 120 56 210 114 279 75 310 97 360 63V180H0Z" />
      <path fill="#264ccc" d="M0 133 98 73 143 22 177 68 191 61 267 128 360 83V180H0Z" />
      <path fill="#fff9ea" d="M98 73 143 22 177 68 152 51 157 70 135 48 125 67 124 57Z" />
      <path fill="#10286b" d="m143 22 34 46 14-7 76 67-55-21-10 6-36-29-13-4-18-32 22 22-5-19 25 17Z" />
      <path fill="#172957" d="M0 91 56 110 98 109 146 135 232 149 302 110 360 100V210H0Z" />
      <path fill="#719bec" d="M0 155 129 145 315 144 238 151 359 159 360 210H0Z" />
      <path fill="#f8dfb4" d="M123 159h129l-80 3zm32 8h64l-36 2zm67 10h58l-30 2z" />
      <path fill="#101e3d" d="M0 134 132 179 191 210H0Zm360 15-94 45-39 16h133Z" />
      {[0,19,31,55,71,90,106,298,317,336,350].map((x,i) => (
        <path key={x} fill="#101e3d" transform={`translate(${x} ${x<150?145+x*.38:178-(x-290)*.23}) scale(${[1.05,.64,.91,.48,.72][i%5]})`} d="M0-79-12-42H-7L-17-20H-10L-22 4H22L10-20H17L7-42H12Z" />
      ))}
    </svg>
  );
}
