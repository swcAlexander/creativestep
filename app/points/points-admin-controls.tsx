"use client";

import { useState, type FormEvent } from "react";

type EditableMember = {
  id: string;
  firstName: string;
  lastName: string;
  birthYear: number;
  isActive: boolean;
  totalPoints: number;
};

type WriteFunction = (scope: string, url: string, body: Record<string, unknown>, method?: string) => Promise<boolean>;

type Props = {
  member: EditableMember;
  pending: boolean;
  onWrite: WriteFunction;
  onSaved: () => void;
};

function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function PointsAdminControls({ member, pending, onWrite, onSaved }: Props) {
  const [editing, setEditing] = useState(false);
  const [firstName, setFirstName] = useState(member.firstName);
  const [lastName, setLastName] = useState(member.lastName);
  const [birthYear, setBirthYear] = useState(String(member.birthYear));
  const [operation, setOperation] = useState("AWARD");
  const [amount, setAmount] = useState("");
  const [balance, setBalance] = useState(String(member.totalPoints));
  const [occurredAt, setOccurredAt] = useState(localDate);
  const [description, setDescription] = useState("");

  async function saveMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const success = await onWrite(`member:${member.id}:edit`, `/api/points/members/${encodeURIComponent(member.id)}`, {
      firstName,
      lastName,
      birthYear: Number(birthYear),
    }, "PATCH");
    if (success) {
      setEditing(false);
      onSaved();
    }
  }

  async function toggleActive() {
    if (member.isActive && !window.confirm("Деактивувати учасника? Його профіль та історія балів залишаться збереженими.")) return;
    const success = await onWrite(`member:${member.id}:status`, `/api/points/members/${encodeURIComponent(member.id)}/status`, { active: !member.isActive }, "PATCH");
    if (success) onSaved();
  }

  async function savePoints(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = operation === "CORRECT" ? { balance: Number(balance) } : { amount: Number(amount) };
    const operationLabel = operation === "AWARD" ? "нарахування" : operation === "DEDUCT" ? "списання" : "коригування балансу";
    const quantityLabel = operation === "CORRECT" ? `новий баланс ${balance}` : `${amount} балів`;
    if (!window.confirm(`Підтвердити ${operationLabel}: ${quantityLabel}? Після збереження операція залишиться в історії.`)) return;
    const success = await onWrite(`member:${member.id}:points`, `/api/points/members/${encodeURIComponent(member.id)}/points`, {
      type: operation,
      ...fields,
      occurredAt,
      description,
    });
    if (success) {
      setAmount("");
      setDescription("");
      setBalance(String(member.totalPoints));
      onSaved();
    }
  }

  return (
    <section className="points-admin-tools" aria-label="Керування учасником і балами">
      <div className="member-action-row">
        <button type="button" className="text-action" onClick={() => setEditing((value) => !value)}>{editing ? "Скасувати редагування" : "Редагувати профіль"}</button>
        <button type="button" className="text-action" onClick={() => void toggleActive()} disabled={pending}>
          {member.isActive ? "Деактивувати учасника" : "Активувати учасника"}
        </button>
      </div>

      {editing ? (
        <form className="member-edit-form" onSubmit={saveMember}>
          <label>Ім’я<input required maxLength={100} value={firstName} onChange={(event) => setFirstName(event.target.value)} /></label>
          <label>Прізвище<input required maxLength={100} value={lastName} onChange={(event) => setLastName(event.target.value)} /></label>
          <label>Рік народження<input required type="number" min={1900} max={new Date().getFullYear()} value={birthYear} onChange={(event) => setBirthYear(event.target.value)} /></label>
          <button type="submit" className="button button-primary" disabled={pending}>Зберегти профіль</button>
        </form>
      ) : null}

      <form className="point-operation-form" onSubmit={savePoints}>
        <h3>Операція з балами</h3>
        <div className="points-operation-grid">
          <label>Тип операції
            <select value={operation} onChange={(event) => setOperation(event.target.value)}>
              <option value="AWARD">Нарахувати</option>
              <option value="DEDUCT">Списати</option>
              <option value="CORRECT">Встановити баланс</option>
            </select>
          </label>
          {operation === "CORRECT" ? (
            <label>Новий баланс<input required type="number" min={0} step={1} value={balance} onChange={(event) => setBalance(event.target.value)} /></label>
          ) : (
            <label>Кількість балів<input required type="number" min={1} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
          )}
          <label>Дата<input required type="date" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} /></label>
          <label className="operation-reason">Причина<textarea required maxLength={1000} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        </div>
        <button type="submit" className="button button-primary" disabled={pending || !member.isActive}>Зберегти операцію</button>
        {!member.isActive ? <p className="profile-message">Спершу активуйте учасника, щоб змінювати бали.</p> : null}
      </form>
    </section>
  );
}
