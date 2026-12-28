# 브라우저 원격 데스크톱·다중 PC 모니터링 도구의 속도 해결 방식

- 조사일: 2026-12-28. 대상: Apache Guacamole, noVNC, KasmVNC, Selkies, MeshCentral, Veyon
- 조사 배경: Windows·Linux용 Rust 에이전트 + 브라우저 뷰어, 우선 보기 전용, 바뀐 64x64 타일을 WebSocket으로 전송, 서버가 뷰어마다 타일별 최신 버전을 관리하는 자체 도구를 검토 중이다.
- 방법: 저장소를 내려받아 소스를 직접 읽고, 릴리스 노트·이슈·포럼·메일링 리스트에서 수치를 찾았다. **성능 실측은 직접 하지 않았다.**

### 표기
- **(코드)** 소스에서 확인. **(프로젝트)** 개발 측의 주장·측정. **(사용자 1건)** 개인 보고로 재현되지 않음. **(추론)** 조사자의 판단.
- 웹 페이지 가운데 이슈·포럼·메일·릴리스 페이지는 요약 도구를 거쳐 읽었다. 코드 근거보다 약하게 봐야 한다.
- **수치 없음**: 찾지 못했다는 뜻이다. 추정값을 넣지 않았다.
- 이미 정리한 수치는 반복하지 않는다: `remote_desktop_latency_comparisons.md`(noVNC의 TOMM 2021 측정, Kasm 성능 표, Selkies 이슈 #152, Guacamole 지연 보고), `capture_and_jpeg_benchmarks.md`(캡처·JPEG·해시), `delta_encoding_protocols.md`(VNC 인코딩·논문).

### 읽은 버전

| 저장소 | 읽은 커밋(main/master) | 커밋 날짜 | 최신 정식 태그 | 라이선스 |
|---|---|---|---|---|
| [guacamole-server](https://github.com/apache/guacamole-server/tree/428b402331b80074d37c1c32056f4a6993365885) | 428b4023 | 2026-12-27 | 1.6.0 | Apache-2.0 |
| [guacamole-client](https://github.com/apache/guacamole-client/tree/ec7a4b46903a1c0867c3ab9d7eccd6c8d58955a1) | ec7a4b46 | 2026-12-10 | 1.6.0 | Apache-2.0 |
| [noVNC](https://github.com/novnc/noVNC/tree/20549ae8f89572fd1c5625a9bd8cb61beac3cfee) | 20549ae8 | 2026-12-16 | v1.7.0 | MPL-2.0(코어) |
| [KasmVNC](https://github.com/kasmtech/KasmVNC/tree/680256ead9d24b429529c22d63879bd96ead8e43) | 680256ea | 2026-12-18 | v1.5.2 | GPL-2.0 |
| [kasmtech/noVNC](https://github.com/kasmtech/noVNC/tree/fa18a555e4f75ee4254f5da1098e0b8ba57ce48d) | fa18a555 | 2026-11-24 | 미확인 | MPL-2.0 |
| [Selkies](https://github.com/selkies-project/selkies/tree/17df199f193b4cddeef04df7abb5f068927eaed6) | 17df199f | 2026-12-28 | 2.3.2 | MPL-2.0(x264/x265 등 GPL 구성은 빌드 선택) |
| [MeshCentral](https://github.com/Ylianst/MeshCentral/tree/2b4174642ecd03538a9b901fa440f3b014e03906) | 2b417464 | 2026-12-28 | package.json 1.3.3 | Apache-2.0 |
| [MeshAgent](https://github.com/Ylianst/MeshAgent/tree/0e6b4f7fea6c88ad1978206550d202a7f33741c5) | 0e6b4f7f | 2026-11-04 | 미확인 | Apache-2.0 |
| [Veyon](https://github.com/veyon/veyon/tree/7b6c3325ad67f3917fd10b524f14e337b38902d2) | 7b6c3325 | 2026-12-10 | v4.11.7(v4.99.0은 별도 태그) | GPL-2.0 |

개발 브랜치를 읽었으므로 정식 배포판과 다를 수 있다. 특히 Selkies 2.4.0은 저장소에 릴리스 노트 초안이 있으나 [릴리스 목록](https://github.com/selkies-project/selkies/releases)에는 아직 없다.

## 핵심 요약

1. **계획 중인 "뷰어별 타일 최신 버전" 방식은 이미 MeshCentral에 거의 같은 형태로 있다(코드).** 서버가 화면 격자별 최신 이미지를 보관하고, 덮인 이미지는 버리며, 뷰어마다 읽기 위치를 따로 둔다. 다만 [기본값은 꺼짐](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/meshcentral-config-schema.json#L722)이다.
2. **여섯 제품의 공통 해법은 "느리면 오래된 화면을 버린다"이다(코드).** Guacamole은 프레임을 합치고, KasmVNC는 혼잡할 때 갱신을 미루고, Selkies는 밀린 프레임을 버리고, MeshCentral 다중화는 덮인 타일을 건너뛴다.
3. **64x64는 검증된 크기다(코드).** Guacamole과 KasmVNC가 모두 64 단위로 비교한다. 두 제품 모두 비교 뒤에 **인접 영역을 합쳐서** 인코딩한다. 64x64 타일을 하나씩 JPEG로 보내는 구조가 아니다.
4. **뷰어가 여러 명일 때는 한 번만 인코딩해야 한다(코드).** Guacamole, Selkies, MeshCentral 다중화가 그렇고, KasmVNC는 뷰어가 둘 이상일 때 인코딩 캐시를 켠다. 대신 Guacamole은 가장 느린 뷰어가 전체 속도를 낮춘다.
5. **많은 PC를 볼 때는 축소 위치가 대역폭을 좌우한다.** MeshCentral은 에이전트에서 12.5%로 줄여 1초마다 보낸다. Veyon은 원본 크기를 받아 교사 PC에서 줄인다. Veyon 사용자 1명은 [약 45대에서 썸네일만으로 100 Mbps를 넘는 순간](https://veyon.nodebb.com/post/2038)을 보고했다.
6. **Windows 대상 지원:** KasmVNC는 자체 문서에서 Windows 빌드를 ["Unsupported"](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/CLAUDE.md#L40)로 적었다. Selkies는 [Windows 스트리밍을 실험 단계](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/docs/windows.md)로 지원한다.
7. **비교 가능한 공개 수치는 매우 적다.** 전후 수치를 체계적으로 공개한 곳은 Selkies뿐이고 모두 프로젝트 자체 측정이다. 여섯 제품을 같은 조건에서 잰 자료는 찾지 못했다.

---

## 1. Apache Guacamole

**개요.** 게이트웨이 서버(guacd)가 RDP·VNC 등으로 대상 PC에 접속해 화면을 받고, 자체 프로토콜로 다시 인코딩해 브라우저에 보낸다. 대상 PC용 전용 에이전트는 없으므로 대상에 RDP 또는 VNC 서버가 있어야 한다. 1.6.0에서 [서버 측 최적화기를 크게 다시 작성](https://guacamole.apache.org/releases/1.6.0/)했고 이를 `guac_display`로 공개했다.

### 단계별 해결 방식

| 단계 | 문제 | 해결 방식 | 근거 |
|---|---|---|---|
| 변경 감지 | 원본 프로토콜이 준 변경 영역이 실제보다 넓다 | 64x64 셀로 맞춘 뒤 이전 프레임과 메모리 비교하고, 셀마다 실제로 바뀐 사각형으로 좁힌다 | [display-plan.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-plan.c) |
| 스크롤·창 이동 | 같은 그림을 다시 보낸다 | 64x64 블록의 2차원 롤링 해시로 이전 프레임에서 같은 그림을 찾고, 메모리 비교로 확인한 뒤 `copy` 명령만 보낸다 | [display-plan-search.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-plan-search.c) |
| 단색 영역 | 이미지로 보내면 낭비다 | 한 가지 색인 셀은 사각형 그리기 명령으로 바꾼다 | [display-flush.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-flush.c) |
| 병합 | 작은 이미지가 많으면 부가 비용이 크다 | 512 px 격자 안에서 인접 작업을 합친다. 비용 추정상 이득이면 더 합친다. 격자 제한은 병렬 처리를 위해서다 | [display-plan-combine.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-plan-combine.c) |
| 형식 선택 | 글자와 영상에 맞는 형식이 다르다 | 영역별 갱신 빈도를 본다. 초당 3회 이상이고 PNG에 불리한 그림이면 WebP 또는 JPEG, 아니면 PNG. PNG 적합성은 옆 픽셀이 같은 비율로 판단한다 | [display-worker.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-worker.c) |
| 품질 조절 | 느린 회선 | 처리 지연 20→80 ms에 따라 품질을 90→30으로 낮춘다 | [display-worker.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-worker.c) |
| 병렬화 | 인코딩이 CPU를 많이 쓴다 | 연결의 display마다 CPU 수만큼 작업 스레드를 둔다 | [display.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display.c) |
| 흐름 제어 | 브라우저가 못 따라온다 | 브라우저가 그리기를 마친 뒤 `sync` 시각을 되돌려 보낸다. 서버는 왕복 시간을 뺀 처리 지연만큼 다음 프레임을 늦춘다(보정 상한 500 ms) | [user-handlers.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/user-handlers.c), [display-render-thread.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-render-thread.c) |
| 프레임 버리기 | 인코더가 바쁘다 | 새 프레임을 미루고 변경을 누적한다. 중간 상태는 전송되지 않는다 | [display-flush.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-flush.c) |
| 브라우저 | 이미지 디코딩 완료 순서가 뒤섞인다 | `createImageBitmap`으로 비동기 디코딩하고, 프레임의 모든 작업이 준비된 뒤 순서대로 그린다 | [Display.js](https://github.com/apache/guacamole-client/blob/ec7a4b46903a1c0867c3ab9d7eccd6c8d58955a1/guacamole-common-js/src/main/webapp/modules/Display.js) |
| 여러 뷰어 | 뷰어마다 인코딩하면 비용이 늘어난다 | 한 번 인코딩해 모두에게 보낸다. 지연은 **모든 사용자 중 최댓값**을 쓴다 | [client.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/client.c) |
| 늦은 참여 | 이전 화면이 없다 | 마지막 프레임 전체를 PNG로 먼저 보낸다 | [display.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display.c) |

정지 영역을 나중에 무손실로 다시 보내는 별도 단계는 읽은 코드에서 찾지 못했다. 느리게 다시 그려질 때 PNG가 선택되는 동작만 확인했다.

### 성능 수치

| 항목 | 값 | 조건 | 출처 종류 |
|---|---|---|---|
| 동시 연결 규모 | RDP 300개에서 CPU 85%, RAM 20% | 16코어·128 GB 서버. 버전·해상도·화면 내용 미기재 | [사용자 1건, 2025-07-29](https://go.mail-archive.com/user@guacamole.apache.org/msg14600.html) |
| 용량 계산 기준 | 동시 연결 25개당 1코어·2 GB | 메일에서 전해 들은 경험칙 | [커뮤니티 답변, 2025-09-20](https://go.mail-archive.com/user@guacamole.apache.org/msg14749.html) |
| 1.5.5 → 1.6.0 | VNC 20개가 문제없던 서버가 10개로도 부하가 큼. guacd 여러 개가 CPU 약 100% | AMD EPYC 7282, 로그상 프로세서 6개, 24 GB, Docker | [사용자 1건, 2025-09-03](https://www.mail-archive.com/user@guacamole.apache.org/msg14698.html) |
| 잠금 경합 | `guac_flag_wait_and_lock`이 하위 호출 포함 50.93% | 최소 재현 프로그램의 `perf` 결과 | [프로젝트, 2025-01-09](https://go.mail-archive.com/issues@guacamole.apache.org/msg10599.html) |
| 1.6.0 개선 전후 | **수치 없음** | 릴리스 노트는 대역폭 감소와 반응 개선을 말로만 설명한다 | [1.6.0 노트](https://guacamole.apache.org/releases/1.6.0/) |
| 지연 | 기존 노트 참조 | `remote_desktop_latency_comparisons.md` | - |
| fps·뷰어당 대역폭 | **수치 없음** | - | - |

### 코드에 고정된 값(측정값 아님)

| 값 | 설정 | 근거 |
|---|---|---|
| 셀 크기 | 64x64 | [display-priv.h](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-priv.h) |
| 최대 화면 / 작업 큐 | 8192x8192 / 최악의 프레임 8개 분량 | 같은 파일 |
| 지연 보정 상한 | 500 ms | 같은 파일 |
| 병합 격자 | 512 px | [display-plan.h](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-plan.h) |
| 손실 압축 기준 | 초당 3회 이상. JPEG는 4096 px 초과 | 같은 파일 |
| 손실 품질 | 30~90 | [display-worker.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-worker.c) |
| 프레임 묶음 시간 | 최소 10 ms, 최대 100 ms | [display-render-thread.c](https://github.com/apache/guacamole-server/blob/428b402331b80074d37c1c32056f4a6993365885/src/libguac/display-render-thread.c) |

### 한계
- 가장 느린 뷰어가 전체 품질과 속도를 낮춘다(코드에서 도출).
- 연결마다 CPU 수만큼 스레드가 생긴다. 앞의 300연결 사용자는 4,800개로 계산했고 스레드 제한을 제안했다. 답변자는 [영상 재생이 나빠질 수 있다](https://go.mail-archive.com/user@guacamole.apache.org/msg14749.html)고 했다.
- Windows 10/11 같은 개인용 Windows에 RDP로 접속하면 보통 사용자의 현재 화면을 함께 보는 방식이 아니다. "감시"에는 VNC 서버 설치가 필요할 가능성이 높다(추론, 이번에 1차 자료로 확인하지 않음).

### 자체 도구에 주는 교훈(추론)
- 바뀐 타일을 찾은 뒤 **병합 단계**를 넣는다. 512 px 격자 제한은 병합과 병렬 인코딩의 절충안으로 그대로 시험해 볼 만하다.
- 영역별 갱신 빈도로 형식을 고르면 별도의 "영상 모드" 판별 없이도 시작할 수 있다.
- 뷰어가 **그리기를 마친 뒤** 응답하게 해야 디코딩 지연까지 잡힌다.
- 뷰어 지연의 최댓값을 쓰지 말고 뷰어별로 분리한다. 계획 중인 타일별 버전 관리가 이 약점을 피한다.

---

## 2. noVNC

**개요.** 브라우저에서 동작하는 VNC 클라이언트다. 변경 감지와 인코딩은 연결된 VNC 서버가 맡는다.

### 단계별 해결 방식

| 단계 | 문제 | 해결 방식 | 근거 |
|---|---|---|---|
| 변경 감지·인코딩 | 해당 없음 | VNC 서버의 능력에 좌우된다. 클라이언트는 원하는 인코딩·품질을 알린다 | [rfb.js](https://github.com/novnc/noVNC/blob/20549ae8f89572fd1c5625a9bd8cb61beac3cfee/core/rfb.js) |
| 왕복 지연 | 매 프레임 요청하면 왕복 시간만큼 느리다 | ContinuousUpdates와 fence를 지원한다. 서버가 지원하지 않으면 갱신 하나가 끝날 때마다 다음을 요청한다 | [rfb.js](https://github.com/novnc/noVNC/blob/20549ae8f89572fd1c5625a9bd8cb61beac3cfee/core/rfb.js) |
| 흐름 제어 | 그리기 대기열이 계속 쌓인다 | 이전 프레임을 다 그릴 때까지 새 갱신 처리를 멈춘다. 그 결과 연결 자체에 역압이 걸린다 | [rfb.js](https://github.com/novnc/noVNC/blob/20549ae8f89572fd1c5625a9bd8cb61beac3cfee/core/rfb.js) |
| 그리기 순서 | 이미지 로딩은 비동기다 | 순서가 보장된 `_renderQ`에 넣고 앞 이미지가 끝나야 다음을 그린다 | [display.js](https://github.com/novnc/noVNC/blob/20549ae8f89572fd1c5625a9bd8cb61beac3cfee/core/display.js) |
| 화면 찢김 | 갱신 도중 화면이 보인다 | 보이지 않는 캔버스에 그린 뒤 바뀐 범위만 옮긴다 | [display.js](https://github.com/novnc/noVNC/blob/20549ae8f89572fd1c5625a9bd8cb61beac3cfee/core/display.js) |
| 이미지 디코딩 | JPEG·PNG | base64 데이터 URL과 `Image`를 쓴다. `createImageBitmap`은 쓰지 않는다 | [display.js](https://github.com/novnc/noVNC/blob/20549ae8f89572fd1c5625a9bd8cb61beac3cfee/core/display.js) |
| 영상 | 움직이는 화면 | WebCodecs `VideoDecoder`로 H.264를 디코딩한다. `optimizeForLatency`를 켠다 | [h264.js](https://github.com/novnc/noVNC/blob/20549ae8f89572fd1c5625a9bd8cb61beac3cfee/core/decoders/h264.js) |
| 여러 뷰어·늦은 참여 | - | VNC 서버가 처리한다 | - |

H.264는 [1.6.0에서 추가](https://github.com/novnc/noVNC/releases)됐고, 1.7.0은 그린 이미지 데이터를 바로 버려 메모리를 줄였다(수치는 공개되지 않음).

### 성능 수치

| 항목 | 값 | 조건 | 출처 종류 |
|---|---|---|---|
| 지연·대역폭 | 기존 노트 참조(TOMM 2021) | `remote_desktop_latency_comparisons.md` | 독립 |
| JPEG 재생 시간 | Firefox Nightly 12~16초, Firefox 142 14~19초, Chrome 139 10초 | 같은 녹화(`jpgspheres.js`) 1회 재생. 해상도 미기재. JPEG 디코더 시험이며 일반 사용 fps가 아님 | [Mozilla 버그 1986619, 보고자 1명](https://bugzilla.mozilla.org/show_bug.cgi?id=1986619) |
| 브라우저 메모리 | 전체 2,726 MB 중 이미지 2,084 MB | 위와 같은 버그. `img.src = ""`로 누수는 해결됐으나 속도는 그대로 | 같은 출처 |
| 1.6.0·1.7.0 개선 전후 | **수치 없음** | - | - |
| 다중 PC 확장 | **수치 없음** | - | - |

### 코드에 고정된 값(측정값 아님)

| 값 | 설정 | 근거 |
|---|---|---|
| 기본 품질 / 압축 | 6 / 2 (0~9) | [rfb.js](https://github.com/novnc/noVNC/blob/20549ae8f89572fd1c5625a9bd8cb61beac3cfee/core/rfb.js) |
| H.264 디코더 컨텍스트 | 최대 64개 | [h264.js](https://github.com/novnc/noVNC/blob/20549ae8f89572fd1c5625a9bd8cb61beac3cfee/core/decoders/h264.js) |

### 한계
- 속도의 상한은 VNC 서버가 정한다. 여러 PC를 한 화면에 모으는 기능은 코어에 없다.
- JPEG가 많을 때 브라우저의 디코딩과 메모리가 병목이 될 수 있다(위 Mozilla 버그 보고).

### 자체 도구에 주는 교훈(추론)
- base64와 `Image` 대신 바이너리 WebSocket 메시지와 `createImageBitmap`을 쓰고, 그린 뒤 `close()`로 바로 해제한다.
- "앞 프레임을 다 그릴 때까지 읽지 않기"는 단순하지만 서버가 오래된 데이터를 이미 보낸 뒤일 수 있다. 서버가 뷰어별 최신 타일만 보내는 방식이 더 낫다.

---

## 3. KasmVNC

**개요.** TigerVNC 계열 서버와 자체 noVNC 포크를 묶은 Linux용 웹 데스크톱이다. 기본 형태는 **자체 가상 X 서버**라서 이미 켜져 있는 실제 모니터 화면을 그대로 캡처하지 않는다. [`kasmxproxy`](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/unix/kasmxproxy/kasmxproxy.man)로 기존 X 디스플레이를 옮겨 올 수는 있으나 주 용도는 GPU 가속이다.

**Windows 대상:** 저장소에 `win/` 빌드가 있지만 자체 개발 문서가 ["Unsupported Windows build. Do not invest effort here."](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/CLAUDE.md#L40)라고 명시한다. [배포 파일](https://github.com/kasmtech/KasmVNC/releases)도 확인된 것은 Linux 배포판용이다. Kasm Workspaces 제품의 Windows 지원은 별도 구성요소의 기능이다.

### 단계별 해결 방식

| 단계 | 문제 | 해결 방식 | 근거 |
|---|---|---|---|
| 변경 감지 | X 서버가 알려 준 영역에 실제 변화가 없을 수 있다 | 64x64 블록을 이전 화면 사본과 줄 단위로 비교한다 | [ComparingUpdateTracker.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/ComparingUpdateTracker.cxx) |
| 스크롤 | 화면 대부분을 다시 보낸다 | 64픽셀 줄 조각을 XXH64로 찾아 복사 명령으로 바꾼다. 화면 25% 이상이 바뀔 때만 실행하며 **기본은 꺼짐** | [ComparingUpdateTracker.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/ComparingUpdateTracker.cxx), [ServerCore.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/ServerCore.cxx) |
| 형식 선택 | 글자·단색·사진이 섞인다 | 색 수를 센다. 1색은 단색, 2~256색은 무손실 색인 방식, 그보다 많으면 QOI·WebP·JPEG를 쓴다 | [EncodeManager.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/EncodeManager.cxx) |
| WebP가 느림 | 프레임 시간을 넘긴다 | WebP가 프레임 시간의 30%를 넘기면 그 프레임의 나머지는 JPEG로 바꾼다 | [EncodeManager.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/EncodeManager.cxx) |
| 품질 조절 | 자주 바뀌는 곳은 품질이 덜 중요하다 | 영역별 변경 빈도를 점수로 관리해 품질 범위 안에서 낮춘다 | [EncodeManager.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/EncodeManager.cxx) |
| 영상 모드 | 전체 화면 영상 | 5초 평균 변경 면적이 45%를 넘으면 전체를 하나로 묶고 해상도·품질을 낮춘다. 3초 뒤 해제한다 | [EncodeManager.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/EncodeManager.cxx) |
| 나중에 선명하게 | 정지 후에도 손실 흔적이 남는다 | 손실로 보낸 영역을 기록했다가 변화가 멈추면 여유 대역폭만큼 무손실로 다시 보낸다 | [VNCSConnectionST.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/VNCSConnectionST.cxx) |
| 병렬화 | CPU | 사각형별로 병렬 인코딩한다(TBB) | [EncodeManager.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/EncodeManager.cxx) |
| 흐름 제어 | 네트워크 대기열 | fence로 왕복 시간을 재고 혼잡 창을 조절한다. 혼잡하면 갱신을 건너뛰고 변경은 누적한다 | [Congestion.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/Congestion.cxx) |
| 브라우저 | 타일이 순서 없이 도착·디코딩된다 | 프레임 번호별로 모아 다 모이면 그린다. 대기 프레임은 최대 3개. QOI는 Web Worker에서 디코딩한다 | [display.js](https://github.com/kasmtech/noVNC/blob/fa18a555e4f75ee4254f5da1098e0b8ba57ce48d/core/display.js) |
| 여러 뷰어 | 같은 영역을 반복 인코딩한다 | 뷰어가 둘 이상이면 프레임마다 (형식, 좌표, 크기)를 키로 하는 캐시를 공유한다 | [EncCache.h](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/EncCache.h), [VNCServerST.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/VNCServerST.cxx) |

[1.4.0](https://github.com/kasmtech/KasmVNC/releases)은 서버 멀티스레딩 개선과 브라우저의 비동기 병렬 디코딩을, 1.5.0은 H.264·H.265·AV1 영상 스트리밍과 VAAPI·NVENC 가속을 추가했다.

### 성능 수치

| 항목 | 값 | 조건 | 출처 종류 |
|---|---|---|---|
| fps·대역폭·CPU | 기존 노트 참조(Kasm Performance) | `remote_desktop_latency_comparisons.md` | 프로젝트 |
| 서버 CPU | Xvnc 200% 초과 | Ubuntu 20.04, Docker. 해상도 미기재 | [사용자 1건, 2023-04-30](https://github.com/kasmtech/KasmVNC/issues/154) |
| 서버 CPU | 사용률 60~70% | Intel i5-10600, 화면이 움직일 때 | [사용자 1건, 2023-08-18](https://github.com/kasmtech/KasmVNC/issues/154) |
| 1.4.0 CPU 개선 전후 | **수치 없음** | "Significant reduction"이라는 표현뿐이다 | [릴리스 노트](https://github.com/kasmtech/KasmVNC/releases) |
| 종단 지연 / 뷰어 수 확장 | **수치 없음** | - | - |

### 코드에 고정된 값(측정값 아님)

| 값 | 설정 | 근거 |
|---|---|---|
| 비교 블록 | 64x64 | [ComparingUpdateTracker.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/ComparingUpdateTracker.cxx) |
| 최대 fps | 60 | [ServerCore.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/ServerCore.cxx) |
| 동적 품질 | 최소 7, 최대 8 (0~9) | 같은 파일 |
| 영상 모드 진입 / 해제 | 5초·45% / 3초 | 같은 파일 |
| 영상 최대 해상도 | 1920x1080 | 같은 파일 |
| 인코딩 사각형 최대 | 65,536 px, 폭 2,048 | [EncodeManager.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/EncodeManager.cxx) |
| 무손실 재전송 대기 | 80 ms + 프레임 2개 시간(60 fps면 약 113 ms) | [VNCSConnectionST.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/VNCSConnectionST.cxx) |
| 혼잡 창 | 시작 16 KiB, 최소 4 KiB, 최대 4 MiB | [Congestion.cxx](https://github.com/kasmtech/KasmVNC/blob/680256ead9d24b429529c22d63879bd96ead8e43/common/rfb/Congestion.cxx) |

### 한계
- 관리자는 영상이나 큰 움직임이 있으면 60 fps를 맞추려고 [쓸 수 있는 CPU를 모두 쓴다](https://github.com/kasmtech/KasmVNC/issues/154)고 설명했다. 해결책으로 압축 스레드 수를 줄이도록 안내했다.
- Windows PC 화면 감시에는 쓸 수 없다. GPL-2.0이라 코드를 가져오면 배포 시 의무가 따른다(법률 검토 필요).

### 자체 도구에 주는 교훈(추론)
- 우선 가져올 아이디어는 **정지 후 무손실 재전송**이다. 움직일 때는 가볍게, 멈추면 선명하게 만든다.
- 고정 품질 대신 "인코딩 시간 예산"을 두고 넘으면 빠른 형식으로 바꾼다.
- fps 상한과 스레드 상한을 처음부터 둔다. 감시 대상 PC에서는 화면 품질보다 CPU 점유가 먼저 문제가 된다.

---

## 4. Selkies

**개요.** 브라우저용 저지연 스트리밍 서버다. 2.3.0부터 웹 클라이언트를 포함한 Rust 단일 실행 파일이고, 기본 전송은 **WebSocket**이며 WebRTC는 선택이다. 캡처·인코딩은 저장소 안의 `crates/pixelflux`가 맡는다.

**Windows 대상:** [공식 문서](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/docs/windows.md)는 Windows 10/11 x64 스트리밍을 **실험 단계**라고 적었다. Windows.Graphics.Capture 또는 Desktop Duplication을 쓴다. 2.4.0 노트 초안은 [Windows에서 잰 시간이 없고](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.4.0.md) 시험은 Windows Server 2025에서만 했다고 밝힌다. [2.3.2 배포 목록](https://github.com/selkies-project/selkies/releases)에서 보인 파일에는 Windows 빌드가 없었으나 목록 일부만 확인했다.
따라서 기존 노트의 "Selkies는 Linux 전용일 수 있음"은 개발 브랜치 기준으로 더 이상 맞지 않는다.

### 단계별 해결 방식

| 단계 | 문제 | 해결 방식 | 근거 |
|---|---|---|---|
| 변경 감지(Linux) | 전체 비교 비용 | 전체 폭 8줄 띠마다 xxh3-64 해시를 낸다. 연속 10회 바뀐 구역은 30프레임 동안 해시를 생략하고 바뀐 것으로 본다. X Damage도 쓴다 | [pipeline.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/pixelflux/src/pipeline.rs), [software.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/pixelflux/src/encoders/software.rs) |
| 변경 감지(Windows) | 전체 비교 비용 | 운영체제가 주는 변경 영역(`DirtyRegions`, `GetFrameDirtyRects`)을 쓴다 | [wgc.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/pixelflux/src/windows/wgc.rs), [dda.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/pixelflux/src/windows/dda.rs) |
| 인코딩 | 넓은 움직임 | 기본은 H.264. H.265·VP8·VP9·AV1·JPEG도 있다. JPEG는 가로 띠로 나눠 병렬 인코딩한다 | [software.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/pixelflux/src/encoders/software.rs) |
| 나중에 선명하게 | 정지 화면의 압축 흔적 | 정지하면 높은 품질로 덧칠한다. 움직임 옆의 정지 블록도 16x16 단위로 따로 개선한다 | [2.3.0 노트](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.3.0.md) |
| 흐름 제어 | 밀린 화면이 지연으로 쌓인다 | 브라우저가 마지막 프레임과 바이트 수를 응답한다. 뷰어별 대기량에 상한을 두고 넘으면 버린다. 왕복 시간 증가로 비트레이트를 조절한다 | [link.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/selkies/src/ws/link.rs), [relay.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/selkies/src/ws/relay.rs) |
| 여러 뷰어 | 뷰어별 인코딩 비용 | 화면당 인코더 하나를 공유한다. 느린 뷰어는 자기 회선에 맞는 낮은 fps로 받는다 | [usage.md](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/docs/usage.md#L149) |
| 브라우저 | 메인 스레드 지연 | 워커에서 WebCodecs와 OffscreenCanvas를 쓴다. JPEG는 시작할 때 `ImageDecoder`와 `createImageBitmap`의 속도를 겨뤄 고른다 | [2.0.0 노트](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.0.0.md) |
| 늦게 온 띠 | 새 화면 위에 옛 화면이 덮인다 | 같은 줄에 더 새로운 띠가 이미 그려졌으면 버린다 | [selkies-ws-core.ts](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/web/selkies-web-core/selkies-ws-core.ts) |

### 성능 수치(모두 프로젝트 자체 측정)

| 항목 | 이전 → 이후 또는 값 | 조건 | 출처 |
|---|---|---|---|
| 화면 간 지연(glass-to-glass) | 중앙값 142 → 35 ms, p90 341 → 119 ms | 5 Mbit/s WebSocket 회선, 혼잡 제어 추가 | [2.1.0](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.1.0.md) |
| 대역폭 | CRF 25: 94.7 → CBR: 6.3 Mbit/s | 60 fps, 화면에 노이즈 띠 | [2.1.0](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.1.0.md) |
| 변화 → 프레임 생성 | p95 약 11 → 약 4 ms | XShm·DRI3 | [2.2.0](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.2.0.md) |
| 그리기 → 캡처 | 4.66/13.8 → 0.20/0.40 ms(중앙값/p95) | X11, x264, 60 fps | [2.3.0](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.3.0.md) |
| 영상 옆 글자 화질 | 32.4 → 41.5 dB(x264), 33.1 → 45.9 dB(NVENC H.264) | 1080p, 8 Mbit/s, RTX 3060 | [2.3.0](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.3.0.md) |
| 첫 화면 로딩 | 1.68 MB·2.83초 → 497 KB·0.94초 | 5 Mbit/s, 60 ms | [2.3.0](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.3.0.md) |
| 키 입력 → 화면 | Chrome 14.7 ms, 전용 클라이언트 13.5 ms | Linux·NVIDIA, 1280x720, 가상 60 Hz, 미출시 버전 | [2.4.0 초안](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.4.0.md) |
| 클라이언트 CPU·메모리 | Chrome 21.5%·582 MiB, 전용 5.6%·246 MiB | 위와 같음(CPU는 움직이는 화면 재생 시) | [2.4.0 초안](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.4.0.md) |
| 캡처·인코딩 시간(H.264) | XShm 5.24, NvFBC 2.51 ms/프레임 | 1080p, Tesla V100 | [pixelflux README](https://github.com/linuxserver/pixelflux/blob/05d4dd96ee43663c8e73b98919dd4ccb65d0e1ff/README.md) |
| 서버 CPU | 100% 미만(목표·주장) | 1080p 60 fps 소프트웨어 인코딩 | [design.md](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/docs/design.md) |
| Windows 대상 성능 | **수치 없음** | 프로젝트가 재지 않았다고 명시 | [2.4.0 초안](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/release-notes/2.4.0.md) |
| 뷰어 수·PC 수 확장 | **수치 없음** | - | - |

### 코드에 고정된 값(측정값 아님)

| 값 | 설정 | 근거 |
|---|---|---|
| 해시 띠 높이 | 8줄 | [pipeline.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/pixelflux/src/pipeline.rs) |
| JPEG 띠 | 최대 8개, 최소 높이 64줄 | [software.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/pixelflux/src/encoders/software.rs#L3106) |
| 기본 fps / CRF / 비트레이트 | 60 / 25 / 8000 kbps | [table.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/selkies/src/settings/table.rs) |
| JPEG 품질 | 허용 범위 1~100. 설정 설명의 초깃값 예시는 40 | [table.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/selkies/src/settings/table.rs#L1759) |
| 정지 후 고품질 JPEG | 90 | 같은 파일 |
| 허용 지연 누적 / 점검 주기 | 250 ms / 0.5초 | [link.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/selkies/src/ws/link.rs) |
| 회선 대기열 판정 | 최소 왕복 시간보다 40 ms 초과 | 같은 파일 |
| 뷰어 대기량 상한 | 스트림 2초 분량 또는 최소 4 MiB | [relay.rs](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/crates/selkies/src/ws/relay.rs) |

### 한계
- PC 한 대에 서버 하나를 두는 구조다. 여러 PC를 한 화면에 모으는 기능은 찾지 못했다.
- Windows 지원은 실험 단계다. MSI는 서명되지 않았고 로그인한 사용자가 있어야 한다([문서](https://github.com/selkies-project/selkies/blob/17df199f193b4cddeef04df7abb5f068927eaed6/docs/windows.md)).
- 최근 버전 변화가 매우 빠르다. 도입하면 버전을 고정하고 시험해야 한다(추론).

### 자체 도구에 주는 교훈(추론)
- **WebSocket만으로도 혼잡 제어가 핵심이다.** 2.1.0의 전후 수치는 전송 방식을 바꾸지 않고 대기열을 줄인 효과를 보여 준다.
- Windows에서는 운영체제가 준 변경 영역을 먼저 쓰고, 그 안에서만 타일을 비교한다.
- 계속 바뀌는 타일은 비교를 잠시 생략해 CPU를 줄인다.
- 캡처·인코딩 부분만 떼어 쓸 수 있는지 따로 검토할 만하다. 같은 Rust이고 MPL-2.0이다. 에이전트에 결합할 때의 난이도는 확인하지 않았다.

---

## 5. MeshCentral

**개요.** 서버, Windows·Linux·macOS 에이전트, 브라우저 UI를 갖춘 원격 관리 도구다. 이번 요구인 "Windows와 Linux PC를 브라우저에서 보기"에 가장 직접 맞는다.

### 단계별 해결 방식

| 단계 | 문제 | 해결 방식 | 근거 |
|---|---|---|---|
| 캡처(Windows) | - | GDI `BitBlt`로 매번 전체 화면을 가져온다. Desktop Duplication 코드는 주석 처리돼 있다 | [tile.cpp](https://github.com/Ylianst/MeshAgent/blob/0e6b4f7fea6c88ad1978206550d202a7f33741c5/meshcore/KVM/Windows/tile.cpp), [kvm.c](https://github.com/Ylianst/MeshAgent/blob/0e6b4f7fea6c88ad1978206550d202a7f33741c5/meshcore/KVM/Windows/kvm.c#L1480) |
| 캡처(Linux) | X11·Wayland 차이 | X11 공유 메모리 방식과 DRM·Wayland용 파일이 있다 | [Linux KVM 폴더](https://github.com/Ylianst/MeshAgent/tree/0e6b4f7fea6c88ad1978206550d202a7f33741c5/meshcore/KVM/Linux) |
| 변경 감지 | 전체 전송 | 32x32 타일별 CRC를 이전 값과 비교한다 | [tile.cpp](https://github.com/Ylianst/MeshAgent/blob/0e6b4f7fea6c88ad1978206550d202a7f33741c5/meshcore/KVM/Windows/tile.cpp) |
| 병합 | 작은 JPEG의 부가 비용 | 바뀐 타일을 오른쪽, 아래쪽으로 넓혀 큰 사각형 하나로 JPEG 인코딩한다 | [tile.cpp](https://github.com/Ylianst/MeshAgent/blob/0e6b4f7fea6c88ad1978206550d202a7f33741c5/meshcore/KVM/Windows/tile.cpp#L299) |
| 축소 | 썸네일에 원본은 낭비 | **에이전트에서** 축소한 뒤 비교·인코딩한다 | [tile.cpp](https://github.com/Ylianst/MeshAgent/blob/0e6b4f7fea6c88ad1978206550d202a7f33741c5/meshcore/KVM/Windows/tile.cpp) |
| 흐름 제어 | 보낼 길이 막힌다 | 전송 버퍼가 차면 캡처 반복을 멈춘다 | [kvm.c](https://github.com/Ylianst/MeshAgent/blob/0e6b4f7fea6c88ad1978206550d202a7f33741c5/meshcore/KVM/Windows/kvm.c) |
| 여러 뷰어(다중화 켬) | 느린 뷰어가 모두를 늦춘다 | 아래 설명 참조 | [meshdesktopmultiplex.js](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/meshdesktopmultiplex.js) |
| 브라우저 | 순서 | base64와 `Image`를 쓰고 순번대로 그린다 | [agent-desktop-0.0.2.js](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/public/scripts/agent-desktop-0.0.2.js) |
| 많은 PC | 동시 표시 | PC마다 별도 연결을 열고 축소·저품질·1초 간격을 요청한다. 한 번에 8대를 넘게 연결하면 확인 창을 띄운다 | [default.handlebars](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/views/default.handlebars#L1667) |

### 다중화 모듈의 동작(자체 설계와 가장 비슷한 부분)
[meshdesktopmultiplex.js](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/meshdesktopmultiplex.js)를 읽고 확인한 내용이다.
1. 화면을 16x16 칸으로 나누고, 칸마다 현재 보이는 이미지 번호를 저장한다.
2. 이미지는 연결 리스트에 도착 순서대로 둔다. 새 이미지에 **완전히 덮인** 이미지는 리스트에서 뺀다.
3. 뷰어마다 자기 위치를 갖고 자기 속도로 리스트를 따라간다. 느린 뷰어는 사라진 이미지를 자동으로 건너뛴다.
4. 늦게 들어온 뷰어는 리스트 처음부터 받으므로 지금 보이는 이미지만 받는다. 재인코딩도, 에이전트에 대한 추가 요청도 없다.
5. 에이전트에는 뷰어들의 요청 중 가장 높은 품질·배율과 가장 짧은 간격을 전달한다. 모든 뷰어가 밀릴 때만 에이전트 수신을 멈춘다.

개발자는 [2020-04-28 글](https://meshcentral2.blogspot.com/2020/04/meshcentral-desktop-multiplexor.html)에서 이전에는 가장 느린 브라우저가 나머지를 늦췄고, 이 모듈로 뷰어마다 흐름 제어를 갖게 됐다고 설명한다. 설정 설명은 그 대가로 [서버 메모리와 처리량이 늘어난다](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/meshcentral-config-schema.json#L722)고 적는다.
주의: 글의 설정 이름은 `desktopmultiplexor`지만 현재 스키마 이름은 `desktopMultiplex`다.

### 성능 수치

| 항목 | 값 | 조건 | 출처 종류 |
|---|---|---|---|
| WebSocket 압축 효과 | Windows 원격 화면에서 10~20% 감소 | 측정 방법 미기재 | [프로젝트 블로그, 2020-07-22](https://meshcentral2.blogspot.com/2020/07/meshcentral-compression-cost-savings.html) |
| 서버 규모 | 월 35달러 인스턴스에서 1만 대 이상 **관리** | 동시 화면 세션 수가 아님 | [프로젝트 블로그](https://meshcentral2.blogspot.com/2020/07/meshcentral-compression-cost-savings.html) |
| 다른 구현의 캡처 fps | 60+ fps | 제보자가 만든 DXGI 방식, 4K에서 작은 창 이동. **MeshCentral 수치가 아님** | [이슈 #2003, 사용자 1건, 2020-11-19](https://github.com/Ylianst/MeshCentral/issues/2003) |
| MeshCentral의 지연·fps | **수치 없음** | - | - |
| PC당 대역폭·에이전트 CPU | **수치 없음** | - | - |
| 다중화 전후 | **수치 없음** | 블로그는 말로만 설명 | - |

### 코드에 고정된 값(측정값 아님)

| 값 | 설정 | 근거 |
|---|---|---|
| 에이전트 타일 / 다중화 격자 | 32x32 / 16x16 | tile.cpp / meshdesktopmultiplex.js |
| 에이전트 기본 간격 | Windows 50 ms, Linux 100 ms | [Windows](https://github.com/Ylianst/MeshAgent/blob/0e6b4f7fea6c88ad1978206550d202a7f33741c5/meshcore/KVM/Windows/tile.cpp), [Linux](https://github.com/Ylianst/MeshAgent/blob/0e6b4f7fea6c88ad1978206550d202a7f33741c5/meshcore/KVM/Linux/linux_kvm.c) |
| 단일 화면 기본값 | JPEG 품질 50, 배율 100%, 100 ms | [agent-desktop](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/public/scripts/agent-desktop-0.0.2.js) |
| 여러 PC 화면 기본값 | 품질 20, 배율 12.5%(128/1024), 1000 ms, WebP 요청 | [default.handlebars](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/views/default.handlebars#L1667) |
| 뷰어 밀림 판정 | 전송 대기 5개 초과 | [meshdesktopmultiplex.js](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/meshdesktopmultiplex.js#L478) |

여러 PC 화면은 WebP를 요청하지만 읽은 에이전트의 KVM 폴더에서는 WebP 코드를 찾지 못했다. 실제로 어떤 형식이 전송되는지는 확인하지 못했다.

### 한계
- Windows 캡처가 느리다는 [이슈 #2003](https://github.com/Ylianst/MeshCentral/issues/2003)이 2020년에 열려 2025-08-20에 활동 부족으로 자동 종료됐다. 개선 방향으로 Desktop Duplication이 제안됐으나 읽은 코드에는 활성화돼 있지 않다.
- H.264 같은 영상 압축과 이동·스크롤 감지는 읽은 코드에서 찾지 못했다. 전체 화면 영상에는 불리하다(추론).
- 다중화 코드의 `obj.agent.sendQueue > 10`은 배열 길이가 아니라 배열 자체를 비교한다([385행](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/meshdesktopmultiplex.js#L385)). 의도한 제한이 동작하지 않을 수 있다(코드를 읽은 판단이며 실행해 확인하지 않음).

### 자체 도구에 주는 교훈(추론)
- 계획 중인 서버 구조가 실제 제품에서 쓰인다는 근거다. "완전히 덮인 이미지만 버리기"와 "이미지당 남은 칸 수 세기"는 병합된 큰 사각형을 보낼 때 필요한 처리다.
- 타일별 최신 버전 방식은 전송 단위가 고정 타일이면 단순하지만, 병합을 넣으면 MeshCentral처럼 이미지와 칸의 관계를 관리해야 한다.
- 썸네일 크기·간격·품질은 뷰어가 요청하고 에이전트가 적용한다. 같은 PC를 크게 보는 사람이 생기면 가장 높은 요청에 맞춘다.
- 캡처는 GDI보다 Windows의 변경 영역 API를 쓴다.

---

## 6. Veyon

**개요.** 교실 PC를 감시하는 도구다. 교사용 프로그램은 **브라우저가 아니라 설치형 Qt 앱**이다. 화면은 대상 PC의 VNC 서버에서 받는다. Windows는 UltraVNC, Linux X11은 x11vnc, Wayland는 [PipeWire 플러그인](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/plugins/vncserver/pipewire/README.md)을 쓴다. HTTP로 화면 이미지를 주는 [WebAPI 플러그인](https://github.com/veyon/veyon/tree/7b6c3325ad67f3917fd10b524f14e337b38902d2/plugins/webapi)도 있다.

### 단계별 해결 방식

| 단계 | 문제 | 해결 방식 | 근거 |
|---|---|---|---|
| 변경 감지 | - | VNC 서버에 맡긴다. Windows는 UltraVNC의 Desktop Duplication 옵션을 기본으로 켠다 | [UltraVncConfiguration.h](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/plugins/vncserver/ultravnc-builtin/UltraVncConfiguration.h#L13) |
| 갱신 속도 제한 | PC가 많으면 갱신도 많다 | **대상 PC 쪽 프록시**가 최소 간격 안에 온 증분 요청을 버린다 | [ComputerControlClient.cpp](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/server/src/ComputerControlClient.cpp) |
| 보기 상태별 설정 | 모두 같은 품질이면 낭비 | 감시·실시간·꺼짐 상태에 따라 간격과 품질을 바꾼다 | [ComputerControlInterface.cpp](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/core/src/ComputerControlInterface.cpp) |
| 인코딩 | 무선망 대역폭 | 최고 품질은 ZRLE 우선·JPEG 끔. 그 아래는 Tight와 JPEG를 쓴다 | [VncConnection.cpp](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/core/src/VncConnection.cpp#L915) |
| 축소 | 썸네일 표시 | **교사 PC에서** 원본 크기 화면을 받은 뒤 줄인다 | [VncConnection.cpp](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/core/src/VncConnection.cpp#L420) |
| WebAPI | 요청마다 인코딩하면 느리다 | 다음 요청 시점을 예측해 미리 인코딩한다 | [WebApiConnection.cpp](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/plugins/webapi/WebApiConnection.cpp) |
| 화면 방송(데모) | 여러 학생에게 전송 | 사용 대역폭에 따라 품질을 조절한다 | [4.8.0 발표](https://veyon.io/blog/2023/04/21/veyon-4-8-0-released/) |

[4.8.0(2023-04-21)](https://veyon.io/blog/2023/04/21/veyon-4-8-0-released/)에서 화질 설정과 Tight 인코딩이 들어왔다. 목적은 무선망의 대역폭 제약이며 전후 수치는 공개되지 않았다.

### 성능 수치

| 항목 | 값 | 조건 | 출처 종류 |
|---|---|---|---|
| 교사 PC 수신 대역폭 | 100 Mbps를 넘는 순간 발생 | 약 45대, 썸네일만. **4.8 이전**, 해상도 미기재. 평균이 아니라 순간 최대 | [사용자 1건, 2020-04-07](https://veyon.nodebb.com/post/2038) |
| 위 수치에 대한 개발자 평가 | 45대 감시에 받아들일 만한 양 | 간격을 늘려도 트래픽은 비례해 줄지 않는다고 설명 | [개발자 답변, 2020-04-17](https://veyon.nodebb.com/post/2038) |
| 간격 증가의 부작용 | 5000 ms를 넘기면 연결이 반복해서 끊김 | 같은 사용자 | [사용자 1건](https://veyon.nodebb.com/post/2038) |
| 연결 시간 | 약 10초 | Windows 10, i5, 8 GB, 기가비트망. 원인 미해결 | [사용자 1건, 2020-10-23](https://veyon.nodebb.com/post/2230) |
| 4.8 화질 설정 전후 | **수치 없음** | - | - |
| 화면 지연·fps·CPU | **수치 없음** | [2018년 지연 보고](https://veyon.nodebb.com/post/167)도 ms 값이 없음 | - |

### 코드에 고정된 값(측정값 아님)

| 값 | 설정 | 근거 |
|---|---|---|
| 감시 갱신 간격 | 1000 ms | [VeyonConfigurationProperties.h](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/core/src/VeyonConfigurationProperties.h#L97) |
| 감시 / 원격 접속 화질 | Medium / Highest | 같은 파일 |
| 꺼짐 상태 간격 | 5000 ms | [ComputerControlInterface.h](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/core/src/ComputerControlInterface.h) |
| JPEG 품질 단계 | High 7, Medium 5, Low 3, Lowest 0(Highest는 JPEG 끔) | [VncConnection.cpp](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/core/src/VncConnection.cpp#L915) |
| WebAPI 연결 상한 | 32 | [WebApiConfiguration.h](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/plugins/webapi/WebApiConfiguration.h#L15) |
| 데모 갱신 간격 | 50 ms | [DemoConfiguration.h](https://github.com/veyon/veyon/blob/7b6c3325ad67f3917fd10b524f14e337b38902d2/plugins/demo/DemoConfiguration.h#L13) |

### 한계
- 교사 화면이 브라우저가 아니다. WebAPI로 브라우저 화면을 만들 수는 있으나 이미지를 반복 요청하는 방식이고 기본 연결 상한이 32다.
- 원본 크기로 받으므로 화면이 작아도 대역폭이 그만큼 줄지 않는다(코드에서 도출).

### 자체 도구에 주는 교훈(추론)
- 간격만 늘려서는 부족하다. 간격이 길수록 바뀐 면적이 합쳐져 한 번의 전송이 커진다. **에이전트에서 해상도를 먼저 줄여야 한다.**
- 속도 제한은 받는 쪽이 아니라 대상 PC 쪽에 둔다.
- 화면에 보이지 않는 PC는 갱신을 거의 멈춘다.

---

## 7. 제품 간 비교

| 항목 | Guacamole | noVNC | KasmVNC | Selkies | MeshCentral | Veyon |
|---|---|---|---|---|---|---|
| 역할 | 게이트웨이 | 브라우저 클라이언트 | 서버+클라이언트 | 서버+클라이언트 | 서버+에이전트+웹 | 설치형 감시 앱 |
| 변경 감지 | 64x64 메모리 비교 | VNC 서버 | 64x64 메모리 비교 | 8줄 띠 해시, OS 변경 영역 | 32x32 CRC | VNC 서버 |
| 이동·스크롤 | 있음 | 서버가 보내면 처리 | 있음(기본 꺼짐) | 별도 기능 못 찾음 | 못 찾음 | VNC 서버 |
| 병합 | 512 px 격자 | - | 큰 사각형 | 띠 또는 전체 프레임 | 탐욕적 사각형 | VNC 서버 |
| 주 형식 | PNG·JPEG·WebP | 서버에 따름 | QOI·WebP·JPEG·색인, 영상 코덱 | H.264 등, JPEG | JPEG | ZRLE·Tight/JPEG |
| 정지 후 개선 | 못 찾음 | - | 무손실 재전송 | 고품질 덧칠 | 못 찾음 | 못 찾음 |
| 흐름 제어 | 그린 뒤 `sync` | 그릴 때까지 읽기 중단 | 왕복 시간 혼잡 창 | 응답+혼잡 제어 | 버퍼 차면 정지, 다중화 시 뷰어별 | 최소 갱신 간격 |
| 인코딩 공유 | 예 | - | 뷰어 2명 이상 캐시 | 예 | 다중화 켜면 예 | PC와 교사 간 연결 |
| 느린 뷰어 영향 | **전체가 느려짐** | - | 뷰어별 | 해당 뷰어만 | 다중화 켜면 해당 뷰어만 | 연결별 |
| 브라우저 디코딩 | createImageBitmap | Image, WebCodecs | Image·워커·WebCodecs | 워커+WebCodecs | Image | 해당 없음 |
| 여러 PC 한 화면 | 이번에 확인하지 않음 | 없음 | 확인하지 않음 | 못 찾음 | **있음** | **있음(앱)** |
| 축소 위치 | 확인하지 않음 | 브라우저 표시 | 영상 모드는 서버 | 확인하지 않음 | **에이전트** | 교사 PC |
| Windows 대상 | RDP/VNC 경유 | VNC 서버 필요 | **미지원** | 실험 단계 | 지원 | 지원 |
| Linux 대상 | VNC/xrdp 경유 | VNC 서버 필요 | 지원(가상 화면) | 지원 | 지원 | 지원 |

수치가 서로 다른 해상도·내용·회선에서 나왔으므로 제품 간 속도 순위는 만들지 않았다.

## 8. 자체 개발 대신 그대로 쓸 수 있는가

기준: "Windows PC A와 Linux PC B를 브라우저에서 보기". 적합성 판단은 추론이며 설치 시험은 하지 않았다.

| 후보 | 적합성 | 장점 | 걸리는 점 | 라이선스 |
|---|---|---|---|---|
| **MeshCentral** | **가장 높음** | 두 OS 에이전트, 브라우저 UI, 여러 PC 화면, 보기 전용 권한이 모두 있다 | Windows 캡처가 GDI 방식. 공개 성능 수치 없음. 원격 제어·관리 기능까지 있어 권한을 좁혀야 한다 | Apache-2.0 |
| **Selkies** | 중간 | 가장 적극적인 지연 최적화, 보기 전용 공유 링크, Rust | Windows는 실험 단계. PC마다 서버와 주소가 따로 있어 목록 화면을 만들어야 한다 | MPL-2.0. GPL 인코더 포함 여부 확인 필요 |
| **Guacamole + VNC 서버** | 중간 | 성숙한 게이트웨이, 접속 관리 | PC마다 VNC 서버 설치·보안 필요. 서버가 다시 인코딩한다 | Apache-2.0. VNC 서버는 별도 |
| noVNC + VNC 서버 | 중간 | 가장 단순한 구성 | PC마다 VNC 서버와 WebSocket 중계 필요. 성능은 서버에 달림 | MPL-2.0. VNC 서버는 별도 |
| Veyon | 낮음 | 다수 PC 감시에 특화, 두 OS 지원 | 브라우저 뷰어 없음 | GPL-2.0 |
| KasmVNC | 맞지 않음 | Linux 웹 데스크톱으로는 강함 | Windows 미지원. 기본이 가상 화면 | GPL-2.0 |

### 권고(추론)
1. **개발 전에 MeshCentral을 실제 PC A·B에 설치해 기준선을 잰다.** `desktopMultiplex`를 켠 상태와 끈 상태를 모두 잰다. 지연, 에이전트 CPU, PC당 대역폭이 요구에 맞으면 직접 만들 이유가 크게 줄어든다.
2. Windows 화면이 느린 것만 문제라면 Selkies의 Windows 지원을 함께 시험한다.
3. 직접 만든다면 우선순위는 다음과 같다.
   1. OS 변경 영역 → 64x64 비교 → 인접 타일 병합
   2. PC당 한 번 인코딩하고 뷰어별 최신 상태만 전송
   3. 그리기 완료 응답을 이용한 뷰어별 전송량 제한
   4. 썸네일은 에이전트에서 축소하고 약 1초 간격
   5. 정지 후 고품질 재전송
   6. 스크롤 감지와 H.264는 실측에서 필요할 때 추가

## 9. 확인하지 못한 것
- GitHub API가 이 환경에서 막혀 이슈 전체를 체계적으로 검색하지 못했다. 일부 이슈와 릴리스 페이지만 읽었다. "수치 없음"은 찾은 범위 안의 결론이다.
- Guacamole [1.5.5 → 1.6.0 부하 보고](https://www.mail-archive.com/user@guacamole.apache.org/msg14698.html)의 원인과 수정 여부는 확인하지 못했다. 앞의 잠금 경합 분석과 같은 문제인지도 알 수 없다.
- Veyon에 포함된 UltraVNC·x11vnc 하위 모듈의 내부 감지 방식은 읽지 않았다.
- MeshCentral 여러 PC 화면이 실제로 보내는 이미지 형식과 다중화를 끈 상태([1:1 중계](https://github.com/Ylianst/MeshCentral/blob/2b4174642ecd03538a9b901fa440f3b014e03906/webserver.js#L7827))에서 뷰어마다 따로 인코딩하는지는 실행해 확인하지 않았다.
- 릴리스 페이지 일부는 연도가 표시되지 않아 연도를 적지 않았다.
- 라이선스 항목은 저장소 표기를 옮긴 것이며 법률 검토가 아니다.
