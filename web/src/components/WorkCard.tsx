import { Link } from 'react-router-dom';
import { displayUrl } from '../data/files';
import { useAppState, userById } from '../data/store';
import type { Work } from '../data/types';
import { fmtNum, timeAgo } from '../lib/format';
import { AiBadgeTag, RatingInline, TypeTags } from './Bits';
import { IconEye, IconImage } from './Icons';

export function WorkCard({ work }: { work: Work }) {
  const s = useAppState();
  const author = userById(s, work.authorId);
  const thumb = work.images[0];
  return (
    <Link to={`/works/${work.id}`} className="work-card">
      <div className="thumb">
        {thumb ? (
          <img src={displayUrl(thumb)} alt="" loading="lazy" />
        ) : (
          <span className="thumb-empty">
            <IconImage size={28} />
          </span>
        )}
      </div>
      <div className="work-card-body">
        <div className="tags">
          <AiBadgeTag badge={work.aiBadge} external={work.origin === 'external'} />
          <TypeTags work={work} max={2} />
        </div>
        <h3 className="work-card-title">{work.title}</h3>
        <div className="meta">
          <span>{author.name}</span>
          <span>{timeAgo(work.createdAt)}</span>
        </div>
        <div className="meta">
          <span className="meta-icon" aria-label={`조회 ${work.viewsTotal}`}>
            <IconEye size={15} />
            {fmtNum(work.viewsTotal)}
          </span>
          <RatingInline work={work} />
        </div>
      </div>
    </Link>
  );
}
