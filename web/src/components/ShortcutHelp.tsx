/* `?` 로 여는 키보드 단축키 도움말. Esc·닫기 버튼·바깥 누르기로 닫고, 초점은 원래 자리로 돌아간다. */
import { useEffect, useRef } from 'react';
import { PALETTE_KEYS } from '../lib/hotkeys';
import '../styles/palette.css';

const ROWS: { keys: string[][]; desc: string }[] = [
  { keys: [['/']], desc: '검색창으로 이동' },
  { keys: [PALETTE_KEYS], desc: '명령 팔레트 열기(화면 이동, 글 찾기)' },
  { keys: [['?']], desc: '이 도움말 열기' },
  { keys: [['↑'], ['↓']], desc: '검색 미리보기·팔레트 목록에서 위아래로 이동' },
  { keys: [['Enter']], desc: '고른 항목 열기' },
  { keys: [['Esc']], desc: '목록·대화상자 닫기' },
];

export function ShortcutHelp({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    const prev = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      if (prev?.isConnected) prev.focus();
    };
  }, []);

  return (
    <dialog ref={ref} className="palette-dialog shortcut-dialog" data-hotkey-dialog aria-labelledby="shortcut-title"
      onCancel={(e) => { e.preventDefault(); close(); }}
      onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="palette-body shortcut-body">
        <h2 id="shortcut-title">키보드 단축키</h2>
        <p className="shortcut-note">글을 쓰는 칸에 있을 때는 / 와 ? 가 글자로 입력돼요.</p>
        <table className="shortcut-table">
          <caption className="sr-only">단축키와 하는 일</caption>
          <thead className="sr-only">
            <tr><th scope="col">키</th><th scope="col">하는 일</th></tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.desc}>
                <th scope="row">
                  {r.keys.map((combo, ci) => (
                    <span key={ci} className="shortcut-combo">
                      {combo.map((k) => <kbd key={k}>{k}</kbd>)}
                    </span>
                  ))}
                </th>
                <td>{r.desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="shortcut-actions">
          <button type="button" className="btn" autoFocus onClick={close}>닫기</button>
        </div>
      </div>
    </dialog>
  );
}
