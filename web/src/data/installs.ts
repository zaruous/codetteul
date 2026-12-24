/**
 * 스킬 설치 수(시안 저장소). 서버 연결 때 recordInstall 안쪽을 API 호출로 바꾼다.
 *
 * 세는 규칙
 * - "설치"는 실제로 설치하는 명령을 복사한 것으로 본다: 터미널 명령(`claude plugin install …`)과
 *   Claude Code 안에서 2단계(`/plugin install …`). 1단계(설치 목록 추가)만 복사한 것은 세지 않는다.
 * - 같은 사람이 같은 작업물을 하루에 여러 번 복사해도 1번(조회수와 같은 사람당 하루 1회).
 *   하루는 한국 날짜 기준(lib/period 의 dayKey).
 * - 작성자 본인 복사, 로그인 정보가 없을 때, 스킬이 아닌 작업물은 세지 않는다.
 * - 복사에 실패하면 세지 않는다(부르는 쪽이 성공했을 때만 부른다).
 */
import { dayKey, todayDate } from '../lib/period';
import { currentState, patchState } from './store';

/** `${workId}|${userId}|${날짜}` : 이미 센 설치 */
const counted = new Set<string>();

export function recordInstall(workId: number) {
  const s = currentState();
  const work = s.works.find((w) => w.id === workId);
  if (!s.me || !work?.skill || work.authorId === s.me) return;
  const day = dayKey(todayDate());
  const key = `${workId}|${s.me}|${day}`;
  if (counted.has(key)) return;
  counted.add(key);
  patchState((st) => ({
    ...st,
    works: st.works.map((w) =>
      w.id === workId
        ? {
            ...w,
            installsTotal: (w.installsTotal ?? 0) + 1,
            installsByDay: { ...(w.installsByDay ?? {}), [day]: (w.installsByDay?.[day] ?? 0) + 1 },
          }
        : w,
    ),
  }));
}
