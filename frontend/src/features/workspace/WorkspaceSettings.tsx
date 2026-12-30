import { useState, type ReactNode } from "react";
import { LogOut, Monitor, Moon, Plus, Sun, Trash2 } from "lucide-react";
import { PasswordForm } from "@/components/PasswordForm";
import KeyReveal from "@/components/rb/KeyReveal";
import JellyRadio from "@/components/rb/JellyRadio";
import type { UserProfile, WorkspaceItem } from "@/types";

interface Props {
  onPasswordCreated: () => void;
  appearance: ThemeChoice;
  chooseAppearance: (theme: ThemeChoice) => void;
  user: UserProfile | null;
  workspaces: WorkspaceItem[];
  workspace: WorkspaceItem | null;
  onSelectWorkspace: (ws: WorkspaceItem) => void;
  onCreateWorkspace: (name: string, description?: string) => Promise<WorkspaceItem>;
  onDeleteWorkspace: (ws: WorkspaceItem) => void;
  onDeleteAccount: () => void;
  topK: number;
  setTopK: (value: number) => void;
  handleLogout: () => void;
  usage: ReactNode;
  onNotify?: (title: string, description?: string) => void;
}

const THEME_OPTIONS = [
  { id: "light", label: "Light", Icon: Sun },
  { id: "dark", label: "Dark", Icon: Moon },
  { id: "system", label: "System", Icon: Monitor },
] as const;
type ThemeChoice = (typeof THEME_OPTIONS)[number]["id"];

export function WorkspaceSettings({
  onPasswordCreated,
  appearance,
  chooseAppearance,
  user,
  workspaces,
  workspace,
  onSelectWorkspace,
  onCreateWorkspace,
  onDeleteWorkspace,
  onDeleteAccount,
  topK,
  setTopK,
  handleLogout,
  usage,
  onNotify,
}: Props) {
  const [newWsName, setNewWsName] = useState("");
  const [creatingWs, setCreatingWs] = useState(false);
  const [wsError, setWsError] = useState("");

  async function handleCreateWs(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newWsName.trim();
    if (!trimmed || creatingWs) return;
    setCreatingWs(true);
    setWsError("");
    try {
      const created = await onCreateWorkspace(trimmed);
      setNewWsName("");
      onNotify?.("Workspace created", created.name);
    } catch (err) {
      setWsError(err instanceof Error ? err.message : "Could not create workspace.");
    } finally {
      setCreatingWs(false);
    }
  }

  return (
    <section className="library preferences settingsForm8">
      <header className="sf8-head">
        <h1>Profile & Settings</h1>
        <p>Appearance, reading comfort, and workspace details.</p>
      </header>

      <div className="card sf8-card">
        <div className="sf8-section-head">
          <h3>Appearance</h3>
        </div>
        <div className="sf8-themes" role="radiogroup" aria-label="Appearance">
          {THEME_OPTIONS.map(({ id, label, Icon }) => (
            <label key={id} className="sf8-theme">
              <input
                type="radio"
                name="appearance"
                checked={appearance === id}
                onChange={() => chooseAppearance(id)}
              />
              <Icon aria-hidden="true" />
              {label}
            </label>
          ))}
        </div>
      </div>

      {user?.has_password === false && (
        <div className="card sf8-card">
          <h3>Create a password</h3>
          <p>Optional. Sign in with your email and password or keep using Google.</p>
          <PasswordForm userId={user.id} onSuccess={() => {
            onPasswordCreated();
            onNotify?.("Password created", "You can now use Google or your password.");
          }} />
        </div>
      )}

      <div className="card sf8-card">
        <h3>AI & reading preferences</h3>
        <p>Saved on this device for your workspace.</p>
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
            chipColor="var(--sub)"
            activeColor="var(--chip-active)"
            textColor="var(--ink)"
            activeTextColor="var(--chip-active-text)"
            swell={0.12}
            barge={3}
          />
        </div>
      </div>

      <div className="card sf8-card">
        <h3>Profile & Workspace</h3>
        <strong>{user?.full_name}</strong>
        <p>{user?.email}</p>
        <small>{workspace?.name}</small>
        {workspaces.length > 1 && workspace && (
          <div className="sf8-row">
            <div>
              <strong>Active workspace</strong>
              <small>Switch between your isolated PDF libraries.</small>
            </div>
            <select
              aria-label="Active workspace"
              value={workspace.id}
              onChange={(e) => {
                const target = workspaces.find((w) => w.id === e.target.value);
                if (target) onSelectWorkspace(target);
              }}
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <form className="sf8-row" onSubmit={(e) => void handleCreateWs(e)}>
          <input
            aria-label="New workspace name"
            placeholder="New workspace name"
            value={newWsName}
            maxLength={120}
            onChange={(e) => setNewWsName(e.target.value)}
          />
          <button type="submit" disabled={creatingWs || !newWsName.trim()}>
            <Plus size={14} />
            {creatingWs ? "Creating…" : "Create"}
          </button>
        </form>
        {wsError && <small className="error" role="alert">{wsError}</small>}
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
              background="var(--paper)"
              color="var(--ink)"
              accent="var(--accent-text)"
              width={360}
              radius={12}
              onCopy={() => onNotify?.("Workspace ID copied", "Ready to paste")}
              onCopyError={() =>
                onNotify?.("Copy failed", "Select the ID manually to copy it.")
              }
            />
          </div>
        )}
        {workspaces.length > 1 && workspace && (
          <div className="sf8-row">
            <div>
              <strong>Delete current workspace</strong>
              <small>Removes all PDFs, vectors, and chats in {workspace.name}.</small>
            </div>
            <button
              type="button"
              className="outlined"
              onClick={() => onDeleteWorkspace(workspace)}
            >
              <Trash2 size={14} />
              Delete workspace
            </button>
          </div>
        )}
      </div>

      <div className="card sf8-card">
        <h3>Document storage</h3>
        {usage}
      </div>

      <div className="inline">
        <button className="outlined" onClick={handleLogout}>
          <LogOut />
          Sign out
        </button>
        <button type="button" className="outlined" onClick={onDeleteAccount}>
          <Trash2 size={15} />
          Delete account
        </button>
      </div>
    </section>
  );
}
