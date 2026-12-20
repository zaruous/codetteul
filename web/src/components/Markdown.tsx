import { useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import Markdown, { defaultUrlTransform, type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { registerImageFile, resolveFileUrl } from '../data/files';
import { showToast } from '../data/store';
import { useTabs } from '../lib/useTabs';

/** 제목 글을 주소 조각(id)으로 바꾼다. 한글은 그대로 두고 공백은 - 로. */
export function headingSlug(text: string) {
  const base = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
  return `sec-${base || 'title'}`;
}

interface HastNode {
  type: string;
  value?: string;
  children?: HastNode[];
}

const textOf = (n: HastNode | undefined): string =>
  !n ? '' : n.type === 'text' ? n.value ?? '' : (n.children ?? []).map(textOf).join('');

/**
 * headingIds: h2·h3 에 id 를 붙인다(목차 링크용). 한 화면에 한 번만 쓰는 본문에만 켠다.
 */
export function MarkdownView({ source, headingIds }: { source: string; headingIds?: boolean }) {
  let components: Components | undefined;
  if (headingIds) {
    const seen = new Map<string, number>();
    const idFor = (node: HastNode | undefined) => {
      const base = headingSlug(textOf(node));
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return n ? `${base}-${n + 1}` : base;
    };
    components = {
      h2: ({ node, ...props }) => <h2 {...props} id={idFor(node as HastNode | undefined)} />,
      h3: ({ node, ...props }) => <h3 {...props} id={idFor(node as HastNode | undefined)} />,
    };
  }
  return (
    <div className="md">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={components}
        urlTransform={(url) => resolveFileUrl(url) ?? defaultUrlTransform(url)}
      >
        {source}
      </Markdown>
    </div>
  );
}

interface EditorProps {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** 입력 오류가 있으면 true (aria-invalid) */
  invalid?: boolean;
  /** 작성 칸을 설명하는 요소 id (오류 문구 등) */
  describedBy?: string;
}

const VIEWS = ['write', 'preview'] as const;

/** 마크다운 편집기 + 미리보기. 캡처를 붙여 넣거나 끌어 놓으면 이미지로 들어간다. */
export function MarkdownEditor({ id, value, onChange, placeholder, invalid, describedBy }: EditorProps) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<'write' | 'preview'>('write');
  // 좁은 화면에서만 보이는 작성/미리보기 탭. 넓은 화면은 두 칸이 나란히 보인다.
  const { tabProps, panelProps } = useTabs({ keys: VIEWS, selected: view, onSelect: setView });
  const valueRef = useRef(value);
  valueRef.current = value;

  const replaceSel = (make: (sel: string) => { text: string; selStart: number; selEnd: number }) => {
    const el = ta.current;
    if (!el) return;
    const v = valueRef.current;
    const s = el.selectionStart;
    const e = el.selectionEnd;
    const r = make(v.slice(s, e));
    onChange(v.slice(0, s) + r.text + v.slice(e));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + r.selStart, s + r.selEnd);
    });
  };

  const wrap = (before: string, after: string, fallback: string) =>
    replaceSel((sel) => {
      const inner = sel || fallback;
      return { text: before + inner + after, selStart: before.length, selEnd: before.length + inner.length };
    });

  const prefixLine = (prefix: string) => {
    const el = ta.current;
    if (!el) return;
    const v = valueRef.current;
    const s = el.selectionStart;
    const lineStart = v.lastIndexOf('\n', s - 1) + 1;
    onChange(v.slice(0, lineStart) + prefix + v.slice(lineStart));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + prefix.length, s + prefix.length);
    });
  };

  const insertImages = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return;
    try {
      const urls = await Promise.all(imgs.map(registerImageFile));
      const md = urls.map((u, n) => `![캡처 ${n + 1}](${u})`).join('\n');
      replaceSel(() => {
        const text = `\n${md}\n`;
        return { text, selStart: text.length, selEnd: text.length };
      });
      showToast(`캡처 ${urls.length}장을 넣었어요`);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData.files);
    if (files.some((f) => f.type.startsWith('image/'))) {
      e.preventDefault();
      void insertImages(files);
    }
  };

  const onDrop = (e: DragEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.dataTransfer.files);
    if (files.some((f) => f.type.startsWith('image/'))) {
      e.preventDefault();
      void insertImages(files);
    }
  };

  return (
    <div className="md-editor" data-view={view}>
      <div className="md-toolbar">
        <div className="view-tabs" role="tablist" aria-label="편집 보기">
          <button type="button" {...tabProps('write')} className={view === 'write' ? 'active' : ''} onClick={() => setView('write')}>
            작성
          </button>
          <button type="button" {...tabProps('preview')} className={view === 'preview' ? 'active' : ''} onClick={() => setView('preview')}>
            미리보기
          </button>
        </div>
        <div className="md-tools">
          <button type="button" onClick={() => prefixLine('## ')} aria-label="제목">
            제목
          </button>
          <button type="button" onClick={() => wrap('**', '**', '굵게')} aria-label="굵게">
            <b>B</b>
          </button>
          <button type="button" onClick={() => prefixLine('- ')} aria-label="목록">
            목록
          </button>
          <button type="button" onClick={() => wrap('\n```\n', '\n```\n', '코드')} aria-label="코드 블록">
            코드
          </button>
          <button type="button" onClick={() => wrap('[', '](https://)', '링크 이름')} aria-label="링크">
            링크
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} aria-label="이미지 넣기">
            이미지
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void insertImages(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
        </div>
      </div>
      <div className="md-panes">
        <div className="pane-write" {...panelProps('write')}>
          <textarea
            id={id}
            ref={ta}
            value={value}
            placeholder={placeholder}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(e) => onChange(e.target.value)}
            onPaste={onPaste}
            onDrop={onDrop}
            spellCheck={false}
          />
          <p className="md-hint">캡처는 Ctrl+V로 붙여 넣거나 여기로 끌어다 놓으세요.</p>
        </div>
        <div className="pane-preview" {...panelProps('preview')} tabIndex={0}>
          {value.trim() ? <MarkdownView source={value} /> : <p className="muted">미리보기할 내용이 없어요.</p>}
        </div>
      </div>
    </div>
  );
}
