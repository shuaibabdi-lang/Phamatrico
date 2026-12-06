"use client";

import { useState } from "react";
import { Modal } from "@/components/dialogs";
import { FlashMessage, useAction } from "@/components/use-action";
import { ACTION_PERMISSIONS, GROUPS, SCREENS } from "@/lib/permissions";
import { addUser, deleteRole, deleteUser, saveRole, updateUser } from "./actions";

type User = { id: string; name: string; email: string; roleId: string | null; active: boolean; lastLoginAt: string | null };
type Role = { id: string; name: string; isAdmin: boolean; permissions: string[]; from: string; to: string };
const TOTAL = SCREENS.length + ACTION_PERMISSIONS.length;

export function UsersRoles({ meId, users, roles }: { meId: string; users: User[]; roles: Role[] }) {
  const { flash, call, pending } = useAction();
  const [editUser, setEditUser] = useState<User | null>(null);
  const [editRole, setEditRole] = useState<Role | null>(null);
  const [newRole, setNewRole] = useState("");
  const roleName = (id: string | null) => roles.find((r) => r.id === id)?.name ?? "(role removed)";
  const defaultRole = roles.find((r) => r.name === "Sales")?.id ?? roles[0]?.id ?? "";
  const [form, setForm] = useState({ name: "", email: "", roleId: defaultRole, password: "", confirm: "" });

  return (
    <div className="space-y-6">
      <FlashMessage flash={flash} />
      <section className="card">
        <div className="border-b border-line px-5 py-3"><h2 className="h2">Users</h2></div>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Email (sign-in)</th><th>Role</th><th>Status</th><th>Last sign-in</th><th /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="font-semibold">{u.name || u.email.split("@")[0]}{u.id === meId && <span className="ml-1 text-xs text-muted">(you)</span>}</td>
                  <td>{u.email}</td>
                  <td>{roleName(u.roleId)}</td>
                  <td>{u.active ? <span className="badge badge-posted">Active</span> : <span className="badge badge-draft">Disabled</span>}</td>
                  <td className="text-muted">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString("en-GB") : "Never"}</td>
                  <td className="text-right"><button className="btn btn-sm" onClick={() => setEditUser(u)}>Edit</button></td>
                </tr>
              ))}
              {!users.length && <tr><td colSpan={6} className="py-8 text-center text-muted">No users yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <form
          className="grid gap-3 border-t border-line p-5 md:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault();
            call(() => addUser(form), () => setForm({ ...form, name: "", email: "", password: "", confirm: "" }));
          }}
        >
          <h3 className="h2 md:col-span-6">Add user</h3>
          <input className="input md:col-span-1" placeholder="Name" maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="input md:col-span-2" placeholder="Email (sign-in)" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <select className="input" value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <input className="input" type="password" placeholder="Password (8+ characters)" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <input className="input" type="password" placeholder="Confirm password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          <div className="md:col-span-6"><button className="btn btn-primary" disabled={pending}>Add user</button></div>
        </form>
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 className="h2">Roles</h2>
          <form className="flex gap-2" onSubmit={(e) => {
            e.preventDefault();
            if (!newRole.trim()) return call(async () => ({ ok: false as const, error: "Type a name for the new role first." }));
            setEditRole({ id: "", name: newRole.trim(), isAdmin: false, permissions: [], from: "", to: "" });
            setNewRole("");
          }}>
            <input className="input w-48" placeholder="New role name" maxLength={40} value={newRole} onChange={(e) => setNewRole(e.target.value)} />
            <button className="btn">Create role</button>
          </form>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Role</th><th className="num">Users</th><th>Screens</th><th>Hours</th><th /></tr></thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold">{r.name}{r.isAdmin && <span className="ml-1 text-xs text-muted">(locked)</span>}</td>
                  <td className="num">{users.filter((u) => u.roleId === r.id).length}</td>
                  <td>{r.isAdmin ? "All screens" : `${r.permissions.length} of ${TOTAL}`}</td>
                  <td>{r.from && r.to ? `${r.from} to ${r.to}` : "Any time"}</td>
                  <td className="text-right"><button className="btn btn-sm" onClick={() => setEditRole(r)}>{r.isAdmin ? "View" : "Edit"}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editUser && <UserDialog user={editUser} roles={roles} self={editUser.id === meId} onClose={() => setEditUser(null)} />}
      {editRole && <RoleDialog role={editRole} onClose={() => setEditRole(null)} />}
    </div>
  );
}

