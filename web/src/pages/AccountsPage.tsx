import { useEffect, useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { useAuth } from "../auth/AuthContext";
import type { Account } from "../types";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}

// 12 characters, without look-alikes such as 0/O and 1/l
function generatePassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function NewAccountForm({ onCreated, onCancel }: { onCreated: (a: Account) => void; onCancel: () => void }) {
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState(generatePassword);
  const [role, setRole] = useState<"member" | "admin">("member");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ account: Account; password: string } | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { user } = await api<{ user: Account }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ displayName, username, password, role }),
      });
      onCreated(user);
      setCreated({ account: user, password });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <div className="panel created">
        <h2>Account created for {created.account.displayName}</h2>
        <p>Send these sign-in details to them. The password isn't shown again.</p>
        <dl className="credentials">
          <dt>Sign-in page</dt><dd>{window.location.origin}/admin/login</dd>
          <dt>Username</dt><dd>{created.account.username}</dd>
          <dt>Password</dt><dd>{created.password}</dd>
        </dl>
        <div className="panel-actions">
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() =>
              navigator.clipboard?.writeText(
                `InPresent sign-in\n${window.location.origin}/admin/login\nUsername: ${created.account.username}\nPassword: ${created.password}`
              )
            }
          >
            Copy details
          </button>
          <button type="button" className="btn btn-primary" onClick={onCancel}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <form className="panel" onSubmit={onSubmit}>
      <h2>New account</h2>
      <div className="form-grid">
        <label className="field">
          <span className="field-label">Full name</span>
          <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} required autoFocus />
        </label>
        <label className="field">
          <span className="field-label">Username</span>
          <input
            className="input"
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/\s/g, "").toLowerCase())}
            minLength={3}
            maxLength={40}
            pattern="[a-z0-9._\-]+"
            title="Letters, numbers, dots, dashes and underscores"
            required
          />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <div className="input-with-btn">
            <input className="input" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
            <button type="button" className="btn btn-quiet" onClick={() => setPassword(generatePassword())}>New</button>
          </div>
        </label>
        <label className="field">
          <span className="field-label">Role</span>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as "member" | "admin")}>
            <option value="member">Member: answers questions</option>
            <option value="admin">Admin: also images, accounts and settings</option>
          </select>
        </label>
      </div>
      {error && <p className="notice">{error}</p>}
      <div className="panel-actions">
        <button type="button" className="btn btn-quiet" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
      </div>
    </form>
  );
}

function AccountRow({ account, isMe, onChange }: { account: Account; isMe: boolean; onChange: (a: Account) => void }) {
  const [resetting, setResetting] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function update(patch: Partial<Account> & { password?: string }) {
    setError("");
    setNotice("");
    try {
      const { user } = await api<{ user: Account }>(`/api/admin/users/${account.id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      onChange(user);
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    if (await update({ password: newPassword })) {
      setNotice(`Password changed. Send ${account.displayName} the new one: ${newPassword}`);
      setResetting(false);
      setNewPassword("");
    }
  }

  return (
    <li className={`account-row${account.isActive ? "" : " is-inactive"}`}>
      <span className="avatar avatar-light" aria-hidden="true">{initials(account.displayName)}</span>
      <div className="row-main">
        <strong>
          {account.displayName}
          {isMe && <span className="you">You</span>}
        </strong>
        <span className="meta">{account.username}</span>
      </div>

      <select
        className="input input-sm"
        value={account.role}
        disabled={isMe}
        onChange={(e) => update({ role: e.target.value as Account["role"] })}
        aria-label={`Role for ${account.displayName}`}
      >
        <option value="member">Member</option>
        <option value="admin">Admin</option>
      </select>

      <label className="switch" title={isMe ? "You can't deactivate your own account" : undefined}>
        <input
          type="checkbox"
          checked={account.isActive}
          disabled={isMe}
          onChange={() => update({ isActive: !account.isActive })}
        />
        <span className="switch-track" aria-hidden="true" />
        <span className="switch-text">{account.isActive ? "Active" : "Deactivated"}</span>
      </label>

      <button type="button" className="text-btn" onClick={() => { setResetting((r) => !r); setNewPassword(generatePassword()); }}>
        Reset password
      </button>

      {(resetting || notice || error) && (
        <div className="row-extra">
          {resetting && (
            <form className="input-with-btn" onSubmit={savePassword}>
              <input className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={8} required aria-label="New password" />
              <button type="button" className="btn btn-quiet" onClick={() => setResetting(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save password</button>
            </form>
          )}
          {notice && <p className="success">{notice}</p>}
          {error && <p className="notice">{error}</p>}
        </div>
      )}
    </li>
  );
}

export default function AccountsPage() {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ users: Account[] }>("/api/admin/users")
      .then((d) => setAccounts(d.users))
      .catch((err) => setError((err as Error).message));
  }, []);

  const replace = (a: Account) => setAccounts((list) => list?.map((x) => (x.id === a.id ? a : x)) ?? null);

  return (
    <>
      <header className="page-head page-head-row">
        <div>
          <h1>Accounts</h1>
          <p>People who can sign in to answer questions or manage the site.</p>
        </div>
        {!adding && <button className="btn btn-primary" onClick={() => setAdding(true)}>Add account</button>}
      </header>

      {adding && (
        <NewAccountForm
          onCreated={(a) => setAccounts((list) => [...(list ?? []), a])}
          onCancel={() => setAdding(false)}
        />
      )}

      {error && <p className="notice">{error}</p>}
      {!accounts && !error && <div className="empty-state">Loading accounts…</div>}
      {accounts && (
        <ul className="account-rows">
          {accounts.map((a) => (
            <AccountRow key={a.id} account={a} isMe={a.id === user?.id} onChange={replace} />
          ))}
        </ul>
      )}
      <p className="meta footnote">
        Deactivating an account signs that person out straight away. Their answers stay on the site.
      </p>
    </>
  );
}