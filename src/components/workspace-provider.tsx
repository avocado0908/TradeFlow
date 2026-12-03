"use client";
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
import { createWorkspace } from "@/lib/demo-data";
import { clearDemoDrafts, workspaceKey } from "@/lib/demo-storage";
import {
  formatDocumentNumber,
  parseDemoWorkspace,
  saveDraft,
} from "@/lib/demo-workspace";
import {
  removeDocument,
  type Workspace,
  type BusinessDocument,
  type Customer,
  type Kind,
} from "@/lib/model";
import { useTranslation } from "./language";

interface Context {
  workspace: Workspace;
  ready: boolean;
  saving: boolean;
  storageIssue: string;
  update: (fn: (state: Workspace) => Workspace) => Promise<boolean>;
  notify: (message: string, error?: boolean) => void;
  saveDocument: (doc: BusinessDocument) => Promise<BusinessDocument | null>;
  saveCustomer: (customer: Customer) => Promise<boolean>;
  deleteDocument: (id: string, kind: Kind) => Promise<boolean>;
  createNumber: (kind: Kind) => string;
  reset: (empty: boolean) => Promise<boolean>;
}
const WorkspaceContext = createContext<Context | null>(null);
const sessionOnly =
  "Browser storage is unavailable. Changes will last until you close or reload this page.";
const unreadable =
  "The saved demo workspace could not be read. This session is temporary until you reset demo data in Settings.";

function readWorkspace() {
  const raw = localStorage.getItem(workspaceKey);
  return raw === null ? null : parseDemoWorkspace(raw);
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [workspace, setWorkspace] = useState(() => createWorkspace(true));
  const stateRef = useRef(workspace);
  const initialised = useRef(false);
  const persistent = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [storageIssue, setStorageIssue] = useState("");
  const [toast, setToast] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const notify = useCallback(
    (message: string, error = false) => setToast({ message, error }),
    [],
  );

  const apply = useCallback((next: Workspace) => {
    stateRef.current = next;
    setWorkspace(next);
  }, []);

  useEffect(() => {
    if (!initialised.current) {
      initialised.current = true;
      let initial: Workspace | null = null;
      try {
        initial = readWorkspace();
        if (!initial) {
          initial = createWorkspace();
          localStorage.setItem(workspaceKey, JSON.stringify(initial));
        }
        persistent.current = true;
      } catch (error) {
        setStorageIssue(
          error instanceof DOMException ? sessionOnly : unreadable,
        );
      }
      apply(initial ?? createWorkspace());
      setReady(true);
    }
    const onStorage = (event: StorageEvent) => {
      if (
        !persistent.current ||
        (event.key !== workspaceKey && event.key !== null)
      )
        return;
      try {
        const latest = readWorkspace();
        if (latest) apply(latest);
      } catch {
        persistent.current = false;
        setStorageIssue(unreadable);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [apply]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);

  const commit = useCallback(
    (fn: (state: Workspace) => Workspace, replace = false) => {
      const requestedEpoch = stateRef.current.draftEpoch;
      const work = queue.current.then(async () => {
        setSaving(true);
        try {
          const save = () => {
            let current = stateRef.current;
            if (persistent.current && !replace) {
              try {
                current = readWorkspace() ?? current;
              } catch {
                persistent.current = false;
                setStorageIssue(unreadable);
              }
            }
            if (!replace && current.draftEpoch !== requestedEpoch) {
              apply(current);
              throw new Error(
                "The workspace was reset in another tab. Review the restored records and try again.",
              );
            }
            const next = fn(current);
            if (persistent.current || replace) {
              try {
                localStorage.setItem(workspaceKey, JSON.stringify(next));
                persistent.current = true;
                setStorageIssue("");
              } catch {
                persistent.current = false;
                setStorageIssue(sessionOnly);
              }
            }
            apply(next);
          };
          if (navigator.locks)
            await navigator.locks.request(workspaceKey, save);
          else save();
          return true;
        } catch (error) {
          notify(
            error instanceof Error
              ? error.message
              : "Unable to save your changes.",
            true,
          );
          return false;
        } finally {
          setSaving(false);
        }
      });
      queue.current = work;
      return work;
    },
    [apply, notify],
  );

  const update = useCallback(
    (fn: (state: Workspace) => Workspace) => commit(fn),
    [commit],
  );
  const deleteDocument = useCallback(
    (id: string, kind: Kind) =>
      update((state) => removeDocument(state, id, kind)),
    [update],
  );
  const createNumber = useCallback(
    (kind: Kind) => formatDocumentNumber(kind, stateRef.current.counters[kind]),
    [],
  );
  const saveDocument = useCallback(
    async (doc: BusinessDocument) => {
      const ok = await update((state) => saveDraft(state, doc));
      return ok
        ? (stateRef.current.documents.find((saved) => saved.id === doc.id) ??
            null)
        : null;
    },
    [update],
  );
  const saveCustomer = useCallback(
    (customer: Customer) =>
      update((state) => ({
        ...state,
        customers: [
          customer,
          ...state.customers.filter((entry) => entry.id !== customer.id),
        ],
      })),
    [update],
  );
  const reset = useCallback(
    async (empty: boolean) => {
      const ok = await commit(
        () => ({ ...createWorkspace(empty), draftEpoch: crypto.randomUUID() }),
        true,
      );
      if (ok) {
        try {
          clearDemoDrafts(sessionStorage);
        } catch {}
        notify(empty ? "Empty workspace ready." : "Demo workspace restored.");
      }
      return ok;
    },
    [commit, notify],
  );

  return (
    <WorkspaceContext.Provider
      value={{
        workspace,
        ready,
        saving,
        storageIssue,
        update,
        notify,
        saveDocument,
        saveCustomer,
        deleteDocument,
        createNumber,
        reset,
      }}
    >
      {children}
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