function ArmedButton({ onConfirm, children, disabled }: { onConfirm: () => void; children: string; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  return (
    <button type="button" className="btn btn-danger" disabled={disabled}
      onClick={() => {
        if (armed) return onConfirm();
        setArmed(true);
        setTimeout(() => setArmed(false), 4000);
      }}>
      {armed ? "Click again to confirm" : children}
    </button>
  );
}

function UserDialog({ user, roles, self, onClose }: { user: User; roles: Role[]; self: boolean; onClose: () => void }) {
  const { flash, call, pending } = useAction();
  const [f, setF] = useState({ name: user.name, roleId: user.roleId ?? "", active: user.active, password: "", confirm: "" });
  return (
    <Modal title={`Edit ${user.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); call(() => updateUser({ id: user.id, ...f }), onClose); }}>
        <div><label className="label">Name</label><input className="input" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label">Email (sign-in)</label><input className="input" value={user.email} readOnly /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Role</label>
            <select className="input" value={f.roleId} disabled={self} onChange={(e) => setF({ ...f, roleId: e.target.value })}>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div><label className="label">Status</label>
            <select className="input" value={f.active ? "1" : "0"} disabled={self} onChange={(e) => setF({ ...f, active: e.target.value === "1" })}>
              <option value="1">Active</option><option value="0">Disabled</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">New password (blank = keep)</label><input type="password" className="input" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
          <div><label className="label">Confirm new password</label><input type="password" className="input" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></div>
        </div>
        <FlashMessage flash={flash} />
        <div className="flex justify-between gap-2 pt-2">
          <ArmedButton disabled={self || pending} onConfirm={() => call(() => deleteUser(user.id), onClose)}>Delete user</ArmedButton>
          <span className="flex gap-2"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={pending}>Save</button></span>
        </div>
      </form>
    </Modal>
  );
}

function RoleDialog({ role, onClose }: { role: Role; onClose: () => void }) {
  const { flash, call, pending } = useAction();
  const [f, setF] = useState({ name: role.name, from: role.from, to: role.to, permissions: new Set(role.permissions) });
  const locked = role.isAdmin;
  const toggle = (k: string) => {
    const p = new Set(f.permissions);
    if (p.has(k)) p.delete(k); else p.add(k);
    setF({ ...f, permissions: p });
  };
  const groups: { group: string; items: { key: string; label: string }[] }[] = [
    ...GROUPS.map((g) => ({ group: g, items: SCREENS.filter((s) => s.group === g) })),
    { group: "Permissions", items: ACTION_PERMISSIONS },
  ];
  return (
    <Modal title={role.id ? `Role: ${role.name}` : "New role"} onClose={onClose} wide>
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        if (locked) return onClose();
        call(() => saveRole({ id: role.id || undefined, name: f.name, from: f.from, to: f.to, permissions: [...f.permissions] }), onClose);
      }}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="label">Role name</label><input className="input" maxLength={40} value={f.name} disabled={locked} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label className="label">Access from</label><input type="time" className="input" value={f.from} disabled={locked} onChange={(e) => setF({ ...f, from: e.target.value })} /></div>
          <div><label className="label">Access to</label><input type="time" className="input" value={f.to} disabled={locked} onChange={(e) => setF({ ...f, to: e.target.value })} /></div>
        </div>
        <p className="text-xs text-muted">
          {locked
            ? "The Administrator role always has every screen. It cannot be changed or removed."
            : "Leave both times blank for any time of day. A window that runs past midnight, such as 20:00 to 06:00, is allowed. Users of this role cannot sign in outside the window, and are signed out when it ends. Tick the screens and permissions this role has."}
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <fieldset key={g.group} className="rounded-lg border border-line p-3">
              <legend className="px-1 text-xs font-bold uppercase text-muted">{g.group}</legend>
              {g.items.map((i) => (
                <label key={i.key} className="flex items-center gap-2 py-0.5 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" disabled={locked}
                    checked={locked || f.permissions.has(i.key)} onChange={() => toggle(i.key)} />
                  {i.label}
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <FlashMessage flash={flash} />
        <div className="flex justify-between gap-2">
          {role.id && !locked ? <ArmedButton disabled={pending} onConfirm={() => call(() => deleteRole(role.id), onClose)}>Delete role</ArmedButton> : <span />}
          <span className="flex gap-2">
            <button type="button" className="btn" onClick={onClose}>{locked ? "Close" : "Cancel"}</button>
            {!locked && <button className="btn btn-primary" disabled={pending}>Save role</button>}
          </span>
        </div>
      </form>
    </Modal>
  );
}
