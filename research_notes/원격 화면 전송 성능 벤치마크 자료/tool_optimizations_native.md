# RustDesk, Sunshine/Moonlight, Parsec: 네이티브 원격 화면 도구의 속도 최적화 기법과 수치

조사일: 2026-12-28. 목적: Rust 에이전트(Windows, Linux) + 브라우저 뷰어로 보기 전용 원격 모니터링을 직접 만들 때 참고할 기법과 수치를 정리한다.

**읽는 법**
- **[코드]** 공개 소스를 직접 읽음. 링크는 읽은 커밋에 고정했다. **[독립]** 제3자 측정. **[벤더]** 제조사 주장. **[사용자]** 한 사람의 보고. **[추론]** 이 문서 작성자의 판단이며 출처가 없다.
- 코드를 읽었을 뿐 빌드하거나 실행해 재지 않았다. 따라서 코드 근거는 "그렇게 동작하도록 작성되어 있다"는 뜻이지 "그만큼 빠르다"는 뜻이 아니다.
- GitHub 이슈·PR과 웹 글의 수치는 웹 도구가 요약한 본문에서 옮겼다. 보고서에 핵심 수치로 쓰려면 링크 원문을 한 번 더 확인한다.
- 이미 `remote_desktop_latency_comparisons.md`에 있는 지연 수치는 반복하지 않고 "기존 문서 참조"로 적었다.

**읽은 소스**

| 저장소 | 커밋 | 날짜 |
|---|---|---|
| rustdesk/rustdesk (master, `Cargo.toml` 버전 1.5.5) | `8cf2266` | 2026-12-27 |
| rustdesk/hwcodec | `ec38eba` | 2026-10-21 |
| rustdesk/hbb_common | `4aa4ed2` | 2026-11-27 |
| LizardByte/Sunshine (master) | `a8168c2` | 2026-12-27 |
| moonlight-stream/moonlight-common-c | `44e770a` | 2026-12-27 |
| moonlight-stream/moonlight-qt | `9d8665a` | 2026-12-27 |

---

## 0. 핵심 요약

### Takeaway
세 제품이 빠른 이유는 네 가지로 모인다. (1) 화면을 GPU 메모리에 둔 채 하드웨어 인코더에 넘긴다. (2) B 프레임, 선행 분석, 주기적 키프레임을 없앤다. (3) 밀린 프레임을 쌓지 않고 버린다. (4) 네트워크 대기열이 생기기 전이나 생긴 직후에 보내는 양을 조절한다. 다만 (4)는 제품마다 다르다. RustDesk와 Parsec은 비트레이트를 자동 조절하지만 Sunshine/Moonlight는 고정 비트레이트에 오류 정정(FEC)을 더한다.

우리 구상(브라우저, WebSocket, 여러 명이 봄)에 구조가 가장 가까운 것은 RustDesk다. 순서가 보장되는 스트림으로 영상을 보내고, 한 번 인코딩한 결과를 모든 뷰어가 나눠 쓰기 때문이다.

### 기존 문서에서 "미확인"이던 RustDesk 항목의 답

| 질문 | 확인 결과 |
|---|---|
| 화면 캡처 | Windows는 DXGI Desktop Duplication, 실패하면 GDI. Linux는 X11 공유 메모리(XCB SHM), Wayland는 PipeWire. DRM/KMS 경로도 있다 |
| 기본 코덱 | 자동 선택: H265 > H264(하드웨어 인코더가 있고 모든 뷰어가 디코딩 가능할 때) > AV1(자체 속도 시험 통과 시) > VP9. 메모리 4 GB 이하이고 앞의 결과가 VP9나 AV1이면 VP8 |
| P2P 전송 | TCP 홀펀칭, UDP 홀펀칭 + KCP, IPv6 UDP + KCP, WebRTC 데이터 채널을 경쟁시키고 안 되면 중계 서버 |
| GitHub 성능 이슈 | 1.4절과 1.6절 참조 |

또한 기존 문서가 최소 자동 fps의 근거로 든 PR #14294는 **병합되지 않고 2026-09-19에 닫혔다** ([PR #14294](https://github.com/rustdesk/rustdesk/pull/14294)). 현재 동작의 근거로 쓰면 안 된다. 현재 값은 1.5절 표에 있다.

---

## 1. RustDesk

### 1.1 개요
오픈 소스 원격 제어 도구(Rust 코어 + Flutter UI)다. 연결 환경이 나쁜 인터넷에서도 되는 것을 우선한 설계다. 영상은 항상 신뢰성 있는 순서 보장 스트림에 실리므로 유실된 프레임을 건너뛰는 방식은 쓰지 않는다.

### 1.2 단계별 기법 (Cited Findings, 모두 [코드])

