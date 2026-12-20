import { Link } from 'react-router-dom';
import { useAppState, userById } from '../data/store';
import type { Work } from '../data/types';
import { fmtNum, timeAgo } from '../lib/format';
import { AiBadgeTag, RatingInline, TypeTags } from './Bits';
import { IconEye } from './Icons';
import { HiddenTag } from './Moderation';
import { WorkThumb } from './WorkThumb';

export function WorkCard({ work }: { work: Work }) {
  const s = useAppState();
  const author = userById(s, work.authorId);
  return (
    <Link to={`/works/${work.id}`} className="work-card">
      <div className="thumb">
        <WorkThumb work={work} variant="banner" />
      </div>
      <div className="work-card-body">
        <div className="tags">
          <HiddenTag post={work} />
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
