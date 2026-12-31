"use client";

import { useRef, useState, type FormEvent } from "react";

type UserRole = "USER" | "ADMIN" | "SUPER_ADMIN";
type AdminUser = {
  id: string;
  email: string;
  role: UserRole;
  disabledAt: string | null;
  createdAt: string;
  member: { firstName: string; lastName: string; birthYear: number };
};
type Props = { initialUsers: AdminUser[]; currentUserId: string; currentUserRole: UserRole };

function roleLabel(role: UserRole) {
  if (role === "SUPER_ADMIN") return "Суперадміністратор";
  if (role === "ADMIN") return "Адміністратор";
  return "Користувач";
}

export function UsersManager({ initialUsers, currentUserId, currentUserRole }: Props) {
  const [users, setUsers] = useState(initialUsers);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const requestKeys = useRef(new Map<string, { fingerprint: string; key: string }>());
  const activeSuperAdmins = users.filter((user) => user.role === "SUPER_ADMIN" && !user.disabledAt).length;

  async function sendWrite(scope: string, url: string, body: Record<string, unknown>, method = "POST") {
    const fingerprint = `${method}:${url}:${JSON.stringify(body)}`;
    let request = requestKeys.current.get(scope);
    if (!request || request.fingerprint !== fingerprint) {
      request = { fingerprint, key: crypto.randomUUID() };
      requestKeys.current.set(scope, request);
    }
    setPending(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", "Idempotency-Key": request.key },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося зберегти зміни.");
      requestKeys.current.delete(scope);
      setSuccess("Зміни збережено.");
      void refreshUsers().catch(() => setError("Зміни збережено, але список не оновився. Оновіть сторінку."));
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося зберегти зміни.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function refreshUsers() {
    const response = await fetch("/api/admin/users", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json() as { users: AdminUser[] };
    setUsers(data.users);
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("passwordConfirmation") ?? "");
    if (password !== confirmation) {
      setError("Паролі не збігаються.");
      return;
    }
    const success = await sendWrite("create-user", "/api/admin/users", {
      email: String(form.get("email") ?? ""),
      role: String(form.get("role") ?? "ADMIN"),
      firstName: String(form.get("firstName") ?? ""),
      lastName: String(form.get("lastName") ?? ""),
      birthYear: Number(form.get("birthYear")),
      password,
    });
    if (success) formElement.reset();
  }

  async function updateUser(user: AdminUser, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const success = await sendWrite(`update:${user.id}`, `/api/admin/users/${encodeURIComponent(user.id)}`, {
      email: String(formData.get("email") ?? ""),
      role: String(formData.get("role") ?? "ADMIN"),
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? ""),
      birthYear: Number(formData.get("birthYear")),
    }, "PATCH");
    return success;
  }

  async function toggleUser(user: AdminUser) {
    const active = Boolean(user.disabledAt);
    if (!active && !window.confirm(`Деактивувати ${user.email}? Її/його профіль учасника залишиться збереженим.`)) return;
    await sendWrite(`status:${user.id}`, `/api/admin/users/${encodeURIComponent(user.id)}/status`, { active }, "PATCH");
  }

  async function resetPassword(user: AdminUser, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("passwordConfirmation") ?? "");
    if (password !== confirmation) {
      setError("Паролі не збігаються.");
      return;
    }
    const saved = await sendWrite(`password:${user.id}`, `/api/admin/users/${encodeURIComponent(user.id)}/password`, { password });
    if (saved) formElement.reset();
  }

  return (
    <section className="users-manager">
      <details className="user-create">
        <summary>Додати користувача</summary>
        <form className="user-create-form" onSubmit={createUser}>
          <label>Email<input name="email" type="email" required maxLength={320} autoComplete="off" /></label>
          <label>Роль<select name="role" defaultValue={currentUserRole === "SUPER_ADMIN" ? "USER" : "USER"}>
            <option value="USER">Користувач</option>
            {currentUserRole === "SUPER_ADMIN" ? <><option value="ADMIN">Адміністратор</option><option value="SUPER_ADMIN">Суперадміністратор</option></> : null}
          </select></label>
          <label>Ім’я учасника<input name="firstName" required maxLength={100} /></label>
          <label>Прізвище учасника<input name="lastName" required maxLength={100} /></label>
          <label>Рік народження<input name="birthYear" type="number" min={1900} max={new Date().getFullYear()} required /></label>
          <label>Початковий пароль<input name="password" type="password" minLength={14} maxLength={1024} autoComplete="new-password" required /></label>
          <label>Підтвердіть пароль<input name="passwordConfirmation" type="password" minLength={14} maxLength={1024} autoComplete="new-password" required /></label>
          <button className="button button-primary" type="submit" disabled={pending}>Створити обліковий запис</button>
        </form>
      </details>

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {success ? <p className="users-success" role="status">{success}</p> : null}
      <ul className="user-list">
        {users.map((user) => {
          const self = user.id === currentUserId;
          const isLastActiveSuper = user.role === "SUPER_ADMIN" && !user.disabledAt && activeSuperAdmins <= 1;
          const canManage = currentUserRole === "SUPER_ADMIN" || user.role === "USER" || self;
          if (!canManage) return null;
          return (
            <li className="user-card" key={user.id}>
              <div className="user-card-heading">
                <div><h2>{user.member.firstName} {user.member.lastName}</h2><p>{user.email}</p></div>
                <span className={`user-state${user.disabledAt ? " is-disabled" : ""}`}>{user.disabledAt ? "Вимкнений" : "Активний"}</span>
              </div>
              <p className="user-card-meta">{roleLabel(user.role)} · профіль учасника · {user.member.birthYear} р.</p>
              {canManage ? (
                <div className="user-actions">
                  <details>
                    <summary>Редагувати обліковий запис</summary>
                    <form onSubmit={(event) => void updateUser(user, event)} className="user-edit-form">
                      <label>Email<input name="email" type="email" required maxLength={320} defaultValue={user.email} /></label>
                      {currentUserRole === "SUPER_ADMIN" && !self ? <label>Роль<select name="role" defaultValue={user.role}>
                        <option value="USER">Користувач</option>
                        <option value="ADMIN">Адміністратор</option>
                        <option value="SUPER_ADMIN" disabled={isLastActiveSuper}>Суперадміністратор</option>
                      </select></label> : <input type="hidden" name="role" value={user.role} />}
                      <label>Ім’я<input name="firstName" required maxLength={100} defaultValue={user.member.firstName} /></label>
                      <label>Прізвище<input name="lastName" required maxLength={100} defaultValue={user.member.lastName} /></label>
                      <label>Рік народження<input name="birthYear" type="number" min={1900} max={new Date().getFullYear()} required defaultValue={user.member.birthYear} /></label>
                      <button className="button button-secondary" type="submit" disabled={pending}>Зберегти</button>
                    </form>
                  </details>
                  <button className="text-action" type="button" disabled={pending || self || (!user.disabledAt && isLastActiveSuper)} onClick={() => void toggleUser(user)}>
                    {user.disabledAt ? "Активувати" : "Деактивувати"}
                  </button>
                  <details>
                    <summary>Скинути пароль</summary>
                    <form className="user-password-form" onSubmit={(event) => void resetPassword(user, event)}>
                      <label>Новий пароль<input name="password" type="password" minLength={14} maxLength={1024} autoComplete="new-password" required /></label>
                      <label>Підтвердіть пароль<input name="passwordConfirmation" type="password" minLength={14} maxLength={1024} autoComplete="new-password" required /></label>
                      <button className="button button-secondary" type="submit" disabled={pending}>Зберегти пароль</button>
                    </form>
                  </details>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
