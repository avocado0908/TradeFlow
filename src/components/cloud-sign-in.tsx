"use client";
import Image from "next/image";
import { useState } from "react";
import {
  Cloud,
  Mail,
  ShieldCheck,
  RefreshCw,
  LogOut,
  ArrowRight,
  LockKeyhole,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assetPath, basePath } from "@/lib/paths";
import { Button } from "./ui/button";
import { ThemeToggle } from "./theme-toggle";
export function CloudSignIn({
  client,
  email,
  loading,
  error,
  onRetry,
  onSignOut,
}: {
  client: SupabaseClient | null;
  email?: string;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [method, setMethod] = useState<"password" | "link">("password");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState("");
  return (
    <main className="cloud-sign-in">
      <div className="auth-theme-toggle">
        <ThemeToggle />
      </div>
      <div className="cloud-auth-brand">
        <Image
          src={assetPath("/jpglass-logo.png")}
          width={66}
          height={60}
          style={{ height: "auto" }}
          alt="JP Glass"
        />
        <span>
          JP Glass Manager<small>YOUR SHARED WORKSPACE</small>
        </span>
      </div>
      <section className="panel cloud-auth-card">
        <span className="cloud-auth-icon">
          <Cloud size={27} />
        </span>
        <h1>
          {loading
            ? "Opening your workspace…"
            : email
              ? "Your cloud workspace"
              : "Welcome back."}
        </h1>
        <p>
          {loading
            ? "Restoring your secure staff session."
            : email
              ? `Signed in as ${email}`
              : "Sign in to access JP Glass customers, quotations, invoices and payments across your devices."}
        </p>
        {loading ? (
          <div className="page-loading">
            <span className="loading-orbit" />
            Connecting to Supabase…
          </div>
        ) : email ? (
          <>
            <div className="inline-notice">
              <ShieldCheck size={18} />
              <p>{error || "Loading your cloud records."}</p>
            </div>
            <div className="sheet-actions">
              <Button onClick={onRetry}>
                <RefreshCw size={16} />
                Try again
              </Button>
              <Button variant="secondary" onClick={onSignOut}>
                <LogOut size={16} />
                Sign out
              </Button>
            </div>
          </>
        ) : (
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!client || sending) return;
              setSending(true);
              setSendError("");
              try {
                const result =
                  method === "password"
                    ? await client.auth.signInWithPassword({
                        email: address.trim(),
                        password,
                      })
                    : await client.auth.signInWithOtp({
                        email: address.trim(),
                        options: {
                          shouldCreateUser: false,
                          emailRedirectTo: `${window.location.origin}${basePath}/`,
                        },
                      });
                if (result.error) throw result.error;
                if (method === "link") setSent(true);
                else setPassword("");
              } catch (e) {
                setSendError(
                  e instanceof Error ? e.message : "Unable to sign in.",
                );
              } finally {
                setSending(false);
              }
            }}
          >
            <label className="field">
              Staff email
              <input
                type="email"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setSent(false);
                }}
                autoComplete="email"
                placeholder="Your authorised staff email"
                required
                disabled={!client || sending}
              />
            </label>
            {method === "password" ? (
              <label className="field">
                Password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  disabled={!client || sending}
                />
              </label>
            ) : null}
            {sent ? (
              <div className="inline-notice">
                <Mail size={18} />
                <p>
                  If this email belongs to an enrolled staff account, a sign-in
                  link is on its way. Open it on this device.
                </p>
              </div>
            ) : null}
            {error || sendError ? (
              <p role="alert" className="field-error">
                {sendError || error}
              </p>
            ) : null}
            <Button type="submit" disabled={!client || sending || sent}>
              {sending ? (
                <span className="loading-orbit" />
              ) : method === "password" ? (
                <LockKeyhole size={17} />
              ) : (
                <Mail size={17} />
              )}{" "}
              {sending
                ? method === "password"
                  ? "Signing in…"
                  : "Sending…"
                : sent
                  ? "Check your email"
                  : method === "password"
                    ? "Sign in"
                    : "Email me a sign-in link"}
              <ArrowRight size={16} />
            </Button>
            <button
              type="button"
              className="auth-method-button"
              disabled={!client || sending}
              onClick={() => {
                setMethod(method === "password" ? "link" : "password");
                setSent(false);
                setSendError("");
                setPassword("");
              }}
            >
              {method === "password"
                ? "Email me a sign-in link instead"
                : "Use a password instead"}
            </button>
            <p className="cloud-auth-footnote">
              <ShieldCheck size={14} />
              Access is limited to staff enrolled by your administrator.
            </p>
          </form>
        )}
      </section>
      <p className="cloud-auth-bottom">
        Your customer records are stored in your Supabase database.
      </p>
    </main>
  );
}