| 단계 | 문제 | 해결 방법 | 근거 |
|---|---|---|---|
| 캡처 (Windows) | 화면을 CPU로 복사하면 느리다 | DXGI Desktop Duplication을 쓴다. 인코더가 텍스처를 받을 수 있으면 `ID3D11Texture2D`를 그대로 넘겨 CPU 복사가 없다 | [dxgi/mod.rs L608-722](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/dxgi/mod.rs#L608-L722) |
| 캡처 (소프트웨어 코덱) | 텍스처를 못 받는 인코더 | 스테이징 텍스처로 복사한 뒤 CPU에서 읽는다. 즉 이 경로는 무복사가 아니다 | [dxgi/mod.rs L488-529](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/dxgi/mod.rs#L488-L529) |
| 캡처 실패 대응 | 드라이버나 화면 전환으로 DXGI가 끊긴다 | 10초에 3번까지 재시작하고, 그래도 안 되면 GDI로 전환한다 | [video_service.rs L70-74](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_service.rs#L70-L74), [L912-918](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_service.rs#L912-L918) |
| 캡처 (Linux X11) | X 서버와의 복사 비용 | XCB SHM 공유 메모리로 화면 전체를 읽는다 | [x11/capturer.rs L79-100](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/x11/capturer.rs#L79-L100) |
| 캡처 (Linux Wayland) | 소비가 느리면 프레임이 쌓인다 | PipeWire + GStreamer `appsink`를 `drop=true`, `max-buffers=1`로 두어 최신 1장만 남긴다 | [wayland/pipewire.rs L306-318](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/wayland/pipewire.rs#L306-L318) |
| 변화 없는 화면 건너뛰기 | 같은 화면을 다시 인코딩하는 낭비 | DXGI는 `LastPresentTime == 0`이면 건너뛴다. CPU 경로는 직전 프레임과 **전체 바이트를 비교**한다. 변경 영역(dirty rect)은 주석에만 있고 쓰지 않으며, 타일 분할도 없다 | [dxgi/mod.rs L458-485](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/dxgi/mod.rs#L458-L485), [common/mod.rs L122-130](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/mod.rs#L122-L130) |
| 코덱 선택 | 기기마다 성능이 다르다 | 0절의 자동 규칙. AV1은 1080p 10장 시험에서 키프레임 90 ms 미만, 일반 프레임 30 ms 미만이어야 쓴다 | [codec.rs L271-311](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/codec.rs#L271-L311), [L1040-1157](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/codec.rs#L1040-L1157) |
| 하드웨어 인코딩 | 인코더 내부 대기 | B 프레임 0, 저지연 플래그, 사실상 무한 GOP, CBR. NVENC `delay=0`, QSV·VAAPI `async_depth=1` | [hwcodec util.cpp L20-103](https://github.com/rustdesk/hwcodec/blob/ec38ebaf2454269d4c5668a57e3813c6e5541be7/cpp/common/util.cpp#L20-L103) |
| GPU 직결 (Windows만) | RGB→NV12 변환과 복사 | BGRA→NV12 변환도 GPU에서 한다. H264/H265 전용 | [ffmpeg_vram_encode.cpp L308-421](https://github.com/rustdesk/hwcodec/blob/ec38ebaf2454269d4c5668a57e3813c6e5541be7/cpp/ffmpeg_vram/ffmpeg_vram_encode.cpp#L308-L421) |
| 소프트웨어 인코딩 | CPU 부하 | VP9: CBR, 키프레임 자동 삽입 끔, `cpuused` 7, `row-mt` 1, 실시간 모드. AV1: 지연 프레임 0, 화면 콘텐츠 모드와 팔레트 켬 | [vpxcodec.rs L70-170](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/vpxcodec.rs#L70-L170), [aom.rs L95-201](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/aom.rs#L95-L201) |
| 스레드 수 | 피제어 PC의 작업을 방해 | 유휴 CPU를 보고 정하고 코어의 절반을 넘지 않는다 | [codec.rs L973-1031](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/codec.rs#L973-L1031) |
| 글자 선명도 | 4:2:0에서 색 글자가 번진다 | 4:4:4는 VP9와 AV1에서만, 모든 뷰어가 원하고 지원할 때 쓴다. 하드웨어 경로는 지원하지 않는다. 기본은 4:2:0 | [codec.rs L403-420](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/codec.rs#L403-L420) |
| 정지 화면 화질 | 낮은 비트레이트에서 정지 화면이 흐릿하게 남는다 | "static refresh": 화면이 멈추고 100 ms 뒤부터 마지막 프레임을 다시 인코딩해 화질을 올린다. 반복 횟수는 코덱별 표 | [static_refresh.rs L31-53](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_service/static_refresh.rs#L31-L53) |
| 대기열 방지 (호스트) | 네트워크가 느리면 프레임이 쌓인다 | 한 장을 보낸 뒤 모든 뷰어가 가져갈 때까지(최대 3초) 다음 캡처를 미룬다 | [video_service.rs L1013-1025](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_service.rs#L1013-L1025) |
| 대기열 측정 | 왕복 지연과 대기열 지연을 구분해야 한다 | 1초마다 측정 신호를 **영상과 같은 스트림**에 실어 앞에 쌓인 대기열까지 잰다. 최근 20개 표본의 최솟값을 기준선으로 빼서 초과분만 본다 | [video_qos.rs L8-48](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_qos.rs#L8-L48), [L842-882](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_qos.rs#L842-L882) |
| 속도 조절 | 혼잡 시 멈춤 | 비트레이트를 먼저 낮추고 fps는 그다음에 낮춘다. 초과 지연 1초 이상이면 fps를 즉시 절반으로 줄인다. 화면이 움직일 때만 비트레이트를 올린다 | [video_qos.rs L224-248](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_qos.rs#L224-L248), [L731-815](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_qos.rs#L731-L815) |
| 연결 | NAT 통과와 연결 시간 | 여러 직결 방식을 동시에 시도하고 중계는 늦게 출발시킨다 | [client.rs L1405-1577](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/client.rs#L1405-L1577), [L632-651](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/client.rs#L632-L651) |
| UDP 전송 | TCP의 손실 회복이 느리다 | KCP 터보 설정, 기본값은 혼잡 창 없음(`nc=1`). `allow-kcp-cc`로 켤 수 있다. 읽은 범위에 FEC는 없다 | [kcp_stream.rs](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/kcp_stream.rs), [common.rs L2773-2782](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/common.rs#L2773-L2782) |
| WebRTC 데이터 채널 | SCTP 기본값이 느리다 | 자체 수정판으로 혼잡 창을 끄고 재전송 대기를 줄였다. 주석: 기본 1초 하한이면 RTT 24~64 ms 회선에서 손실 1회에 1~3초가 든다 | [Cargo.toml L249-275](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/Cargo.toml#L249-L275) |
| 뷰어 디코딩 | 디코딩이 느리면 밀린다 | 디코딩 속도의 90%(직결) 또는 80%(중계)를 호스트에 fps 상한으로 알린다. 대기열이 크면 비우고 키프레임을 요청한다 | [io_loop.rs L1606-1720](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/client/io_loop.rs#L1606-L1720) |
| 여러 뷰어 | 뷰어 수만큼 인코딩하면 비싸다 | **인코딩 1회를 공유**한다. 메시지 하나를 `Arc`로 모든 구독자에게 보낸다 | [service.rs L231-243](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/service.rs#L231-L243) |
| 새 뷰어 참여 | 중간부터는 디코딩할 수 없다 | 새 구독자가 오면 캡처·인코더를 다시 만들어 키프레임을 보낸다 | [video_service.rs L1326-1333](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_service.rs#L1326-L1333) |

여러 뷰어가 있을 때 코덱은 모두가 지원하는 것으로 제한되고 ([codec.rs L193-269](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/codec.rs#L193-L269)), fps는 가장 느린 뷰어에 맞춰진다 ([video_qos.rs](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_qos.rs)).

### 1.3 측정 수치: 속도 조절 개선 전후

PR #16082(2026-09-09 병합). **실제 네트워크 측정이 아니라 조절기 시뮬레이션이다.** fps는 조절기가 정한 목표값이고, 180초 실행을 시드 1~20으로 반복했다. 작성자는 매개변수가 "educated guesses"라고 적었다 ([PR #16082](https://github.com/rustdesk/rustdesk/pull/16082)).

| 시나리오 | 평균 fps (전 → 후) | 하위 10% fps | 대기열 p95 |
|---|---|---|---|
| 가정 Wi-Fi, 30 fps, CBR | 22.6 → 29.1 | 2 → 16 | 389 → 316 ms |
| 가정 Wi-Fi, 60 fps | 30.6 → 58.1 | 1 → 33 | 345 → 299 ms |
| 사무 화면 | 24.1 → 29.4 | 3 → 27 | 4 → 4 ms |
| 대륙 간 RTT 250 ms | 29.9 → 30.0 | 19 → 30 | 7 → 7 ms |
| 대역폭 8 → 2.5 Mbps 급감, CBR | 23.1 → 28.4 | 1 → 24 | 4,978 → 1,933 ms |
| 대역폭 급감, 하드웨어 인코더 | 24.4 → 29.1 | 10 → 26 | 448 → **704 ms (악화)** |
| 대역폭 급감, 하드웨어, 비트레이트 조절 끔 | 24.2 → 25.3 | 10 → 11 | 438 → **1,333 ms (악화)** |
| 모바일 버퍼블로트 6 Mbps | 24.1 → 29.9 | 1 → 30 | 757 → 452 ms |

같은 PR에서 RTT 250 ms 회선의 시작 구간은 목표 fps의 90%에 닿는 시간이 26초 → 5.3초로 줄었다.

### 1.4 측정 수치: 자원, 대역폭, 지연

| 항목 | 값 | 조건 | 유형 |
|---|---|---|---|
| CPU (호스트) | `--server` 120~150% (100% = 논리 코어 1개), 약 29~30 fps | 4K60 두 대, Xeon E5-2667 v4, RX 6600, Debian 13 GNOME Wayland, h264_vaapi, v1.5.0/1.5.1, 2026-11 | [사용자] [#16807](https://github.com/rustdesk/rustdesk/issues/16807) |
| 위 CPU의 구성 | libc 65.67%, librustdesk 21.30%, 커널 9.95% | 같은 보고의 perf 결과 | [사용자] 같은 이슈 |
| CPU (대기 중) | i5-13600KF에서 코어의 약 60%, 저사양 노트북에서 코어 1개 전부 | XAUTHORITY가 없어 갱신마다 셸을 최대 240번 실행. 2026-08-27 수정, 수정 후 수치 없음 | [사용자] [#15952](https://github.com/rustdesk/rustdesk/issues/15952) |
| CPU (뷰어) | 800~1200%, NVDEC 5~10% | v1.4.9, Ubuntu 22.04. 원인 미확인 | [사용자] [#15740](https://github.com/rustdesk/rustdesk/issues/15740) |
| 메모리 (호스트 대기) | 자식 프로세스 924.7 MiB, 전체 약 1.04 GiB | v1.5.0, Windows 11, Ryzen 7 7700. 원인 미확인 | [사용자] [#16677](https://github.com/rustdesk/rustdesk/issues/16677) |
| 메모리 (뷰어) | 6 GB 초과, fps 18로 하락. 1.2.3-2에서는 약 800 MB | v1.2.4, iMac i5/8 GB, 1440p 60 fps. 디코딩이 느려 대기열이 쌓임. PR #8137로 수정 | [사용자] [#8136](https://github.com/rustdesk/rustdesk/issues/8136) |
| 대역폭 (스크롤 + 창 전환) | H265 1,106 / VP9 1,035 / AV1 350 kbps | Apple M2, macOS 27.2.1, 1080p30, 75초. 개발자 재현 시험 | [벤더] [#17271](https://github.com/rustdesk/rustdesk/issues/17271) |
| 대역폭 (연속 스크롤) | H265 1,102 (30 fps) / VP9 1,176 (**약 9 fps**) / AV1 583 kbps | 위와 같음 | [벤더] 같은 이슈 |
| 대역폭 (노이즈 영상) | H265 1,603 / VP9 393 / AV1 320 kbps | 위와 같음 | [벤더] 같은 이슈 |
| 대역폭 (만델브로트) | H265 1,571 / VP9 1,041 / AV1 4,070 kbps | 위와 같음 | [벤더] 같은 이슈 |
| 가장 큰 프레임 | H265 428 / VP9 408 / AV1 238 KB | 위와 같음 | [벤더] 같은 이슈 |
| 비트레이트 폭주 | 평균 13.3 Mbps (VP9·AV1은 약 1.1 Mbps) | v1.5.3, macOS hevc_videotoolbox, 약 31분. 개발자는 재현 못 함 | [사용자] 같은 이슈 |
| 단계별 지연 (캡처, 인코딩, 네트워크, 디코딩) | **수치 없음** | 방법이 적힌 측정을 찾지 못함 | - |
| 종단 지연 | 새 수치 없음 | 기존 문서의 블로그 수치(출처 품질 낮음)만 있음 | - |

### 1.5 코드에 고정된 값 (설정이며 측정이 아님)

| 항목 | 값 | 근거 |
|---|---|---|
| fps 기본 상한 / 시작 / 자동 최소 / 최소 / 최대 | 30 / 15 / 5 / 1 / 120 | [video_qos.rs L51-67](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_qos.rs#L51-L67) |
| 혼잡 판단 기준 | 기준선보다 150 ms 초과가 3회 연속, 1,000 ms 이상이면 즉시 | [video_qos.rs](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_qos.rs) |
| 비트레이트 조정 주기 | 3초 | [video_qos.rs L51-67](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_qos.rs#L51-L67) |
| 지연 측정 주기 | 1초 | [connection.rs L1299-1318](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/connection.rs#L1299-L1318) |
| 기준 비트레이트 | 720p 1,000 / 1080p 2,073 / 1440p 3,000 / 4K 5,000 / 8K 12,000 kbps | [codec.rs L929-944](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/codec.rs#L929-L944) |
| 화질 배수 | 최고 1.5 / 균형(기본) 0.67 / 속도 0.5 | [codec.rs L893-895](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/codec.rs#L893-L895) |
| 하드웨어 코덱 배수 | H264 ×2.0(비트레이트가 높으면 1에 가까워짐), H265 ×1.5 | [hwcodec.rs L258-283](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/hwcodec.rs#L258-L283) |
| 하드웨어 인코더 fps | 30 | [hwcodec.rs L32](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/hwcodec.rs#L32) |
| 프레임 수신 대기 상한 | 3,000 ms | [video_service.rs L1013-1025](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_service.rs#L1013-L1025) |
| 영상 전송 / 세션 제한 시간 | 12초 / 30초 | [connection.rs L538-544](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/connection.rs#L538-L544) |
| 뷰어 영상 대기열 | 120프레임, 넘치면 가장 오래된 것을 버리고 새로 고침 요청 | [client.rs L114](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/client.rs#L114), [io_loop.rs L1788-1794](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/client/io_loop.rs#L1788-L1794) |
| 중계 전환 대기 | 2,500 ms | [client.rs L636](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/client.rs#L636) |
| 키프레임 간격 | 사실상 없음, 녹화 중에만 240프레임 | [video_service.rs L1119](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_service.rs#L1119) |

참고로 PR #14294에 적힌 "변경 전" 균형 화질의 실제 설정값은 1080p H264 2,778, H265 2,083, AV1 1,389 kbps이고 4K H264 4,777 kbps다 ([PR #14294](https://github.com/rustdesk/rustdesk/pull/14294)).

### 1.6 한계와 알려진 문제
- **느린 뷰어 한 명이 전체를 늦춘다.** 모든 뷰어가 프레임을 가져가야 다음 캡처로 간다(최대 3초). [코드] [L1013-1025](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_service.rs#L1013-L1025)
- 하드웨어 인코더에 30 fps를 고정으로 넣어 60 fps 세션도 이 경로에서는 30에 묶인다는 PR이 조사 시점에 열려 있었다 ([PR #16255](https://github.com/rustdesk/rustdesk/pull/16255)).
- VAAPI는 실행 중 비트레이트 변경을 지원하지 않는다. [코드] [hwcodec.rs L196-198](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/libs/scrap/src/common/hwcodec.rs#L196-L198)
- GOP를 "무한"으로 두려고 넣은 값이 -1로 해석되어 NVENC가 느려진 적이 있다. 2024-05-31 수정 ([PR #8220](https://github.com/rustdesk/rustdesk/pull/8220)).
- 비트레이트 상한을 지키지 않는 인코더가 있다. VideoToolbox는 목표 777 kbps에서 약 1,070 kbps를 유지했고, `rc_max_rate`를 넣자 547 kbps가 됐다 ([#17271](https://github.com/rustdesk/rustdesk/issues/17271)).

### 1.7 자체 제작에 주는 교훈 (전부 [추론])
1. **측정 신호를 영상과 같은 WebSocket에 싣고 기준선을 빼는 방식은 그대로 쓸 수 있다.** 브라우저에서는 TCP 내부 상태를 볼 수 없으므로 특히 유용하다.
2. **"보낸 프레임이 확인되기 전에는 다음 것을 보내지 않는다"도 옮길 수 있다.** 단, 뷰어별로 따로 적용해야 한다. 여러 명이 보는 모니터링에서 RustDesk식 전체 대기는 부적합하다.
3. **인코딩은 한 번, 전송은 여러 번.** `Arc`로 같은 버퍼를 나누고 느린 뷰어는 타일을 합쳐 최신 상태만 보낸다.
4. **변경 영역은 우리가 앞설 수 있는 부분이다.** RustDesk는 dirty rect를 쓰지 않고 전체를 비교한다. #16807에서 CPU의 65%가 libc였던 점은 메모리 복사·비교가 병목일 가능성을 보여 주지만, 원인이 확정된 것은 아니다.
5. **정지하면 화질을 올린다.** 움직일 때는 거친 JPEG, 멈추면 고화질이나 무손실 타일로 다시 보내면 같은 효과를 얻는다.
6. H.264로 넘어간다면 콘텐츠에 따라 코덱 순위가 바뀐다. 스크롤에서는 AV1이 가장 작았지만 만델브로트에서는 가장 컸다.

---

## 2. Sunshine / Moonlight

### 2.1 개요
Sunshine은 호스트, Moonlight는 클라이언트다. NVIDIA GameStream 프로토콜을 잇는 오픈 소스 게임 스트리밍 도구다. RustDesk와 반대로 대역폭이 충분하고 안정적이라고 보고, 비트레이트를 고정한 채 지연을 줄이는 데 집중한다.

### 2.2 단계별 기법 (Cited Findings, 따로 적지 않으면 [코드])

| 단계 | 문제 | 해결 방법 | 근거 |
|---|---|---|---|
| 캡처 (Windows) | CPU 복사 | Desktop Duplication으로 받은 텍스처를 GPU 안에서만 복사해 인코더와 공유한다. 엄밀히는 무복사가 아니라 "GPU 내 복사"다 | [display_vram.cpp L1387-1475](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/platform/windows/display_vram.cpp#L1387-L1475), [L1989-1998](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/platform/windows/display_vram.cpp#L1989-L1998) |
| 캡처 (Linux) | 환경마다 방식이 다르다 | NvFBC, wlroots, KMS, KWin, 포털, X11을 지원. 문서는 NvFBC를 NVIDIA에서 대체로 가장 빠르고 X11을 가장 느리고 CPU를 많이 쓴다고 설명한다 | [configuration.md L2701](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/docs/configuration.md#L2701) |
| 변화 없는 화면 | 불필요한 작업 | 마우스와 화면 모두 갱신이 없으면 건너뛴다. 너무 오래 멈추면 최소 fps로 마지막 프레임을 다시 보낸다 | [display_vram.cpp L1387-1475](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/platform/windows/display_vram.cpp#L1387-L1475), [video.cpp L2821-2873](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/video.cpp#L2821-L2873) |
| 캡처 간격 | 타이머 오차로 프레임이 쌓인다 | 프레임 시각에 맞춰 간격을 정한다. 주석: 요청 fps보다 낮출 수만 있고, 높이면 클라이언트에 프레임이 쌓일 수 있다 | [display_base.cpp L226-369](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/platform/windows/display_base.cpp#L226-L369) |
| 인코딩 (NVENC) | 인코더 내부 대기 | 초저지연 튜닝, B 프레임 없음, 재정렬 지연 0, 선행 분석 없음, 무한 GOP | [nvenc_base.cpp L258-299](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/nvenc/nvenc_base.cpp#L258-L299), [L642](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/nvenc/nvenc_base.cpp#L642) |
| 프레임 크기 급증 | 큰 프레임이 전송을 지연시킨다 | **VBV 버퍼를 한 프레임 분량(비트레이트 ÷ fps)으로 제한**해 프레임 크기를 고르게 한다 | [nvenc_base.cpp L276-281](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/nvenc/nvenc_base.cpp#L276-L281) |
| 손실 복구 | 키프레임은 크고 느리다 | 참조 프레임 무효화(RFI): 잃은 프레임을 참조하지 않게 해서 키프레임 없이 복구한다. 범위가 크면 키프레임을 보낸다 | [nvenc_base.cpp L799-834](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/nvenc/nvenc_base.cpp#L799-L834) |
| 손실 예방 | 재전송하면 늦다 | Reed-Solomon FEC. 프레임을 최대 4블록으로 나눈다. 너무 큰 프레임은 FEC를 생략한다 | [stream.cpp L892-968](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/stream.cpp#L892-L968), [L1756-1780](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/stream.cpp#L1756-L1780) |
| 전송 간격 | 한 프레임을 한꺼번에 쏘면 스위치에서 유실된다 | 1 Gbps의 약 80% 속도로 1 ms 단위로 나눠 보낸다. 묶음은 64 KB 미만, 64패킷 이하 | [stream.cpp L1810-1821](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/stream.cpp#L1810-L1821), [L1920-1972](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/stream.cpp#L1920-L1972) |
| 속도 조절 | 회선이 느려진다 | **자동 조절 없음.** 손실 통계는 기록만 한다. Moonlight 주석: 동적 비트레이트는 최소와 최대를 오가며 안정되지 않아 요청값으로 고정한다 | [stream.cpp L1224-1238](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/stream.cpp#L1224-L1238), [SdpGenerator.c L238-247](https://github.com/moonlight-stream/moonlight-common-c/blob/44e770af3c04c440bca21856785bde3e936bf163/src/SdpGenerator.c#L238-L247) |
| 수신 | 늦은 패킷을 오래 기다리면 지연된다 | 데이터와 패리티가 충분히 모이면 바로 프레임을 넘긴다. 복구할 수 없으면 버리고 호스트에 알린다. 재전송은 없다 | [RtpVideoQueue.c L777-807](https://github.com/moonlight-stream/moonlight-common-c/blob/44e770af3c04c440bca21856785bde3e936bf163/src/RtpVideoQueue.c#L777-L807) |
| 디코딩 | 디코더 스레드가 지연을 만든다 | 저지연 플래그. 소프트웨어는 슬라이스 단위로 나누고 하드웨어는 스레드 1개 | [ffmpeg.cpp L513-536](https://github.com/moonlight-stream/moonlight-qt/blob/9d8665ab29608382a3d77e71adca4b966d8bd9ae/app/streaming/video/ffmpeg.cpp#L513-L536) |
| 표시 | 밀린 프레임과 끊김 | 대기 프레임 최대 3장, 넘치면 버린다. 프레임 간격 맞춤은 기본 꺼짐, 수직 동기는 기본 켜짐 | [pacer.cpp](https://github.com/moonlight-stream/moonlight-qt/blob/9d8665ab29608382a3d77e71adca4b966d8bd9ae/app/streaming/video/ffmpeg-renderers/pacer/pacer.cpp), [streamingpreferences.cpp L132-140](https://github.com/moonlight-stream/moonlight-qt/blob/9d8665ab29608382a3d77e71adca4b966d8bd9ae/app/settings/streamingpreferences.cpp#L132-L140) |
| 글자 선명도 | 4:2:0 번짐 | H.264/HEVC 4:4:4 지원, 기본 꺼짐. 켜면 권장 비트레이트가 두 배 | [streamingpreferences.cpp L128](https://github.com/moonlight-stream/moonlight-qt/blob/9d8665ab29608382a3d77e71adca4b966d8bd9ae/app/settings/streamingpreferences.cpp#L128), [L367-421](https://github.com/moonlight-stream/moonlight-qt/blob/9d8665ab29608382a3d77e71adca4b966d8bd9ae/app/settings/streamingpreferences.cpp#L367-L421) |
| 여러 뷰어 | 세션마다 설정이 다르다 | **캡처는 공유하고 인코딩은 세션마다 따로 한다** | [video.cpp L1939-1952](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/video.cpp#L1939-L1952), [L3256-3336](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/video.cpp#L3256-L3336) |
| 진단 | 어디가 느린지 모른다 | 프레임마다 호스트 처리 시간을 0.1 ms 단위로 보내고, 클라이언트가 호스트·네트워크·디코딩·표시 지연을 화면에 보여 준다 | [stream.cpp L1743-1754](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/stream.cpp#L1743-L1754), [ffmpeg.cpp L930-962](https://github.com/moonlight-stream/moonlight-qt/blob/9d8665ab29608382a3d77e71adca4b966d8bd9ae/app/streaming/video/ffmpeg.cpp#L930-L962) |

자체 NVENC 인코더는 PR #1427(2023-08-13 병합)로 들어왔다. 목적은 RFI 지원이었고 성능 수치는 적혀 있지 않다 ([PR #1427](https://github.com/LizardByte/Sunshine/pull/1427)). NVENC 엔진이 둘 이상인 GPU에서 한 프레임을 나눠 인코딩하는 기능은 PR #4892(2026-04-19 병합)로 들어왔다. 읽은 범위(페이지 앞부분 약 40%)에 측정값은 없다 ([PR #4892](https://github.com/LizardByte/Sunshine/pull/4892)).

### 2.3 측정 수치

| 구간·항목 | 값 | 조건 | 유형 |
|---|---|---|---|
| 지연 (구간 불명) | 약 16~29 ms. 변경 전 값은 "더 높았다"고만 적음 | NVENC `delay` 0 적용 후. GTX 1050 Ti, Fedora 37, 클라이언트 Raspberry Pi 3, 2022-12. 해상도 미기재 | [사용자] [PR #507](https://github.com/LizardByte/Sunshine/pull/507) |
| 인코더 대기 (추정) | 3프레임 대기 시 60 fps에서 약 50.1 ms 추가 | 작성자의 계산이며 측정이 아님 | [사용자] 같은 PR |
| fps | 약 40 → 약 120 | 1440p, RTX 2070 Super, Windows 11. GameStream을 한 번 켠 뒤 회복. 원인 미확인 | [사용자] [#1167](https://github.com/LizardByte/Sunshine/issues/1167) |
| 4:4:4 대역폭 | 3440x1440 144 Hz HDR 10비트 HEVC, 상한 800 Mbit/s. 움직임이 많을 때만 상한에 도달 | RTX 4070 → M2 Pro Mac mini, 유선, 2024-08 | [사용자] [토론 #220](https://github.com/orgs/LizardByte/discussions/220) |
| 4:4:4 디코딩 한계 | 150~200 Mbit/s를 넘으면 끊김 | 2732x2048 120 Hz, M1 iPad Pro | [사용자] 같은 토론 |
| 손실률 | 나쁜 5G 위치에서 100%, 화면 멈춤 | 1080p/720p/360p 60 fps 고정 비트레이트, 사설 5G SA, Moto G 5G. 양호한 위치에서는 안정적 | [독립] [arXiv 2402.04454v2, 5.2절](https://arxiv.org/pdf/2402.04454) (2024-09) |
| 체감 품질 점수(QoE) | 비트레이트를 조절하는 연구용 시스템이 Sunshine보다 178.3%(여유) / 249.2%(혼잡) 높음 | 위와 같음. 점수 식과 가중치는 저자가 정함. 비교 대상은 저자 자신의 시스템 | [독립] 같은 논문 |
| CPU·GPU·메모리 사용률 | **수치 없음** | 방법이 적힌 측정을 찾지 못함 | - |
| 호스트 처리 시간 | **수치 없음** (신뢰할 만한 것) | Reddit의 RTX 4090 4K120 최소 34.5 / 최대 67.4 / 평균 41.4 ms는 검색 요약으로만 보았고 원문을 열지 않았다. Linux NVENC의 비정상 사례로 올라온 글이다 | - |

**Moonlight 클라이언트 + NVIDIA GeForce Experience 호스트** (Sunshine이 아님). 독립 연구, i7-5820K + GTX 980, Pixel 5, Destiny 2, 4K 60 fps, 2022-03 게재 ([Bhuyan 외, POMACS 6(1)](https://par.nsf.gov/servlets/purl/10440763))

| 비트레이트 | 5G 프레임 손실 | Wi-Fi(실측 약 250 Mbps) 프레임 손실 | 프레임 크기 |
|---|---|---|---|
| 50 Mbps | 본문에 정확한 값 없음(그래프만) | 90.7% (60 → 10 fps) | 약 100 kB |
| 40 Mbps | 1.8% | 76.2% | 약 75 kB |
| 30 Mbps | 1.3% | 27.5% | 본문에 없음 |

같은 논문의 다른 결과:
- 4K 고화질 인코딩은 16.66 ms를 넘어 60 fps를 지키지 못했다. 인코딩 시간은 장면 내용보다 해상도에 좌우됐다. 인코딩은 GameStream 자체가 아니라 ffmpeg + NVENC로 따로 쟀다.
- Pixel 5에서 4K 10 Mbps 프레임의 약 15%가 디코딩 시한을 넘겼고, 1080p 10 Mbps에서는 없었다.
- GTX 980은 오래된 GPU이므로 현재 하드웨어의 절대값으로 쓰면 안 된다. [추론]

### 2.4 코드에 고정된 값 (설정이며 측정이 아님)

| 항목 | 값 | 근거 |
|---|---|---|
| 권장 비트레이트 | 720p60 10 / 1080p30 10 / 1080p60 20 / 1440p60 40 / 4K60 80 Mbps. 4:4:4는 두 배. 주석에 "실측 자료를 모아야 함"이라는 할 일이 남아 있음 | [streamingpreferences.cpp L367-421](https://github.com/moonlight-stream/moonlight-qt/blob/9d8665ab29608382a3d77e71adca4b966d8bd9ae/app/settings/streamingpreferences.cpp#L367-L421) |
| FEC 비율 | 20%, 프레임당 최소 2패킷 | [config.cpp L821](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/config.cpp#L821), [SdpGenerator.c L299-303](https://github.com/moonlight-stream/moonlight-common-c/blob/44e770af3c04c440bca21856785bde3e936bf163/src/SdpGenerator.c#L299-L303) |
| NVENC 기본 | 프리셋 1(가장 빠름), 1/4 해상도 2패스, AQ 꺼짐 | [nvenc_config.h](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/nvenc/nvenc_config.h) |
| 소프트웨어 인코딩 기본 | `superfast`, `zerolatency` | [config.cpp L713-799](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/config.cpp#L713-L799) |
| 정지 화면 최소 fps | 스트림 fps의 절반 | [config.cpp L713-799](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/config.cpp#L713-L799) |
| 연결 확인 제한 시간 | 10초 | [config.cpp L817](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/src/config.cpp#L817) |
| 수신 순서 대기 | 10 ms | [VideoStream.c L3-31](https://github.com/moonlight-stream/moonlight-common-c/blob/44e770af3c04c440bca21856785bde3e936bf163/src/VideoStream.c#L3-L31) |
| 표시 대기 프레임 | 최대 3장 | [pacer.cpp](https://github.com/moonlight-stream/moonlight-qt/blob/9d8665ab29608382a3d77e71adca4b966d8bd9ae/app/streaming/video/ffmpeg-renderers/pacer/pacer.cpp) |
| 연결 품질 경고 | 손실 30% / 15% / 5% (3초 기준) | [ControlStream.c L130-133](https://github.com/moonlight-stream/moonlight-common-c/blob/44e770af3c04c440bca21856785bde3e936bf163/src/ControlStream.c#L130-L133) |
| 패킷 크기 | 1,392바이트, VPN·원격은 1,024바이트 | [session.cpp L1753-1768](https://github.com/moonlight-stream/moonlight-qt/blob/9d8665ab29608382a3d77e71adca4b966d8bd9ae/app/streaming/session.cpp#L1753-L1768) |

Moonlight 코드에는 비트레이트 100 Mbps 상한이 있지만 NVIDIA 호스트(GFE)용이다. Sunshine에는 사용자가 정한 원래 값을 따로 보낸다 ([SdpGenerator.c L218-254](https://github.com/moonlight-stream/moonlight-common-c/blob/44e770af3c04c440bca21856785bde3e936bf163/src/SdpGenerator.c#L218-L254)).

### 2.5 한계와 알려진 문제
- 공식 문서는 호스트 네트워크 카드가 경로보다 빠르면 프레임을 몰아 보낼 때 패킷이 대량 유실될 수 있다고 경고한다. 손실 5% 미만, 지터 1 ms 미만을 권장한다 ([troubleshooting.md L77-128](https://github.com/LizardByte/Sunshine/blob/a8168c257e9de7cde295aae06b893bd998e3fc9f/docs/troubleshooting.md#L77-L128)).
- 자동 비트레이트가 없어 나쁜 회선에서는 화면이 멈춘다. 코드와 위 5G 논문이 일치한다.
- 4:4:4는 하드웨어 제약이 크다. 토론에 따르면 NVENC HEVC 4:4:4 인코딩은 GTX 16 시리즈부터이고, AMD는 RX 7900 세대까지 지원하지 않았다(2024-03 기준) ([토론 #220](https://github.com/orgs/LizardByte/discussions/220)).

### 2.6 자체 제작에 주는 교훈 (전부 [추론])
1. **프레임 크기를 고르게 한다.** 한 프레임 VBV 개념은 타일 방식에도 통한다. 한 주기에 보낼 바이트 상한을 두고, 화면 전체가 바뀌면 거친 화질을 먼저 보낸 뒤 보정한다.
2. **진단 표시를 처음부터 넣는다.** 타일 묶음에 캡처·인코딩 시각을 실으면 단계별 지연을 상시 볼 수 있다.
3. **H.264를 넣을 때 설정 목록으로 쓴다.** B 프레임 없음, 무한 GOP, 선행 분석 없음, 한 프레임 VBV.
4. **고정 비트레이트는 따라 하지 않는다.** 모니터링은 회선 상태를 고를 수 없다.
5. **세션별 인코딩도 따라 하지 않는다.** 여러 명이 같은 화면을 보는 용도에는 RustDesk식 공유가 맞다.

---

## 3. Parsec

### 3.1 개요
상용 비공개 제품이다. 소스를 볼 수 없어 **아래 기법은 모두 벤더 주장**이다. 핵심 글 두 편에는 게시일이 없고 내용상 오래된 글이라 현재 버전과 다를 수 있다.

### 3.2 단계별 기법 (Cited Findings, 모두 [벤더])

| 단계 | 문제 | 해결 방법 | 근거 |
|---|---|---|---|
| 캡처 | CPU 복사 | Desktop Duplication API. 원본 프레임이 시스템 메모리를 거치지 않는다 | [기술 설명](https://parsec.app/blog/description-of-parsec-technology-b2738dcc3842) |
| 인코딩 | 래퍼 계층의 지연 | NVIDIA, AMD, Intel API를 직접 호출하고 하드웨어 인코더만 쓴다. 글 작성 당시 기본은 H.264 | [기술 설명](https://parsec.app/blog/description-of-parsec-technology-b2738dcc3842) |
| 디코딩·표시 | 버퍼 대기 | 색 변환은 픽셀 셰이더로 처리하고, 쌓인 프레임은 버리며, 부드럽게 하려는 버퍼를 두지 않는다 | [기술 설명](https://parsec.app/blog/description-of-parsec-technology-b2738dcc3842) |
| 전송 | TCP는 작은 손실에도 느려진다 | 처음에는 TCP였다가 자체 프로토콜 BUD(UDP, DTLS 1.2)로 바꿨다 | [네트워크 글](https://parsec.app/blog/a-networking-protocol-built-for-the-lowest-latency-interactive-game-streaming-1fd5a03a6007) |
| 혼잡 제어 | 버퍼가 없어 혼잡이 바로 끊김이 된다 | 혼잡이 시작되기 전에 감지하려 하고, 손실이 나면 인코더 비트레이트를 낮춘다. 우선순위는 지연 > fps > 화질 | [네트워크 글](https://parsec.app/blog/a-networking-protocol-built-for-the-lowest-latency-interactive-game-streaming-1fd5a03a6007) |
| NAT 통과 | 직결 실패 | NAT 통과 97%, P2P 성공 95%라고 주장 | [Parsec 기술 페이지](https://parsec.app/technology) |
| 여러 뷰어 | 회선이 서로 다르다 | 뷰어 연결을 각각 따로 관리한다. **인코딩 공유 여부는 확인하지 못했다** | [네트워크 글](https://parsec.app/blog/a-networking-protocol-built-for-the-lowest-latency-interactive-game-streaming-1fd5a03a6007) |
| 글자 선명도 | 4:2:0에서 컴퓨터 글자가 무너진다 | 원리는 자사 블로그가 설명한다. 4:4:4 옵션은 지원 문서에 있다(검색 요약으로만 확인) | [압축 글](https://parsec.app/blog/an-introduction-to-video-compression-c5061a5d075e), [지원 문서](https://support.parsec.app/hc/en-us/articles/32381785123860-Improve-Stream-Quality-and-Color-Accuracy) |

### 3.3 측정 수치

| 구간·항목 | 값 | 조건 | 유형 |
|---|---|---|---|
| 종단 추가 지연 (LAN) | 7 ms | 기존 문서 7.4절 참조 | [벤더] |
| 종단 지연 (LAN, 호스트 대비) | 약 4~8 ms, 약 2프레임 뒤 | 240 fps, H.264, 100 Mbps 설정, i7-6700K + GTX 1070 → GTX 1050 Ti, 1 Gbps 유선, 1000 fps 카메라. 해상도·날짜 미기재 | [벤더] [240 fps 글](https://parsec.app/blog/parsec-game-streaming-total-latency-at-240-frames-per-second-c0818cc0daa5) |
| 인코딩 (NVIDIA) | 중앙값 5.8 ms | H.264, 협동 플레이 세션 25만 건 이상의 세션 평균값. 해상도·날짜 미기재 | [벤더] [인코딩 글](https://parsec.app/blog/nvidia-nvenc-outperforms-amd-vce-on-h-264-encoding-latency-in-parsec-co-op-sessions-713b9e1e048a) |
| 인코딩 (AMD VCE) | 중앙값 15.06 ms | 위와 같음 | [벤더] 같은 글 |
| 인코딩 (Intel) | 값 없음. NVENC가 1.89배 빠르다고만 적음 | 위와 같음 | [벤더] 같은 글 |
| 네트워크 | 호스트-게스트 핑 중앙값 32.68 ms | 위와 같음 | [벤더] 같은 글 |
| 인코딩 + 디코딩 | 10 ms 미만 | "최근 GPU", 모델 미기재 | [벤더] [기술 설명](https://parsec.app/blog/description-of-parsec-technology-b2738dcc3842) |
| 호스트 작업 성능 저하 | Premiere LongGOP 인코딩 -8%(RTX 5070) / -1%(5090), 전체 1~3%. DaVinci LongGOP -6.6%. Unreal 4~7%. Photoshop·After Effects·Blender·V-Ray는 영향 없음 | Core Ultra 9 285K, 64 GB, Windows 11, 4K, 50 Mbps, H.265, 4:4:4 10비트, 2025-11-05 | [독립] [Puget Systems](https://www.pugetsystems.com/labs/articles/effects-of-parsec-remote-desktop-on-workstation-performance/) |
| CPU·GPU·메모리 사용률, 실제 fps, 실사용 대역폭 | **수치 없음** | 위 Puget 글도 재지 않음 | - |

Puget 글은 요약에서 "최대 7%"라고 하지만 본문 표에는 8%가 있어 서로 맞지 않는다. 수치를 인용할 때 본문 값을 쓰고 이 차이를 함께 적는다.

### 3.4 공개된 설정값 (설정이며 측정이 아님)
소스가 없어 코드 값은 확인할 수 없다. 아래 지원 문서는 직접 열면 HTTP 403이 나와 **검색 요약으로만 확인**했다.

| 항목 | 값 | 근거 |
|---|---|---|
| 기본 비트레이트 상한 | 10 Mbps. 50을 넘으면 지연에 뚜렷한 영향. 접속자끼리 나눠 씀 | [비트레이트 문서](https://support.parsec.app/hc/en-us/articles/32381776828820-Setting-The-Maximum-Bitrate-Of-The-Stream) (요약) |
| 글자용 권장 비트레이트 | 25 Mbps 이상 | [Programmers and Writers](https://support.parsec.app/hc/en-us/articles/32361397075604-Programmers-and-Writers) (요약) |
| 디코딩·인코딩 지연 기준 | 60 fps에서 15 ms를 넘지 않아야 함 | [문제 해결 문서](https://support.parsec.app/hc/en-us/articles/32381352822804-Troubleshooting-Lag-Latency-and-Quality-Issues) (요약) |
| 권장 네트워크 | 지연 20 ms 미만, 10 Mb/s 초과 | [기술 설명](https://parsec.app/blog/description-of-parsec-technology-b2738dcc3842) (원문 읽음) |
| 재연결 허용 시간 | 60초 | [네트워크 글](https://parsec.app/blog/a-networking-protocol-built-for-the-lowest-latency-interactive-game-streaming-1fd5a03a6007) (원문 읽음) |

### 3.5 한계
- 하드웨어 인코더가 전제다. 제조사 스스로 당시 혼잡 제어가 지연이 큰 사용자에게 "too conservative"하다고 적었다 ([네트워크 글](https://parsec.app/blog/a-networking-protocol-built-for-the-lowest-latency-interactive-game-streaming-1fd5a03a6007)).
- 공개 이슈 추적기가 없어 성능 문제와 수정 이력을 코드 수준에서 검증할 수 없다.

### 3.6 자체 제작에 주는 교훈 (전부 [추론])
1. "지연 > fps > 화질" 순서는 원격 제어용이다. 보기 전용 모니터링은 글자 판독이 중요하므로 **화질(글자) > 지연 > fps**가 더 맞을 수 있다.
2. TCP에서 UDP로 옮긴 사례는 손실이 있는 인터넷에서 WebSocket의 한계를 미리 보여 준다. 사내망이라면 먼저 WebSocket으로 시작해도 된다.
3. 공유 화면을 GPU로 인코딩하면 호스트 작업이 느려질 수 있다. Puget의 1~8%는 4K 50 Mbps 조건이므로 우리 값은 직접 재야 한다.

---

## 4. 제품 간 비교

| 항목 | RustDesk | Sunshine/Moonlight | Parsec [벤더] |
|---|---|---|---|
| 근거 수준 | 소스 확인 | 소스 확인 | 제조사 글 |
| Windows 캡처 | DXGI, 실패 시 GDI | DXGI, WGC(베타) | DXGI |
| 인코더까지 경로 | GPU 직결(H264/H265) 또는 CPU 경유 | GPU 내 복사 | GPU 직결 |
| 기본 코덱 | 자동(H265 > H264 > AV1 > VP9) | 클라이언트와 협상 | H.264(글 작성 당시) |
| 하드웨어 인코더가 없을 때 | AV1, VP9, VP8 | 소프트웨어 인코더(x264 계열 설정) | 하드웨어 전용이라고 설명 |
| 4:4:4 | VP9·AV1만 | H.264·HEVC 하드웨어 | 옵션(요약 확인) |
| 전송 | TCP, KCP, WebRTC 데이터 채널 | UDP(RTP) | UDP(자체 BUD) |
| 손실 대응 | 재전송 | FEC + RFI, 재전송 없음 | TCP와 비슷한 재전송. FEC 언급 없음 |
| 비트레이트 자동 조절 | 있음(지연 기준) | 없음 | 있음(손실과 혼잡 감지) |
| 뷰어 대기열 | 120프레임 + fps 되먹임 | 표시 대기 3프레임 | 버퍼 없음 |
| 여러 뷰어 인코딩 | 1회 공유 | 세션별 | 확인 못 함 |
| 1080p 비트레이트 설정 | 기준 2.07 Mbps × 0.67 | 60 fps 20 Mbps | 기본 상한 10 Mbps(요약 확인) |
| 인코딩 지연 수치 | 수치 없음 | 수치 없음 | NVIDIA 5.8 / AMD 15.06 ms(H.264) |

세 제품의 비트레이트는 용도가 달라 화질이나 효율의 우열로 읽으면 안 된다. 같은 조건에서 세 제품을 비교한 독립 측정은 찾지 못했다.

## 5. 브라우저 뷰어로 옮길 수 있는 것 (전부 [추론])

| 기법 | 타일 + WebSocket | H.264 + WebCodecs(WebSocket) | WebRTC |
|---|---|---|---|
| GPU 캡처 유지 | 일부만. JPEG 타일은 보통 CPU로 읽어야 함 | 가능 | 가능 |
| 변경 영역만 처리 | 핵심 장점 | 인코더가 대신 처리 | 인코더가 대신 처리 |
| 무한 GOP, B 프레임 없음 | 해당 없음 | 가능. 새 뷰어에게 키프레임 필요 | 가능. 키프레임 요청에 응답해야 함 |
| 한 프레임 확인 후 다음 전송 | 가능, 권장 | 가능, 권장 | 불필요. 자체 혼잡 제어 사용 |
| 같은 스트림 지연 측정 | 가능, 권장 | 가능, 권장 | 자체 통계 사용 |
| 프레임 버리기 | 타일은 자유롭게 최신으로 교체 | 참조 관계 때문에 마음대로 버릴 수 없음 | 구현에 맡김 |
| FEC, RFI, UDP 전송 간격 조절 | 불가 | 불가 | 라이브러리 기능에 의존 |
| 표시 시점 제어 | 화면 갱신 주기에 맞춰 그리기 정도 | 같음 | 브라우저가 결정 |
| 정지 후 화질 보정 | 쉬움(고화질 타일 재전송) | 가능 | 가능하지만 제어가 제한됨 |

**우선 적용 순서 제안**
1. DXGI 변경 영역과 갱신 없음 신호를 쓰고, 영역 안에서만 64x64 타일을 비교한다.
2. 최신 화면 1장만 유지한다.
3. 뷰어마다 확인 응답으로 전송량을 제한하고, 느린 뷰어는 따로 처리한다.
4. 같은 WebSocket으로 지연을 재고 기준선을 뺀 값으로 화질, 그다음 fps를 낮춘다.
5. 화면이 멈추면 고화질로 다시 보낸다.
6. 단계별 시각을 기록해 화면에 보여 준다.
7. 영상이나 스크롤이 많은 화면에서 타일 방식의 대역폭이 문제가 될 때 H.264를 추가한다.

## 6. Gaps

**수치가 없는 것**
- RustDesk, Sunshine의 단계별 지연(캡처, 인코딩, 디코딩)을 방법과 함께 잰 자료.
- Sunshine/Moonlight와 Parsec의 CPU·GPU·메모리 사용률.
- RustDesk의 정지 화면 대역폭, static refresh의 화질·대역폭 효과.
- RustDesk 속도 조절 개선의 실제 네트워크 측정(있는 것은 시뮬레이션뿐).
- 세 제품을 같은 조건에서 비교한 독립 자료.

**열지 못했거나 일부만 읽은 것**
- Parsec 지원 문서 4건: HTTP 403. 검색 요약만 사용했다.
- PR #16082: 페이지 약 27만 자 중 앞 10만 자만 읽음. PR #4892: 약 25만 자 중 앞 10만 자만 읽음.
- 모바일 클라우드 게임 지연 연구(LoopTailor): [프로젝트 페이지](https://mcglatency.github.io/)는 여러 플랫폼의 상호작용 지연을 112~403 ms, 개선 후 약 34% 감소로 적지만 Sunshine/Moonlight 고유 수치는 없다. 논문 본문은 읽지 않았다.
- Parsec의 GPU 세대별 인코딩 지연: [후속 글](https://parsec.app/blog/new-nvidia-gpus-outperform-new-amd-cards-on-h-264-compression-latency-d32784464b94)의 값이 그림에만 있어 읽지 못했다.
- 제목만 본 RustDesk PR(#14225, #16319, #8272, #7876)은 본문을 확인하지 않아 근거로 쓰지 않았다.

**확인하지 못한 것**
- RustDesk 웹 클라이언트의 내부 동작. 공개 저장소에는 브리지 파일 일부만 보였다. 웹 클라이언트가 프레임 수신 확인을 보낸다는 것은 서버 쪽 주석으로만 알 수 있다 ([video_service.rs L128-132](https://github.com/rustdesk/rustdesk/blob/8cf22665d2fa4023bfb2f04767f30cfae449d244/src/server/video_service.rs#L128-L132)).
- Parsec의 현재 버전 동작. 벤더 글에 날짜가 없다.
- Sunshine의 전송 간격 조절이 도입된 PR과 전후 수치.
