const KEY = "bizpay:workspace";

export type WorkspaceDraft = {
  name: string;
  role: "buyer" | "supplier" | "approver";
};

export function saveWorkspaceDraft(draft: WorkspaceDraft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

export function readWorkspaceDraft(): WorkspaceDraft | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceDraft;
    if (!parsed?.name || !parsed?.role) return null;
    return parsed;
  } catch {
    return null;
  }
}
