"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Plus, Save, Trash2 } from "lucide-react";
import { VerificationSection } from "@/components/settings/VerificationSection";

interface LinkItem {
  label: string;
  url: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [profession, setProfession] = useState("");
  const [institution, setInstitution] = useState("");
  const [expertise, setExpertise] = useState("");
  const [messagePolicy, setMessagePolicy] = useState<"EVERYONE" | "FOLLOWERS_ONLY" | "NOBODY">(
    "EVERYONE"
  );
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (!data.user) {
          router.push("/login");
          return;
        }
        setHandle(data.user.handle || "");
        setMessagePolicy(data.user.messagePolicy || "EVERYONE");
        const p = data.user.profile;
        if (p) {
          setDisplayName(p.displayName || "");
          setBio(p.bio || "");
          setProfession(p.profession || "");
          setInstitution(p.institution || "");
          setExpertise(p.expertise || "");
          setLinks(Array.isArray(p.linksJson) ? p.linksJson : []);
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle,
          displayName,
          bio,
          profession,
          institution,
          expertise,
          messagePolicy,
          links: links.filter((l) => l.label.trim() && l.url.trim()),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save profile.");
        return;
      }
      setMessage("Profile and privacy settings saved.");
      router.refresh();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount() {
    const res = await fetch("/api/account/delete", { method: "POST" });
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-sm text-ink-muted">Loading settings...</div>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-ink">Profile & Privacy</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Shape how your academic and creative work appears across the library.
        </p>
      </div>

      {message && (
        <div className="rounded-2xl border border-accent/25 bg-accent-soft px-4 py-3 text-sm text-accent-ink">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-bronze/30 bg-bronze-soft px-4 py-3 text-sm text-bronze">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-3xl border border-hairline bg-surface p-6 shadow-card sm:p-8"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="displayName" className="mb-1.5 block text-sm font-medium text-ink">
              Display name
            </label>
            <input
              id="displayName"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="handle" className="mb-1.5 block text-sm font-medium text-ink">
              Handle
            </label>
            <input
              id="handle"
              type="text"
              required
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="bio" className="mb-1.5 block text-sm font-medium text-ink">
            Bio
          </label>
          <textarea
            id="bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="What subjects do you write about or research?"
            className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="profession" className="mb-1.5 block text-sm font-medium text-ink">
              Profession
            </label>
            <input
              id="profession"
              type="text"
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              placeholder="Systems Researcher"
              className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="institution" className="mb-1.5 block text-sm font-medium text-ink">
              Institution
            </label>
            <input
              id="institution"
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="ETH Zurich"
              className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="expertise" className="mb-1.5 block text-sm font-medium text-ink">
              Field of expertise
            </label>
            <input
              id="expertise"
              type="text"
              value={expertise}
              onChange={(e) => setExpertise(e.target.value)}
              placeholder="Urban Ecology"
              className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
        </div>

        {/* External Profile Links */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-ink">Links</span>
            <button
              type="button"
              onClick={() => setLinks((prev) => [...prev, { label: "", url: "" }])}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              Add link
            </button>
          </div>
          {links.map((link, idx) => (
            <div key={idx} className="grid grid-cols-5 gap-2">
              <input
                type="text"
                placeholder="Label (e.g. Lab)"
                value={link.label}
                onChange={(e) => {
                  const next = [...links];
                  next[idx] = { ...next[idx], label: e.target.value };
                  setLinks(next);
                }}
                className="col-span-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
              <input
                type="url"
                placeholder="https://..."
                value={link.url}
                onChange={(e) => {
                  const next = [...links];
                  next[idx] = { ...next[idx], url: e.target.value };
                  setLinks(next);
                }}
                className="col-span-3 rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>
          ))}
        </div>

        <div>
          <label htmlFor="messagePolicy" className="mb-1.5 block text-sm font-medium text-ink">
            Who can message you directly
          </label>
          <select
            id="messagePolicy"
            value={messagePolicy}
            onChange={(e) =>
              setMessagePolicy(e.target.value as "EVERYONE" | "FOLLOWERS_ONLY" | "NOBODY")
            }
            className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
          >
            <option value="EVERYONE">
              Everyone (non-followers appear in Message Requests)
            </option>
            <option value="FOLLOWERS_ONLY">Only people you follow</option>
            <option value="NOBODY">Turn off incoming direct messages</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save changes"}
        </button>
      </form>

      <VerificationSection />

      {/* Privacy & Data Ownership */}
      <div className="rounded-3xl border border-hairline bg-surface p-6 shadow-card sm:p-8">
        <h2 className="font-serif text-xl font-semibold text-ink">Your Data & Account</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Download a portable JSON archive of your writing, boards, and credit history, or
          permanently deactivate your account.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <a
            href="/api/account/export"
            className="inline-flex items-center gap-2 rounded-pill border border-hairline bg-canvas px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
          >
            <Download className="h-4 w-4" />
            Export my data (JSON)
          </a>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-2 rounded-pill border border-bronze/40 px-4 py-2 text-sm font-medium text-bronze transition-colors hover:bg-bronze-soft"
            >
              <Trash2 className="h-4 w-4" />
              Delete account
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="rounded-pill bg-bronze px-4 py-2 text-sm font-medium text-white"
              >
                Confirm permanent deletion
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="text-sm text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
