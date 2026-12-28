"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";

type ContentType = "NEWS" | "ARTICLE";
type ContentStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
type ContentItem = {
  id: string;
  type: ContentType;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  category: string | null;
  coverImageUrl: string | null;
  status: ContentStatus;
  publishedAt: string | null;
  updatedAt: string;
  authorUser: { member: { firstName: string; lastName: string } };
};
type ListResult = { items: ContentItem[]; total: number; page: number; totalPages: number };
type Props = { type: ContentType; initial: ListResult; isSuperAdmin: boolean };

const statusLabels: Record<ContentStatus, string> = {
  DRAFT: "Чернетка",
  PUBLISHED: "Опубліковано",
  ARCHIVED: "В архіві",
};

function toFormData(form: HTMLFormElement) {
  const values = new FormData(form);
  return {
    title: String(values.get("title") ?? ""),
    slug: String(values.get("slug") ?? ""),
    excerpt: String(values.get("excerpt") ?? ""),
    category: String(values.get("category") ?? ""),
    coverImageUrl: String(values.get("coverImageUrl") ?? ""),
    body: String(values.get("body") ?? ""),
  };
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeZone: "Europe/Kyiv" }).format(new Date(value));
}

export function ContentManager({ type, initial, isSuperAdmin }: Props) {
  const [items, setItems] = useState(initial.items);
  const [page, setPage] = useState(initial.page);
  const [total, setTotal] = useState(initial.total);
  const [totalPages, setTotalPages] = useState(initial.totalPages);
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const requestKeys = useRef(new Map<string, { fingerprint: string; key: string }>());

  async function loadPage(nextPage = 1, nextStatus = statusFilter, nextQuery = query) {
    setPending(true);
    setError("");
    try {
      const params = new URLSearchParams({ type, page: String(nextPage) });
      if (nextStatus) params.set("status", nextStatus);
      if (nextQuery.trim()) params.set("q", nextQuery.trim());
      const response = await fetch(`/api/admin/content?${params}`, { cache: "no-store" });
      const result = await response.json() as ListResult & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося завантажити матеріали.");
      setItems(result.items);
      setTotal(result.total);
      setPage(result.page);
      setTotalPages(result.totalPages);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося завантажити матеріали.");
    } finally {
      setPending(false);
    }
  }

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
        ...(method === "POST" || method === "PATCH" ? { body: JSON.stringify(body) } : {}),
        cache: "no-store",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося зберегти зміни.");
      requestKeys.current.delete(scope);
      setSuccess("Зміни збережено.");
      await loadPage(scope === "create" ? 1 : page);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося зберегти зміни.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function createItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const saved = await sendWrite("create", "/api/admin/content", { ...toFormData(form), type });
    if (saved) form.reset();
  }

  async function updateItem(item: ContentItem, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = toFormData(event.currentTarget);
    await sendWrite(`update:${item.id}`, `/api/admin/content/${encodeURIComponent(item.id)}`, body, "PATCH");
  }

  async function changeStatus(item: ContentItem, action: "publish" | "unpublish" | "archive") {
    const names = { publish: "опублікувати", unpublish: "зняти з публікації", archive: "архівувати" };
    if (!window.confirm(`Підтвердити дію «${names[action]}» для матеріалу «${item.title}»?`)) return;
    await sendWrite(`${action}:${item.id}`, `/api/admin/content/${encodeURIComponent(item.id)}/${action}`, {});
  }

  return (
    <section className="content-manager">
      <details className="content-create">
        <summary>Створити {type === "NEWS" ? "новину" : "статтю"}</summary>
        <form className="content-form" onSubmit={(event) => void createItem(event)}>
          <label>Заголовок<input name="title" required maxLength={200} /></label>
          <label>URL slug<input name="slug" required maxLength={180} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Латинські літери, цифри й дефіси" /></label>
          <label>Категорія<input name="category" maxLength={100} /></label>
          <label className="content-form-wide">Короткий опис<textarea name="excerpt" maxLength={500} rows={2} /></label>
          <label className="content-form-wide">URL обкладинки (HTTPS)<input name="coverImageUrl" type="url" pattern="https://.*" maxLength={2048} /></label>
          <label className="content-form-wide">Текст у Markdown<textarea name="body" required minLength={1} maxLength={100000} rows={12} /></label>
          <button className="button button-primary" type="submit" disabled={pending}>Зберегти чернетку</button>
        </form>
      </details>

      <form className="content-filters" onSubmit={(event) => { event.preventDefault(); void loadPage(1, statusFilter, query); }}>
        <label>Пошук<input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} placeholder="Заголовок або slug" /></label>
        <label>Статус<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="">Усі статуси</option>
          <option value="DRAFT">Чернетки</option>
          <option value="PUBLISHED">Опубліковані</option>
          <option value="ARCHIVED">Архів</option>
        </select></label>
        <button className="button button-secondary" type="submit" disabled={pending}>Застосувати</button>
      </form>

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {success ? <p className="content-success" role="status">{success}</p> : null}
      <p className="content-count">Матеріалів: {total}</p>
      {items.length === 0 ? <p className="points-empty">Матеріалів не знайдено.</p> : (
        <ul className="content-list">
          {items.map((item) => (
            <li className="content-card" key={`${item.id}:${item.updatedAt}`}>
              <div className="content-card-heading">
                <div><h2>{item.title}</h2><p className="content-slug">/{type === "NEWS" ? "news" : "articles"}/{item.slug}</p></div>
                <span className={`user-state${item.status === "ARCHIVED" ? " is-disabled" : ""}`}>{statusLabels[item.status]}</span>
              </div>
              <p className="content-card-meta">{item.category ?? "Без категорії"} · автор: {item.authorUser.member.firstName} {item.authorUser.member.lastName} · змінено {formatDate(item.updatedAt)}{item.publishedAt ? ` · публікація ${formatDate(item.publishedAt)}` : ""}</p>
              <details className="content-edit">
                <summary>Редагувати текст і дані</summary>
                <form className="content-form" onSubmit={(event) => void updateItem(item, event)}>
                  <label>Заголовок<input name="title" required maxLength={200} defaultValue={item.title} /></label>
                  <label>URL slug<input name="slug" required maxLength={180} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={item.slug} /></label>
                  <label>Категорія<input name="category" maxLength={100} defaultValue={item.category ?? ""} /></label>
                  <label className="content-form-wide">Короткий опис<textarea name="excerpt" maxLength={500} rows={2} defaultValue={item.excerpt ?? ""} /></label>
                  <label className="content-form-wide">URL обкладинки (HTTPS)<input name="coverImageUrl" type="url" pattern="https://.*" maxLength={2048} defaultValue={item.coverImageUrl ?? ""} /></label>
                  <label className="content-form-wide">Текст у Markdown<textarea name="body" required maxLength={100000} rows={12} defaultValue={item.body} /></label>
                  <button className="button button-secondary" type="submit" disabled={pending}>Зберегти зміни</button>
                </form>
              </details>
              <div className="content-actions">
                <Link className="text-action" href={`${type === "NEWS" ? "/news" : "/articles"}/${encodeURIComponent(item.slug)}${item.status === "PUBLISHED" ? "" : "?preview=1"}`} target="_blank" rel="noopener noreferrer">Попередній перегляд</Link>
                {item.status !== "PUBLISHED" ? <button className="text-action" type="button" disabled={pending} onClick={() => void changeStatus(item, "publish")}>Опублікувати</button> : <button className="text-action" type="button" disabled={pending} onClick={() => void changeStatus(item, "unpublish")}>Зняти з публікації</button>}
                {item.status !== "ARCHIVED" ? <button className="text-action content-archive" type="button" disabled={pending} onClick={() => void changeStatus(item, "archive")}>Архівувати</button> : null}
                {isSuperAdmin ? <span className="content-audit-note">Зміна буде зафіксована в журналі аудиту</span> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      <nav className="content-pagination" aria-label="Сторінки матеріалів">
        <button className="button button-secondary" type="button" disabled={pending || page <= 1} onClick={() => void loadPage(page - 1)}>Назад</button>
        <span>Сторінка {page} з {totalPages}</span>
        <button className="button button-secondary" type="button" disabled={pending || page >= totalPages} onClick={() => void loadPage(page + 1)}>Далі</button>
      </nav>
    </section>
  );
}
