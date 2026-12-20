import { useEffect, useState } from 'react';
import '../styles/detail-extra.css';

interface Item {
  id: string;
  text: string;
  level: 2 | 3;
}

/** 본문(containerId) 안의 h2·h3 를 읽어 온다. 본문이 바뀌면(source) 다시 읽는다. */
export function useHeadings(containerId: string, source: string) {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    const root = document.getElementById(containerId);
    if (!root) return setItems([]);
    const found = Array.from(root.querySelectorAll<HTMLHeadingElement>('h2[id], h3[id]')).map((h) => ({
      id: h.id,
      text: h.textContent?.trim() ?? '',
      level: (h.tagName === 'H3' ? 3 : 2) as 2 | 3,
    }));
    setItems(found.filter((i) => i.text));
  }, [containerId, source]);
  return items;
}

/** 제목이 3개 이상일 때만 쓰는 목차 링크 */
function TocList({ items }: { items: Item[] }) {
  return (
    <ol className="toc-list">
      {items.map((i) => (
        <li key={i.id} className={i.level === 3 ? 'toc-sub' : undefined}>
          <a href={`#${i.id}`}>{i.text}</a>
        </li>
      ))}
    </ol>
  );
}

/** 넓은 화면: 오른쪽 열 칸 */
export function TocSide({ items }: { items: Item[] }) {
  if (items.length < 3) return null;
  return (
    <nav className="side-card toc toc-side" aria-labelledby="toc-side-h">
      <h2 id="toc-side-h" className="side-title">
        목차
      </h2>
      <TocList items={items} />
    </nav>
  );
}

/** 좁은 화면(오른쪽 열이 아래로 내려갈 때): 본문 위에 접어 둔다 */
export function TocInline({ items }: { items: Item[] }) {
  if (items.length < 3) return null;
  return (
    <nav className="toc toc-inline" aria-label="목차">
      <details>
        <summary>
          목차 <span className="muted">({items.length})</span>
        </summary>
        <TocList items={items} />
      </details>
    </nav>
  );
}
