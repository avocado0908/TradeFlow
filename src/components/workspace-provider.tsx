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
import { createWorkspace } from "@/lib/demo";
import type { Workspace, BusinessDocument, Customer, Kind } from "@/lib/model";
import { calculate } from "@/pdf/calculate";
import { loadCatalog } from "@/lib/catalog";
const STORAGE_KEY = "jpglass-manager-workspace-v1";
interface Context {
  workspace: Workspace;
  ready: boolean;
  update: (fn: (s: Workspace) => Workspace) => boolean;
  notify: (message: string, error?: boolean) => void;
  saveDocument: (doc: BusinessDocument) => BusinessDocument | null;
  saveCustomer: (c: Customer) => boolean;
  createNumber: (kind: Kind) => string;
  reset: (empty: boolean) => void;
}
const WorkspaceContext = createContext<Context | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState<Workspace>(() =>
    createWorkspace(),
  );
  const stateRef = useRef(workspace);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Workspace;
        if (
          parsed.version !== 1 ||
          !Array.isArray(parsed.documents) ||
          !Array.isArray(parsed.customers) ||
          !parsed.business ||
          !parsed.counters
        )
          throw new Error("Unrecognised saved workspace");
        parsed.documents.forEach((d) => calculate(d.data));
        parsed.catalog = loadCatalog(parsed.catalog);
        stateRef.current = parsed;
        setWorkspace(parsed);
      }
    } catch {
      setToast({
        message:
          "Saved workspace could not be loaded. Your existing stored data has not been changed.",
        error: true,
      });
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  const notify = useCallback(
    (message: string, error = false) => setToast({ message, error }),
    [],
  );
  const update = useCallback(
    (fn: (s: Workspace) => Workspace) => {
      try {
        const next = fn(stateRef.current);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        stateRef.current = next;
        setWorkspace(next);
        return true;
      } catch (e) {
        notify(
          e instanceof Error ? e.message : "Unable to save on this device.",
          true,
        );
        return false;
      }
    },
    [notify],
  );
  const createNumber = useCallback(
    (kind: Kind) =>
      `${kind === "invoice" ? "INV" : "QUO"}-${String(stateRef.current.counters[kind]).padStart(4, "0")}`,
    [],
  );
  const saveDocument = useCallback(
    (doc: BusinessDocument) => {
      let saved = doc;
      const ok = update((s) => {
        const existing = s.documents.find((d) => d.id === doc.id);
        if (existing && existing.status !== "draft")
          throw new Error(
            "Only drafts can be edited. Duplicate this document to create a correction.",
          );
        const number =
          existing?.data.number ??
          `${doc.kind === "invoice" ? "INV" : "QUO"}-${String(s.counters[doc.kind]).padStart(4, "0")}`;
        saved = {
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
      return ok ? saved : null;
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
    (empty: boolean) => {
      if (update(() => createWorkspace(empty)))
        notify(empty ? "Empty workspace ready." : "Demo workspace restored.");
    },
    [notify, update],
  );
  return (
    <WorkspaceContext.Provider
      value={{
        workspace,
        ready,
        update,
        notify,
        saveDocument,
        saveCustomer,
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
          {toast.error ? <CircleAlert size={19} /> : <Check size={19} />}
          <span>{toast.message}</span>
          <button
            className="icon-button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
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
