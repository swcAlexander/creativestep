"use client";

import Link from "next/link";
import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";

type MediaItem = {
  id: string;
  url: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  altText: string;
  archivedAt: string | null;
  createdAt: string;
  uploadedByUser: { member: { firstName: string; lastName: string } };
};
type PageData = { items: MediaItem[]; total: number; page: number; totalPages: number };
type Props = { initial: PageData };

async function checksum(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

function formatSize(value: number) {
  if (value >= 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.ceil(value / 1024))} KB`;
}

export function MediaManager({ initial }: Props) {
  const [items, setItems] = useState(initial.items);
  const [page, setPage] = useState(initial.page);
  const [total, setTotal] = useState(initial.total);
  const [totalPages, setTotalPages] = useState(initial.totalPages);
  const [query, setQuery] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const uploadForm = useRef<HTMLFormElement>(null);

  async function loadPage(nextPage = 1, nextQuery = query, archived = includeArchived) {
    setPending(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(nextPage), archived: String(archived) });
      if (nextQuery.trim()) params.set("q", nextQuery.trim());
      const response = await fetch(`/api/admin/media?${params}`, { cache: "no-store" });
      const data = await response.json() as PageData & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Не вдалося завантажити медіатеку.");
      setItems(data.items);
      setTotal(data.total);
      setPage(data.page);
      setTotalPages(data.totalPages);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося завантажити медіатеку.");
    } finally {
      setPending(false);
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get("file");
    const altText = String(values.get("altText") ?? "").trim();
    if (!(file instanceof File) || file.size === 0) {
      setError("Оберіть файл для завантаження.");
      return;
    }
    if (file.type.startsWith("image/") && !altText) {
      setError("Для зображень потрібен alt-текст.");
      return;
    }

    setPending(true);
    setError("");
    setSuccess("");
    const key = crypto.randomUUID();
    try {
      const requestBody = {
        originalFileName: file.name,
        contentType: file.type,
        sizeBytes: file.size,
        altText,
        checksumSha256: await checksum(file),
      };
      const presignResponse = await fetch("/api/admin/media/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(requestBody),
        cache: "no-store",
      });
      const presignResult = await presignResponse.json() as { uploadUrl?: string; error?: string };
      if (!presignResponse.ok || !presignResult.uploadUrl) throw new Error(presignResult.error ?? "Не вдалося підготувати upload.");

      const uploadResponse = await fetch(presignResult.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type, "x-amz-checksum-sha256": requestBody.checksumSha256 },
        body: file,
        credentials: "omit",
      });
      if (!uploadResponse.ok) throw new Error("R2 відхилив файл. Перевірте bucket CORS і спробуйте ще раз.");

      const confirmResponse = await fetch("/api/admin/media/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(requestBody),
        cache: "no-store",
      });
      const confirmResult = await confirmResponse.json() as { error?: string };
      if (!confirmResponse.ok) throw new Error(confirmResult.error ?? "Файл завантажено, але не вдалося зберегти його в медіатеці.");
      setSuccess("Файл завантажено в медіатеку.");
      form.reset();
      await loadPage(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося завантажити файл.");
    } finally {
      setPending(false);
    }
  }

  async function updateAltText(item: MediaItem, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const altText = String(form.get("altText") ?? "").trim();
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/media/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ altText }),
        cache: "no-store",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося зберегти alt-текст.");
      setSuccess("Alt-текст збережено.");
      await loadPage(page);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося зберегти alt-текст.");
    } finally {
      setPending(false);
    }
  }

  async function archive(item: MediaItem) {
    if (!window.confirm(`Архівувати «${item.originalFileName}»? Файл залишиться у сховищі.`)) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/media/${encodeURIComponent(item.id)}/archive`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        cache: "no-store",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося архівувати медіафайл.");
      setSuccess("Медіафайл переміщено в архів. Об’єкт у R2 не видалено.");
      await loadPage(page);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося архівувати медіафайл.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="media-manager">
      <details className="content-create" open>
        <summary>Завантажити медіафайл</summary>
        <form ref={uploadForm} className="content-form" onSubmit={(event) => void upload(event)}>
          <label className="content-form-wide">Файл<input name="file" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf,video/mp4" required /></label>
          <label className="content-form-wide">Alt-текст зображення<textarea name="altText" maxLength={300} rows={2} placeholder="Коротко опишіть вміст зображення" /></label>
          <p className="media-upload-help">Зображення до 15 MB, PDF до 25 MB, MP4 до 100 MB. Файл зберігається в Cloudflare R2.</p>
          <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Завантаження…" : "Завантажити"}</button>
        </form>
      </details>

      <form className="media-toolbar" onSubmit={(event) => { event.preventDefault(); void loadPage(1); }}>
        <label>Пошук за назвою<input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} /></label>
        <label className="media-archived-filter"><input type="checkbox" checked={includeArchived} onChange={(event) => { setIncludeArchived(event.target.checked); void loadPage(1, query, event.target.checked); }} /> Показувати архів</label>
        <button className="button button-secondary" type="submit" disabled={pending}>Знайти</button>
      </form>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {success ? <p className="content-success" role="status">{success}</p> : null}
      <p className="content-count">Файлів: {total}</p>
      {items.length === 0 ? <p className="points-empty">Медіафайлів не знайдено.</p> : (
        <ul className="media-list">
          {items.map((item) => (
            <li className={`media-card${item.archivedAt ? " is-archived" : ""}`} key={item.id}>
              <div className="media-card-preview">
                {item.archivedAt ? <span className="about-file-icon" aria-hidden="true">Архів</span> : item.contentType.startsWith("image/") ? <Image src={item.url} alt="" width={320} height={220} unoptimized /> : item.contentType.startsWith("video/") ? <video src={item.url} controls preload="metadata" /> : <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Відкрити ${item.originalFileName}`}>PDF</a>}
              </div>
              <div className="media-card-content">
                <h2>{item.originalFileName}</h2>
                <p>{item.contentType} · {formatSize(item.sizeBytes)} · автор: {item.uploadedByUser.member.firstName} {item.uploadedByUser.member.lastName}</p>
                {item.archivedAt ? <p className="user-state is-disabled">В архіві</p> : (
                  <>
                    <details className="media-alt-edit"><summary>Змінити alt-текст</summary><form onSubmit={(event) => void updateAltText(item, event)}><label>Alt-текст<input name="altText" defaultValue={item.altText} maxLength={300} required={item.contentType.startsWith("image/")} /></label><button className="button button-secondary" type="submit" disabled={pending}>Зберегти</button></form></details>
                    <div className="media-actions"><Link className="text-action" href={item.url} target="_blank" rel="noopener noreferrer">Відкрити</Link><button className="text-action content-archive" type="button" disabled={pending} onClick={() => void archive(item)}>Архівувати</button></div>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <nav className="content-pagination" aria-label="Сторінки медіатеки">
        <button className="button button-secondary" type="button" disabled={pending || page <= 1} onClick={() => void loadPage(page - 1)}>Назад</button>
        <span>Сторінка {page} з {totalPages}</span>
        <button className="button button-secondary" type="button" disabled={pending || page >= totalPages} onClick={() => void loadPage(page + 1)}>Далі</button>
      </nav>
    </section>
  );
}
