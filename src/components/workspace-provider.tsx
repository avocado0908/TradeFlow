"use client";
import { useTranslation } from "./language";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, CircleAlert, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createWorkspace } from "@/lib/demo";
import {
  removeDraftDocument,
  type Workspace,
  type BusinessDocument,
  type Customer,
  type Kind,
} from "@/lib/model";
import { calculate } from "@/pdf/calculate";
import { loadCatalog } from "@/lib/catalog";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  loadCloudWorkspace,
  saveCloudWorkspace,
  deleteCloudDraftDocument,
  CloudConflictError,
  type CloudSnapshot,
} from "@/lib/supabase/repository";
import { CloudSignIn } from "./cloud-sign-in";
import { installationSchema } from "@/lib/installations";
const STORAGE_KEY = "jpglass-manager-workspace-v1";
const configured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
interface Context {
  workspace: Workspace;
  ready: boolean;
  storage: "local" | "supabase";
  saving: boolean;
  syncError: string;
  canManageSettings: boolean;
  staffEmail: string;
  update: (fn: (s: Workspace) => Workspace) => Promise<boolean>;
  notify: (message: string, error?: boolean) => void;
  saveDocument: (doc: BusinessDocument) => Promise<BusinessDocument | null>;
  saveCustomer: (c: Customer) => Promise<boolean>;
  deleteDraftDocument: (id: string, kind: Kind) => Promise<boolean>;
  createNumber: (kind: Kind) => string;
  reset: (empty: boolean) => Promise<boolean>;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  importDeviceWorkspace: () => Promise<boolean>;
}
const WorkspaceContext = createContext<Context | null>(null);
function readLocalWorkspace() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Workspace;
  if (
    parsed.version !== 1 ||
    !Array.isArray(parsed.documents) ||
    !Array.isArray(parsed.customers) ||
    !parsed.business ||
    !parsed.counters
  )
    throw new Error("Unrecognised saved workspace");
  parsed.documents.forEach((d) => {
    calculate(d.data);
    if (d.installation) installationSchema.parse(d.installation);
  });
  parsed.catalog = loadCatalog(parsed.catalog);
  return parsed;
}
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [workspace, setWorkspace] = useState<Workspace>(() =>
    createWorkspace(configured),
  );
  const stateRef = useRef(workspace);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [staffEmail, setStaffEmail] = useState("");
  const userRef = useRef("");
  const [role, setRole] = useState<"admin" | "staff">("staff");
  const [syncError, setSyncError] = useState("");
  const [authLoading, setAuthLoading] = useState(configured);
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const clientRef = useRef<SupabaseClient | null>(null);
  const revisionRef = useRef(0);
  const loadId = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [toast, setToast] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const notify = useCallback(
    (message: string, error = false) => setToast({ message, error }),
    [],
  );
  const apply = useCallback((snapshot: CloudSnapshot) => {
    stateRef.current = snapshot.workspace;
    revisionRef.current = snapshot.revision;
    setWorkspace(snapshot.workspace);
    setRole(snapshot.role);
    setReady(true);
    setSyncError("");
  }, []);
  const refresh = useCallback(async () => {
    const supabase = clientRef.current;
    const user = userRef.current;
    if (!supabase || !user || savingRef.current) return;
    const sequence = ++loadId.current;
    try {
      const snapshot = await loadCloudWorkspace(supabase);
      if (
        sequence === loadId.current &&
        user === userRef.current &&
        !savingRef.current
      )
        apply(snapshot);
    } catch (e) {
      if (user === userRef.current)
        setSyncError(
          e instanceof Error ? e.message : t("Unable to load cloud records."),
        );
    } finally {
      if (user === userRef.current) setAuthLoading(false);
    }
  }, [apply]);
  useEffect(() => {
    if (!configured) {
      try {
        const local = readLocalWorkspace();
        if (local) {
          stateRef.current = local;
          setWorkspace(local);
        }
      } catch {
        notify(
          t(
            "Saved workspace could not be loaded. Your stored data has not been changed.",
          ),
          true,
        );
      }
      setReady(true);
      return;
    }
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error(t("Supabase configuration is missing."));
      clientRef.current = supabase;
      setClient(supabase);
      const receive = (
        session: { user: { id: string; email?: string } } | null,
      ) => {
        if (disposed) return;
        const next = session?.user.id || "";
        if (next !== userRef.current) {
          loadId.current++;
          userRef.current = next;
          setReady(false);
          setSyncError("");
          stateRef.current = createWorkspace(true);
          setWorkspace(stateRef.current);
        }
        setStaffEmail(session?.user.email || "");
        if (next) {
          setAuthLoading(true);
          queueMicrotask(() => {
            if (!disposed) void refresh();
          });
        } else {
          setAuthLoading(false);
          setReady(false);
        }
      };
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT" || event === "SIGNED_IN") receive(session);
      });
      unsubscribe = () => data.subscription.unsubscribe();
      void supabase.auth.getSession().then(({ data, error }) => {
        if (disposed) return;
        if (error) {
          setSyncError(error.message);
          setAuthLoading(false);
        } else receive(data.session);
      });
    } catch (e) {
      setSyncError(
        e instanceof Error ? e.message : t("Unable to configure Supabase."),
      );
      setAuthLoading(false);
    }
    return () => {
      disposed = true;
      unsubscribe?.();
      loadId.current++;
    };
  }, [notify, refresh]);
  useEffect(() => {
    if (!configured) return;
    const onFocus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);
  const commit = useCallback(
    (
      fn: (s: Workspace) => Workspace,
      deleteDocument?: { id: string; kind: Kind },
    ): Promise<boolean> => {
      const userAtRequest = userRef.current;
      const work = queue.current.then(async () => {
        savingRef.current = true;
        setSaving(true);
        loadId.current++;
        try {
          const next = fn(stateRef.current);
          if (configured) {
            const supabase = clientRef.current;
            if (
              !supabase ||
              !userAtRequest ||
              userAtRequest !== userRef.current
            )
              throw new Error(t("Sign in before saving cloud records."));
            const saved = deleteDocument
              ? await deleteCloudDraftDocument(
                  supabase,
                  deleteDocument.id,
                  deleteDocument.kind,
                  revisionRef.current,
                  crypto.randomUUID(),
                )
              : await saveCloudWorkspace(
                  supabase,
                  next,
                  revisionRef.current,
                  crypto.randomUUID(),
                );
            if (userAtRequest !== userRef.current)
              throw new Error(
                t("Your session changed. Sign in to review the save."),
              );
            apply(saved);
          } else {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            stateRef.current = next;
            setWorkspace(next);
          }
          return true;
        } catch (e) {
          const message =
            e instanceof Error ? e.message : t("Unable to save your changes.");
          if (configured) setSyncError(message);
          notify(message, true);
          if (e instanceof CloudConflictError) {
            savingRef.current = false;
            await refresh();
            notify(
              t(
                "Another device updated this workspace. The latest records are loaded; review your changes and save again.",
              ),
              true,
            );
          }
          return false;
        } finally {
          savingRef.current = false;
          setSaving(false);
        }
      });
      queue.current = work.catch(() => undefined);
      return work;
    },
    [apply, notify, refresh],
  );
  const update = useCallback(
    (fn: (s: Workspace) => Workspace) => commit(fn),
    [commit],
  );
  const deleteDraftDocument = useCallback(
    (id: string, kind: Kind) =>
      commit((state) => removeDraftDocument(state, id, kind), { id, kind }),
    [commit],
  );
  const createNumber = useCallback(
    (kind: Kind) =>
      `${kind === "invoice" ? "INV" : "QUO"}-${String(stateRef.current.counters[kind]).padStart(4, "0")}`,
    [],
  );
  const saveDocument = useCallback(
    async (doc: BusinessDocument) => {
      const ok = await update((s) => {
        const existing = s.documents.find((d) => d.id === doc.id);
        if (existing && existing.status !== "draft")
          throw new Error(
            t(
              "Only drafts can be edited. Duplicate this document to create a correction.",
            ),
          );
        const number =
          existing?.data.number ??
          `${doc.kind === "invoice" ? "INV" : "QUO"}-${String(s.counters[doc.kind]).padStart(4, "0")}`;
        const saved = {
          ...doc,
          data: {
            ...doc.data,
            number,
            savedTotals: calculate({ ...doc.data, savedTotals: undefined }),
          },
        };
        return {
          ...s,
          documents: [saved, ...s.documents.filter((d) => d.id !== doc.id)],
          counters: existing
            ? s.counters
            : { ...s.counters, [doc.kind]: s.counters[doc.kind] + 1 },
        };
      });
      return ok
        ? stateRef.current.documents.find((d) => d.id === doc.id) || null
        : null;
    },
    [update],
  );
  const saveCustomer = useCallback(
    (customer: Customer) =>
      update((s) => ({
        ...s,
        customers: [
          customer,
          ...s.customers.filter((c) => c.id !== customer.id),
        ],
      })),
    [update],
  );
  const reset = useCallback(
    async (empty: boolean) => {
      if (configured) {
        notify(
          t(
            "Cloud records cannot be cleared or replaced by resetting this device.",
          ),
          true,
        );
        return false;
      }
      const ok = await update(() => createWorkspace(empty));
      if (ok)
        notify(
          empty ? t("Empty workspace ready.") : t("Demo workspace restored."),
        );
      return ok;
    },
    [notify, update],
  );
  const signOut = useCallback(async () => {
    const supabase = clientRef.current;
    if (!supabase || savingRef.current) return;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) notify(error.message, true);
  }, [notify]);
  const importDeviceWorkspace = useCallback(async () => {
    if (!configured || role !== "admin" || !clientRef.current) {
      notify(
        t("An administrator must sign in to import device records."),
        true,
      );
      return false;
    }
    const work = queue.current.then(async () => {
      savingRef.current = true;
      setSaving(true);
      const user = userRef.current;
      try {
        const local = readLocalWorkspace();
        if (!local)
          throw new Error(
            t("No device workspace was found on this website address."),
          );
        const saved = await saveCloudWorkspace(
          clientRef.current!,
          { ...local, demo: false },
          revisionRef.current,
          crypto.randomUUID(),
          true,
        );
        if (user !== userRef.current)
          throw new Error(
            t("Your session changed. Sign in to review the import."),
          );
        apply(saved);
        notify(
          t(
            "Device records imported to Supabase. The original device copy is preserved.",
          ),
        );
        return true;
      } catch (e) {
        notify(
          e instanceof Error
            ? e.message
            : t("Unable to import device records."),
          true,
        );
        return false;
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    });
    queue.current = work.catch(() => undefined);
    return work;
  }, [apply, notify, role]);
  const gated = configured && (!ready || !staffEmail);
  return (
    <WorkspaceContext.Provider
      value={{
        workspace,
        ready,
        storage: configured ? "supabase" : "local",
        saving,
        syncError,
        canManageSettings: !configured || role === "admin",
        staffEmail,
        update,
        notify,
        saveDocument,
        saveCustomer,
        deleteDraftDocument,
        createNumber,
        reset,
        refresh,
        signOut,
        importDeviceWorkspace,
      }}
    >
      {gated ? (
        <CloudSignIn
          client={client}
          email={staffEmail}
          loading={authLoading}
          error={syncError}
          onRetry={() => {
            setAuthLoading(true);
            void refresh();
          }}
          onSignOut={() => {
            void signOut();
          }}
        />
      ) : (
        children
      )}
      {toast ? (
        <div
          role={toast.error ? "alert" : "status"}
          className={`toast ${toast.error ? "toast-error" : ""}`}
        >
          <span>
            {toast.error ? <CircleAlert size={19} /> : <Check size={19} />}
          </span>
          <span>{t(toast.message)}</span>
          <button
            className="icon-button"
            onClick={() => setToast(null)}
            aria-label={t("Dismiss notification")}
          >
            <X size={17} />
          </button>
        </div>
      ) : null}
    </WorkspaceContext.Provider>
  );
}
export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("WorkspaceProvider is required");
  return ctx;
}
