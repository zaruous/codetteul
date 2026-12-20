import { Link } from 'react-router-dom';
import { publicWorks, useAppState } from '../data/store';
import { typeName } from '../data/categories';
import type { Work } from '../data/types';
import { avgRating } from '../lib/ranking';
import { WorkCard } from './WorkCard';
import '../styles/detail-extra.css';

/** 같은 구분에서 대표 유형이 같은(또는 그 유형이 붙은) 공개 작업물. 조회수 → 별점 순, 최대 4개 */
export function relatedWorks(all: Work[], work: Work, max = 4): Work[] {
  return all
    .filter((w) => w.id !== work.id && w.division === work.division && w.types.includes(work.primaryType))
    .sort(
      (a, b) =>
        Number(b.primaryType === work.primaryType) - Number(a.primaryType === work.primaryType) ||
        b.viewsTotal - a.viewsTotal ||
        avgRating(b) - avgRating(a),
    )
    .slice(0, max);
}

export function RelatedWorks({ work }: { work: Work }) {
  const s = useAppState();
  // 비공개(관리자가 숨긴) 글은 관리자·작성자에게도 여기서는 보이지 않게 publicWorks 만 쓴다
  const list = relatedWorks(publicWorks(s), work);
  if (!list.length) return null;
  const name = typeName(work.primaryType);
  return (
    <section className="section related" aria-labelledby="related-h">
      <div className="related-head">
        <h2 id="related-h">같은 유형 작업물</h2>
        <Link className="related-more" to={`/${work.division}/${work.primaryType}`}>
          {name} 전체 보기
        </Link>
      </div>
      <div className="work-grid related-grid">
        {list.map((w) => (
          <WorkCard key={w.id} work={w} />
        ))}
      </div>
    </section>
  );
}
