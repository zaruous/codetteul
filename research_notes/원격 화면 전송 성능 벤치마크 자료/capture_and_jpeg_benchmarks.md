# 화면 캡처 API와 JPEG 인코더 속도 벤치마크 자료 (Rust 원격 모니터링 에이전트용)

조사 시점: 2026-12-28 (UTC). 표기 규칙:
- **[읽음-전체]** 원문 전체를 직접 읽음 / **[읽음-일부]** 원문 일부(README, 특정 소스 파일, grep 결과)만 읽음 / **[요약만]** 검색 결과 요약만 봄(원문 미확인) / **[열지 못함]** 접근 실패.
- **[자체보고]** 는 제작자·벤더가 스스로 잰 수치.
- "추론"이라고 적은 항목은 출처에 없는 내용을 내가 계산·해석한 것이다.
- 기준 크기: 1080p = 1920x1080 = 2.07 MP, BGRA 8.29 MB / 4K = 3840x2160 = 8.29 MP, BGRA 33.2 MB.

---

## 1. Windows: GDI BitBlt vs DXGI Desktop Duplication vs Windows.Graphics.Capture(WGC)

### Takeaway
세 방식을 같은 조건에서 1080p/4K로 나란히 잰 공개 벤치마크(ms/프레임)는 **찾지 못했다**. 확인된 것은 (1) Desktop Duplication은 dirty rect와 move rect를 문서상 공식 제공, (2) WGC는 Windows 11 24H2(빌드 26100)부터 `DirtyRegionMode`와 "변화 없는 프레임 건너뛰기"가 생김, (3) 수치는 DXcam의 자체보고(240Hz 화면에서 239 fps)와 개별 이슈 보고 정도라는 점이다.

