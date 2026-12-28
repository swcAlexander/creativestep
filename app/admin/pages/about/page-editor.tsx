"use client";

import Link from "next/link";
import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";
import type { AboutDirection, AboutPageInput } from "@/lib/admin/site-page";

type MediaOption = {
  id: string;
  url: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  altText: string;
};
type Props = { initial: AboutPageInput; media: MediaOption[] };

export function AboutPageEditor({ initial, media }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [lead, setLead] = useState(initial.lead);
  const [mission, setMission] = useState(initial.mission);
  const [body, setBody] = useState(initial.body);
  const [directions, setDirections] = useState(initial.directions);
  const [mediaIds, setMediaIds] = useState(initial.mediaIds);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const request = useRef<{ fingerprint: string; key: string } | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = { title, lead, mission, body, directions, mediaIds };
    const fingerprint = JSON.stringify(payload);
    if (!request.current || request.current.fingerprint !== fingerprint) request.current = { fingerprint, key: crypto.randomUUID() };
    setPending(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/pages/about", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "Idempotency-Key": request.current.key },
        body: JSON.stringify(payload),
        cache: "no-store",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Не вдалося зберегти сторінку.");
      request.current = null;
      setSuccess("Сторінку збережено.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не вдалося зберегти сторінку.");
    } finally {
      setPending(false);
    }
  }

  function updateDirection(index: number, field: keyof AboutDirection, value: string) {
    setDirections((current) => current.map((direction, itemIndex) => itemIndex === index ? { ...direction, [field]: value } : direction));
  }

  function toggleMedia(id: string) {
    setMediaIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  return (
    <form className="about-editor" onSubmit={(event) => void save(event)}>
      <div className="about-editor-heading"><p>Редагуйте текст сторінки. Зміни буде опубліковано після збереження.</p><Link href="/about" target="_blank" rel="noopener noreferrer">Відкрити публічну сторінку ↗</Link></div>
      <label>Заголовок<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={200} /></label>
      <label>Вступ<textarea value={lead} onChange={(event) => setLead(event.target.value)} required maxLength={20000} rows={4} /></label>
      <label>Місія / основне завдання<textarea value={mission} onChange={(event) => setMission(event.target.value)} required maxLength={20000} rows={3} /></label>
      <label>Додатковий текст (Markdown)<textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={100000} rows={12} /></label>

      <fieldset className="about-direction-editor">
        <legend>Напрямки діяльності</legend>
        {directions.map((direction, index) => (
          <div className="about-direction-fields" key={index}>
            <label>Назва<input value={direction.title} onChange={(event) => updateDirection(index, "title", event.target.value)} maxLength={150} required /></label>
            <label>Опис<textarea value={direction.description} onChange={(event) => updateDirection(index, "description", event.target.value)} maxLength={1000} rows={2} required /></label>
            <button className="text-action about-remove-direction" type="button" onClick={() => setDirections((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Прибрати напрямок</button>
          </div>
        ))}
        <button className="button button-secondary" type="button" disabled={directions.length >= 12} onClick={() => setDirections((current) => [...current, { title: "", description: "" }])}>Додати напрямок</button>
      </fieldset>

      <fieldset className="about-media-picker">
        <legend>Фотографії та медіафайли сторінки</legend>
        <p>Обрано: {mediaIds.length}. <Link href="/admin/media">Відкрити медіатеку ↗</Link></p>
        {media.length === 0 ? <p className="points-empty">Активних медіафайлів ще немає.</p> : (
          <div className="about-media-options">
            {media.map((item) => (
              <label className="about-media-option" key={item.id}>
                <input type="checkbox" checked={mediaIds.includes(item.id)} onChange={() => toggleMedia(item.id)} />
                {item.contentType.startsWith("image/") ? <Image src={item.url} alt="" width={128} height={100} unoptimized /> : <span className="about-file-icon" aria-hidden="true">↗</span>}
                <span><strong>{item.originalFileName}</strong><small>{item.contentType} · {Math.ceil(item.sizeBytes / 1024)} KB</small></span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {success ? <p className="content-success" role="status">{success}</p> : null}
      <button className="button button-primary about-save" type="submit" disabled={pending}>{pending ? "Збереження…" : "Зберегти сторінку"}</button>
    </form>
  );
}
