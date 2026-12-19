import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AiBadgeTag, Breadcrumb, StatusTag, TypeTags } from '../components/Bits';
import { Comments } from '../components/Comments';
import { Gallery } from '../components/Gallery';
import { IconCheck, IconCopy, IconDownload, IconExternal, IconEye, IconStar } from '../components/Icons';
import { InstallBox } from '../components/InstallBox';
import { MarkdownView } from '../components/Markdown';
import { StarInput } from '../components/StarInput';
import { DIVISIONS, typeName } from '../data/categories';
import { ideaStatus, myRating, rateWork, recordView, showToast, useAppState, userById } from '../data/store';
import type { Work } from '../data/types';
import { fmtAvg, fmtDate, fmtNum, fmtSize } from '../lib/format';
import { repoLabel, skillZipUrl } from '../lib/skill';
import { avgRating } from '../lib/ranking';
import NotFoundPage from './NotFoundPage';

export default function WorkDetailPage() {
  const { id } = useParams();
  const wid = Number(id);
  const s = useAppState();
  const work = s.works.find((w) => w.id === wid);
  const exists = !!work;

  useEffect(() => {
    if (exists) recordView(wid);
  }, [wid, exists, s.me]);

  if (!work) return <NotFoundPage />;

  const author = userById(s, work.authorId);
  const idea = work.ideaId ? s.ideas.find((i) => i.id === work.ideaId) : undefined;

  return (
    <article className="detail">
      <Breadcrumb
        items={[
          { label: '홈', to: '/' },
          { label: DIVISIONS[work.division], to: `/${work.division}` },
          { label: typeName(work.primaryType), to: `/${work.division}/${work.primaryType}` },
          { label: '작업물' },
        ]}
      />

      <header className="detail-head">
        <div className="tags">
          <AiBadgeTag badge={work.aiBadge} external={work.origin === 'external'} />
          <TypeTags work={work} />
        </div>
        <h1>{work.title}</h1>
        <div className="meta meta-lg">
          <span>
            <strong>{author.name}</strong> {author.team}
          </span>
          <span>{fmtDate(work.createdAt)}</span>
          <span className="meta-icon">
            <IconEye size={16} /> 조회 {fmtNum(work.viewsTotal)}
          </span>
          <span className="meta-icon">
            <span className="star-on">
              <IconStar size={16} filled />
            </span>
            {fmtAvg(avgRating(work))} ({fmtNum(work.ratingCount)})
          </span>
        </div>
      </header>

      <div className="detail-grid">
        <div className="detail-main">
          <section className="detail-body">
            <MarkdownView source={work.bodyMd} />
          </section>

          {work.skill && <InstallBox work={work} />}

          {work.images.length > 0 && (
            <section className="section" aria-labelledby="cap-h">
              <h2 id="cap-h">캡처</h2>
              <Gallery images={work.images} title={work.title} />
            </section>
          )}

          <section className="section" aria-labelledby="files-h">
            <h2 id="files-h">코드와 파일</h2>
            <GetButtons work={work} />
          </section>

          {work.origin !== 'external' && <HowMade work={work} />}

          <div className="actions-mobile">
            <RatingBox work={work} />
          </div>

          <Comments target="work" targetId={work.id} />
        </div>

        <aside className="detail-side">
          <div className="actions-desktop">
            <RatingBox work={work} />
          </div>
          {idea && (
            <div className="side-card">
              <h2 className="side-title">시작된 아이디어</h2>
              <Link to={`/ideas/${idea.id}`} className="side-link">
                {idea.title}
              </Link>
              <div className="meta">
                <StatusTag status={ideaStatus(idea)} />
                <span>{userById(s, idea.authorId).name} 님의 제안</span>
              </div>
            </div>
          )}
        </aside>
      </div>
    </article>
  );
}

function GetButtons({ work }: { work: Work }) {
  if (!work.gitlabUrl && !work.zip) return <p className="muted">공유된 코드나 파일이 없어요.</p>;
  return (
    <div className="get-buttons">
      {work.gitlabUrl && (
        <a className="btn btn-primary btn-block" href={work.gitlabUrl} target="_blank" rel="noopener noreferrer">
          <IconExternal size={18} />
          {repoLabel(work.gitlabUrl)}
        </a>
      )}
      {work.zip && work.skill?.version && work.origin !== 'external' ? (
        <a className="btn btn-block" href={skillZipUrl(work.skill.plugin, work.skill.version)} download>
          <IconDownload size={18} />
          ZIP 다운로드 <span className="muted">({fmtSize(work.zip.size)})</span>
        </a>
      ) : work.zip && (
        <button className="btn btn-block" onClick={() => showToast('시안: 서버 연결 후 실제 파일이 내려받아져요')}>
          <IconDownload size={18} />
          ZIP 다운로드 <span className="muted">({fmtSize(work.zip.size)})</span>
        </button>
      )}
    </div>
  );
}

function RatingBox({ work }: { work: Work }) {
  const s = useAppState();
  const mine = myRating(s, work.id);
  const isAuthor = work.authorId === s.me;
  const [pick, setPick] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  const submit = () => {
    const e = rateWork(work.id, pick);
    setErr(e);
    if (!e) showToast('평가해 주셔서 고마워요');
  };

  return (
    <div className="side-card rating-box">
      <h2 className="side-title">별점</h2>
      <div className="rating-big">
        <span className="star-on">
          <IconStar size={26} filled />
        </span>
        <strong>{fmtAvg(avgRating(work))}</strong>
        <span className="muted">평가 {fmtNum(work.ratingCount)}개</span>
      </div>
      {isAuthor ? (
        <p className="muted">본인 작업물은 평가할 수 없어요.</p>
      ) : mine ? (
        <p className="rated">
          <IconCheck size={18} /> 내 평가 {mine}점 · 평가는 한 번만 할 수 있어요
        </p>
      ) : (
        <>
          <StarInput value={pick} onChange={setPick} />
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <button className="btn btn-primary btn-block" disabled={!pick} onClick={submit}>
            평가하기
          </button>
          <p className="hint">한 사람이 한 번만 평가할 수 있어요.</p>
        </>
      )}
    </div>
  );
}

function HowMade({ work }: { work: Work }) {
  const prompts = work.prompts
    .split(/\n-{3,}\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <section className="section howmade" aria-labelledby="howmade-h">
      <h2 id="howmade-h">어떻게 만들었나요</h2>
      <dl className="howmade-grid">
        <dt>사용한 AI</dt>
        <dd>
          {work.aiTools.length ? (
            <span className="tool-list">
              {work.aiTools.map((t) => (
                <span key={t} className="tool-tag">
                  {t}
                </span>
              ))}
            </span>
          ) : (
            <span className="muted">사용하지 않았어요</span>
          )}
        </dd>
      </dl>
      {prompts.length > 0 && (
        <div className="prompts">
          <h3>사용한 프롬프트</h3>
          {prompts.map((p, i) => (
            <PromptBlock key={i} n={i + 1} text={p} />
          ))}
        </div>
      )}
    </section>
  );
}

function PromptBlock({ n, text }: { n: number; text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      showToast('복사하지 못했어요');
    }
  };
  return (
    <div className="prompt">
      <div className="prompt-head">
        <span>프롬프트 {n}</span>
        <button className="btn btn-ghost btn-compact" onClick={copy}>
          {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
          {copied ? '복사됨' : '복사'}
        </button>
      </div>
      <pre>{text}</pre>
    </div>
  );
}
