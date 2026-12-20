import { useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import Markdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { registerImageFile, resolveFileUrl } from '../data/files';
import { showToast } from '../data/store';

export function MarkdownView({ source }: { source: string }) {
  return (
    <div className="md">
      <Markdown remarkPlugins={[remarkGfm]} urlTransform={(url) => resolveFileUrl(url) ?? defaultUrlTransform(url)}>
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

/** 마크다운 편집기 + 미리보기. 캡처를 붙여 넣거나 끌어 놓으면 이미지로 들어간다. */
export function MarkdownEditor({ id, value, onChange, placeholder, invalid, describedBy }: EditorProps) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<'write' | 'preview'>('write');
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
          <button type="button" role="tab" aria-selected={view === 'write'} className={view === 'write' ? 'active' : ''} onClick={() => setView('write')}>
            작성
          </button>
          <button type="button" role="tab" aria-selected={view === 'preview'} className={view === 'preview' ? 'active' : ''} onClick={() => setView('preview')}>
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
        <div className="pane-write">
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
        <div className="pane-preview" aria-label="미리보기">
          {value.trim() ? <MarkdownView source={value} /> : <p className="muted">미리보기할 내용이 없어요.</p>}
        </div>
      </div>
    </div>
  );
}
