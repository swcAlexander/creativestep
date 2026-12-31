"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { PointsAdminControls } from "./points-admin-controls";

type MemberSummary = {
  id: string;
  firstName: string;
  lastName: string;
  birthYear: number;
  isActive: boolean;
  totalPoints: number;
};

type MemberProfile = MemberSummary & {
  pointEntries: Array<{
    id: string;
    kind: "AWARD" | "CORRECTION";
    amount: number;
    occurredAt: string;
    description: string;
  }>;
};

type PointsBrowserProps = { initialMembers: MemberSummary[]; isSuperAdmin: boolean };

const numberFormat = new Intl.NumberFormat("uk-UA");

function formatAmount(amount: number) {
  const absolute = numberFormat.format(Math.abs(amount));
  if (amount > 0) return `+${absolute}`;
  if (amount < 0) return `−${absolute}`;
  return "0";
}

export function PointsBrowser({ initialMembers, isSuperAdmin }: PointsBrowserProps) {
  const [members, setMembers] = useState(initialMembers);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("points_desc");
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Record<string, MemberProfile>>({});
  const [profileLoadingId, setProfileLoadingId] = useState<string | null>(null);
  const [profileError, setProfileError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [writePending, setWritePending] = useState(false);
  const [writeError, setWriteError] = useState("");
  const [newMember, setNewMember] = useState({ firstName: "", lastName: "", birthYear: "" });
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryEdit, setEntryEdit] = useState({ amount: "", occurredAt: "", description: "" });
  const requestKeys = useRef(new Map<string, { fingerprint: string; key: string }>());

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setListError("");
      try {
        const query = new URLSearchParams({ search, sort });
        const response = await fetch(`/api/points/members?${query}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("request-failed");
        const data = await response.json() as { members: MemberSummary[] };
        setMembers(data.members);
      } catch {
        if (!controller.signal.aborted) setListError("Не вдалося завантажити список. Оновіть сторінку й спробуйте ще раз.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, search ? 220 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, sort, refreshVersion]);

  async function writeRequest(scope: string, url: string, body: Record<string, unknown>, method = "POST") {
    const fingerprint = `${method}:${url}:${JSON.stringify(body)}`;
    let pending = requestKeys.current.get(scope);
    if (!pending || pending.fingerprint !== fingerprint) {
      pending = { fingerprint, key: crypto.randomUUID() };
      requestKeys.current.set(scope, pending);
    }
    setWritePending(true);
    setWriteError("");
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", "Idempotency-Key": pending.key },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося зберегти зміни.");
      requestKeys.current.delete(scope);
      setRefreshVersion((version) => version + 1);
      return true;
    } catch (error) {
      setWriteError(error instanceof Error ? error.message : "Не вдалося зберегти зміни.");
      return false;
    } finally {
      setWritePending(false);
    }
  }

  async function createMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const success = await writeRequest("member:create", "/api/points/members", {
      firstName: newMember.firstName,
      lastName: newMember.lastName,
      birthYear: Number(newMember.birthYear),
    });
    if (success) setNewMember({ firstName: "", lastName: "", birthYear: "" });
  }

  function memberSaved(memberId: string) {
    setProfiles((current) => {
      const next = { ...current };
      delete next[memberId];
      return next;
    });
    setExpandedId(null);
  }

  function startEntryEdit(entry: MemberProfile["pointEntries"][number]) {
    setEditingEntryId(entry.id);
    setEntryEdit({
      amount: String(entry.amount),
      occurredAt: entry.occurredAt.slice(0, 10),
      description: entry.description,
    });
  }

  async function saveEntryEdit(memberId: string, entryId: string) {
    const success = await writeRequest(`point-entry:${entryId}:edit`, `/api/points/members/${encodeURIComponent(memberId)}/points/${encodeURIComponent(entryId)}`, {
      amount: Number(entryEdit.amount),
      occurredAt: entryEdit.occurredAt,
      description: entryEdit.description,
    }, "PATCH");
    if (success) {
      setEditingEntryId(null);
      setProfiles((current) => {
        const next = { ...current };
        delete next[memberId];
        return next;
      });
      setExpandedId(null);
    }
  }

  async function deleteEntry(memberId: string, entryId: string) {
    if (!window.confirm("Назавжди видалити цей запис із історії балів? Загальний баланс учасника буде перераховано.")) return;
    const success = await writeRequest(`point-entry:${entryId}:delete`, `/api/points/members/${encodeURIComponent(memberId)}/points/${encodeURIComponent(entryId)}`, {}, "DELETE");
    if (success) {
      setEditingEntryId(null);
      setProfiles((current) => {
        const next = { ...current };
        delete next[memberId];
        return next;
      });
      setExpandedId(null);
    }
  }

  async function toggleProfile(memberId: string) {
    if (expandedId === memberId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(memberId);
    setProfileError("");
    if (profiles[memberId]) return;

    setProfileLoadingId(memberId);
    try {
      const response = await fetch(`/api/points/members/${encodeURIComponent(memberId)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("request-failed");
      const data = await response.json() as { member: MemberProfile };
      setProfiles((current) => ({ ...current, [memberId]: data.member }));
    } catch {
      setProfileError("Не вдалося завантажити історію. Спробуйте ще раз.");
    } finally {
      setProfileLoadingId(null);
    }
  }

  return (
    <section className="points-content" aria-label="Учасники та бали">
      {isSuperAdmin ? (
        <details className="member-create">
          <summary>Додати учасника</summary>
          <form className="member-create-form" onSubmit={createMember}>
            <label>Ім’я<input required maxLength={100} value={newMember.firstName} onChange={(event) => setNewMember({ ...newMember, firstName: event.target.value })} /></label>
            <label>Прізвище<input required maxLength={100} value={newMember.lastName} onChange={(event) => setNewMember({ ...newMember, lastName: event.target.value })} /></label>
            <label>Рік народження<input required type="number" min={1900} max={new Date().getFullYear()} value={newMember.birthYear} onChange={(event) => setNewMember({ ...newMember, birthYear: event.target.value })} /></label>
            <button className="button button-primary" type="submit" disabled={writePending}>Створити учасника</button>
          </form>
        </details>
      ) : null}
      <div className="points-toolbar">
        <label className="points-search">
          <span>Пошук учасника</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ім’я або прізвище" maxLength={100} />
        </label>
        <label className="points-sort">
          <span>Сортування</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="points_desc">Спочатку більше балів</option>
            <option value="points_asc">Спочатку менше балів</option>
            <option value="name_asc">За прізвищем</option>
          </select>
        </label>
      </div>

      <p className="points-count" aria-live="polite">{loading ? "Оновлюємо список…" : `Учасників: ${members.length}`}</p>
      {listError ? <p className="form-error" role="alert">{listError}</p> : null}
      {writeError ? <p className="form-error" role="alert">{writeError}</p> : null}
      {members.length === 0 && !loading ? <p className="points-empty">За цим запитом учасників не знайдено.</p> : null}

      <ul className="member-list">
        {members.map((member) => {
          const expanded = expandedId === member.id;
          const profile = profiles[member.id];
          return (
            <li className="member-card" key={member.id}>
              <button className="member-summary" type="button" aria-expanded={expanded} aria-controls={`member-profile-${member.id}`} onClick={() => void toggleProfile(member.id)}>
                <span className="member-identity"><strong>{member.firstName} {member.lastName}</strong><span>{member.birthYear} рік народження</span></span>
                <span className="member-points"><strong>{numberFormat.format(member.totalPoints)}</strong><span>{member.isActive ? "балів" : "неактивний"}</span></span>
                <span className="member-expand" aria-hidden="true">{expanded ? "−" : "+"}</span>
              </button>
              {expanded ? (
                <div className="member-profile" id={`member-profile-${member.id}`}>
                  {profileLoadingId === member.id ? <p className="profile-message">Завантажуємо історію…</p> : null}
                  {profileError ? <p className="form-error" role="alert">{profileError}</p> : null}
                  {profile ? (
                    <>
                      <div className="profile-heading"><h2>{profile.firstName} {profile.lastName}</h2><p>{numberFormat.format(profile.totalPoints)} балів загалом</p></div>
                      {profile.pointEntries.length === 0 ? <p className="profile-message">Історія нарахувань поки порожня.</p> : (
                        <ol className="point-history">
                          {profile.pointEntries.map((entry) => (
                            <li key={entry.id}>
                              {isSuperAdmin && editingEntryId === entry.id ? (
                                <form className="point-history-edit" onSubmit={(event) => { event.preventDefault(); void saveEntryEdit(profile.id, entry.id); }}>
                                  <label>Сума<input required type="number" step={1} value={entryEdit.amount} onChange={(event) => setEntryEdit({ ...entryEdit, amount: event.target.value })} /></label>
                                  <label>Дата<input required type="date" value={entryEdit.occurredAt} onChange={(event) => setEntryEdit({ ...entryEdit, occurredAt: event.target.value })} /></label>
                                  <label className="point-history-edit-description">Причина<textarea required maxLength={1000} rows={2} value={entryEdit.description} onChange={(event) => setEntryEdit({ ...entryEdit, description: event.target.value })} /></label>
                                  <div className="point-history-edit-actions">
                                    <button type="submit" className="button button-primary" disabled={writePending}>Зберегти</button>
                                    <button type="button" className="button button-secondary" disabled={writePending} onClick={() => setEditingEntryId(null)}>Скасувати</button>
                                    <button type="button" className="button button-danger" disabled={writePending} onClick={() => void deleteEntry(profile.id, entry.id)}>Видалити запис</button>
                                  </div>
                                </form>
                              ) : (
                                <>
                                  <time dateTime={entry.occurredAt}>{new Date(entry.occurredAt).toLocaleDateString("uk-UA", { timeZone: "UTC" })}</time>
                                  <span className={`history-amount${entry.amount < 0 ? " is-negative" : ""}`}>{formatAmount(entry.amount)} балів</span>
                                  <p>{entry.description}</p>
                                  {isSuperAdmin ? <div className="point-history-actions"><button type="button" className="text-action" disabled={writePending} onClick={() => startEntryEdit(entry)}>Редагувати</button><button type="button" className="text-action" disabled={writePending} onClick={() => void deleteEntry(profile.id, entry.id)}>Видалити запис</button></div> : null}
                                </>
                              )}
                            </li>
                          ))}
                        </ol>
                      )}
                      {isSuperAdmin ? <PointsAdminControls member={profile} pending={writePending} onWrite={writeRequest} onSaved={() => memberSaved(member.id)} /> : null}
                    </>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
