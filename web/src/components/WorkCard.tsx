import { Link } from 'react-router-dom';
import { useAppState, userById } from '../data/store';
import type { Work } from '../data/types';
import { fmtNum, timeAgo } from '../lib/format';
import { AiBadgeTag, RatingInline, TypeTags } from './Bits';
import { IconComment, IconDownload, IconEye } from './Icons';
import { HiddenTag } from './Moderation';
import { WorkThumb } from './WorkThumb';
import '../styles/cards-extra.css';

export function WorkCard({ work }: { work: Work }) {
  const s = useAppState();
  const author = userById(s, work.authorId);
  const comments = s.comments.reduce((n, c) => (c.target === 'work' && c.targetId === work.id ? n + 1 : n), 0);
  return (
    <Link to={`/works/${work.id}`} className="work-card">
      <div className="thumb">
        <WorkThumb work={work} variant="banner" />
      </div>
      <div className="work-card-body">
        <div className="tags">
          <HiddenTag post={work} />
          {work.skill && <span className="card-skill">스킬</span>}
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
          <span className="meta-icon" aria-label={`댓글 ${comments}개`}>
            <IconComment size={15} />
            {fmtNum(comments)}
          </span>
          {work.skill && (
            <span className="meta-icon" aria-label={`설치 ${work.installsTotal ?? 0}`} title="설치 수">
              <IconDownload size={15} />
              {fmtNum(work.installsTotal ?? 0)}
            </span>
          )}
          <RatingInline work={work} />
        </div>
      </div>
    </Link>
  );
}