### Cited Findings
- Desktop Duplication은 `GetFrameDirtyRects`(겹치지 않는 변경 사각형)와 `GetFrameMoveRects`(이동 사각형: 대상 rect + 원본 점, 크기 변화 없음)를 제공한다. 복원 순서는 "move 먼저, dirty 나중". 프레임 포맷은 항상 `DXGI_FORMAT_B8G8R8A8_UNORM`. — [Microsoft Learn: Desktop Duplication API](https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/desktop-dup-api) (2025-04 갱신)
- OS가 처리되지 않은 갱신을 누적하다 공간이 모자라면 영역을 합쳐(coalesce) 실제로 안 바뀐 픽셀까지 dirty로 보고할 수 있다. — [같은 문서](https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/desktop-dup-api)
- 회전된 화면은 표면이 회전되지 않은 채로 오므로 앱이 직접 회전 처리해야 하고, 커서는 프레임에 그려져 있을 수도 따로 올 수도 있어 `GetFramePointerShape`로 직접 그려야 한다. — [같은 문서](https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/desktop-dup-api)
- `DuplicateOutput` 실패 조건: `E_ACCESSDENIED`(현재 데스크톱 접근 권한 없음. "LOCAL_SYSTEM으로 실행되는 앱만 secure desktop 접근 가능"), `DXGI_ERROR_UNSUPPORTED`(8bpp, non-DWM 모드 등. 데스크톱 전환/모드 변경 알림 뒤 재시도), `DXGI_ERROR_NOT_CURRENTLY_AVAILABLE`(세션당 동시 복제 프로세스 기본 4개 한도), `DXGI_ERROR_SESSION_DISCONNECTED`. `pDevice`는 해당 출력이 연결된 어댑터에서 만든 장치여야 한다(= 멀티 GPU 제약). 전체 데스크톱은 출력(모니터)마다 따로 복제해야 하고 출력 간 타이밍 동기화 수단은 없다. 성능은 `DuplicateOutput1` 권장. — [Microsoft Learn: IDXGIOutput1::DuplicateOutput](https://learn.microsoft.com/en-us/windows/win32/api/dxgi1_2/nf-dxgi1_2-idxgioutput1-duplicateoutput) (2024-02 갱신)
- WGC `GraphicsCaptureSession`은 Windows 10 1803(17134)에서 도입, `IsCursorCaptureEnabled`는 2004(19041). 속성 목록에 `DirtyRegionMode`, `MinUpdateInterval`, `IncludeSecondaryWindows`, `IsBorderRequired`가 있다. — [Microsoft Learn: GraphicsCaptureSession](https://learn.microsoft.com/en-us/uwp/api/windows.graphics.capture.graphicscapturesession) (2026-07 갱신)
- `DirtyRegionMode` 속성 문서의 적용 버전은 `winrt-26100` 이상(= Windows 11 24H2 SDK)뿐이다. enum `GraphicsCaptureDirtyRegionMode`는 `ReportOnly = 0`, `ReportAndRender = 1` 두 값이며 UniversalApiContract 1245184(= v19) 소속. 두 값의 설명란은 문서에 **비어 있다**. — [DirtyRegionMode 속성](https://learn.microsoft.com/en-us/uwp/api/windows.graphics.capture.graphicscapturesession.dirtyregionmode), [GraphicsCaptureDirtyRegionMode enum](https://learn.microsoft.com/en-us/uwp/api/windows.graphics.capture.graphicscapturedirtyregionmode) (2025-11 갱신)
- WebRTC(Chromium) 소스 주석: "Windows 11 24H2 이상에서는 `TryGetNextFrame()`이 변경된 영역이 있을 때만 프레임을 돌려주므로 전체 메모리 비교를 생략할 수 있다". 그 이전 OS에서는 WebRTC가 CPU 쪽에서 직접 프레임 비교를 한다. 노란 테두리 제거(`IsBorderRequired(false)`)는 "10.0.20348.0 이상, 사실상 Windows 11" 필요. `IncludeSecondaryWindows`는 24H2(10.0.26100.0) 추가. WGC 프레임을 CPU로 가져올 때는 `CopySubresourceRegion` → `Map` → 메모리 복사를 거친다. — [WebRTC wgc_capture_session.cc](https://webrtc.googlesource.com/src/+/refs/heads/main/modules/desktop_capture/win/wgc_capture_session.cc)
- WebRTC `IsWgcSupported` 주석: 활성 디스플레이가 없으면 `CreateForMonitor`가 크래시(Win11에서 수정, 그래도 화면 캡처 불가). 전체 가상 화면(모든 모니터 동시) 캡처 버그는 20H1에서 수정. — [WebRTC wgc_capturer_win.cc](https://webrtc.googlesource.com/src/+/refs/heads/main/modules/desktop_capture/win/wgc_capturer_win.cc)
- WebRTC의 Desktop Duplication 구현은 move rect와 dirty rect 메타데이터를 읽어 갱신 영역으로 쓰고, 회전된 출력은 역회전 처리한다. — [WebRTC dxgi_output_duplicator.cc](https://webrtc.googlesource.com/src/+/refs/heads/main/modules/desktop_capture/win/dxgi_output_duplicator.cc)
- [자체보고] DXcam(Python, Desktop Duplication): 240 fps로 그려지는 화면에서 새 프레임만 셌을 때 DXcam 239.19 fps(표준편차 1.25), D3DShot 118.36, python-mss 75.87. 목표 60 fps 설정 시 DXcam 61.71, D3DShot 47.11. 조건: Ryzen 5900X + RTX 3090, Chrome 탭 약 30개 + VS Code 실행 중, Blur Busters UFO 테스트, 5회 평균. 벤치마크 해상도는 명시 없음(소개 문구에 "240+fps on 1080p"만 있음). — [ra1nty/DXcam README](https://github.com/ra1nty/DXcam)
- WGC `MinUpdateInterval` 이슈(2024-10, 미해결): 144 fps 콘텐츠에서 25 ms 설정 → 약 40 fps, 17 ms → 약 60 fps, **기본값 0 ~ 1 ms 미만 → 약 50 fps로 제한**, 1000 µs → 144 fps. GPU 사용률 약 50%일 때 WGC 캡처가 144 → 약 100 fps로 떨어짐. 작성자는 "24H2에서 Desktop Duplication이 깨지기 전에는 그쪽이 더 빨랐다"고 주장. 관리자(robmikh)는 재현하지 못했다고 답함. — [robmikh/Win32CaptureSample #82](https://github.com/robmikh/Win32CaptureSample/issues/82)
- "화면 DC에서 `GetPixel`/`BitBlt`로 읽는 것은 상대적으로 느리다"(Raymond Chen 본문, 2021-12-23). "Graphics Capture는 사실상 오버헤드 0, Desktop Duplication보다 훨씬 낫다"는 **댓글**(Péter Major)이고, 다른 댓글(Adam Walling)은 "Desktop Duplication이 일관되게 동작하지 않아 고생했다"고 씀. 수치 없음. — [The Old New Thing 2021-12-23](https://devblogs.microsoft.com/oldnewthing/20211223-00/?p=106050)
- OBS 지식베이스: OBS 27에서 추가된 "Windows 10 (1903 and up)"(= WGC) 방식은 OBS와 모니터가 서로 다른 GPU에 있어도 동작한다. 노란 테두리는 Microsoft API가 보안상 붙이는 것. — [OBS KB: Laptop Troubleshooting](https://obsproject.com/kb/laptop-troubleshooting) [요약만]
- OBS 포럼: "WGC의 주된 이점은 사용자 개입 없이 GPU 간 캡처가 되는 것, DXGI는 디스플레이와 같은 GPU에서 OBS가 돌아야 한다". 성능 우열을 묻는 질문에는 수치 답변이 없다. — [OBS forum: WGC vs DXGI](https://obsproject.com/forum/threads/windows-graphics-capture-vs-dxgi-desktop-duplication.149320) [요약만]
- Magpie 위키 비교표(2025-08 수정): Desktop Duplication은 "Windows 10 2004 필요", 소스 창이 여러 모니터에 걸치면 불가, 녹화/스트리밍 프로그램에 안 잡힘. GDI는 DirectComposition(UWP 등) 창을 못 잡음. Graphics Capture를 1순위로 권장. — [Blinue/Magpie wiki](https://github.com/Blinue/Magpie/wiki/Comparison-of-capture-methods)

### Inferences
- (추론) 타일 diff + JPEG 구조에는 Desktop Duplication이 가장 잘 맞는다. dirty rect를 OS가 주므로 diff 범위를 그 사각형 안 타일로 줄일 수 있고, move rect는 스크롤·창 이동을 "복사 명령"으로 보낼 수 있다. 다만 dirty rect가 과대 보고될 수 있으므로 타일 비교(해시)는 유지해야 한다.
- (추론) WGC는 24H2 미만에서는 "바뀐 곳" 정보를 주지 않으므로 전 화면을 직접 비교해야 한다. 24H2 이상에서는 정지 화면 프레임이 아예 오지 않고 `DirtyRegionMode`도 쓸 수 있으나, 문서 설명이 비어 있어 실제 동작은 직접 확인이 필요하다.
- (추론) 두 방식 모두 GPU 텍스처 → CPU 메모리 복사(`CopyResource`/`Map`)가 필수이고, JPEG를 CPU로 인코딩하는 한 이 비용은 피할 수 없다. 이 단계의 ms 수치는 출처에서 찾지 못했다.
- (추론) 로그인 화면·UAC(secure desktop)까지 보려면 에이전트를 LOCAL_SYSTEM 서비스로 띄우고 사용자 세션에 캡처 프로세스를 실행해야 하며, 데스크톱 전환 때 `DXGI_ERROR_ACCESS_LOST` 후 재생성 루프가 필요하다. WGC가 secure desktop을 잡을 수 있는지는 이번 조사에서 근거를 찾지 못했다.
- (추론) WGC를 쓸 때는 `MinUpdateInterval`을 명시적으로 1 ms 이상으로 설정하는 편이 안전하다(#82 보고가 사실이라면 기본값에서 약 50 fps 제한).

### Gaps
- BitBlt / Desktop Duplication / WGC를 같은 기계에서 1080p·4K로 잰 ms/프레임 수치: **찾지 못함**. Stack Overflow 스레드(kiwix 미러)는 401로 열지 못했고, juejin 글("DXGI 7 ms/프레임, 2560x1600, mss 115 ms")은 본문이 로드되지 않아 검색 요약으로만 확인함(신뢰도 낮음).
- OBS Studio 공식 문서·이슈에서 캡처 방식별 측정값: 찾지 못함(정성적 설명만 있음).
- GPU → CPU readback(1080p/4K `Map` + memcpy)의 측정 ms: 찾지 못함.
- 세션 0(서비스 세션)에서 Desktop Duplication/WGC가 실패한다는 Microsoft 문서 문구: 직접 확인하지 못함(`DuplicateOutput` 문서에는 secure desktop과 LOCAL_SYSTEM 언급만 있음).
- `DirtyRegionMode`의 정확한 의미(ReportOnly와 ReportAndRender 차이): 문서 설명 공란. `Direct3D11CaptureFrame.DirtyRegions` 문서는 열어 보지 않았다.
- 24H2에서 Desktop Duplication이 "깨졌다"는 주장(Win32CaptureSample #83)의 실체: 확인하지 않음.

---

## 2. Linux: X11(XGetImage / XShm / XDamage)와 Wayland(PipeWire + xdg-desktop-portal)

### Takeaway
X11의 XGetImage 대 XShmGetImage, PipeWire의 dmabuf 대 shm에 대해 **현대 하드웨어 1080p/4K 기준 ms 수치는 찾지 못했다**. 정성적으로는 "MIT-SHM이 빠르다", "dmabuf가 안 잡혀 shm으로 떨어지면 4K에서 CPU 복사 부담이 크다"는 보고가 있고, 무인 재사용은 ScreenCast 포털 v4의 `restore_token` + `persist_mode=2`로 가능하되 토큰은 1회용이다.

### Cited Findings
- ScreenCast 포털: `restore_token`과 `persist_mode`는 인터페이스 **버전 4**에서 추가. `persist_mode` 0 = 유지 안 함(기본), 1 = 앱 실행 중에만, 2 = 명시적으로 취소할 때까지. 허용되면 `Start()` 응답에 새 `restore_token`이 온다. **"restore token은 한 번 쓰면 무효"**이고, 복원 실패 시 값은 무시되고 사용자에게 다시 묻는다. — [xdg-desktop-portal ScreenCast 문서](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.ScreenCast.html)
- 같은 문서: `cursor_mode`(v2)는 1 Hidden / 2 Embedded / 4 Metadata, 기본 Hidden, 광고되지 않은 모드를 요청하면 세션이 닫힌다. 소스 타입은 1 MONITOR / 2 WINDOW / 4 VIRTUAL. `OpenPipeWireRemote()`가 fd를 돌려주고 `pw_context_connect_fd`로 연결. v6부터 node id 대신 `pipewire-serial` 권장. — [같은 문서](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.ScreenCast.html)
- WebRTC X11 캡처러는 XDamage(`XDamageReportNonEmpty`) + XFixes 영역으로 변경 사각형을 모아 그 부분만 캡처한다. 소스에 "Desktop Effects가 켜졌거나 DAMAGE 알림을 제대로 보고하지 않는 그래픽 드라이버(nVidia, ATI)처럼 실패가 알려진 상황에서는 DAMAGE를 꺼야 한다"는 TODO가 남아 있다. — [WebRTC screen_capturer_x11.cc](https://webrtc.googlesource.com/src/+/refs/heads/main/modules/desktop_capture/linux/x11/screen_capturer_x11.cc)
- WebRTC의 X 서버 픽셀 버퍼는 XShmGetImage를 쓰고 실패 시 XGetImage로 폴백한다(디스플레이 재구성 중 XShmGetImage가 실패할 수 있음). — [x_server_pixel_buffer.cc (Firefox 미러)](https://arai.searchfox.org/firefox-main/source/third_party/libwebrtc/modules/desktop_capture/linux/x11/x_server_pixel_buffer.cc) [요약만]
- 2005년 xorg 메일링 리스트: 1280x1024 데스크톱 캡처에 약 1.5초가 걸렸다는 보고, 무료 nv 드라이버에서 NVIDIA 전용 드라이버로 바꾸니 XGetImage가 크게 빨라졌다는 보고. **20년 전 하드웨어 수치로 현재에는 참고 불가.** — [xorg list 2005-04](https://lists.freedesktop.org/archives/xorg/2005-April/007307.html) [요약만]
- KDE 버그: DMA-BUF를 쓰지 않는 클라이언트(krfb) 때문에 KWin이 shm으로 폴백하면 CPU 부담이 커져 kwin_wayland가 코어 1개를 다 씀. — [KDE bug 464800](https://bugs.kde.org/show_bug.cgi?id=464800) [요약만]
- OBS 이슈 보고: Intel Arc에서 KWin이 제시한 dmabuf modifier 협상이 실패해 linear/SHM으로 폴백, 4K에서 프레임당 약 32 MB CPU 복사로 fps가 거의 0. 측정 벤치마크가 아니라 사용자 이슈 보고. — [OBS issue 13669 (미러)](https://obs-versions.com/community/issues/13669) [요약만]
- GNOME Mutter는 화면 공유 시 shm 대신 DMA-BUF를 넘기는 기능을 이슈/MR로 추가했다. — [mutter issue 639](https://gitlab.gnome.org/GNOME/mutter/issues/639), [MR 1086](https://gitlab.gnome.org/GNOME/mutter/merge_requests/1086) [요약만]
- PipeWire 문서: 소비자는 dequeue한 버퍼 타입을 확인해 `SPA_DATA_MemFd`/`SPA_DATA_MemPtr`이면 SHM 폴백 경로로 처리. — [PipeWire DMA-BUF 문서](https://docs.pipewire.org/page_dma_buf.html) [요약만]
- RustDesk scrap의 Wayland 경로는 GStreamer `pipewiresrc`(`always-copy=true`) → appsink로 시스템 메모리 프레임을 받고, 실패하면 linear DMA-BUF(`drm-format={XR24,XB24}`) 파이프라인으로 재시도해 프레임을 복사해 낸다. COSMIC 대응으로 videoconvert 삽입. `restore_token` 지원 여부를 포털 버전으로 판별하는 코드가 있다. — [rustdesk libs/scrap/src/wayland/pipewire.rs](https://github.com/rustdesk/rustdesk/blob/master/libs/scrap/src/wayland/pipewire.rs)

### Inferences
- (추론) X11에서는 XShm(MIT-SHM)으로 전체 화면을 받고 XDamage를 "힌트"로만 쓰는 구성이 안전하다. XDamage는 드라이버·컴포지터에 따라 누락될 수 있다는 WebRTC 주석이 있으므로, 주기적 전체 타일 해시 비교로 보정해야 한다.
- (추론) Wayland에서는 화면 변경 영역(damage)을 포털 표준으로 받는다는 근거를 찾지 못했다. 따라서 Wayland에서는 전 화면 타일 diff가 기본 경로가 된다.
- (추론) JPEG를 CPU로 인코딩할 것이므로 dmabuf를 받아도 결국 CPU로 내려받아야 한다. shm(MemFd) 수신이 구현은 가장 단순하지만, 컴포지터 쪽 복사 비용이 생긴다(KDE 버그 사례).
- (추론) 무인 재접속: 첫 1회는 사용자가 포털 창에서 승인해야 하고, 이후 `persist_mode=2`로 받은 토큰을 매 세션마다 새 토큰으로 교체 저장해야 한다(1회용이므로).

### Gaps
- XGetImage 대 XShmGetImage의 최근 하드웨어 1080p/4K ms 수치: **찾지 못함**.
- PipeWire dmabuf 대 shm 수신의 프레임당 ms: **찾지 못함**.
- GNOME / KDE / wlroots(xdg-desktop-portal-wlr)별 `restore_token` 지원 버전과 동작 차이: 이번 조사에서 1차 출처를 확인하지 못함. wlroots 관련 결과는 전혀 나오지 않았다.
- 로그인 화면(GDM/SDDM greeter)과 잠금 화면을 Wayland에서 캡처할 수 있는지: 조사하지 못함.

---

## 3. Rust 캡처 crate들의 실제 백엔드

### Takeaway
조사한 6개 crate 중 속도 벤치마크 수치를 공개한 곳은 **하나도 없다**. 백엔드는 Cargo.toml과 소스로 확인했다: `windows-capture`는 WGC + DXGI 둘 다, `xcap`은 Windows 기본 DXGI(WGC는 feature), `scap`은 WGC/PipeWire/ScreenCaptureKit, RustDesk `scrap`은 DXGI / XCB-SHM / PipeWire(GStreamer), `captrs`는 Desktop Duplication / XGetImage이며 유지보수 중단.

### Cited Findings
| crate | 확인한 버전 | Windows | Linux X11 | Linux Wayland | 비고 |
|---|---|---|---|---|---|
| `windows-capture` | 2.0.1 | WGC(주), DXGI Desktop Duplication(`DxgiDuplicationApi`) | 해당 없음 | 해당 없음 | `DirtyRegionSettings`, `DrawBorderSettings`, `CursorCaptureSettings`, `MinimumUpdateIntervalSettings` 제공. "Fastest" 문구만 있고 수치 없음 [자체보고] |
| `xcap` | 0.11.0 | DXGI 기본, `wgc` feature로 WGC | xcb(randr, res) | GNOME=Mutter, KDE=KWin 고유 프로토콜, COSMIC 고유, 그 외 ScreenCast 포털(ashpd + pipewire 0.10) | 녹화는 "WIP". Wayland는 "일부 시나리오 미지원". 벤치마크 없음 |
| `scap` | 0.1.0-beta.1 | `windows-capture = "1.5.0"`(WGC) | 없음 | pipewire 0.8 + dbus | Cargo.toml의 저장소 주소는 helmerapp/scap. 벤치마크 없음 |
| `scrap`(RustDesk 포크) | 0.5.0 | DXGI(winapi dxgi1_2/1_5/1_6, d3d11) | xcb + SHM(`xcb_shm_get_image`) | `wayland` feature: GStreamer pipewiresrc + dbus/zbus, `drm` feature: libdrmtap를 런타임 dlopen | README 요구사항: DirectX 11.1 / XCB+SHM+RandR |
| `captrs` | 0.3.1 | `dxgcap`(Desktop Duplication) | `x11cap`(`xlib::XGetImage`) | 없음 | README 첫 줄 "UNMAINTAINED", AGPL-3.0 |
| `screenshots` | 확인 못 함 | — | — | — | `xcap`과 같은 저자(nashaofu)의 이전 이름으로 알고 있으나 이번에 저장소를 열어 확인하지 않음 |

- 출처: [windows-capture README](https://github.com/NiiightmareXD/windows-capture), [windows-capture Cargo.toml](https://raw.githubusercontent.com/NiiightmareXD/windows-capture/main/Cargo.toml), [xcap README](https://github.com/nashaofu/xcap), [xcap Cargo.toml](https://raw.githubusercontent.com/nashaofu/xcap/master/Cargo.toml), [scap README](https://github.com/CapSoftware/scap), [scap Cargo.toml](https://raw.githubusercontent.com/CapSoftware/scap/main/Cargo.toml), [scrap lib.rs](https://raw.githubusercontent.com/rustdesk/rustdesk/master/libs/scrap/src/lib.rs), [scrap Cargo.toml](https://raw.githubusercontent.com/rustdesk/rustdesk/master/libs/scrap/Cargo.toml), [scrap x11/capturer.rs](https://raw.githubusercontent.com/rustdesk/rustdesk/master/libs/scrap/src/x11/capturer.rs), [captrs README](https://github.com/bryal/captrs)
- xcap README: WGC 녹화는 SDR만, HDR 스크린샷은 항상 DXGI. 프레임 큐는 Linux 최신 2프레임, macOS/Windows 1프레임. COSMIC 고유 캡처는 최대 30 fps. — [xcap README](https://github.com/nashaofu/xcap)
- xcap Linux 빌드 의존성: pkg-config, libclang-dev, libxcb1-dev, libxrandr-dev, libdbus-1-dev, libpipewire-0.3-dev, libwayland-dev. — [xcap README](https://github.com/nashaofu/xcap)

### Inferences
- (추론) dirty rect를 Rust에서 바로 쓰려면 Windows는 `windows-capture`(WGC dirty region 설정 + DXGI API 모두 노출)가 후보다. `xcap`과 `scap`의 README에는 dirty rect 노출 언급이 없다.
- (추론) Linux X11 + SHM을 이미 구현한 참고 코드는 RustDesk `scrap`이 가장 직접적이다. 다만 RustDesk는 AGPL-3.0이므로 코드 복사 시 라이선스 영향이 있다(`scrap` 자체 Cargo.toml은 MIT로 표기).
- (추론) `captrs`는 XGetImage(SHM 아님) + 유지보수 중단 + AGPL이라 신규 채택 대상에서 제외하는 것이 합리적이다.

### Gaps
- 6개 crate 모두 공개된 속도 벤치마크 없음. 이슈 트래커의 속도 관련 보고는 개별적으로 읽지 못했다(scap 미해결 이슈 38건 내용 미확인).
- `screenshots` crate의 현재 상태와 백엔드: 직접 확인 못 함.
- docs.rs 페이지는 열지 않았고 GitHub 원본(README, Cargo.toml, 일부 소스)으로 대신 확인했다. crates.io 최신 릴리스 버전과 저장소 main 브랜치 버전이 다를 수 있다.
- `xcap`의 Windows DXGI 경로가 Desktop Duplication인지 여부는 README 표현("DXGI")까지만 확인했고 소스는 보지 않았다.

---

## 4. JPEG 인코더 속도

### Takeaway
libjpeg-turbo 공식 성능 페이지는 **1.5.x 기준 상대 배율만** 있고(libjpeg 대비 압축 3.2 ~ 6.9배), 절대 MP/s 수치와 AVX2/3.x 수치는 없다. 최근 절대 수치는 zenjpeg 저자의 자체 벤치마크(Ryzen 9 7900X, 11.46 MP, progressive Q85 4:2:0: libjpeg-turbo 3.2.1 78.67 ms)뿐이며, **baseline(순차) 인코딩의 최근 절대 수치는 찾지 못했다**. Rust `image` crate의 JPEG 인코더는 내부적으로 `jpeg-encoder` crate이고, 이 crate의 SIMD는 AVX2만이다.

### Cited Findings
- libjpeg-turbo 1.5.x, Linux, 품질 95, 비-그레이스케일 압축 속도 배율: libjpeg v6b 대비 x86-64 3.47 ~ 6.00배 / x86 3.41 ~ 5.68배, libjpeg v8d 대비 x86-64 3.46 ~ 6.91배 / x86 3.22 ~ 6.11배, Intel IPP v7.1 대비 0.989 ~ 1.34배(x86-64). ARM(Android/iOS) libjpeg v6b 대비 압축 Armv8 2.91 ~ 4.11배, Armv7 3.04 ~ 3.96배. [자체보고] — [libjpeg-turbo Performance](https://libjpeg-turbo.org/About/Performance) (2021-02 최종 수정)
- 같은 페이지: 시험 이미지 1240x960 Viewperf 캡처 3장 + 3072x2048 + 3136x2352, 명령 `tjbench {image} 95 -rgb -qq -nowrite -warmup 10`, 서브샘플링 gray/4:2:0/4:2:2/4:4:4. CPU 모델명은 페이지에 없음. "2.0.x와 2.1에서 최신 x86 CPU 성능이 크게 개선됐다"고만 적고 수치는 없음. TurboJPEG 래퍼는 품질 96 ~ 100에서 느린 정수 DCT를 쓴다. — [같은 페이지](https://libjpeg-turbo.org/About/Performance)
- libjpeg-turbo README: SIMD 양자화 함수는 품질 98 ~ 100에서 필요한 값을 만들 수 없어 그 구간은 비-SIMD 양자화를 쓴다. `JSIMD_FORCENONE=1`로 SIMD를 끌 수 있다. — [libjpeg-turbo README](https://github.com/libjpeg-turbo/libjpeg-turbo/blob/main/README.md) [읽음-일부]
- libjpeg-turbo는 MMX, SSE2, AVX2, Neon, AltiVec SIMD를 쓴다. — [FSF Directory](https://directory.fsf.org/wiki/libjpeg-turbo) [요약만]
- [자체보고] zenjpeg 0.9.1 벤치마크(Linux x86-64, Ryzen 9 7900X, 1스레드, CLIC 2025 사진 4장 합계 11,458,560 픽셀, 5프로세스 x 10라운드 평균). Progressive 4:2:0 Q85 **인코딩**: zenjpeg(trellis 끔) 64.46 ms, libjpeg-turbo 3.2.1 78.67 ms, jpegli 80.64 ms. trellis 켠 경우 zenjpeg 261.55 ms, mozjpeg 4.1.1 421.45 ms. Progressive **디코딩**: zenjpeg 33.88, libjpeg-turbo 47.89, mozjpeg 47.80, jpegli 69.20 ms. Baseline 디코딩: zenjpeg 14.4 ms, libjpeg-turbo 14.0 ms. 저자 주의: "품질 척도와 스캔 스크립트가 달라 지각 품질이나 출력 크기를 맞추지 않았다". — [zenjpeg benchmarks/zenjpeg-0.9.1.md](https://github.com/imazen/zenjpeg/blob/main/benchmarks/zenjpeg-0.9.1.md), [zenjpeg README](https://github.com/imazen/zenjpeg)
- zenjpeg: 4 MCU 행마다 restart(RST) 마커를 넣으면 파일 4개 합계 288바이트(0.03%) 증가, 8 워커 병렬 디코딩 4.98 ms(1스레드 libjpeg-turbo 15.11 ms 대비 3.03배). — [같은 문서](https://github.com/imazen/zenjpeg/blob/main/benchmarks/zenjpeg-0.9.1.md)
- `image` crate의 JPEG 인코더는 `use jpeg_encoder::Encoder;`로 `jpeg-encoder` crate를 감싼다(main 브랜치 `src/codecs/jpeg/encoder.rs`). — [image-rs/image encoder.rs](https://github.com/image-rs/image/blob/main/src/codecs/jpeg/encoder.rs)
- `jpeg-encoder` 0.8.0: baseline/progressive, 크로마 서브샘플링, 최적 허프만, restart interval 지원. `simd` feature는 "현재 AVX2만" 지원하고 **기본 꺼짐**(기본은 `unsafe` 없음). NEON 언급 없음. README에 벤치마크 수치 없음. MSRV 1.89. — [vstroebel/jpeg-encoder](https://github.com/vstroebel/jpeg-encoder), [Cargo.toml](https://raw.githubusercontent.com/vstroebel/jpeg-encoder/main/Cargo.toml)
- `turbojpeg` crate는 libturbojpeg C 라이브러리 바인딩이며 소스 빌드에 보통 CMake, C 컴파일러, NASM이 필요하다. README에 벤치마크 없음. — [honzasp/rust-turbojpeg](https://github.com/honzasp/rust-turbojpeg)
- 순수 Rust mozjpeg 포트 문서들: trellis 모드에서 C mozjpeg보다 6 ~ 7% 빠르다는 주장, 초기 포트는 baseline이 C보다 약 4배 느렸다는 서술(C 쪽 SIMD 엔트로피 코딩 때문). [자체보고] — [mozjpeg-rs docs.rs](https://docs.rs/crate/mozjpeg-rs/0.9.0), [mozjpeg-oxide](https://docs.rs/crate/mozjpeg-oxide/0.2.2/source/README.md) [요약만]
- libjpeg-turbo 메일링 리스트: Xeon(AVX2)와 SSE2 전용 CPU에서 baseline 압축 기준 libjpeg-turbo가 Jpegli보다 약 2 ~ 8배 빠름. — [libjpeg-turbo-users 그룹](https://groups.google.com/g/libjpeg-turbo-users/c/RKIre8XzhjE) [요약만]
- (디코딩 참고) Google 벤치마크: `jpeg-decoder`는 큰 이미지에서 turbojpeg보다 약 30% 더 걸림. — [google/decoder-benchmarks-for-rust](https://github.com/google/decoder-benchmarks-for-rust) [요약만]

### Inferences
- (추론, 계산) zenjpeg 수치에서 libjpeg-turbo progressive 인코딩은 11.46 MP / 78.67 ms = 약 146 MP/s, 1080p(2.07 MP) 한 장으로 환산하면 약 14 ms다. 사진 콘텐츠·1스레드·progressive 조건이므로, 화면 콘텐츠·baseline·타일 단위에서는 값이 달라진다. 이 환산은 출처에 없는 내 계산이다.
- (추론) 원격 모니터링 타일은 baseline + 고정 허프만 + trellis 없음이 맞다. mozjpeg 계열(trellis)은 같은 조건에서 libjpeg-turbo progressive보다 약 5배 느린 수치(421 대 79 ms)가 있어 실시간에는 부적합하다.
- (추론) `image` crate 경로를 쓰면 `jpeg-encoder`의 `simd` feature가 켜지는지 따로 확인해야 한다(기본 꺼짐). ARM(NEON) 에이전트에서는 `jpeg-encoder`에 SIMD가 없으므로 `turbojpeg`(libjpeg-turbo Neon) 쪽이 유리할 가능성이 크다. 수치 근거는 없다.
- (추론) 변경 타일만 인코딩하므로 실제 프레임당 인코딩 시간은 "변경 면적 비율 x 전체 프레임 시간"에 가깝고, 타일을 여러 스레드에 나누면 거의 선형으로 줄어든다(타일은 서로 독립).

### Gaps
- libjpeg-turbo 2.x/3.x의 AVX2 baseline **압축** 절대 수치(MP/s): 찾지 못함. openbenchmarking.org tjbench 페이지는 403/Cloudflare 차단으로 **열지 못했고**, 검색 요약상 그 테스트는 압축이 아닌 **디코딩** 처리량으로 보인다(확인 불가).
- `image` crate / `jpeg-encoder` / `turbojpeg` crate / `mozjpeg` crate를 같은 조건에서 비교한 인코딩 벤치마크: **찾지 못함**.
- `zune-jpeg`는 디코더이며 이번 조사에서 저장소를 열지 않았다. 수치 없음.
- 화면 콘텐츠(텍스트, UI)에 대한 JPEG 인코딩 속도 측정: 찾지 못함. 모든 수치가 사진 또는 3D 렌더 캡처 기준이다.
- libjpeg-turbo ARM Neon의 최신 수치: 1.5.x 배율만 있음.

---

## 5. 프레임 diff(memcmp / 해시)와 BGRA → YUV 색 변환 비용

### Takeaway
해시는 xxHash 저자 벤치마크로 XXH3(AVX2) 59.4 GB/s, XXH3(SSE2) 31.5 GB/s, 메모리 복사 기준선 28.0 GB/s(i7-9700K)가 있고, 색 변환은 Rust `yuv` crate 저자 벤치마크로 1997x1331 RGBA → YUV 4:2:0이 0.26 ~ 0.79 ms(플랫폼별)다. 둘 다 자체보고이며, 화면 타일 diff 자체를 잰 벤치마크는 찾지 못했다.

### Cited Findings
- [자체보고] xxHash 벤치마크(Intel i7-9700K, Ubuntu x64 20.04, clang 10 `-O3`): XXH3(AVX2) 59.4 GB/s, XXH128(AVX2) 57.9, XXH3(SSE2) 31.5, XXH128(SSE2) 29.6, "memcpy, from RAM"(참고용) 28.0, City64 22.0, XXH64 19.4, XXH32 9.7, Murmur3 3.9, SipHash 3.0, FNV64 1.2, SHA1 0.8, MD5 0.6 GB/s. — [Cyan4973/xxHash README](https://github.com/Cyan4973/xxHash)
- [자체보고] Rust `yuv` crate(awxkee/yuvutils-rs), 이미지 1997x1331(2.66 MP), 8비트 인코딩 방향:

| 변환 | NEON(Mac M3) | AVX2 Win(i9-14900HX) | AVX2(AWS m4.large) | AVX-512(AWS c5.large) |
|---|---|---|---|---|
| yuv crate RGB → YUV 4:2:0 | 255.25 µs | 354.25 µs | 973.17 µs | 722.87 µs |
| libyuv RGB → YUV 4:2:0 | 306.80 µs | 3.62 ms | 1.10 ms | 972.52 µs |
| yuv crate RGBA → YUV 4:2:0 | 257.02 µs | 367.47 µs | 781.54 µs | 785.93 µs |
| libyuv RGBA → YUV 4:2:0 | 429.36 µs | 2.70 ms | 846.69 µs | 707.33 µs |
| yuv crate RGBA → YUV 4:2:2 | 327.11 µs | 464.82 µs | 1.06 ms | 964.87 µs |
| libyuv RGBA → YUV 4:2:2 | 616.29 µs | 4.30 ms | 1.09 ms | 947.97 µs |
| yuv crate RGBA → YUV 4:4:4 | 378.49 µs | 534.87 µs | 1.09 ms | 974.29 µs |

  README 문구: "SIMD가 구현된 플랫폼에서 libyuv와 같거나 약간 높은 성능". — [awxkee/yuvutils-rs README](https://github.com/awxkee/yuvutils-rs)
- `dcv-color-primitives`(AWS): AVX2까지의 x86 확장과 aarch64 Neon(RGB 및 RGB → YUV 변환만) 지원. README에는 벤치마크 실행 방법(`cargo bench`, `run-bench.sh`, CPU 사이클 출력 옵션)만 있고 **수치는 없다**. — [aws/dcv-color-primitives](https://github.com/aws/dcv-color-primitives)
- WebRTC는 Windows 11 24H2 미만의 WGC 경로에서 이전 프레임과의 CPU 메모리 비교로 damage 여부를 판정하며, 주석에서 이를 "full/deep memory comparison"이라 부르고 가능하면 피하려 한다. — [WebRTC wgc_capture_session.cc](https://webrtc.googlesource.com/src/+/refs/heads/main/modules/desktop_capture/win/wgc_capture_session.cc)

### Inferences
- (추론, 계산) 1080p BGRA 8.29 MB 전체를 XXH3로 해시하면 59.4 GB/s 기준 약 0.14 ms, SSE2 31.5 GB/s 기준 약 0.26 ms. 4K 33.2 MB는 각각 약 0.56 ms / 1.05 ms. 벤치마크 조건(캐시에 들어가는 입력인지 등)이 README에 명시돼 있지 않아, 프레임 전체가 캐시보다 큰 실제 상황에서는 메모리 대역폭(같은 표의 memcpy 28 GB/s 수준)에 묶일 가능성이 높다. 그 경우 1080p 약 0.3 ms, 4K 약 1.2 ms 수준으로 본다.
- (추론, 계산) yuv crate 수치를 픽셀 수로 단순 비례하면 1080p(2.07 MP) RGBA → YUV 4:2:0은 i9-14900HX에서 약 0.29 ms, AWS m4.large에서 약 0.61 ms, 4K는 각각 약 1.1 ms / 2.4 ms. 단순 비례 계산이며 실측이 아니다.
- (추론) 위 두 값이 맞다면 diff와 색 변환은 프레임당 1 ms 안팎이고, 프레임 예산의 대부분은 캡처 readback과 JPEG 인코딩이 차지한다. 따라서 최적화 우선순위는 "인코딩할 타일 수 줄이기"다.
- (추론) libjpeg-turbo는 BGRA 입력을 직접 받아 내부에서 색 변환하므로(TurboJPEG 픽셀 포맷), JPEG만 쓴다면 별도 YUV 변환 단계가 필요 없을 수 있다. 이 점은 이번에 문서로 확인하지 않았다.
- (추론) yuv crate 표에서 libyuv의 "AVX2 Win" 열 값이 유독 크다(2.7 ~ 4.3 ms). Windows 빌드에서 libyuv SIMD가 켜지지 않았을 가능성이 있어 libyuv의 대표값으로 쓰기 어렵다.

### Gaps
- 화면 프레임의 타일 단위 diff(memcmp 또는 타일 해시)를 직접 잰 공개 벤치마크: **찾지 못함**.
- memcmp 자체의 GB/s 수치: 찾지 못함(xxHash 표의 memcpy 값만 있음).
- libyuv 공식 벤치마크 수치: 찾지 못함(yuv crate 저자의 비교값만 있음).
- BGRA(바이트 순서) 입력 그대로의 수치: yuv crate 표는 RGB/RGBA 표기만 있다. BGRA 경로가 같은 속도인지는 확인하지 못했다.
- `dcv-color-primitives` 수치: README에 없음.

---

## 6. 출처별 상세 정리

각 항목: 제목 / 작성자 / 연도 / URL / 읽은 범위 → 무엇을 어떻게 쟀는가 → 핵심 수치 → 측정 조건의 한계 → 설계 시사점(추론).

### 6.1 Microsoft Learn — Desktop Duplication API
- Microsoft, 2025-04 갱신, https://learn.microsoft.com/en-us/windows/win32/direct3ddxgi/desktop-dup-api — **[읽음-전체]**
- 내용: 측정 자료가 아니라 API 설명. dirty rect / move rect 정의, 처리 순서, 회전, 커서 처리, 샘플 코드(`AcquireNextFrame(500, ...)`).
- 핵심: dirty rect는 비중첩 사각형, move rect는 대상 rect + 원본 점. 누적 시 과대 보고 가능. 포맷은 항상 BGRA8.
- 한계: 성능 수치 없음. 세션 0, 멀티 GPU 언급 없음.
- 시사점(추론): 타일 diff 대상을 dirty rect와 겹치는 타일로 한정. move rect는 뷰어(브라우저 canvas)에서 `drawImage` 자기 복사로 구현 가능. 커서는 별도 채널로 보내면 커서 이동만으로 타일이 바뀌지 않는다.

### 6.2 Microsoft Learn — IDXGIOutput1::DuplicateOutput
- Microsoft, 2024-02 갱신, https://learn.microsoft.com/en-us/windows/win32/api/dxgi1_2/nf-dxgi1_2-idxgioutput1-duplicateoutput — **[읽음-전체]**
- 핵심: 오류 코드별 조건(위 1절), 세션당 4프로세스 한도, 출력별 개별 복제, 올바른 어댑터에서 만든 장치 필요, `DuplicateOutput1` 권장.
- 한계: 수치 없음.
- 시사점(추론): 에이전트에 "실패 → 대기 → 재생성" 상태 기계가 필수. 노트북(내장 + 외장 GPU)에서는 출력이 붙은 어댑터를 열거해 그 어댑터로 D3D 장치를 만들어야 한다. 실패 시 GDI BitBlt 폴백을 두는 것이 안전하다.

### 6.3 Microsoft Learn — GraphicsCaptureSession / DirtyRegionMode / GraphicsCaptureDirtyRegionMode
- Microsoft, 2026-07 및 2025-11 갱신, https://learn.microsoft.com/en-us/uwp/api/windows.graphics.capture.graphicscapturesession , https://learn.microsoft.com/en-us/uwp/api/windows.graphics.capture.graphicscapturesession.dirtyregionmode , https://learn.microsoft.com/en-us/uwp/api/windows.graphics.capture.graphicscapturedirtyregionmode — **[읽음-전체]** (세 페이지 모두 본문이 매우 짧다)
- 핵심: 세션 클래스는 1803부터, 커서 제어는 2004부터, `DirtyRegionMode`는 26100(24H2)부터. enum 값 2개, 설명 공란.
- 한계: 동작 설명과 성능 정보 없음. `IsBorderRequired`의 도입 버전은 이 페이지에서 확인되지 않아 WebRTC 주석(20348 이상)에 의존했다.
- 시사점(추론): WGC dirty region은 24H2 이상 전용 최적화로만 두고, 기본 경로는 자체 타일 diff로 설계.

### 6.4 WebRTC desktop_capture 소스 (Chromium이 쓰는 구현)
- The WebRTC project authors, main 브랜치(조사일 기준), https://webrtc.googlesource.com/src/+/refs/heads/main/modules/desktop_capture/win/wgc_capture_session.cc 외 3개 파일 — **[읽음-일부]** (키워드 주변 주석과 코드만 확인)
- 내용: 실제 제품에 쓰이는 캡처러 구현. 측정값은 없고 OS 버전별 동작 차이와 우회책이 주석으로 남아 있다.
- 핵심: 24H2 이상 WGC는 정지 프레임을 건너뜀 / 테두리 제거는 20348 이상 / 활성 디스플레이가 없으면 WGC 화면 캡처 불가 / X11은 XDamage 사용하되 드라이버 문제 TODO / DXGI 경로는 move + dirty rect 사용.
- 한계: 수치 없음. main 브랜치는 계속 변한다.
- 시사점(추론): "헤드리스(모니터 없는) PC"는 WGC로 못 잡을 수 있다. 원격 모니터링 대상이 모니터 없는 서버라면 가상 디스플레이나 다른 경로가 필요하다.

### 6.5 DXcam README
- ra1nty, 연도 표기 없음(저장소 README), https://github.com/ra1nty/DXcam — **[읽음-일부]** (README의 벤치마크 절)
- 측정: Python에서 Desktop Duplication으로 240 fps 화면의 "새 프레임" 캡처 수를 셈. 5회 평균.
- 수치: DXcam 239.19 fps, D3DShot 118.36, python-mss 75.87 / 목표 60에서 61.71 대 47.11.
- 한계: [자체보고]. 해상도 미기재. Ryzen 5900X + RTX 3090 고사양. Python 오버헤드 포함. python-mss는 GDI 계열로 알려져 있으나 README에는 백엔드 설명이 없다.
- 시사점(추론): Desktop Duplication은 고사양에서 프레임당 약 4 ms 이하(240 fps 달성)로 프레임 획득 + 복사가 가능하다는 방증. 저사양·4K로 일반화할 수 없다.

### 6.6 robmikh/Win32CaptureSample 이슈 #82
- artths 작성, robmikh(WGC 샘플 관리자) 답변, 2024-10 ~ 2025-03, https://github.com/robmikh/Win32CaptureSample/issues/82 — **[읽음-전체]** (도구 요약 기준)
- 측정: 144 Hz 주 모니터에서 `MinUpdateInterval` 값별 캡처 fps를 사용자 본인이 관찰.
- 수치: 25 ms → 약 40 fps, 17 ms → 약 60, 0 ~ 1 ms 미만 → 약 50, 1 ms → 144. GPU 부하 50%에서 약 100 fps.
- 한계: 단일 사용자 보고, 관리자 재현 실패, 하드웨어 상세 없음.
- 시사점(추론): 원격 모니터링은 10 ~ 30 fps면 충분하므로 `MinUpdateInterval`을 33 ~ 100 ms로 명시하면 이 문제를 피하고 캡처 부하도 줄일 수 있다.

### 6.7 The Old New Thing (Raymond Chen) 2021-12-23
- Raymond Chen(Microsoft) 본문 + 독자 댓글, 2021, https://devblogs.microsoft.com/oldnewthing/20211223-00/?p=106050 — **[읽음-일부]** (관련 문장만 추출)
- 핵심: 화면 DC 읽기는 느리다(본문). WGC "사실상 오버헤드 0"은 댓글 의견.
- 한계: 수치 없음. 검색 요약은 이 댓글을 Adam Walling의 말로 잘못 귀속했는데, 페이지를 직접 확인하니 Péter Major의 댓글이다.
- 시사점(추론): BitBlt는 폴백 전용으로 둔다.

### 6.8 OBS 지식베이스 / 포럼, Magpie 위키
- OBS Project, https://obsproject.com/kb/laptop-troubleshooting , https://obsproject.com/forum/threads/windows-graphics-capture-vs-dxgi-desktop-duplication.149320 — **[요약만]**
- Blinue(Magpie), 2025-08 수정, https://github.com/Blinue/Magpie/wiki/Comparison-of-capture-methods — **[읽음-전체]**
- 핵심: WGC는 GPU가 달라도 동작 + 노란 테두리, DXGI는 같은 GPU 필요. Magpie 표는 방식별 호환성 차이.
- 한계: 전부 정성적. OBS 쪽은 원문을 직접 열지 않았다.
- 시사점(추론): 캡처 백엔드를 하나로 고정하지 말고 Desktop Duplication → WGC → GDI 순 폴백 체인을 두는 것이 호환성에 유리하다.

### 6.9 xdg-desktop-portal ScreenCast 문서
- flatpak/xdg-desktop-portal 프로젝트, 현행 문서, https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.ScreenCast.html — **[읽음-전체]**
- 핵심: `restore_token` 1회용, `persist_mode` 0/1/2, 옵션별 추가 버전(v2 커서, v4 복원, v6 pipewire-serial).
- 한계: 컴포지터별 구현 차이와 성능 정보 없음.
- 시사점(추론): 토큰 저장소(파일) + 세션마다 갱신 로직 필요. 커서는 Metadata 모드를 쓰면 프레임에 커서가 안 섞여 타일 변화가 줄지만, 광고되지 않은 모드를 요청하면 세션이 닫히므로 `AvailableCursorModes`를 먼저 확인해야 한다.

### 6.10 RustDesk libs/scrap
- RustDesk(원작 quadrupleslap/scrap), master 브랜치, https://github.com/rustdesk/rustdesk/tree/master/libs/scrap — **[읽음-일부]** (`lib.rs`, `common/mod.rs` 구조, `Cargo.toml`, `x11/capturer.rs`와 `wayland/pipewire.rs`의 키워드 부분)
- 핵심: Windows DXGI, X11 xcb-shm, Wayland GStreamer pipewiresrc(시스템 메모리 우선, linear DMA-BUF 폴백), 선택적 DRM 직접 캡처.
- 한계: 벤치마크 없음. README의 "성능" 서술 없음.
- 시사점(추론): 운영 중인 원격 데스크톱 제품이 Linux에서 "시스템 메모리 복사 우선"을 택했다는 점은 CPU JPEG 파이프라인에서 dmabuf 직접 처리가 필수가 아님을 시사한다.

### 6.11 xcap / scap / windows-capture / captrs
- URL과 버전은 3절 표 참조 — **[읽음-일부]** (README + Cargo.toml)
- 핵심: 3절 표. 어느 곳도 속도 수치를 공개하지 않는다.
- 한계: "Fastest", "High-performance"는 근거 수치 없는 자체 홍보 문구.
- 시사점(추론): crate 선택은 속도 주장이 아니라 "dirty rect 노출 여부, 유지보수 상태, 라이선스"로 판단하고, 속도는 직접 측정해야 한다.

### 6.12 libjpeg-turbo Performance 페이지
- libjpeg-turbo 프로젝트(D. R. Commander), 2021-02 최종 수정(대상은 1.5.x), https://libjpeg-turbo.org/About/Performance — **[읽음-전체]** (원자료 스프레드시트 `libjpegturbo-1.5.ods`는 열지 않음)
- 측정: `tjbench`로 5개 이미지, 품질 95, 4개 서브샘플링 모드의 압축/해제 속도를 libjpeg v6b, v8d, Intel IPP와 비교.
- 수치: 4절 참조(압축 3.2 ~ 6.9배).
- 한계: [자체보고]. 1.5.x로 오래됨. AVX2 이전. CPU 모델 미기재. 절대값 없음.
- 시사점(추론): "libjpeg 계열 순수 C 대비 수 배"라는 방향성만 인용 가능. 품질은 95 이하(특히 98 미만)로 두어야 SIMD 경로를 탄다.

### 6.13 zenjpeg 0.9.1 벤치마크
- imazen(zenjpeg 저자), 2026(버전 0.9.1), https://github.com/imazen/zenjpeg/blob/main/benchmarks/zenjpeg-0.9.1.md — **[읽음-일부]** (문서 앞 80줄과 README 성능 절. CSV 원자료는 열지 않음)
- 측정: 사진 4장(합 11.46 MP)을 순서대로 처리한 총 시간, 5프로세스 x 10라운드 평균, 1스레드. 런타임 SIMD 디스패치, native 튜닝 없음.
- 수치: 4절 참조.
- 한계: [자체보고](자기 crate가 1등인 표). 사진 콘텐츠. progressive 위주이고 **baseline 인코딩 비교 수치는 본문에 없음**. 품질/크기 미정렬. 문서에 적힌 도구 버전(rustc 1.99.1, GCC 15.2.0, libjpeg-turbo 3.2.1)은 문서 표기 그대로 옮겼다.
- 시사점(추론): restart 마커 비용이 0.03%로 매우 작다는 점은, 타일 대신 "큰 영역 + RST 마커"로 병렬 처리하는 대안의 근거가 된다. 다만 브라우저 디코더는 병렬 디코딩을 하지 않으므로 뷰어 쪽 이득은 없다.

### 6.14 jpeg-encoder crate / image crate
- Volker Ströbel / image-rs, 0.8.0 / main 브랜치, https://github.com/vstroebel/jpeg-encoder , https://github.com/image-rs/image/blob/main/src/codecs/jpeg/encoder.rs — **[읽음-일부]** (README, Cargo.toml, encoder.rs의 import와 호출부)
- 핵심: `image`의 JPEG 인코딩 = `jpeg-encoder`. SIMD는 AVX2만, feature로 켜야 함.
- 한계: 수치 없음(저장소에 criterion 폴더는 있으나 결과 미게시).
- 시사점(추론): 순수 Rust로 빌드 단순성을 얻되, 속도가 부족하면 `turbojpeg` crate로 교체할 수 있게 인코더를 trait 뒤에 두는 설계가 적절하다.

### 6.15 xxHash README
- Yann Collet(Cyan4973), 벤치마크 환경은 Ubuntu 20.04 시점, https://github.com/Cyan4973/xxHash — **[읽음-일부]** (벤치마크 표)
- 측정: 저자의 오픈소스 벤치 프로그램으로 해시별 처리량(GB/s)과 소형 입력 속도.
- 수치: 5절 참조.
- 한계: [자체보고]. i7-9700K 단일 CPU. 입력 크기와 캐시 조건이 README 표에 명시되지 않음.
- 시사점(추론): 64x64 BGRA 타일(16 KB)은 L1/L2에 들어가므로 타일 단위 XXH3는 표의 처리량에 가깝게 나올 가능성이 있다. 이전 프레임을 보관하지 않고 타일 해시 테이블(1080p에서 64x64 타일 약 510개 x 8바이트)만 보관하면 메모리와 비교 비용이 모두 줄어든다. 해시 충돌 시 변화를 놓칠 수 있으나 64비트에서는 사실상 무시할 수준이다.

### 6.16 yuv crate(yuvutils-rs) README
- awxkee, 현행 README, https://github.com/awxkee/yuvutils-rs — **[읽음-일부]** (Benchmarks 절)
- 측정: criterion(`cargo bench --bench yuv8`)으로 1997x1331 이미지 변환 시간, libyuv와 비교. 플랫폼 4종.
- 수치: 5절 표 참조.
- 한계: [자체보고]. 클라우드 인스턴스(m4.large, c5.large)는 구형·저사양 vCPU. libyuv Windows 값 이상치 의심. BGRA 표기 없음.
- 시사점(추론): 색 변환은 1080p에서 1 ms 미만으로 병목이 아니다.

### 6.17 열지 못했거나 요약만 본 출처
- openbenchmarking.org tjbench — **[열지 못함]** (403 / Cloudflare 확인 페이지). https://openbenchmarking.org/test/pts/tjbench
- Stack Overflow "fastest way to take a screenshot"(kiwix 미러) — **[열지 못함]** (401). 검색 요약에는 "Fury X + i7-3770에서 1080p 약 60 fps, 4K 약 17 ~ 18 fps"라는 댓글이 있다고 나오나 원문 미확인.
- juejin "DXGI 抓屏:7ms 一帧" — **[열지 못함]** (본문 미로드). https://juejin.cn/post/7716499441234001974
- docs.rs zenjpeg README 페이지 — 본문 대신 파일 목록만 표시되어 GitHub 원본으로 대체.
- awxkee/yuv 주소 — 404, 실제 저장소는 awxkee/yuvutils-rs.
- 2005년 xorg 메일링 리스트, KDE bug 464800, OBS issue 13669 미러, mutter issue 639, PipeWire DMA-BUF 문서, OBS KB/포럼 — **[요약만]**.

### 6.18 종합 시사점 (전부 추론)
- 공개 자료만으로는 "캡처 방식별 프레임당 ms"를 확정할 수 없다. 설계 결정 전에 대상 PC에서 직접 재는 작은 벤치(캡처 → readback → 타일 해시 → JPEG 각 단계 시간)를 먼저 만드는 것이 필요하다.
- 자료가 뒷받침하는 범위에서의 단계별 규모 감각(1080p, 최신 데스크톱 CPU, 1스레드): 타일 해시 약 0.1 ~ 0.3 ms(xxHash 표 환산), 색 변환 약 0.3 ~ 0.6 ms(yuv crate 환산), JPEG 전체 프레임 약 14 ms(zenjpeg 문서의 libjpeg-turbo progressive 값 환산, baseline은 미확인), 캡처 + readback은 수치 근거 없음.
- 따라서 "변경 타일만 인코딩"이 전체 비용을 좌우하며, OS가 주는 dirty rect(Desktop Duplication, XDamage, 24H2 WGC)는 diff 범위를 줄이는 힌트로 쓰고 최종 판정은 타일 해시로 하는 2단 구조가 자료와 가장 잘 맞는다.
