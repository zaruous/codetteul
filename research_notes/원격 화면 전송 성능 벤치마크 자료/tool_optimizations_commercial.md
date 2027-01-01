# 상용 원격 데스크톱 도구의 속도 최적화 방법과 수치 (AnyDesk, TeamViewer, Chrome Remote Desktop, Amazon DCV)

조사일 2026-12-28. 기존 노트 `remote_desktop_latency_comparisons.md`에 있는 수치는 반복하지 않고 절 번호로만 가리킨다.

**근거 표시**: [코드] 소스에서 직접 확인 / [공식문서] / [벤더 주장] 방법 없이 벤더가 말한 값 / [벤더 의뢰] 외부 업체가 벤더 돈으로 측정 / [경쟁사 측정] / [독립] / [추론] 이 노트의 해석. "특허 공개"로 표시할 만한 자료는 찾지 못했다.

**읽은 소스 버전**: Chromium `main` 커밋 `3aabd8f3351b`(2026-12-28, 162.0.8244.0), WebRTC `main` 커밋 `20160c7ab1fb`. 배포된 안정판과는 다를 수 있다.

## 1. Chrome Remote Desktop (CRD)

### Takeaway
네 제품 중 유일하게 동작 원리를 코드로 확인할 수 있다. 빠른 이유는 특별한 코덱 하나가 아니라 "바뀐 곳만 처리, 대기열은 최신 1장만, 먼저 흐리게 보내고 나중에 선명하게, 정지 화면은 거의 안 보냄"의 조합이다. 현재 기본 코덱은 AV1(소프트웨어)이다.

### Cited Findings

