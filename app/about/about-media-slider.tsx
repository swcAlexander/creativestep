"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from "react";

export type SliderMedia = { id: string; url: string; alt: string };

type Props = {
  items: SliderMedia[];
  variant: "hero" | "direction";
  label: string;
};

function modulo(value: number, count: number) {
  return ((value % count) + count) % count;
}

export function AboutMediaSlider({ items, variant, label }: Props) {
  const [active, setActive] = useState(0);
  const dragStart = useRef<number | null>(null);
  const wheelLocked = useRef(false);

  if (items.length === 0) return null;
  const move = (offset: number) => setActive((current) => modulo(current + offset, items.length));
  const visible = variant === "hero"
    ? [-1, 0, 1].map((offset) => items[modulo(active + offset, items.length)])
    : [items[active]];

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(-1);
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      move(1);
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    dragStart.current = event.clientX;
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (dragStart.current === null) return;
    const distance = event.clientX - dragStart.current;
    dragStart.current = null;
    if (Math.abs(distance) >= 45) move(distance > 0 ? -1 : 1);
  }

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    if (wheelLocked.current || Math.abs(event.deltaX) > Math.abs(event.deltaY) || Math.abs(event.deltaY) < 12) return;
    event.preventDefault();
    wheelLocked.current = true;
    move(event.deltaY > 0 ? 1 : -1);
    window.setTimeout(() => { wheelLocked.current = false; }, 450);
  }

  return (
    <div
      className={`about-slider about-slider-${variant}`}
      role="region"
      aria-roledescription="карусель"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { dragStart.current = null; }}
      onWheel={onWheel}
    >
      <button type="button" className="about-slider-arrow about-slider-prev" aria-label="Попередня фотографія" onClick={() => move(-1)}>‹</button>
      <div className="about-slider-track" aria-live="polite">
        {visible.map((item, index) => (
          <figure key={`${item.id}-${index}`} className={variant === "hero" ? `about-slider-slide slide-${index === 1 ? "active" : index === 0 ? "previous" : "next"}` : "about-slider-slide slide-active"}>
            <Image src={item.url} alt={item.alt} fill sizes={variant === "hero" ? "(max-width: 760px) 72vw, 38vw" : "(max-width: 760px) 90vw, 300px"} unoptimized />
          </figure>
        ))}
      </div>
      <button type="button" className="about-slider-arrow about-slider-next" aria-label="Наступна фотографія" onClick={() => move(1)}>›</button>
      <div className="about-slider-dots" aria-label="Позиція слайдера">
        {items.map((item, index) => (
          <button type="button" key={item.id} className={index === active ? "is-active" : ""} aria-label={`Показати фотографію ${index + 1}`} aria-current={index === active} onClick={() => setActive(index)} />
        ))}
      </div>
    </div>
  );
}
