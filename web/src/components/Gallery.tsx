import { useState } from 'react';
import { displayUrl } from '../data/files';
import { IconChevronLeft, IconChevronRight } from './Icons';

export function Gallery({ images, title }: { images: string[]; title: string }) {
  const [i, setI] = useState(0);
  if (images.length === 0) return null;
  const idx = Math.min(i, images.length - 1);
  const go = (d: number) => setI((idx + d + images.length) % images.length);

  return (
    <section className="gallery" aria-label="캡처 갤러리">
      <div className="gallery-main">
        <a href={displayUrl(images[idx])} target="_blank" rel="noopener noreferrer" aria-label="원본 크기로 보기">
          <img src={displayUrl(images[idx])} alt={`${title} 캡처 ${idx + 1}`} />
        </a>
        {images.length > 1 && (
          <>
            <button className="gallery-nav prev" onClick={() => go(-1)} aria-label="이전 캡처">
              <IconChevronLeft size={22} />
            </button>
            <button className="gallery-nav next" onClick={() => go(1)} aria-label="다음 캡처">
              <IconChevronRight size={22} />
            </button>
            <span className="gallery-count">
              {idx + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      {images.length > 1 && (
        <ul className="gallery-thumbs">
          {images.map((src, n) => (
            <li key={n}>
              <button className={n === idx ? 'active' : ''} onClick={() => setI(n)} aria-label={`캡처 ${n + 1} 보기`} aria-pressed={n === idx}>
                <img src={displayUrl(src)} alt="" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