**개요**: 호스트는 Windows·Mac·Linux에 설치하고 브라우저에서 접속한다 [공식문서] [CRD 도움말](https://support.google.com/chrome/answer/1649523?hl=en). 영상은 WebRTC로 보낸다 [코드] [webrtc_video_stream.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_video_stream.cc).

| 단계 | 문제 | 해결 방법 | 근거 |
|---|---|---|---|
| 캡처 (Windows) | 전체 화면 복사가 느리다 | DXGI Desktop Duplication을 먼저 쓰고 실패하면 GDI로 넘어간다. `AcquireNextFrame` 대기 시간은 0 ms라 바뀐 것이 없으면 바로 돌아온다. 갱신 영역만 복사한다 | [코드] [screen_capturer_win.cc](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/screen_capturer_win.cc), [dxgi_output_duplicator.cc](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/win/dxgi_output_duplicator.cc) |
| 캡처 (Linux) | 모든 픽셀을 비교하면 느리다 | X11은 XDAMAGE로 바뀐 영역만 가져온다. 상시 접속(Me2Me) 호스트는 픽셀 비교 단계를 끄며, 주석은 프레임당 "몇 ms" 줄었다고 적는다. XDAMAGE는 여러 시스템에서 깨져 있어 기본은 꺼짐이고, Xvfb에서는 정상이라 켠다고 적혀 있다 | [코드] [screen_capturer_x11.cc](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/linux/x11/screen_capturer_x11.cc), [me2me_desktop_environment.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/host/me2me_desktop_environment.cc) |
| 캡처 (Wayland) | 임의 화면 읽기가 막혀 있다 | PipeWire 스트림을 쓰고 VideoDamage 메타데이터로 바뀐 영역을 받는다 | [코드] [shared_screencast_stream.cc](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/linux/wayland/shared_screencast_stream.cc) |
| 변경 감지 | OS가 알려 주는 영역이 실제보다 넓다 | OS가 준 영역 **안에서만** 32x32 블록을 이전 프레임과 비교한다. 한 줄이라도 다르면 즉시 중단하고, x86에서는 SSE2를 쓴다. 가로로 이어진 블록은 한 사각형으로 합친다 | [코드] [differ_wrapper.cc](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/desktop_capturer_differ_wrapper.cc), [differ_block.h](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/differ_block.h), [differ_block.cc](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/differ_block.cc) |
| 스크롤·창 이동 | 이동을 새 그림으로 보내면 낭비다 | DXGI의 move rect를 받지만 "복사 명령"으로 보내지 않고, 원래 자리와 새 자리를 모두 변경 영역으로 넣는다. 압축은 코덱에 맡긴다. 실제로 움직이지 않은 move rect는 버린다 | [코드] [dxgi_output_duplicator.cc](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/win/dxgi_output_duplicator.cc) |
| 프레임 예약 | 캡처가 인코딩보다 빠르면 밀린다 | 캡처는 한 번에 하나만 진행한다. 다음 시각은 "직전 캡처 **시작** 시각 + 간격"이다. 16코어 이상이면 간격을 2 ms 줄여 목표 fps를 맞춘다 | [코드] [frame_scheduler_constant_rate.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_frame_scheduler_constant_rate.cc) |
| 대기열 | 오래된 프레임이 쌓이면 지연이 커진다 | 인코더가 바쁘면 **최신 1장만** 보관하고 앞의 것은 버린다. 버린 프레임의 변경 영역은 합쳐서 다음 프레임에 넣는다. 인코딩이 끝나는 즉시 대기 프레임을 시작한다 | [코드] [encoder_wrapper.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_video_encoder_wrapper.cc) |
| 입력 반응 | 30 fps 간격이 조작 지연으로 느껴진다 | 클라이언트가 켜면 키·휠·드래그 입력 직후 짧게 캡처 간격을 줄인다(기본 5 ms 간격, 50 ms 동안). 단순 마우스 이동에는 적용하지 않는다 | [코드] [peer_session_impl.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/host/peer_session_impl.cc) |
| 인코딩 범위 | 안 바뀐 곳까지 인코딩한다 | 16x16 단위 active map으로 바뀐 블록만 인코더에 알린다. VP9는 8 px, VP8은 3 px 여유를 둔다. AV1은 활성 블록이 2.5~25%일 때만 켠다 | [코드] [video_encoder_active_map.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/video_encoder_active_map.cc), [encoder_vpx.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_vpx.cc), [encoder_av1.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_av1.cc) |
| 색 변환 | 고해상도에서 RGB→YUV가 무겁다 | 바뀐 영역만 변환하고, 512,000픽셀 이상이면 여러 스레드로 나눈다 | [코드] [codec/utils.h](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/utils.h) |
| 코덱 선택 | 화면 콘텐츠는 일반 영상과 다르다 | 기본은 AV1, VP8/VP9는 대체용이다. AV1·VP9는 화면 콘텐츠 모드를 켜고, AV1은 palette도 켠다. 하드웨어 H.264는 충분히 시험·최적화되지 않았고 알려진 문제가 있다는 이유로 빌드 기본값이 꺼짐이다 | [코드] [codec/GEMINI.md](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/GEMINI.md), [encoder_av1.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_av1.cc), [encoder_vpx.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_vpx.cc), [remoting_options.gni](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/remoting_options.gni) |
| 키프레임 | 키프레임은 크고 느리다 | VP8/VP9는 10,000프레임마다, AV1은 자동 키프레임을 끈다. 필요할 때만 요청받아 만든다 | [코드] [encoder_vpx.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_vpx.cc), [encoder_av1.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_av1.cc) |
| 글자 선명도 | 4:2:0은 색 글자가 번진다 | 클라이언트가 협상하면 I444(VP9 profile 1, AV1 profile 1)로 보낸다. 코드 이름은 "lossless color"지만 색 해상도만 보존할 뿐 완전 무손실은 아니다(양자화 최솟값 10) | [코드] [encoder_wrapper.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_video_encoder_wrapper.cc) |
| 정지 화면 보정(top-off) | 급히 보낸 화면이 흐리다 | 양자화 값이 10보다 크면, 화면이 멈춰도 마지막 프레임을 다시 인코딩해 10에 닿을 때까지 화질을 올린다. 새 캡처가 오면 그쪽이 우선이다 | [코드] [encoder_wrapper.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_video_encoder_wrapper.cc) |
| 유휴 | 안 바뀌어도 계속 보낸다 | top-off가 끝난 뒤 빈 프레임은 버리고 2초마다 한 번만 보낸다. 클라이언트는 3초간 프레임이 없으면 키프레임을 요청한다 | [코드] [encoder_wrapper.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_video_encoder_wrapper.cc) |
| 대역폭 추정 | 추정값 잡음 때문에 화질이 출렁인다 | WebRTC가 정한 비트레이트를 받아 가중 평균(계수 0.95)하고, 33%를 넘게 바뀔 때만 인코더를 다시 설정한다 | [코드] [encoder_bitrate_filter.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/encoder_bitrate_filter.cc) |
| 전송 | NAT·방화벽·중계 제한 | ICE로 직접/STUN/TURN을 고르고 UDP를 우선하며 막히면 TCP로 간다. TURN일 때는 서버 제한에 맞춰 상한을 낮춘다. 주석은 중계 서버가 패킷을 버려 추정과 나쁘게 얽히는 것을 막기 위해서라고 설명한다 | [공식문서] [CRD 네트워크 안내](https://support.google.com/chrome/a/answer/16364503?hl=en), [코드] [webrtc_transport.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_transport.cc) |
| 표시 | 재생 버퍼가 지연을 만든다 | 프레임마다 최소 재생 지연(`VideoPlayoutDelay::Minimal`)과 화면 공유 유형을 지정한다. 브라우저 쪽 웹 앱 코드는 공개 저장소에서 확인하지 못했다 | [코드] [encoder_wrapper.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_video_encoder_wrapper.cc) |

**설정값 (측정값이 아님)**

| 항목 | 값 | 근거 |
|---|---|---|
| 기본 목표 fps | 30 (클라이언트가 바꿀 수 있음) | [base/constants.h](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/base/constants.h), [peer_session_impl.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/host/peer_session_impl.cc) |
| 양자화 범위 | 최소 10, 최대 50 (VP8/VP9 눈금 0~63) | [encoder_wrapper.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_video_encoder_wrapper.cc) |
| 전체 최대 비트레이트 | 100 Mbps | [webrtc_transport.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_transport.cc) |
| 비트레이트 하한 | 1,000 kbps 또는 메가픽셀당 2,500 kbps 중 큰 값 (H.264 경로는 메가픽셀당 1,800) | [encoder_bitrate_filter.h](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/encoder_bitrate_filter.h), [encoder_gpu.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_gpu.cc) |
| 인코더 재설정 기준 | 33% 변화 | [encoder_bitrate_filter.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/encoder_bitrate_filter.cc) |
| 유휴 전송 간격 | 2초 | [encoder_wrapper.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_video_encoder_wrapper.cc) |
| 인코딩 스레드 | 긴 변 또는 폭 1280 이상 4, 1920 이상 8, 3840 이상 16, 5120 이상 32. 논리 CPU의 절반(올림)을 넘지 않음. Linux VP8은 2 또는 4 | [webrtc_video_encoder.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder.cc), [encoder_vpx.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_vpx.cc) |
| 인코더 속도 | AV1 11(범위 7~11), VP9 9(5~9), VP8 16 | [encoder_av1.h](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_av1.h), [encoder_vpx.h](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_vpx.h) |
| 비교 블록 / active map 블록 | 32x32 / 16x16 | [differ_block.h](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/differ_block.h), [video_encoder_active_map.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/video_encoder_active_map.cc) |
| "큰 프레임" 판정 (VP8만) | 최근 최대보다 300,000픽셀 넘게 늘고 전송이 한 프레임 간격보다 오래 걸릴 것으로 보이면 최저 화질로 보냄 | [encoder_wrapper.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/protocol/webrtc_video_encoder_wrapper.cc) |

**측정 수치 1: 구글 자체 인코더 벤치마크** — [벤더 측정, 방법 공개] [벤치마크 보고서](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/_agents/skills/webrtc-video-encoder-benchmark/references/example_baseline_report.md). CRD 159.0.8130.0, Linux, Xeon 2.60 GHz 24코어/48스레드, 30 fps 합성 화면 100프레임. **인코딩 구간만** 잰 것이며 캡처·전송·표시는 들어 있지 않다. 문서에 "예시 보고서"라고 적혀 있다. AV1은 active map을 끈 값이다.

| 해상도·장면 (변경 면적) | 코덱 | 변경 프레임 평균 / P99 | 키프레임 최대 | 실제 비트레이트 |
|---|---|---|---|---|
| 1080p, 시계만 움직임 (1%) | AV1 4:2:0 | 2.61 / 5.22 ms | 24.66 ms | 66.3 kbps |
| 〃 | AV1 4:4:4 | 3.92 / 8.16 ms | 34.40 ms | 99.4 kbps |
| 〃 | VP9 4:2:0 | 2.65 / 5.37 ms | 69.42 ms | 107.0 kbps |
| 1080p, 세로 스크롤 (26%) | AV1 4:2:0 | 4.30 / 7.19 ms | 28.53 ms | 407.4 kbps |
| 〃 | VP9 4:2:0 | 5.14 / 6.81 ms | 65.55 ms | 908.6 kbps |
| 〃 | VP8 | 6.11 / 8.31 ms | 35.62 ms | 3,317.3 kbps |
| 1080p, 개발 화면 (57%) | AV1 4:2:0 | 10.65 / 12.45 ms | 34.82 ms | 4,410.9 kbps |
| 〃 | VP9 4:2:0 | 7.54 / 9.47 ms | 69.41 ms | 3,642.9 kbps |
| 4K, 가로 스크롤 (13%) | AV1 4:2:0 | 9.82 / 15.16 ms | 68.74 ms | 631 kbps |
| 〃 | VP9 4:2:0 | 10.33 / 17.28 ms | 330.22 ms | 5,039 kbps |
| 4K, 전체 화면 느린 스크롤 (93%) | AV1 4:2:0 | 22.73 / 31.19 ms | 81.95 ms | 17,494.8 kbps |
| 〃 | VP9 4:2:0 | 19.06 / 24.92 ms | 349.14 ms | 13,354.1 kbps |

AV1이 항상 이기지는 않는다. 스크롤·정지 화면에서는 유리하지만 넓은 면적이 바뀌는 장면은 VP9가 더 빠르고 비트레이트도 낮은 경우가 있다.

**최적화 전후 수치** (모두 코드 주석 또는 위 보고서의 벤더 측정이며, 주석의 측정 조건은 대부분 적혀 있지 않다)

| 최적화 | 전 → 후 | 근거 |
|---|---|---|
| 움직이지 않은 move rect 버리기 | 캡처 4.07 → 4.055 ms, 인코딩 8.042 → 8.016 ms (단위는 문맥상 ms, 원문에는 단위 없음) | [dxgi_output_duplicator.cc](https://webrtc.googlesource.com/src/+/20160c7ab1fb5eb4b74a7b49c5efd4b3b763c2c2/modules/desktop_capture/win/dxgi_output_duplicator.cc) |
| Linux VP8 스레드 2 → 4 | 4K에서 fps 약 30% 증가 (2022-05) | [encoder_vpx.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_vpx.cc) |
| AV1 `CDF_UPDATE_MODE=2` | 3840x2160에서 프레임당 약 1 ms 감소 | [encoder_av1.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_av1.cc) |
| VP9 → AV1, 4K 키프레임 | 293~407 ms → 44~110 ms | [벤치마크 보고서](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/_agents/skills/webrtc-video-encoder-benchmark/references/example_baseline_report.md) |
| VP9 → AV1, 4K 가로 스크롤 비트레이트 | 5,039 → 631 kbps | [벤치마크 보고서](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/_agents/skills/webrtc-video-encoder-benchmark/references/example_baseline_report.md) |
| AV1 active map 끔 → 켬 (전 해상도) | 의미 있는 가속 없음(대체로 ±3%), 4K 4:4:4 시계 장면은 217.6 → 405.4 kbps로 **악화** | [벤치마크 보고서](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/_agents/skills/webrtc-video-encoder-benchmark/references/example_baseline_report.md) |

마지막 항목 뒤 현재 코드는 active map을 2.5~25% 구간에서만 쓰도록 되어 있다 [encoder_av1.cc](https://chromium.googlesource.com/chromium/src/+/3aabd8f3351ba2b3a46c3a6f2e281afff31641f5/remoting/codec/webrtc_video_encoder_av1.cc). "바뀐 블록을 알려 주면 항상 빨라진다"는 가정이 측정으로 깨진 사례다.

**측정 수치 2: 제품 전체** — [경쟁사 측정, 1회 측정]. 측정자는 경쟁 제품 TailRemote의 개발사이고, 각 값은 단일 통과분이며, 측정자 스스로 입력 지연이 아닌 표시 매끄러움을 잰 것이라고 밝힌다.

| 조건 | fps (목표 60) | 200 ms 초과 멈춤 | 호스트 CPU / 메모리 | 근거 |
|---|---|---|---|---|
| WAN RTT 240.7 ms, 2560x1440, Windows Server 2025 + T4(4 vCPU) → M3 Pro, VP9 4:2:0, 2026-12-14 | 12.60 (스크롤 16.60, 자연 질감 7.29) | 12회, 2.92초 | 4.44%(4 vCPU 전체 기준) / 99.2 MiB | [TailRemote WAN 시험](https://tailremote.com/blog/fastest-remote-desktop-benchmark) |
| Wi-Fi LAN, 2940x1912, MacBook Air M2 → M3 Pro, 호스트 159.0.8154.7, AV1 4:2:0, 2026-12-14 | 30.58 | 2회, 0.48초 | 274.1%(100% = 1코어) / 369.1 MiB | [TailRemote Mac 시험](https://tailremote.com/blog/best-remote-desktop-for-mac-benchmark) |

종단 지연: **수치 없음**. 실제 업무 화면의 대역폭: **수치 없음** (위는 합성 화면).

**한계**: 상시 접속에는 구글 서비스와 계정이 필요하다. 연결 협상이 구글 서비스를 거치며 [CRD 네트워크 안내](https://support.google.com/chrome/a/answer/16364503?hl=en), 일회용 화면 공유는 30분마다 계속 공유할지 확인을 요구한다 [CRD 도움말](https://support.google.com/chrome/answer/1649523?hl=en). Linux 상시 접속은 기존 화면이 아니라 별도 가상 데스크톱 세션을 만드는 방식으로 안내된다 [CRD 도움말](https://support.google.com/chrome/answer/1649523?hl=en).

### Inferences
자체 도구에 주는 교훈 (모두 추론):
- 64x64 타일을 유지하더라도 비교는 OS가 준 변경 영역 안에서만 하고, 32x32로 세분해 볼 값어치가 있다. Linux X11에서는 XDAMAGE를 믿을 수 있는지 확인되면 비교를 생략할 수 있다.
- 가장 싸고 효과가 큰 것은 "전송 대기는 최신 1장만, 버린 프레임의 변경 영역은 합치기"다. WebSocket은 TCP라 이 규칙이 없으면 느린 뷰어에서 지연이 끝없이 쌓인다.
- 처음에는 낮은 화질 JPEG로 보내고 멈춘 타일만 고화질·무손실로 다시 보내는 방식이 top-off의 타일판이다.
- 여러 대 감시에서는 유휴 억제가 중요하다. 정지 화면은 2초 간격 생존 신호 정도로 충분하다.
- CRD는 하드웨어 H.264를 시험·최적화 부족을 이유로 꺼 두었다. H.264 단계는 별도 검증 비용을 잡아야 한다.

### Gaps
- `remoting/codec` 커밋 이력은 저장소의 자동 요청 제한 화면 때문에 열지 못했다. 전후 수치는 주석과 보고서에 남은 것만 적었다.
- CRD 전용 이용약관의 상업적 사용 조건은 확인하지 못했다.
- 측정에서 WAN은 VP9, LAN은 AV1이었다. 브라우저 쪽 코덱 선택 조건은 확인하지 못했다.

## 2. AnyDesk

### Takeaway
DeskRT는 "GUI 그림의 특징을 이용하는 독자 코덱"이라는 설명까지만 공개되어 있다. 블록 크기, 변환, 엔트로피 부호화, 스크롤 처리, 화질 조절 방식은 **모두 미공개**이고 관련 특허도 찾지 못했다. 공개 수치는 벤더 의뢰 시험(2020)과 경쟁사 시험(2026)뿐이며 결론이 서로 반대다.

### Cited Findings

| 단계 | 문제 | 해결 방법 (공개된 범위) | 근거와 종류 |
|---|---|---|---|
| 캡처 | 오래된 Windows에서 느리다 | Windows XP/7 등에서 미러 드라이버를 쓰는 선택지가 있다. 최신 Windows의 캡처 API는 **미공개** | [공식문서] [AnyDesk Mirror Driver](https://support.anydesk.com/docs/mirror-driver) |
| 변경 감지 | - | **미공개** | - |
| 코덱 | 일반 영상 코덱은 GUI에 맞지 않는다 | DeskRT가 넓은 단색 영역, 강한 대비, 날카로운 경계, 시간·공간상 반복 무늬, **화면 내용의 평행 이동**을 이용한다고 주장한다. 어떻게 이용하는지는 미공개 | [벤더 주장, 제3자 블로그에 옮겨진 문구] [vladan.fr](https://www.vladan.fr/anydesk-remote-desktop-control-software/) |
| 글자 선명도 | - | Best quality / Balanced / Best performance 세 단계만 공개. 4:4:4나 무손실 여부는 확인되지 않음 | [공식문서] [AnyDesk Display](https://support.anydesk.com/docs/display) |
| 화질 적응 | - | 자동 조절 알고리즘 **미공개** | - |
| 전송 | 중계를 거치면 느리다 | TCP 80, 443, 6568 중 하나면 연결된다. 직접 연결이 안 되면 AnyDesk 망을 거친다. UDP 50001~50003은 LAN 장치 찾기용으로 문서화되어 있다. 영상에 UDP를 쓰는지는 적혀 있지 않다 | [공식문서] [AnyDesk Firewall](https://support.anydesk.com/docs/firewall), [AnyDesk LAN](https://support.anydesk.com/docs/anydesk-is-slow-despite-having-a-lan-connection) |
| 표시 | CPU로 그리면 느리다 | Windows 기본은 Direct3D, 대안은 DirectDraw와 OpenGL(실험적) | [공식문서] [AnyDesk Display](https://support.anydesk.com/docs/display) |

**수치표**

| 지표 | 값 | 조건 | 근거와 종류 |
|---|---|---|---|
| 지연 | LAN에서 16 ms 미만, 60 fps | 조건 미상. **페이지 본문은 403으로 열지 못했고 검색 결과로만 확인** | [벤더 주장] [anydesk.com/en/performance](https://anydesk.com/en/performance) |
| 최소 대역폭 | "100 kB/s의 낮은 대역폭에서도" 사용 가능 | 화면 조건 없음 | [벤더 주장, 고객 사례 글] [OVHcloud 사례](https://www.ovhcloud.com/en-gb/case-studies/anydesk/) |
| 지연 (두 모니터의 화면 시계 차이, 종단) | 중앙값 32 ms, 10회 16~52 ms | 아래 조건 | [벤더 의뢰: AnyDesk] [ScienceSoft 보고서](https://www.scnsoft.com/files/performance-testing/performance-testing-report-anydesk.pdf) |
| fps | 60 (목표 60) | 〃 회전 도형 | 〃 |
| 전송량 | 1분에 1.23 MB | 〃 흰 배경 위 원형 움직임 60 fps | 〃 |
| 프레임 크기 | 342바이트 (전송량 ÷ 프레임 수로 계산한 값) | 〃 | 〃 |
| fps (WAN) | 평균 11.85. 코드 스크롤 39.24, UI 9.13, 3D 4.73, 자연 질감 3.93 | RTT 240.7 ms, 2560x1440, v9.8.2, Quality: Best, 2026-12-14 | [경쟁사 측정, 1회] [TailRemote WAN 시험](https://tailremote.com/blog/fastest-remote-desktop-benchmark) |
| 멈춤 / CPU / 메모리 (WAN) | 69회 19.88초 / 37.68%(4 vCPU 전체 기준) / 713.6 MiB | 〃 | 〃 |
| fps (Wi-Fi LAN) | 평균 22.23. 코드 스크롤 27.43, UI 45.25, 3D 4.20, 자연 질감 0.53 | 2940x1912, Mac 간, v9.8.2, Display: Speed, 2026-12-14 | [경쟁사 측정, 1회] [TailRemote Mac 시험](https://tailremote.com/blog/best-remote-desktop-for-mac-benchmark) |
| 멈춤 / CPU / 메모리 (LAN) | 10회 12.53초 / 168.9%(100% = 1코어) / 953.0 MiB | 〃 | 〃 |

ScienceSoft 시험 조건: AnyDesk 6.0.7, Windows 10, i5-9400과 i5-7400, 1920x1080 60 Hz, Chrome 85 (2020년 버전들). 네트워크 종류는 보고서에 적혀 있지 않다. 시험 웹페이지는 AnyDesk가 만든 것이다. 측정 한계가 16.7 ms라고 보고서가 직접 밝힌다 [ScienceSoft 보고서](https://www.scnsoft.com/files/performance-testing/performance-testing-report-anydesk.pdf).

- **의뢰 보고서도 "가장 낮은 지연"을 뒷받침하지 않는다.** 지연 중앙값은 RealVNC 15.5, TeamViewer 17, GoToMyPC 20, AnyDesk 32 ms 순이다. 총점은 AnyDesk 45, TeamViewer 44점이다 [ScienceSoft 보고서](https://www.scnsoft.com/files/performance-testing/performance-testing-report-anydesk.pdf). 반면 AnyDesk는 같은 시기 시험을 근거로 자사가 최고 fps와 최저 지연이라고 홍보했다(검색 요약으로만 확인) [AnyDesk 보도자료](https://blog.anydesk.com/?p=1852). 그 주장에는 PassMark 시험도 포함되며, PassMark 원문은 403으로 열지 못했다.
- 경쟁사 시험에서 AnyDesk는 **코드 스크롤에서만 강하고** 넓은 면적이 바뀌면 크게 떨어졌다 [TailRemote WAN 시험](https://tailremote.com/blog/fastest-remote-desktop-benchmark).

**호스트·브라우저·라이선스**
- Windows XP SP2 이상, Linux는 Ubuntu 18.04+, Debian 10+, RHEL 8+ 등. **Wayland 화면은 볼 수 없고** Xorg가 필요하다 [AnyDesk 지원 OS](https://support.anydesk.com/docs/supported-operating-systems).
- 무인 접속은 비밀번호를 설정하면 된다 [AnyDesk Unattended](https://support.anydesk.com/docs/unattended-access).
- 브라우저 뷰어는 자료가 충돌한다. AnyDesk는 my.anydesk II로 옮겼다고 안내하고(검색 요약으로만 확인) [anydesk.com/en/goanydesk](https://anydesk.com/en/goanydesk), TailRemote는 "중단"이라고 적었다 [TailRemote WAN 시험](https://tailremote.com/blog/fastest-remote-desktop-benchmark). 도입 전 확인이 필요하다.
- 라이선스는 상업적으로 **접속을 거는 쪽**에만 필요하다 [AnyDesk Licenses](https://support.anydesk.com/docs/anydesk-licenses). 동시 연결 기본값은 Solo 1, Standard 1, Advanced 2다 [AnyDesk 동시 연결](https://support.anydesk.com/docs/how-many-simultaneous-connections-are-included-with-my-license).

### Inferences
- "평행 이동 이용"이라는 문구와 스크롤에서만 높은 fps는 DeskRT에 이동 감지가 있다는 해석과 맞는다. 확인된 사실은 아니다.
- 자체 도구에 주는 교훈: 타일 방식에 스크롤 감지(이전 화면의 일부를 옮겨 그리라는 명령)를 더하면 문서·코드 화면에서 이득이 클 수 있다. 대신 동영상·3D처럼 넓게 바뀌는 화면은 별도 경로(H.264)가 필요하다.
- 동시 연결 수로 과금하므로 여러 대를 항상 띄워 두는 감시 용도에는 비용 구조가 불리하다.

### Gaps
- DeskRT 내부 구조, 특허, 화질 적응, 영상용 UDP 사용 여부: 공개 자료를 찾지 못했다. 특허는 검색 엔진으로만 찾았으므로 "없다"고 단정할 수 없다.
- anydesk.com 본문과 windowsreport.com 비교 글은 403이었다. 유휴·일반 업무 화면 대역폭: **수치 없음**.

## 3. TeamViewer

### Takeaway
코덱 이름조차 공식 문서에서 찾지 못했다. 다만 독립 논문이 v11을 관찰해 "UDP로 비트맵을 보내고, 먼저 저해상도로 보낸 뒤 필요하면 고화질을 덧입히며, 화질을 희생해 대역폭을 아낀다"고 정리했다.

### Cited Findings

| 단계 | 문제 | 해결 방법 (공개된 범위) | 근거와 종류 |
|---|---|---|---|
| 캡처·변경 감지 | - | **미공개** | - |
| 코덱 | 내용 종류마다 맞는 압축이 다르다 | 화면 내용의 종류를 자동 판별해 압축하고 네트워크 상태도 반영한다고 논문이 설명한다. 코덱 이름은 없음 | [독립 논문의 설명, v11] [Magaña 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6320061/) |
| 글자 선명도 | 급히 보내면 흐리다 | 처음에는 저해상도로 채우고, 필요하면 고화질 층을 다시 보낸다 | [독립 논문의 설명] [Magaña 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6320061/) |
| 화질 적응 | 속도와 화질의 충돌 | Auto select / Optimize Speed / Optimize quality와 사용자 지정("Fast video streaming" 등). Optimize Speed는 화질이 나빠질 수 있다고 안내한다. 자동 조절의 내부 규칙은 미공개 | [공식문서] [TeamViewer 세션 도구막대](https://www.teamviewer.com/nl/global/support/knowledge-base/teamviewer-remote/remote-control/remote-session-toolbar/) |
| 화면이 빨리 바뀔 때 | 갱신이 밀린다 | 압축을 더 세게 해 갱신 속도를 우선한다 | [독립 측정] [Magaña 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6320061/) |
| 전송 | 방화벽 | TCP/UDP 5938을 우선, 다음 TCP 443, 마지막 TCP 80. 직접(P2P) 또는 서버 경유 | [공식문서] [TeamViewer 포트](https://www.teamviewer.com/en/global/support/knowledge-base/teamviewer-remote/troubleshooting/ports-used-by-teamviewer/) |
| 표시 | - | 현재 버전의 렌더링 방식 **미공개** | - |

**수치표**

| 지표 | 값 | 조건 | 근거와 종류 |
|---|---|---|---|
| 지연 (화면 시계 차이, 종단) | 중앙값 17 ms, 10회 0~49 ms (0이 3회: 측정 한계 이하) | v15.9.4, 2020년. AnyDesk 절의 ScienceSoft 조건과 동일 | [벤더 의뢰: **AnyDesk**(경쟁사)] [ScienceSoft 보고서](https://www.scnsoft.com/files/performance-testing/performance-testing-report-anydesk.pdf) |
| fps | 60 | 〃 | 〃 |
| 전송량 / 프레임 크기 | 1분에 1.68 MB / 467바이트(계산값) | 〃 | 〃 |
| 하향 비트레이트 | 웹 탐색 중앙값 약 100 Kb/s (VNC는 약 700 Kb/s) | v11, Windows Server 2012 EC2 1코어 2.4 GHz·2 GB, 대학 LAN에서 접속, 2019년 논문 | [독립] [Magaña 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6320061/) |
| 화질 | 사무 화면 MOS 중앙값 3(다른 제품은 프레임의 75% 이상이 5), 웹 2, 움직임이 큰 화면은 PSNR 25 dB 미만 | 〃 | [독립] [Magaña 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6320061/) |
| fps (WAN) | 13.48, 멈춤 9회 2.28초, 정지 후 SSIM 0.9605 | RTT 240.7 ms, 2560x1440, v15.84.8, Optimize speed, 2026-12-14 | [경쟁사 측정, 1회] [TailRemote WAN 시험](https://tailremote.com/blog/fastest-remote-desktop-benchmark) |
| CPU / 메모리 (WAN) | 2.53%(4 vCPU 전체 기준) / 188.4 MiB | 〃 | 〃 |
| fps (Wi-Fi LAN) | 47.34, 멈춤 0회 | 2940x1912, Mac 간, v15.84.8 | [경쟁사 측정, 1회] [TailRemote Mac 시험](https://tailremote.com/blog/best-remote-desktop-for-mac-benchmark) |
| CPU / 메모리 (LAN) | 81.7%(100% = 1코어) / 507.3 MiB | 〃 | 〃 |

- TeamViewer가 의뢰한 Qualitest 시험(2019, v14)은 연결 시간과 파일 전송이 가장 빨랐다고만 발표했고, 화면 지연·fps 숫자는 없다 [벤더 의뢰: TeamViewer] [Qualitest 보도자료](https://www.teamviewer.com/en/global/company/press/2019/qualitest-research-shows-competitive-advantages-of-teamviewer/).
- 공식 문서는 필요 대역폭 숫자 대신 세션의 연결 정보 창에서 전송량을 보고 직접 계산하라고 안내한다 [TeamViewer Data flow](https://www.teamviewer.com/en/global/support/knowledge-base/teamviewer-classic/remote-control/in-session-features/data-flow-in-connections/).

**호스트·브라우저·라이선스**
- Wayland 지원은 실험 단계다. GNOME은 무인 접속이 매우 제한적이고, 확실한 무인 접속에는 Xorg를 권한다 [TeamViewer Wayland](https://community.teamviewer.com/English/discussion/122410/teamviewer-support-on-wayland-experimental-state).
- (Classic) 웹 클라이언트로 브라우저에서 접속을 걸 수 있다. 단축키는 원격 OS와 접속하는 PC가 모두 Windows일 때만 동작하는 등 제한이 있다 [TeamViewer Web Client](https://www.teamviewer.com/en-us/global/support/knowledge-base/teamviewer-classic/modules/web-client/).
- 무료판은 개인·비상업용이다. 기기 기준 라이선스는 등록한 기기 수로 과금한다 [TeamViewer 제품 설명](https://www.teamviewer.com/en/legal/product-descriptions/teamviewer-remote/).

### Inferences
- 2019년 논문의 화질 결과(v11)를 현재 버전에 그대로 적용하면 안 된다. 다만 "먼저 흐리게, 나중에 선명하게"는 CRD의 top-off, DCV의 build-to-lossless와 같은 생각이라 업계 공통 기법으로 볼 수 있다.
- 감시 화면은 글자 가독성이 중요하므로, TeamViewer처럼 대역폭을 위해 화질을 깎는 기본값은 맞지 않는다.

### Gaps
- 캡처 API, 코덱, 스레드 구조, 자동 화질 규칙은 미공개. TeamViewer 명의 특허도 검색 엔진으로는 찾지 못했다.
- 현재 버전의 독립적인 지연·대역폭 측정: **수치 없음**.

## 4. Amazon DCV (이전 이름 NICE DCV)

### Takeaway
구조와 조절 항목이 공식 문서에 가장 잘 적혀 있다. 핵심은 전체 화면·타일·무손실의 **세 인코더 병행**, 4:2:0으로 먼저 보내고 멈춘 곳을 무손실 RGB로 채우기, QUIC이다. 그러나 **브라우저 클라이언트는 QUIC을 쓰지 못하고** EC2 밖에서는 유료 라이선스가 필요하다.

### Cited Findings

| 단계 | 문제 | 해결 방법 | 근거 (모두 공식) |
|---|---|---|---|
| 캡처 | 물리 화면과 가상 화면이 다르다 | 콘솔 세션은 데스크톱을 직접 캡처하고, Linux 가상 세션은 전용 X 서버(Xdcv)에서 캡처한다 | [DCV 세션](https://docs.aws.amazon.com/dcv/latest/adminguide/managing-sessions-intro.html) |
| 변경 감지 | 전체 프레임 처리는 낭비다 | 변경 영역으로 새 프레임을 만든다(`use-grabber-dirty-region`, 기본 켬) | [DCV 매개변수](https://docs.aws.amazon.com/dcv/latest/adminguide/config-param-ref.html) |
| 코덱 | 한 가지 방식이 모든 화면에 맞지 않는다 | 전체 프레임용, 타일용, 무손실용 인코더 3개가 동작하며 성능 카운터도 따로 나온다. 영상은 H.264 기반이다. 전환 규칙은 미공개 | [DCV imaging 카운터](https://docs.aws.amazon.com/dcv/latest/adminguide/dcv-server-imaging.html), [What Is DCV](https://docs.aws.amazon.com/dcv/latest/adminguide/what-is-dcv.html) |
| 하드웨어 | CPU 부담 | NVENC(NVIDIA), AMD GPU의 VAAPI 등을 쓰고 없으면 소프트웨어로 인코딩한다. 2026.0에서 H.264 슬라이스 분할과 Linux·macOS 클라이언트의 멀티스레드 디코딩이 추가됐다 | [DCV 릴리스 노트](https://docs.aws.amazon.com/dcv/latest/adminguide/doc-history-release-notes.html) |
| 글자 선명도 | 4:2:0의 색 번짐 | 기본은 4:2:0으로 보내고 **멈춘 부분을 완전 무손실 RGB로 갱신**한다. 4:4:4도 선택할 수 있으나 대역폭이 늘고 대부분의 클라이언트가 하드웨어 디코딩을 못 한다고 경고한다 | [High color accuracy](https://docs.aws.amazon.com/dcv/latest/userguide/using-high-color-accuracy.html) |
| 화질 적응 | 네트워크가 변한다 | 가용 대역폭과 지연에 맞춰 압축률을 바꾼다. 사용자는 "반응성"과 "화질" 중 고른다 | [What Is DCV](https://docs.aws.amazon.com/dcv/latest/adminguide/what-is-dcv.html) |
| 전송 | TCP는 패킷 하나를 잃으면 뒤가 멈춘다 | QUIC(UDP)을 2020.2에서 추가하고 2024.0부터 서버 기본값으로 켰다. 손실된 부분은 무시하고 도착한 프레임 조각을 최대한 쓴다. 인증은 계속 WebSocket으로 한다 | [AWS 블로그 2021-07](https://aws.amazon.com/blogs/hpc/pushing-pixels-with-nice-dcv/), [Disabling QUIC](https://docs.aws.amazon.com/dcv/latest/adminguide/disable-quic.html), [DCV 릴리스 노트](https://docs.aws.amazon.com/dcv/latest/adminguide/doc-history-release-notes.html) |
| 브라우저 표시 | 자바스크립트 디코딩이 느리다 | Chrome·Edge 94 이상에서 WebCodecs를 자동 사용한다. SDK는 WebGL이 필수이며 WebCodecs가 기본으로 켜져 있다 | [DCV 웹 클라이언트](https://docs.aws.amazon.com/dcv/latest/userguide/client-web.html), [Web Client SDK 릴리스 노트](https://docs.aws.amazon.com/dcv/latest/websdkguide/doc-history-release-notes.html) |

**설정값 (측정값이 아님)** — [DCV 매개변수](https://docs.aws.amazon.com/dcv/latest/adminguide/config-param-ref.html)

| 매개변수 | 기본값 | 뜻 |
|---|---|---|
| `target-fps` | -1 | 서버 특성과 세션 종류로 자동 결정. 0은 무제한. 2020.2 이전 기본은 25. NVIDIA GPU가 있는 콘솔 세션은 60으로 바뀌었다 ([DCV 릴리스 노트](https://docs.aws.amazon.com/dcv/latest/adminguide/doc-history-release-notes.html)) |
| `grabber-target-fps` | 0 | 캡처 fps 상한. 0은 백엔드 기본 동작 |
| `enable-qu` | 켬 | 화질 갱신(quality update) 전송 여부 |
| `enable-yuv444-encoding` | `default-off` | 클라이언트가 결정 |
| `max-compressor-threads` | 4 | 압축 스레드 최대 수 |
| `use-grabber-dirty-region` | 켬 | 변경 영역 사용 |
| `max-head-resolution` | 4096x2160 | 화면당 최대 해상도 |
| `web-client-max-head-resolution` | 1920x1080 | 브라우저 클라이언트 최대 해상도 |
| 웹소켓 keepalive | 10초 | 생존 신호 간격 |

**수치표: 비트레이트** — [벤더 측정] [AWS 블로그 2021-10](https://aws.amazon.com/blogs/hpc/putting-bitrates-into-perspective/)의 결과 그림을 직접 읽음. 2021-10, g4dn.xlarge(T4, 4 vCPU, 16 GB). DCV 버전은 적혀 있지 않다(2021.1 발표 직후).

| 내용 | 1024x768 | 1920x1080 | 3840x2160 |
|---|---|---|---|
| Word 편집 | 0.09 Mbps | 0.16 Mbps | 수치 없음 |
| PowerPoint | 0.78 | 1.30 | 수치 없음 |
| CFD 시각화 | 0.54 | 1.70 | 수치 없음 |
| 동영상 | 2.60 | 3.40 | 8.90 (QUIC) |
| 게임 | 3.00 | 6.00 | 6.80 (TCP) / 10.60 (QUIC) |

- AWS는 QUIC이 업무 화면의 대역폭을 바꾸지 않았다고 적었다. 게임 4K에서 QUIC이 높은 것은 그날 네트워크가 혼잡해서였고 다른 날에는 그런 차이가 없었다고 설명한다 [AWS 블로그 2021-10](https://aws.amazon.com/blogs/hpc/putting-bitrates-into-perspective/).
- 같은 글의 클라이언트 화면 예시는 25 fps, 네트워크 지연(왕복) 27 ms, 평균 4.8 Mbps, 최고 16.9 Mbps다. 예시 화면이지 시험 결과가 아니다 [AWS 블로그 2021-10](https://aws.amazon.com/blogs/hpc/putting-bitrates-into-perspective/).

| 최적화 | 전 → 후 | 근거 |
|---|---|---|
| GPU 없는 서버 최적화 | 전체 CPU 사용량 최대 30% 감소 (방법 미공개) | [벤더 주장] [DCV 릴리스 노트](https://docs.aws.amazon.com/dcv/latest/adminguide/doc-history-release-notes.html) |
| WebCodecs 사용 | "더 높은 fps", 수치 없음 | [벤더 주장] [DCV 릴리스 노트](https://docs.aws.amazon.com/dcv/latest/adminguide/doc-history-release-notes.html) |
| TCP → QUIC | 영상 비교만 있고 지연 수치 없음 | [벤더 주장] [AWS 블로그 2021-07](https://aws.amazon.com/blogs/hpc/pushing-pixels-with-nice-dcv/) |

종단 지연, 서버 CPU 절대값, 독립 측정: **수치 없음**. 다만 서버가 캡처-표시 지연(`Display Latency ms`), 인코딩 시간, 메가픽셀당 인코딩 시간, 버린 프레임 수를 카운터로 제공하므로 직접 잴 수 있다 [DCV imaging 카운터](https://docs.aws.amazon.com/dcv/latest/adminguide/dcv-server-imaging.html).

**호스트·브라우저·라이선스**
- 콘솔 세션(실제 화면)은 Windows, X11 Linux, macOS만 된다. **Wayland Linux는 가상 세션만** 된다 [DCV 세션](https://docs.aws.amazon.com/dcv/latest/adminguide/managing-sessions-intro.html).
- 웹 클라이언트는 화면 2개까지, 기본 최대 1920x1080이며 서버에서 바꿀 수 있다 [DCV 웹 클라이언트](https://docs.aws.amazon.com/dcv/latest/userguide/client-web.html). QUIC(UDP)은 지원하지 않는다 [브라우저 연결](https://docs.aws.amazon.com/dcv/latest/userguide/using-connecting-browser-connect.html).
- EC2에서는 추가 요금이 없다. 그 밖에서는 라이선스가 필요하고, 자동 평가판은 30일이다 [DCV 라이선스](https://docs.aws.amazon.com/dcv/latest/adminguide/setting-up-license.html).
- EULA는 제3자를 위한 서비스 대행이나 시간 공유 제공을 금지한다(예외 조항 있음, 법률 검토 필요) [DCV EULA](https://www.amazondcv.com/eula.html).

### Inferences
- 자체 도구 구성(64x64 타일 + WebSocket + 브라우저)은 DCV의 **브라우저 경로**와 가장 비슷하다. DCV도 브라우저에서는 WebSocket으로 서비스하므로, 첫 단계를 WebSocket으로 시작하는 것은 무리한 선택이 아니다.
- 타일 인코더와 전체 프레임 인코더를 함께 두는 구조는 "글자는 타일, 동영상은 H.264" 단계적 확장의 참고 사례다.
- Word 0.16 Mbps 같은 수치는 여러 대 감시의 회선 계산에 쓸 만한 벤더 기준점이지만, 자체 JPEG 타일에는 그대로 적용할 수 없다.
- 사내 일반 PC를 감시하려면 EC2 밖 라이선스 비용이 들고, 여러 화면을 한 번에 보는 기능은 문서에서 확인하지 못했다.

### Gaps
- 타일 크기, 무손실 코덱 종류, 세 인코더의 전환 기준은 미공개다. 2025.0에서 무손실 갱신 코덱을 개선했다고만 적혀 있다 [DCV 릴리스 노트](https://docs.aws.amazon.com/dcv/latest/adminguide/doc-history-release-notes.html).
- 제한된 네트워크에서 TCP와 QUIC의 지연·fps를 비교한 숫자는 찾지 못했다.

## 5. 제품 비교와 종합

### Takeaway
네 제품 중 셋에서 "먼저 보내고 멈추면 선명하게"를 확인했다. 속도 차이는 코덱보다 "보내지 않을 것을 고르는 일"과 대기열 관리에서 난다는 것이 코드로 확인된 CRD의 교훈이다. 같은 조건의 독립 비교는 여전히 없다.

### Cited Findings
근거는 1~4절의 링크와 같다.

| 항목 | CRD | AnyDesk | TeamViewer | Amazon DCV |
|---|---|---|---|---|
| 공개 수준 | 호스트 소스 공개 | 마케팅 설명 | 거의 미공개 | 문서 상세, 내부는 미공개 |
| 변경 감지 | OS 변경 영역 + 32x32 비교 | 미공개 | 미공개 | 변경 영역 사용 |
| 코덱 | AV1 기본, VP8/VP9 | DeskRT(독자) | 미공개 | H.264 + 타일 + 무손실 |
| 4:4:4 | 협상 시 가능 | 확인 안 됨 | 확인 안 됨 | 선택 가능 |
| 정지 화면 보정 | 양자화 10까지 | 미공개 | 고화질 층 재전송(v11 관찰) | 완전 무손실 RGB까지 |
| 전송 | WebRTC, UDP 우선, P2P/TURN | TCP 문서화, 직접/중계 | UDP/TCP 5938, 직접/중계 | QUIC 또는 WebSocket |
| 브라우저 뷰어 | 기본 방식 | 자료 충돌 | 있음, 기능 제한 | 있음, QUIC 불가, 기본 1080p |
| 기본 fps | 30 | 최대 60 주장 | 수치 없음 | 자동(NVIDIA 콘솔 60) |
| 종단 지연 | 수치 없음 | 32 ms (2020, 자사 의뢰) | 17 ms (2020, 경쟁사 의뢰) | 수치 없음 |
| WAN 240 ms fps (2026, 경쟁사 측정) | 12.60 | 11.85 | 13.48 | 수치 없음 |
| Wayland 실제 화면 | 코드에 PipeWire 경로 있음 | 불가 | 실험적 | 불가(가상 세션만) |
| 라이선스 | 무료, 상업 조건 미확인 | 동시 연결 수 | 개인 무료 / 기기·사용자 수 | EC2 무료, 그 외 유료 |

WAN fps는 60 fps 움직임 시험이며 업무 화면이 아니다. 세 제품의 차이는 1회 측정이라 순위로 읽으면 안 된다.

### Inferences
자체 개발에 적용할 순서 (모두 추론, 앞일수록 비용 대비 효과가 클 것으로 봄):
1. 뷰어마다 전송 대기를 최신 상태 1개로 제한하고, 버린 프레임의 변경 타일을 합친다 (CRD).
2. OS 변경 영역(DXGI dirty rect, XDAMAGE) 안에서만 타일을 비교한다 (CRD, DCV).
3. 움직일 때는 낮은 화질, 멈추면 고화질 또는 무손실로 다시 보낸다 (CRD, DCV).
4. 정지 화면은 전송을 멈추고 생존 신호만 보낸다 (CRD).
5. 스크롤 감지를 추가할지 실제 화면으로 재 보고 정한다 (AnyDesk 주장, CRD는 코덱에 맡김).
6. 넓은 면적이 계속 바뀌는 화면만 H.264/WebCodecs/WebRTC로 넘긴다 (DCV의 인코더 병행).
7. 처음부터 캡처·인코딩·대기·전송·표시 시간을 나눠 기록한다. CRD와 DCV 모두 단계별 시간을 통계로 남긴다.

도입 판단: 네 제품 모두 원격 조작이 중심이다. 보기 전용으로 여러 대를 상시 감시하는 용도의 공식 기능은 이번 조사에서 확인하지 못했다.

### Gaps
- 새로 찾은 제품 비교 수치는 벤더 의뢰(2020)와 경쟁사 측정(2026)이다. 2020년 이후 버전의 독립 측정은 없었다. 기존 노트 1절의 "독립 측정을 찾지 못한 제품" 목록은 그대로 유효하다.
- 기존 노트가 열지 못했던 두 자료를 이번에 읽었다. Magaña 2019(기존 노트 7.10)는 본문, ScienceSoft 보고서(7.11)는 PDF 원문이다. TeamViewer 기술 설명은 v11 기준임에 주의한다.
- 열지 못한 자료: anydesk.com 전체와 blog.anydesk.com, PassMark 2020 PDF, windowsreport.com, repost.aws, Chromium 커밋 이력.
