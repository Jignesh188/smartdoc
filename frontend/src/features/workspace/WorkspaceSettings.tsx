import { useEffect, useState, type ReactNode } from "react";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import KeyReveal from "@/components/rb/KeyReveal";
import JellyRadio from "@/components/rb/JellyRadio";
import type { UserProfile, WorkspaceItem } from "@/types";

interface Props {
  user: UserProfile | null;
  workspace: WorkspaceItem | null;
  topK: number;
  setTopK: (value: number) => void;
  handleLogout: () => void;
  usage: ReactNode;
  onNotify?: (title: string, description?: string) => void;
}

type ThemeChoice = "paper" | "soft" | "contrast";
type DensityChoice = "compact" | "comfortable" | "spacious";
type TextSizeChoice = "sm" | "md" | "lg";

const THEME_OPTIONS: Array<{
  id: ThemeChoice;
  label: string;
  desc: string;
  bg: string;
  surface: string;
  ink: string;
  line: string;
  accent: string;
  Icon: typeof Sun;
}> = [
  {
    id: "paper",
    label: "Warm Paper",
    desc: "Default editorial light",
    bg: "#F3F3EE",
    surface: "#FAFAF8",
    ink: "#302B28",
    line: "#CECEBF",
    accent: "#F43E01",
    Icon: Sun,
  },
  {
    id: "soft",
    label: "Soft Studio",
    desc: "Balanced low-glare neutral",
    bg: "#ECECE5",
    surface: "#F6F6F2",
    ink: "#2B2927",
    line: "#D4D3C8",
    accent: "#C23101",
    Icon: Monitor,
  },
  {
    id: "contrast",
    label: "Ink Dark",
    desc: "High-contrast night preview",
    bg: "#1D1B1A",
    surface: "#282523",
    ink: "#F3F3EE",
    line: "#3E3A36",
    accent: "#F43E01",
    Icon: Moon,
  },
];

const TEXT_SCALE: Record<TextSizeChoice, string> = {
  sm: "14px",
  md: "15px",
  lg: "16.5px",
};

const DENSITY_PAD: Record<DensityChoice, string> = {
  compact: "14px",
  comfortable: "20px",
  spacious: "26px",
};

