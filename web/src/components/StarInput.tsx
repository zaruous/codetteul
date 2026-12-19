import { useState } from 'react';
import { IconStar } from './Icons';

const LABELS = ['', '아쉬워요', '그저 그래요', '괜찮아요', '좋아요', '최고예요'];

export function StarInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="star-input" role="radiogroup" aria-label="별점 선택" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n}점 ${LABELS[n]}`}
          className={n <= shown ? 'on' : ''}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(n)}
        >
          <IconStar size={28} filled={n <= shown} />
        </button>
      ))}
      <span className="star-label">{shown ? LABELS[shown] : '별점을 골라 주세요'}</span>
    </div>
  );
}
