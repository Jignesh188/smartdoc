import type { ReactNode } from "react";
import { LogOut } from "lucide-react";
import type { UserProfile, WorkspaceItem } from "@/types";

interface Props {
  user: UserProfile | null;
  workspace: WorkspaceItem | null;
  topK: number;
  setTopK: (value: number) => void;
  handleLogout: () => void;
  usage: ReactNode;
}

export function WorkspaceSettings({ user, workspace, topK, setTopK, handleLogout, usage }: Props) {
  return (
    <section className="library preferences">
      <h1>Profile & Settings</h1>
      <p>Account details and response preferences for this workspace.</p>
      <div className="card">
        <h3>Profile</h3>
        <strong>{user?.full_name}</strong>
        <p>{user?.email}</p>
        <small>{workspace?.name}</small>
      </div>
      <div className="card">
        <h3>AI & reading preferences</h3>
        <p>These settings apply to this visit.</p>
        <label>
          Evidence results
          <select
            value={topK}
            onChange={(e) => setTopK(Number(e.target.value))}
          >
            {[3, 6, 8].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="card">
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