export function WorkspaceSettings({
  user,
  workspace,
  topK,
  setTopK,
  handleLogout,
  usage,
  onNotify,
}: Props) {
  const [theme, setTheme] = useState<ThemeChoice>("paper");
  const [density, setDensity] = useState<DensityChoice>("comfortable");
  const [textSize, setTextSize] = useState<TextSizeChoice>("md");

  useEffect(() => {
    const shell = document.querySelector(".studio.shell") as HTMLElement | null;
    if (!shell) return;
    shell.style.setProperty("--studio-font-size", TEXT_SCALE[textSize]);
    shell.style.fontSize = TEXT_SCALE[textSize];
    shell.dataset.density = density;
    shell.dataset.theme = theme;
  }, [theme, density, textSize]);

  return (
    <section className="library preferences settingsForm8">
      <header className="sf8-head">
        <h1>Profile & Settings</h1>
        <p>Appearance, reading comfort, and workspace details.</p>
      </header>

      <div className="card sf8-card" style={{ padding: DENSITY_PAD[density] }}>
        <div className="sf8-section-head">
          <h3>Appearance</h3>
          <p>Choose a surface tone for your reading preview.</p>
        </div>

        <div className="sf8-themes" role="radiogroup" aria-label="Theme preset">
          {THEME_OPTIONS.map((opt) => {
            const active = theme === opt.id;
            const Icon = opt.Icon;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`sf8-theme${active ? " is-active" : ""}`}
                onClick={() => setTheme(opt.id)}
              >
                <div
                  className="sf8-preview"
                  style={{
                    background: opt.bg,
                    borderColor: opt.line,
                  }}
                  aria-hidden="true"
                >
                  <div
                    className="sf8-preview-rail"
                    style={{ background: opt.surface, borderColor: opt.line }}
                  >
                    <span style={{ background: opt.accent }} />
                    <i style={{ background: opt.ink }} />
                    <i style={{ background: opt.line }} />
                  </div>
                  <div className="sf8-preview-main">
                    <div
                      className="sf8-preview-card"
                      style={{ background: opt.surface, borderColor: opt.line }}
                    >
                      <i style={{ background: opt.ink, width: "68%" }} />
                      <i style={{ background: opt.line, width: "45%" }} />
                    </div>
                    <span
                      className="sf8-preview-pill"
                      style={{ background: opt.accent }}
                    />
                  </div>
                </div>
                <div className="sf8-theme-meta">
                  <span className="sf8-theme-title">
                    <Icon size={14} />
                    {opt.label}
                  </span>
                  <small>{opt.desc}</small>
                </div>
              </button>
            );
          })}
        </div>

        <div className="sf8-divider" />

        <div className="sf8-row">
          <div>
            <strong>Density</strong>
            <small>Adjust padding inside workspace cards and panels.</small>
          </div>
          <JellyRadio
            ariaLabel="Interface density"
            items={[
              { value: "compact", label: "Compact" },
              { value: "comfortable", label: "Comfortable" },
              { value: "spacious", label: "Spacious" },
            ]}
            value={density}
            onChange={(val) => setDensity(val as DensityChoice)}
            size="sm"
            chipColor="#ECECE5"
            activeColor="#302B28"
            textColor="#302B28"
            activeTextColor="#FAFAF8"
            swell={0.1}
            barge={2}
          />
        </div>

        <div className="sf8-row">
          <div>
            <strong>Text size</strong>
            <small>Tune base reading size across answers and documents.</small>
          </div>
          <JellyRadio
            ariaLabel="Base text size"
            items={[
              { value: "sm", label: "Small" },
              { value: "md", label: "Default" },
              { value: "lg", label: "Large" },
            ]}
            value={textSize}
            onChange={(val) => setTextSize(val as TextSizeChoice)}
            size="sm"
            chipColor="#ECECE5"
            activeColor="#302B28"
            textColor="#302B28"
            activeTextColor="#FAFAF8"
            swell={0.1}
            barge={2}
          />
        </div>
      </div>

      <div className="card sf8-card" style={{ padding: DENSITY_PAD[density] }}>
        <h3>AI & reading preferences</h3>
        <p>These settings apply to this visit.</p>
        <div className="sf8-row">
          <div>
            <strong>Evidence results</strong>
            <small>How many retrieved chunks ground each answer.</small>
          </div>
          <JellyRadio
            ariaLabel="Evidence results count"
            items={[
              { value: "3", label: "3 · Quick" },
              { value: "6", label: "6 · Balanced" },
              { value: "8", label: "8 · Deep" },
            ]}
            value={String(topK)}
            onChange={(val) => setTopK(Number(val))}
            size="sm"
            chipColor="#ECECE5"
            activeColor="#302B28"
            textColor="#302B28"
            activeTextColor="#FAFAF8"
            swell={0.12}
            barge={3}
          />
        </div>
      </div>

      <div className="card sf8-card" style={{ padding: DENSITY_PAD[density] }}>
        <h3>Profile & Workspace</h3>
        <strong>{user?.full_name}</strong>
        <p>{user?.email}</p>
        <small>{workspace?.name}</small>
        {workspace?.id && (
          <div className="keyRevealRow">
            <span className="settingsLabel">Workspace ID</span>
            <KeyReveal
              value={workspace.id}
              label="Workspace ID"
              mode="toggle"
              hideAfter={5000}
              prefix={3}
              suffix={4}
              background="#F3F3EE"
              color="#302B28"
              accent="#C23101"
              width={360}
              radius={12}
              onCopy={() => onNotify?.("Workspace ID copied", "Ready to paste")}
              onCopyError={() =>
                onNotify?.("Copy failed", "Select the ID manually to copy it.")
              }
            />
          </div>
        )}
      </div>

      <div className="card sf8-card" style={{ padding: DENSITY_PAD[density] }}>
        <h3>Document storage</h3>
        {usage}
      </div>

      <button className="outlined" onClick={handleLogout}>
        <LogOut />
        Sign out
      </button>
    </section>
  );
}
