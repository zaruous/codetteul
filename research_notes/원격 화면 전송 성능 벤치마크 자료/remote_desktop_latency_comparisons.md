# 원격 데스크톱·화면 스트리밍 제품/프로토콜 비교 벤치마크 (지연·대역폭·fps·CPU)

조사일: 2026-12-28 (UTC). 표기 규칙:
- **[전문 읽음]** = 원문 본문을 직접 읽고 숫자를 확인함. **[요약만]** = 검색 결과 요약·초록 수준만 확인. **[열람 실패]** = 접근이 막혀 본문 확인 못 함.
- **(벤더 주장)** = 제품을 만든 쪽이 직접 낸 수치. **(독립)** = 제3자 측정.
- "추론"이라고 쓴 항목은 출처에 없는, 조사자가 덧붙인 해석이다.

가장 중요한 한계부터: **질문에 나열된 제품 전체(RDP, VNC 계열, RustDesk, Parsec, Sunshine/Moonlight, NICE DCV, Chrome Remote Desktop, AnyDesk, TeamViewer, Guacamole, noVNC, KasmVNC, Selkies, NoMachine, Citrix HDX, VMware Blast, PCoIP)를 같은 조건에서 잰 독립 측정은 찾지 못했다.** 제대로 된 방법론을 가진 독립 비교는 2021년 ACM TOMM 논문 1편(RDP, TightVNC, noVNC, GamingAnywhere, WebRTC)뿐이며, 나머지는 벤더 수치이거나 조건이 적히지 않은 블로그 수치다.

---

## 1. 제품별로 공개된 지연·대역폭·fps 수치는 무엇인가

### Takeaway
같은 조건의 독립 비교가 있는 것은 RDP / TightVNC / noVNC / GamingAnywhere / 브라우저 WebRTC뿐이다(720p, LAN, 2019년경 버전). 그 결과는 "이상적인 LAN에서는 VNC(7 ms)·RDP(51 ms)·noVNC(54 ms)가 WebRTC(약 120 ms)보다 빠르지만 대역폭을 5~13배 쓰고, 지연·손실이 생기면 TCP 기반 방식이 크게 무너진다"이다. 그 밖의 제품은 벤더 수치(Parsec 추가 지연 7 ms, KasmVNC 대역폭/CPU 표, Selkies 60 fps 주장)나 조건 불명의 블로그 수치만 있다.

### Cited Findings
- (독립, 2019년경 측정·2021 게재) 이상적 네트워크(대역폭 무제한, 지연 0, 손실 0), 1280x720 30 fps 콘텐츠 기준 대역폭: VNC(TightVNC) 40.6 Mbps, noVNC 37.9 Mbps, RDP(Windows 10 MSRA) 14.8 Mbps, 나머지(GamingAnywhere, WebRTC Chrome/Firefox, FFmpeg)는 약 3 Mbps — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- (독립) 같은 조건의 지연: VNC 7 ms, GamingAnywhere 18 ms, RDP 51 ms, noVNC 54 ms, WebRTC-Chrome 129 ms, WebRTC-Firefox 118 ms, FFmpeg 스트리밍 약 3.5초 — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- (독립) 지연을 100 ms / 200 ms 추가하면 noVNC 지연이 54 ms → 307 ms → 554 ms로, 추가한 지연보다 훨씬 크게 늘어난다. 저자들은 TCP 혼잡 제어 때문이라고 설명한다. UDP 기반 WebRTC와 GamingAnywhere는 추가한 지연만큼만 늘었다 — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- (독립) 손실 0% → 5%에서 GamingAnywhere는 지연이 15배 이상 늘고 화질이 26 dB → 20 dB로 떨어졌다(UDP지만 오류 복구 없음). WebRTC는 FEC와 NACK 재전송 덕분에 복호 비율이 손실률의 영향을 받지 않았다 — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- (독립) "어려운" 조건(4 Mbps, 지연 200 ms, 손실 2%)에서 WebRTC-Chrome은 복호 비율 86% 이상, 지연 350 ms 미만, PSNR 27 dB 이상, 대역폭 3 Mbps 미만을 유지했다 — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- (벤더 주장, Kasm Workspaces 1.19.0 문서, 측정일 미기재) KasmVNC 1080p 전체화면 동영상, 중간 화질(24 fps 상한), AMD EPYC 7J13 소프트웨어 인코딩: JPEG/WEBP 21 fps·33.48 Mbit/s·서버 CPU 64%·클라이언트 CPU 18% / SW H.264 21 fps·14.35 Mbit/s·서버 74%·클라이언트 3.5% / SW H.265 13.2 fps·6.53 Mbit/s·서버 230% — [Kasm Performance](https://docs.kasm.com/docs/reference/kasm-performance/index.html)
- (벤더 주장) KasmVNC glxgears(중간 정도 움직임) 1080p: JPEG/WEBP 24 fps·8.22 Mbit/s, SW H.264 24 fps·9.85 Mbit/s. Intel i5-10400H VAAPI 하드웨어 H.264로 동영상: 22 fps·7.78 Mbit/s·서버 CPU 43%. 저화질 설정 1080p 동영상: JPEG/WEBP 24 fps·9.82 Mbit/s, SW H.264 20 fps·1.01 Mbit/s, HW H.264 20 fps·731 kbit/s. 지연 수치는 없다 — [Kasm Performance](https://docs.kasm.com/docs/reference/kasm-performance/index.html)
- (벤더 주장) KasmVNC는 화면 변화가 없으면 데이터를 보내지 않으며, WebP는 JPEG보다 대역폭을 약 30% 덜 쓴다고 문서에 적혀 있다(검색 요약으로만 확인) — [KasmVNC Client Side 문서](https://kasmweb.com/kasmvnc/docs/1.3.1/clientside.html)
- (벤더 주장, 게시일 미기재·2017년경으로 추정) Parsec 자체 실험: 기가비트 LAN, 240 Hz 모니터 2대, 1000 fps 카메라. 호스트 직결 16 ms, Parsec 클라이언트 23 ms, 즉 추가 입력 지연 7 ms — [Parsec blog](https://parsec.app/blog/testing-game-streaming-input-latency-on-parsec-with-diy-instructions-49ae838f45a7)
- (벤더 주장) Selkies-GStreamer: 소프트웨어 인코딩으로 1080p 60 fps를 CPU 150% 이하로, 또는 GPU 인코딩으로 낸다고 설계 문서에 적혀 있다. README는 "소프트웨어 인코딩 720p 30 fps 이상, NVIDIA GPU로 Full HD 60 fps 이상"으로 더 보수적이다. 지연 수치는 없다(검색 요약으로만 확인, 설계 문서 본문은 리다이렉트로 열람 실패) — [Selkies design](https://selkies-project.github.io/selkies/design), [selkies-gstreamer GitHub](https://www.github.com/selkies-project/selkies-gstreamer)
- (독립, 2021-09 측정, 제품명 비공개 원격 브라우저 1종) 타이핑 지연: 로컬 Chrome 4K 42±8.6 ms 대 원격 스트리밍 4K H.264 99±8.7 ms, H.265 109±15.2 ms. 창이 3780x6676으로 커지면 212±24 ms. 서버까지 ping 약 16 ms — [Tristan Hume, 2022](https://thume.ca/2022/05/15/latency-testing-streaming/)
- (출처 품질 낮음, 조건 불명) 비교 블로그들의 수치: LAN에서 Parsec 7~10 ms, RustDesk 18~30 ms; 도시 간 100 Mbps 회선에서 RustDesk 50~70 ms 대 Parsec 25~35 ms. 측정 방법·버전·하드웨어가 적혀 있지 않고 출처끼리 서로 다르다. 검색 요약으로만 확인했으며 신뢰할 수 있는 측정으로 볼 수 없다 — [quantvps 비교 글](https://www.quantvps.com/blog/parsec-vs-rdp-vs-rustdesk), [ifeng 7종 비교](https://tech.ifeng.com/c/8y9M9LURAy1)
- (독립, 2019 PLoS ONE) ICA HDX, RFB(VNC), RDP, TeamViewer를 Amazon WorkSpaces(PCoIP)와 비교. 결론(초록 수준): WorkSpaces/PCoIP는 품질은 괜찮지만 대역폭 사용이 크고, TeamViewer는 대역폭을 줄이는 대신 화질과 상호작용성을 희생한다. 프로토콜별 수치는 본문을 열지 못해 확인하지 못했다 — [Magaña et al., PLoS ONE 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6320061)
- VDI 벤더들은 프로토콜 비교용 공통 벤치마크에 합의한 적이 없다는 업계 해설이 있다(검색 요약으로만 확인) — [Workspot: How to Benchmark a Cloud Desktop Service](https://www.workspot.com/blog/benchmark-cloud-desktop-service/)

### Inferences
- (추론) 우리 설계(JPEG 타일 변경분 + WebSocket)는 위 분류에서 VNC/noVNC 계열에 해당한다. 좋은 LAN에서는 지연이 WebRTC보다 짧을 가능성이 높지만, 동영상처럼 화면 전체가 바뀌는 콘텐츠에서는 대역폭이 수십 Mbps까지 올라갈 수 있다. KasmVNC 표에서 JPEG/WEBP가 동영상에서 33 Mbit/s, 완만한 움직임에서 8 Mbit/s인 것이 이 차이를 보여 준다.
- (추론) "모니터링"처럼 화면 변화가 적은 용도에서는 타일 방식의 대역폭 약점이 덜 드러난다. 다만 이를 직접 잰 독립 수치는 찾지 못했다.
- (추론) Parsec의 7 ms와 TOMM의 WebRTC 약 120 ms는 서로 다른 측정 대상(전용 네이티브 클라이언트·240 Hz 대 2019년 브라우저 WebRTC 기본 설정)이라 직접 비교하면 안 된다.

### Gaps
- **독립 측정을 찾지 못한 제품**: RustDesk, Sunshine/Moonlight, NICE DCV, Chrome Remote Desktop, AnyDesk, NoMachine NX, Citrix HDX, VMware Blast, TurboVNC, RealVNC, TigerVNC, Apache Guacamole, Selkies, neko. 이들은 방법론이 적힌 제3자 지연 측정을 이번 조사에서 확인하지 못했다.
- AnyDesk는 ScienceSoft 성능 시험 보고서 PDF(https://www.scnsoft.com/files/performance-testing/performance-testing-report-anydesk.pdf)가 검색에 나왔으나 열어 보지 못했다. AnyDesk가 의뢰한 시험으로 알려져 있어(조사자의 기억, 미확인) 벤더 자료로 취급해야 한다.
- Magaña et al.의 프로토콜별 대역폭·MOS 수치는 PMC가 브라우저 검증 화면을 돌려줘 확인하지 못했다(DOI 10.1371/journal.pone.0207512).
- IEEE ICCNC 2014 "VDtest"(RDP 대 PCoIP)도 검색에만 나왔고 본문은 확인하지 못했다.

---

## 2. 학술 측정 연구와 사용자가 느끼는 지연 한계

### Takeaway
클라우드 게임 연구는 상용 서비스가 UDP로 약 24~28 Mb/s, 60 f/s를 내며 경쟁 트래픽이 있으면 큐 지연이 55~110 ms까지 늘어난다는 것을 보여 준다. 대화형 작업의 지연 목표는 문헌상 "100 ms 이하"가 오래된 설계 지침이지만, 원격 데스크톱의 타이핑·마우스 작업에 대해 100 ms나 150 ms를 직접 검증한 연구는 이번 조사에서 찾지 못했다.

### Cited Findings
- (독립, 2022-03 측정) Stadia, GeForce Now, Luna의 제약 없는 평균 비트레이트: 27.5(±2.3), 24.5(±1.8), 23.7(±0.9) Mb/s. 세 서비스 모두 UDP 전송, 클라이언트는 Chrome 98, 1920x1080 60 Hz — [Xu & Claypool, ACM IMC 2022](https://web.cs.wpi.edu/~claypool/papers/game-stream-imc-22/paper.pdf)
- (독립) 경쟁 흐름이 없을 때 왕복 시간은 약 16~22 ms(기준 RTT를 16.5 ms로 맞춘 조건)이고 프레임률은 60 f/s 근처다. TCP 흐름과 경쟁하면 큰 큐(BDP의 7배)에서 지연이 TCP Cubic 상대로 약 110 ms, BBR 상대로 약 55 ms가 되며, 저자들은 이것이 QoE를 약 10% 낮춘다고 본다 — [Xu & Claypool, ACM IMC 2022](https://web.cs.wpi.edu/~claypool/papers/game-stream-imc-22/paper.pdf)
- (독립) 경쟁 시 프레임률: GeForce는 항상 평균 50 f/s 이상, Stadia는 BBR 상대로 약 40 f/s, Luna는 15 Mb/s·작은 큐·BBR 조건에서 22.3 f/s까지 떨어졌다. 손실률은 모든 경우 1% 미만 — [Xu & Claypool, ACM IMC 2022](https://web.cs.wpi.edu/~claypool/papers/game-stream-imc-22/paper.pdf)
- 대화형 시스템의 일반적 설계 목표는 시스템 지연 100 ms이며, 기본적인 작업에서는 100 ms 미만의 지연도 사용자가 알아챈다는 지침이 있다. 마우스 작업의 지각 한계는 사용자와 과제에 따라 달라진다(검색 요약으로만 확인) — [Springer 2017, 지연 지침 검토](https://www.doi.org/10.1007/978-3-319-58475-1_1), [마우스 지연 지각 한계 연구](https://unpaywall.org/10.1007%2F978-3-319-58475-1_4)
- 씬 클라이언트에서는 지연이 가장 중요한 기준이라는 초기 연구가 있다(검색 요약으로만 확인) — [Wong & Seltzer, USENIX 2000](https://www.usenix.org/legacy/event/usenix2000/general/full_papers/wong/wong.pdf); 네트워크 지연이 씬 클라이언트 성능의 핵심 요인이라는 후속 연구 — [Lai & Nieh, ACM TOCS 2003](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
- 업계 해설: 왕복 지연이 300 ms를 넘으면 VDI를 권하지 않는다(검색 요약으로만 확인, 근거 연구는 불명) — [TechTarget](https://www.techtarget.com/searchvirtualdesktop/tip/Remote-display-protocols-dictate-virtual-desktop-experience)
- 로컬 Chrome의 타이핑 지연 자체가 4K에서 42 ms였다. 즉 원격 전송을 더하기 전의 바닥값이 이미 수십 ms다 — [Tristan Hume, 2022](https://thume.ca/2022/05/15/latency-testing-streaming/)

### Inferences
- (추론) 로컬 바닥값이 약 40 ms이므로 "총 100 ms 이하" 목표에서 전송 파이프라인(캡처·인코딩·네트워크·디코딩·표시)에 쓸 수 있는 여유는 약 60 ms다. Hume의 측정에서 원격 추가분이 약 45~70 ms였던 것과 맞물린다.
- (추론) 조작이 없는 순수 모니터링이라면 지연 한계가 훨씬 느슨하므로, 100 ms 기준은 원격 조작 기능을 넣을 때만 엄격히 적용하면 된다.

### Gaps
- "원격 데스크톱 사무 작업의 허용 지연은 100~150 ms"라는 통념을 직접 뒷받침하는 실험 논문의 본문은 확인하지 못했다. 위 Springer 자료는 초록 수준만 봤다.
- Claypool 계열의 지연-QoE 곡선 논문(IMC 2022가 [24]로 인용)과 SMPTE 2021 원격 데스크톱 논문은 열어 보지 못했다.

---

## 3. RustDesk: 구조, 웹 클라이언트, 성능

### Takeaway
RustDesk는 소프트웨어 코덱(VP8, VP9, AV1)과 하드웨어 가속 코덱(H264, H265)을 지원하고, P2P 연결이 안 되면 hbbr 중계 서버를 거친다. 웹 클라이언트 V2(2024-10 미리보기)는 WSS로 ID 서버·중계 서버에 붙는 조작 전용 클라이언트다. **RustDesk의 지연·fps에 대한 독립 측정은 찾지 못했다.**

### Cited Findings
- 공식 문서: 소프트웨어 코덱 VP8, VP9, AV1과 하드웨어 가속 H264, H265 지원. NaCl 기반 종단간 암호화가 있는 P2P 연결(검색 요약으로만 확인) — [RustDesk 문서](https://rustdesk.com/docs/de/)
- 서버는 hbbs(ID/랑데부 서버)와 hbbr(중계 서버) 두 부분으로 이뤄진다 — [rustdesk-server GitHub](https://github.com/rustdesk/rustdesk-server)
- 하드웨어 코덱은 FFmpeg 기반의 별도 라이브러리 hwcodec으로 구현되어 있다(Intel QSV, NVIDIA NVENC, AMD, Linux VAAPI 경로) — [21pages/hwcodec](https://github.com/21pages/hwcodec)
- 웹 클라이언트 V2 미리보기는 2024-10-12 발표. V1은 2년 넘게 갱신되지 않았다. "더 나은 코덱, 더 강한 디코딩", 국제 키보드, 텍스트·이미지 클립보드, 파일 전송을 추가했다. 자체 서버에 붙으려면 WSS를 설정해야 하며 포트는 21118(ID 서버), 21119(중계)다. 안정화 후 Pro 버전에 포함할 계획이라고 적혀 있다. 코덱 이름은 글에 없다 — [RustDesk 블로그, 2024-10](https://rustdesk.com/blog/2024/10/rustdesk-web-client-v2-preview/)
- (비공식, 미검증) DeepWiki는 웹 클라이언트의 모든 연결이 WebSocket 중계(hbbr)를 거치고 P2P 직접 경로가 없으며, 브라우저에서 WebCodecs VideoDecoder로 VP8/VP9/H.264/H.265를 디코딩한다고 설명한다. 같은 페이지 안에 "VP8/VP9만 디코딩"이라는 서술도 있어 내용이 엇갈린다. 페이지 자체는 429 오류로 열지 못했고 검색 요약으로만 확인했다 — [DeepWiki: RustDesk web client](https://deepwiki.com/rustdesk/rustdesk/4.3-web-client)
- 웹 클라이언트는 조작하는 쪽 전용이며 브라우저 탭이 피조작 호스트가 될 수는 없다(일본어판 블로그, 검색 요약으로만 확인) — [RustDesk 블로그(일본어)](https://rustdesk.com/ja/blog/rustdesk-web-client-v2-preview-ja)
- 자동 fps 조절 관련 PR #14294: 최소 자동 fps를 추가하고, 조작하는 쪽의 디코딩이 느리면 fps가 1까지 내려갈 수 있다고 언급한다(미러 사이트의 검색 요약으로만 확인) [정정: 이 PR은 병합되지 않고 2026-09-19에 닫혔으므로 현재 동작의 근거가 아님. 현재 값은 '유명 도구 최적화·수치 ②' 자료 참고] — [PR #14294 미러](https://gh.r-mj.com/rustdesk/rustdesk/pull/14294)

### Inferences
- (추론) 웹 클라이언트가 항상 중계를 거친다는 DeepWiki 설명이 맞다면, 브라우저로 볼 때의 지연은 중계 서버 위치에 좌우되고 TCP(WebSocket)의 손실 시 지연 문제를 그대로 가진다. 이는 우리가 만들려는 "브라우저 뷰어 + WebSocket" 구조와 전송 특성이 같으므로, RustDesk 웹 클라이언트를 채택해도 전송 측면의 이점은 없을 가능성이 높다.
- (추론) RustDesk는 "웹으로 여러 PC를 감시"하는 용도보다 "한 대를 원격 조작"하는 용도에 맞춰져 있다. 브라우저가 호스트가 될 수 없다는 점은 문제가 아니지만(에이전트는 네이티브), 여러 화면을 한 페이지에 타일로 띄우는 기능은 공식 자료에서 확인하지 못했다.

### Gaps
- RustDesk의 화면 캡처 방식(Windows DXGI, Linux X11/Wayland 경로), 기본 코덱 선택 규칙, P2P가 TCP인지 UDP인지, KCP 사용 여부는 공식 자료로 확인하지 못했다. 저장소 소스(libs/scrap 등)를 직접 봐야 한다.
- rustdesk/rustdesk GitHub 이슈에서 성능 문제(높은 CPU, 낮은 fps, 4K 지연)를 다룬 구체적 이슈 번호와 수치는 검색으로 찾지 못했다. GitHub 이슈 검색을 직접 해야 한다.
- 웹 클라이언트 V2의 2026년 현재 상태(정식 출시 여부, 지원 코덱)는 확인하지 못했다. 위 정보는 2024-10 기준이다.

---

## 4. 브라우저로 전달하는 솔루션의 전송·코덱과 비교

### Takeaway
브라우저 솔루션은 두 부류다. (가) WebSocket으로 이미지 조각을 보내는 쪽: noVNC(RFB/Tight 인코딩을 WebSocket으로), Guacamole(PNG/JPEG/WebP 이미지 명령), KasmVNC(JPEG/WebP 기본, H.264/H.265 모드 추가). (나) WebRTC로 영상 코덱을 보내는 쪽: Selkies-GStreamer, neko. 이들을 한자리에서 잰 독립 비교는 찾지 못했고, noVNC 대 WebRTC만 TOMM 2021에 있다.

### Cited Findings
- noVNC 클라이언트는 HTML5 WebSocket과 canvas로 구현되며, VNC 서버가 WebSocket을 지원하지 않으면 TCP와 WebSocket을 잇는 프록시가 필요하다. VNC와 noVNC는 tight 인코딩을 쓴다 — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- (독립) noVNC는 네이티브 TightVNC보다 이상적 조건에서 지연이 47 ms 길다(7 ms 대 54 ms). 대역폭은 비슷하다(40.6 대 37.9 Mbps) — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- Guacamole은 이미지 데이터를 PNG, JPEG, WebP로 "img" 명령에 실어 보낸다. 0.9.9부터 JPEG와 WebP를 내용에 따라 골라 써서, 빠르게 움직이거나 사진 같은 화면에서 느려지던 문제를 개선했다 — [Guacamole protocol 문서](https://guacamole.apache.org/doc/gug/guacamole-protocol.html), [Guacamole 0.9.9 릴리스](https://guacamole.incubator.apache.org/releases/0.9.9)
- Guacamole 유지보수자: WebP를 전면 적용하는 안은 초기 시험에서 기각됐다(PNG가 더 빨리 압축되고 압축률도 비슷한 경우가 많음). 무손실 WebP도 PNG보다 성능 특성이 나빠 기각됐다(메일링 리스트, 검색 요약으로만 확인) — [dev@guacamole 메일](https://www.mail-archive.com/dev@guacamole.apache.org/msg06308.html)
- 한 사용자가 4822 포트의 Guacamole 프로토콜 메시지를 tcpdump로 잡아 guacd·VNC·RDP 처리 지연을 약 150 ms로 쟀으나, 유지보수자들은 그 수치가 무엇을 잰 것인지 의문을 제기했다(검색 요약으로만 확인, 신뢰도 낮음) — [user@guacamole 메일](https://www.mail-archive.com/user@guacamole.apache.org/msg05127.html)
- KasmVNC의 noVNC 포크는 RFB 규격을 깨므로 기존 VNC 서버와 호환되지 않는다 — [kasmtech/novnc](https://github.com/kasmtech/novnc)
- (벤더 주장) KasmVNC는 JPEG/WEBP, SW H.264, SW H.265, HW H.264(VAAPI) 스트리밍 모드를 제공한다. JPEG/WEBP는 클라이언트 CPU가 18%로 H.264(3.5%)보다 훨씬 높다 — [Kasm Performance](https://docs.kasm.com/docs/reference/kasm-performance/index.html)
- Selkies 유지보수자(2024-05): 2 Mbps 미만 저대역폭에서 Selkies는 1920x1080부터 VNC보다 성능·화질이 떨어진다. 원인으로 (1) 변경 영역을 찾는 XDamage를 쓰지 않음(고대역폭 영상에서 문제를 일으켜 기본 비활성), (2) 인코더가 저대역폭에 맞춰져 있지 않음, (3) 부분 갱신에 맞는 MJPEG가 WebRTC MediaStream에서 동작하지 않음(DataChannel, WebTransport, WebSocket으로는 가능할 수 있음)을 든다. 2026-07-14에 "비 Turbo 모드로 해결"로 닫혔다 — [selkies issue #152](https://www.github.com/selkies-project/selkies-gstreamer/issues/152)
- Selkies는 GPU의 H.264 하드웨어 인코딩을 쓰고, 없으면 소프트웨어 H.264, VP8, VP9로 대체한다. Docker/Kubernetes 안에서 쓰려면 TURN 서버가 필요하다(검색 요약으로만 확인) — [selkies-gstreamer GitHub](https://www.github.com/selkies-project/selkies-gstreamer)
- (벤더 주장) Selkies v1.6.0 릴리스 노트는 지연과 성능이 상용 또는 선두 오픈소스 프로젝트와 맞먹는다고 적었다. 수치는 없다(검색 요약으로만 확인) — [selkies-gstreamer releases](https://github.com/selkies-project/selkies-gstreamer/releases?page=1)
- neko는 WebRTC로 스트리밍하고 GStreamer로 캡처·인코딩한다. 프로젝트 설명은 "WebSocket으로 이미지를 보내는 것이 아니라 WebRTC를 써서 영상이 부드럽다"고 주장한다(프로젝트 자기 설명, 독립 측정 아님, 검색 요약으로만 확인) — [m1k1o/neko 문서](https://docsearch.algolia.com/mcp/docs/repo/m1k1o/neko)
- 사용자 경험담: 브라우저로 접속하는 Linux 데스크톱에서는 KasmVNC가 Guacamole보다 낫고, Windows(RDP 원본)에서는 차이가 없었다(경험담, 수치 없음, 검색 요약으로만 확인) — [Cendio 블로그](https://www.cendio.com/blog/kasm-vnc-alternatives/)

### Inferences
- (추론) Selkies 이슈 #152는 우리 설계에 직접적인 근거다. WebRTC 영상 코덱 방식을 만든 쪽이 "변경 영역 감지 + JPEG 부분 갱신"이 저대역폭·정적 화면에서 더 낫다고 인정했고, 그 방식을 WebSocket/WebTransport 경로로 추가했다. 즉 "JPEG 타일 변경분 + WebSocket으로 시작하고 나중에 H.264를 더한다"는 순서는 KasmVNC와 Selkies가 실제로 간 길과 같다.
- (추론) JPEG 타일 방식의 숨은 비용은 클라이언트 CPU다. KasmVNC 표에서 JPEG/WEBP의 클라이언트 CPU(18%)가 H.264(3.5%)의 5배다. 한 브라우저 페이지에 여러 PC 화면을 띄우면 이 비용이 대수만큼 곱해진다.
- (추론) KasmVNC와 Selkies는 Linux 화면만 서버로 지원하는 것으로 알려져 있어(조사자의 기억, 이번 조사에서 미확인), Windows와 Linux 양쪽 에이전트가 필요한 요구에는 그대로 쓰기 어렵다. 이 점이 사실이면 자체 제작의 가장 큰 근거가 된다. 채택 결정 전에 반드시 확인해야 한다.

### Gaps
- Guacamole, noVNC, KasmVNC, Selkies, neko를 같은 조건에서 잰 독립 비교는 찾지 못했다.
- 각 제품이 WebCodecs를 쓰는지 여부는 공식 자료로 확인하지 못했다(KasmVNC H.264 모드의 브라우저 디코딩 경로, Selkies의 WebSocket 모드 등).
- Selkies 설계 문서 본문은 리다이렉트 때문에 읽지 못했다(https://docs.selkies.io/latest/design/ 로 다시 시도 필요).

---

## 5. 전송 계층의 영향: TCP 순서 대기(head-of-line blocking) 대 UDP/QUIC

### Takeaway
수치로 뒷받침되는 근거는 TOMM 2021 하나다. 지연 200 ms를 넣으면 WebSocket(TCP) 기반 noVNC는 지연이 500 ms 늘고, UDP 기반은 200 ms만 는다. WebSocket·WebRTC·WebTransport를 손실 조건에서 지연 백분위로 비교한 정식 연구는 찾지 못했고, 정성적인 소규모 실험만 있다.

### Cited Findings
- (독립) noVNC 지연: 추가 지연 0/100/200 ms에서 54/307/554 ms. TCP를 쓰는 기술일수록 성능 저하가 크며 저자들은 iperf3 실험으로 TCP 혼잡 제어가 원인임을 확인했다고 적었다 — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- (독립) 저자들의 분류: (1) WebRTC = UDP + 오류 복구, 손실과 변동에 강함, (2) GamingAnywhere = UDP지만 오류 복구 없음, 손실에 약하나 지연은 가장 짧음, (3) VNC·noVNC·RDP = TCP, 지연과 손실이 생기면 성능이 떨어짐 — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- (독립, 정성적) loopback에 netem으로 손실 15%를 넣고 좌표 2,500개를 보낸 실험: 손실 0%에서는 세 프로토콜 차이가 거의 없고, 15%에서는 WebSocket이 TCP 순서 대기로 느려졌으며 WebTransport가 WebRTC보다 꾸준히 더 많은 메시지를 전달했다. 수치, 반복 횟수, 브라우저 버전, 날짜는 적혀 있지 않다 — [Sh3b0/realtime-web](https://github.com/Sh3b0/realtime-web)
- WebTransport의 datagram이나 여러 스트림을 쓰면 WebSocket에서 문제가 되는 순서 대기를 피할 수 있지만, datagram은 신뢰성과 순서를 보장하지 않으므로 WebSocket의 직접 대체물은 아니다 — [Chrome Developers: WebTransport](https://developer.chrome.com/docs/capabilities/web-apis/webtransport)
- (독립, 2026-05) WebRTC 영상 스트리밍 지연 분석: 원격 스트리밍 총 150~180 ms 중 카메라 캡처+USB가 약 100 ms, H.264 인코딩 약 10 ms 이하, 지터 버퍼 약 10 ms, 디코딩 약 10 ms 이하, 나머지는 네트워크 고정 지연(ping 약 30 ms). 즉 WebRTC 전송 자체가 더하는 지연은 약 10 ms다. 카메라 대상이며 화면 캡처가 아니다 — [Transitive Robotics, ROS Discourse 2026](https://discourse.openrobotics.org/t/where-does-latency-in-webrtc-video-streaming-come-from-an-analysis/54566)
- 같은 글타래에서 GStreamer webrtcbin이 가끔 수 초짜리 지연 급증을 보인다는 보고가 있었고 원인은 미해결이다 — [Transitive Robotics, ROS Discourse 2026](https://discourse.openrobotics.org/t/where-does-latency-in-webrtc-video-streaming-come-from-an-analysis/54566)
- 클라우드 게임 3사는 모두 UDP를 쓴다 — [Xu & Claypool, ACM IMC 2022](https://web.cs.wpi.edu/~claypool/papers/game-stream-imc-22/paper.pdf)

### Inferences
- (추론) 같은 건물 LAN이나 품질 좋은 유선 회선에서는 WebSocket(TCP)으로 충분하다. TOMM의 이상적 조건 수치에서 TCP 기반이 오히려 지연이 짧았다. 문제는 지연이 크거나 손실이 있는 구간(원거리, 무선, VPN)이며, 이때는 TCP 기반 지연이 추가 지연의 2.5배 이상으로 불어난다.
- (추론) TCP에서 지연이 쌓이는 것을 줄이려면 "밀린 프레임을 버리고 최신 화면만 보내기"(송신 큐 깊이를 보고 프레임 건너뛰기)가 필요하다. TOMM의 noVNC 수치는 2019년 TightVNC + noVNC 기본 설정이어서, 이런 대책을 넣은 구현이 얼마나 나은지는 이 자료로 알 수 없다.
- (추론) 2021 TOMM의 WebRTC 120 ms는 브라우저 간 화면 공유(getDisplayMedia + VP8 기본 지터 버퍼) 수치다. 2026년 분석에서 WebRTC 전송이 더하는 지연이 약 10 ms로 나온 것을 보면, 오늘날 잘 조정한 WebRTC는 이보다 훨씬 짧을 수 있다. 다만 두 측정은 대상이 달라 단정할 수 없다.

### Gaps
- WebSocket 대 WebRTC 대 WebTransport를 화면 스트리밍 부하로, 손실률별 지연 백분위(p50/p95/p99)까지 잰 동료 심사 논문은 찾지 못했다.
- QUIC/WebTransport 기반 원격 데스크톱의 실측 자료는 찾지 못했다.

---

## 6. 지연 측정 방법과 각 방법의 약점

### Takeaway
쓰이는 방법은 네 가지다: (1) 고속 카메라로 두 화면을 함께 찍기, (2) 화면에 프레임 번호나 시계를 넣고 사진·영상으로 비교, (3) 빛 센서 + 입력 주입 장치, (4) 소프트웨어 타임스탬프. 앞의 세 가지는 모니터와 입력 장치 지연까지 포함한 실제 체감값을 주지만 손이 많이 가고, (4)는 쉽지만 시계 동기 오차와 "측정 구간 밖" 지연을 놓친다.

### Cited Findings
- TOMM 2021 방법: 서버와 클라이언트 화면에 프레임 번호를 넣고, iPhone 6s로 두 화면을 240 fps로 함께 찍어 프레임을 짝지어 지연과 복호 비율을 계산한다. 화질은 HDMI 캡처 장치로 1280x720 60 fps로 따로 녹화해 PSNR/SSIM을 낸다. 네트워크는 tc로 조절한다 — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- 같은 논문의 주석: 패킷에 타임스탬프를 넣고 수신 시각을 비교하는 방법은 서버와 클라이언트 시계가 밀리초 수준으로 맞지 않을 수 있어 덜 정확하다 — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- Parsec 방법: 마우스 클릭과 동시에 LED를 켜는 Makey Makey 보드, 1000 fps 카메라(Sony RX100 IV), 영상에서 LED 점등부터 화면 변화까지 프레임 수를 센다. 호스트 직결 기준값을 빼야 하고, VSync가 가장 큰 오차 원인이며, WAN에서는 동기 맞추기가 훨씬 어렵다고 적었다 — [Parsec blog](https://parsec.app/blog/testing-game-streaming-input-latency-on-parsec-with-diy-instructions-49ae838f45a7)
- Hume 방법: USB 키 입력을 주입하고 모니터 위쪽에 붙인 빛 센서로 화면 변화를 감지하는 자작 장치. 평균±표준편차와 표본 수(n=21~94)를 보고한다. 합성기·모니터·USB 스택 지연이 모두 포함되어, 제품 자체 디버그 그래프보다 약 20 ms 크게 나왔다 — [Tristan Hume, 2022](https://thume.ca/2022/05/15/latency-testing-streaming/)
- NVIDIA 연구진은 화면 위쪽과 아래쪽이 최대 한 프레임만큼 차이 날 수 있으므로 화면 세로 중앙에서 빛을 재라고 권한다(검색 요약으로만 확인) — [FirstPersonScience, arXiv 2202.06429](https://arxiv.org/pdf/2202.06429)
- "무한 거울" 방법: 카메라가 자기 영상이 나오는 화면과 정밀 시계를 함께 비추게 한다. 작성자는 ROS의 헤더 타임스탬프 방식은 첫 연산 장치 이전(센서·버스) 지연을 잡지 못한다고 지적했다 — [Transitive Robotics, ROS Discourse 2026](https://discourse.openrobotics.org/t/where-does-latency-in-webrtc-video-streaming-come-from-an-analysis/54566)
- IMC 2022 방법: 게임을 스크립트로 자동 조작하고, 라우터에서 Wireshark로 비트레이트, ping으로 왕복 시간, 클라이언트에서 PresentMon으로 프레임률을 잰다. 조건당 15회 반복. 화면까지의 종단 지연은 재지 않았다 — [Xu & Claypool, ACM IMC 2022](https://web.cs.wpi.edu/~claypool/papers/game-stream-imc-22/paper.pdf)

### Inferences
- (추론) 방법별 약점 정리:
  - 고속 카메라: 시간 해상도가 촬영 fps로 제한된다(240 fps면 약 4 ms 단위). 프레임을 사람이 세면 표본이 적다. 모니터 주사율과 응답 시간이 결과에 섞인다.
  - 화면 시계·프레임 번호 사진: 60 Hz 모니터면 16.7 ms 단위로 뭉개지고, 시계 숫자가 겹쳐 찍히면 읽기 어렵다. 입력에서 화면까지가 아니라 화면에서 화면까지만 잰다.
  - 빛 센서 + 입력 주입: 가장 정밀하고 표본을 많이 모을 수 있지만 센서 위치(화면 위·중앙·아래)에 따라 한 프레임까지 차이 난다. 장치를 만들어야 한다.
  - 소프트웨어 타임스탬프: 자동화하기 쉽지만 캡처 이전과 표시 이후 구간이 빠지고 시계 동기 오차가 생긴다. Hume의 사례에서 약 20 ms를 과소 측정했다.
- (추론) 자체 제품을 벤치마크할 때는 소프트웨어 타임스탬프로 단계별 시간을 상시 기록하고, 빛 센서나 240 fps 이상 카메라로 종단 값을 주기적으로 검증하는 두 가지를 함께 쓰는 것이 위 자료들과 비교 가능한 수치를 얻는 길이다. 로컬 기준값을 반드시 같이 재서 빼야 한다(Parsec, Hume 모두 그렇게 했다).

### Gaps
- Yang/Nieh의 "slow-motion benchmarking"(USENIX 2002, https://www.usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/index.html)은 검색에만 나왔고 본문은 읽지 못했다. 씬 클라이언트 측정 방법의 고전이므로 보고서에서 인용하려면 원문 확인이 필요하다.

---

## 7. 소스별 상세 카드 (조정자 요청 사항)

### 7.1 Huang et al., "On the Performance Comparisons of Native and Clientless Real-Time Screen Sharing Technologies" — **[전문 읽음]**
- 저자/연도/게재: Chun-Ying Huang, Yun-Chen Cheng, Guan-Zhang Huang, Ching-Ling Fan, Cheng-Hsin Hsu. ACM TOMM, DOI 10.1145/3437881. 원고에는 2020년 1월로 찍혀 있고 흔히 2021년 논문으로 인용된다.
- URL: https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf
- 무엇을 어떻게 쟀나: 네이티브 3종(RDP = Windows 10의 MSRA, VNC = TightVNC, GamingAnywhere)과 브라우저 기반(noVNC, WebRTC를 Chrome 76과 Firefox 70에서, VP8 + RTP/UDP), 그리고 FFmpeg 스트리밍. 워크스테이션 3대(서버, 클라이언트, tc를 돌리는 트래픽 제어기). 콘텐츠는 게임 3종(FPS, 레이싱, RTS), 영화 3종, 데스크톱 앱을 1280x720 30 fps로 재생. 지연은 화면에 프레임 번호를 넣고 iPhone 6s 240 fps로 두 화면을 함께 촬영해 계산. 대역폭은 tcpdump. 화질은 HDMI 캡처(720p 60 fps)로 PSNR/SSIM.
- 네트워크 조건: 대역폭 무제한/6/4 Mbps, 지연 0/100/200 ms, 손실 0/1/2/5%. 대표 조건 5가지(이상, 손실 2%, 지연 200 ms, 4 Mbps, 4 Mbps+200 ms+2%).
- 핵심 수치: 이상 조건 대역폭 VNC 40.6 / noVNC 37.9 / RDP 14.8 / 나머지 약 3 Mbps. 지연 VNC 7(본문 다른 곳 7.3) / GA 18 / RDP 51 / noVNC 54 / WebRTC-Firefox 118 / WebRTC-Chrome 129 ms / FFmpeg 약 3.5초. VNC 복호 비율 96.2%, GA 94.4%. noVNC 지연은 추가 지연 100/200 ms에서 307/554 ms. GA는 손실 5%에서 지연 15배 이상, 26→20 dB. WebRTC-Chrome은 모든 조건에서 복호 비율 86% 이상, 지연 350 ms 미만, 27 dB 이상, 3 Mbps 미만.
- 저자 결론: 대부분의 용도에 WebRTC를 권하고, 대역폭이 넉넉하거나 아주 짧은 지연이 필요할 때만 예외(GA 권장).
- 측정 조건의 한계: 해상도가 720p뿐이다. 2019년 버전(Chrome 76, Firefox 70, TightVNC 2019)이다. RDP는 원격 지원 도구(MSRA)로 쟀고 일반 RDP 세션이 아니다. 콘텐츠가 대부분 동영상형이어서 문서·코드 편집 같은 정적 화면에서의 VNC 대역폭은 과대평가됐을 수 있다. CPU 사용률은 보고하지 않았다. RustDesk, Parsec, KasmVNC, Guacamole 등은 포함되지 않았다. 하드웨어 사양은 본문에서 찾지 못했다.
- 만들지 채택할지에 대한 함의(추론): 타일 + WebSocket 방식은 좋은 망에서 지연이 짧고 구현이 단순하지만, 원거리·손실 구간과 동영상 콘텐츠에서 약하다는 것이 정량적으로 확인된다. 우리 계획의 "나중에 WebRTC/H.264 추가"는 이 약점을 메우는 방향으로 타당하다. 이 논문의 5가지 네트워크 조건과 측정 방법을 그대로 따라 하면 자체 제품을 기존 수치와 비교할 수 있다.

### 7.2 Xu & Claypool, "Measurement of Cloud-based Game Streaming System Response to Competing TCP Cubic or TCP BBR Flows" — **[전문 읽음]**
- 저자/연도/게재: Xiaokun Xu, Mark Claypool (WPI). ACM IMC 2022, DOI 10.1145/3517745.3561464.
- URL: https://web.cs.wpi.edu/~claypool/papers/game-stream-imc-22/paper.pdf
- 무엇을 어떻게 쟀나: Google Stadia, NVIDIA GeForce Now, Amazon Luna에서 같은 게임(Ys)을 스크립트로 자동 플레이. 9분 실행 중 가운데 3분 동안 iperf TCP 흐름(Cubic 또는 BBR)을 경쟁시킴. 병목 용량 15/25/35 Mb/s, 큐 크기 BDP의 0.5/2/7배. 조건당 15회. Wireshark(비트레이트), ping(RTT), PresentMon(프레임률).
- 환경: 클라이언트 Windows 10 Pro, Chrome 98.0.4758.102, Intel i7 8코어, 1920x1080 60 Hz. 서버는 미국 동부. 기준 RTT를 약 16.5 ms로 맞춤. 2022년 3월 평일 이틀간 수집.
- 핵심 수치: 제약 없는 비트레이트 Stadia 27.5(2.3), GeForce 24.5(1.8), Luna 23.7(0.9) Mb/s. 경쟁 없을 때 RTT 16.0~22.0 ms, 프레임률 약 60 f/s, 손실 거의 0. 경쟁 시 큰 큐에서 지연 약 110 ms(Cubic) 대 약 55 ms(BBR). 프레임률 최저는 Luna 22.3 f/s(15 Mb/s, 작은 큐, BBR). Stadia는 BBR 상대로 38.8~47.2 f/s, GeForce는 51.7 f/s 이상.
- 한계: 종단(입력에서 화면까지) 지연이 아니라 네트워크 왕복 시간만 쟀다. 게임 1종, 한 지역. Stadia는 2023년 1월 서비스가 종료되어(조사자의 기억, 미확인) 현재 제품 수치가 아니다. 원격 데스크톱이 아니라 클라우드 게임이다.
- 함의(추론): 상용 최상급 서비스도 60 f/s 1080p에 24~28 Mb/s를 쓴다는 것이 대역폭 기준선이 된다. 또 UDP 기반이라도 같은 회선에 다른 TCP 트래픽이 있으면 지연이 수 배 늘 수 있으므로, 자체 제품을 벤치마크할 때 "경쟁 트래픽 있는 조건"을 시험 항목에 넣어야 한다. 혼잡 제어를 직접 만드는 일은 어렵고 서비스마다 결과가 크게 달랐다는 점은 WebRTC를 쓸 때 브라우저 내장 혼잡 제어를 그대로 쓰는 편이 낫다는 근거가 된다.

### 7.3 Kasm Workspaces 문서 "Kasm Performance" — **[전문 읽음]**, 벤더 자료
- 발행: Kasm Technologies, 문서 버전 1.19.0(조사 시점 "latest"). 측정일 미기재.
- URL: https://docs.kasm.com/docs/reference/kasm-performance/index.html
- 무엇을 어떻게 쟀나: KasmVNC 스트리밍 모드별 서버 CPU, 클라이언트 CPU, 프레임률, 대역폭. 1080p 세션. 시나리오는 전체화면 동영상, glxgears(중간 움직임), 저화질 설정. 측정 도구는 적혀 있지 않다.
- 핵심 수치(중간 화질, 24 fps 상한, AMD EPYC 7J13):

| 시나리오 | 모드 | 서버 CPU | 클라이언트 CPU | fps | 대역폭 |
|---|---|---|---|---|---|
| 동영상 | SW H.264 | 74% | 3.5% | 21 | 14.35 Mbit/s |
| 동영상 | SW H.265 | 230% | 3.5% | 13.2 | 6.53 Mbit/s |
| 동영상 | JPEG/WEBP | 64% | 18% | 21 | 33.48 Mbit/s |
| 동영상 (i5-10400H VAAPI) | HW H.264 | 43% | 1.5% | 22 | 7.78 Mbit/s |
| glxgears | SW H.264 | 69% | 3.5% | 24 | 9.85 Mbit/s |
| glxgears | SW H.265 | 260% | 3.5% | 21.6 | 12.69 Mbit/s |
| glxgears | JPEG/WEBP | 64% | 18% | 24 | 8.22 Mbit/s |
| 저화질 동영상 | SW H.264 | 48% | 3.5% | 20 | 1.01 Mbit/s |
| 저화질 동영상 | HW H.264 | 36% | 1.5% | 20 | 731 kbit/s |
| 저화질 동영상 | SW H.265 | 175% | 3.5% | 21.6 | 531 kbit/s |
| 저화질 동영상 | JPEG/WEBP | 72% | 4.7% | 24 | 9.82 Mbit/s |

- 한계: 벤더가 낸 수치다. 지연 수치가 없다. CPU %가 코어 하나 기준인지 전체 기준인지 적혀 있지 않다(230% 같은 값이 있어 코어 기준으로 보이나 추정이다). 클라이언트 사양, 네트워크, 측정일이 없다. JPEG와 WebP가 한 줄로 합쳐져 있다. 24 fps 상한 조건이다.
- 함의(추론): JPEG 타일 방식의 현실적인 상한선을 보여 주는 가장 구체적인 표다. 동영상에서는 H.264의 2.3배 대역폭, 완만한 움직임에서는 H.264와 비슷하거나 더 적다. 서버 CPU는 JPEG가 H.264보다 약간 낮고 클라이언트 CPU는 5배 높다. 우리 Rust 에이전트의 목표치를 "1080p 완만한 움직임에서 8 Mbit/s 이하, 서버 CPU 코어 0.6개 이하"처럼 이 표에 맞춰 잡을 수 있다.

### 7.4 Parsec, "Testing Game Streaming Input Latency On Parsec With DIY Instructions" — **[전문 읽음]**, 벤더 자료
- 발행: Parsec 블로그. 게시일이 페이지에 없으며 2017년경으로 추정된다(링크 매개변수 근거의 추정).
- URL: https://parsec.app/blog/testing-game-streaming-input-latency-on-parsec-with-diy-instructions-49ae838f45a7
- 무엇을 어떻게 쟀나: Counter-Strike: Source에서 클릭부터 총구 화염이 화면에 나올 때까지를 1000 fps 카메라로 촬영해 프레임 수를 셈. 클릭 순간은 Makey Makey 보드가 켜는 LED로 표시.
- 환경: 기가비트 유선 LAN(스위치 1대), 240 Hz 모니터 2대(AOC AG251FZ), 호스트 6700K + GTX 1070급, 클라이언트 GTX 1050 Ti 이상, Windows 10, 게임 240 fps 이상.
- 핵심 수치: 호스트 직결 16 ms, Parsec 경유 23 ms, 추가분 7 ms. 이전 실험에서 캡처·인코딩·전송·렌더링 합계를 8 ms로 쟀다는 언급도 있다.
- 한계: 벤더 측정이다. 표본 수가 적혀 있지 않다(한 번의 예시로 보인다). 해상도 미기재. 240 Hz와 게임용 GPU 하드웨어 인코딩이라는 최상의 조건이다. 2017년경 버전이다. WAN 수치가 아니다.
- 함의(추론): 네이티브 클라이언트 + GPU 인코딩 + UDP로 얻을 수 있는 하한선(추가 지연 한 자릿수 ms)을 보여 준다. 브라우저 뷰어 + JPEG + WebSocket으로는 이 수준을 따라갈 수 없으므로, 저지연 원격 조작이 주목적이면 Parsec이나 Sunshine/Moonlight 채택이 합리적이고, 자체 제작의 명분은 지연이 아닌 다른 요구(브라우저만으로 보기, 여러 대 동시 감시, 자체 서버 통합)에서 찾아야 한다.

### 7.5 Tristan Hume, "Latency testing remote browsing: Why display streaming is hard" — **[전문 읽음]**, 독립
- 저자/연도: Tristan Hume, 2022-05-15 게시, 측정은 2021년 9월.
- URL: https://thume.ca/2022/05/15/latency-testing-streaming/
- 무엇을 어떻게 쟀나: 가명 "Remotey"인 원격 브라우저 제품 1종(GPU 서버, H.264/H.265 영상 스트리밍). 자작 장치가 USB 키 입력("a" 입력 후 백스페이스)을 주입하고 Dell S2721Q 모니터 위쪽의 빛 센서로 변화를 감지. 스크롤은 색 전환으로 감지.
- 환경: MacBook Pro 클라이언트, 뉴욕 가정용 500 Mbps 회선, 서버까지 ping 약 16 ms.
- 핵심 수치(평균±표준편차, ms): 타이핑 — 로컬 Chrome 4K 42±8.6(n=77), 작은 창 37±3.9(n=33); 원격 4K H.264 99±8.7(n=37), H.265 109±15.2(n=75); 원격 작은 창 H.264 83±9.1(n=57), H.265 95±18.5(n=65); 원격 3780x6676 창 212±24.0(n=53). 스크롤 — 원격 4K H.264 113±11.5, H.265 119±29.1; 로컬 4K 비부드러운 스크롤 49±6.1.
- 저자의 원인 분석: 이 제품은 변경 영역만이 아니라 전체 프레임을 인코딩하므로 작은 변화에도 창 크기에 비례해 지연이 는다. H.265가 압축은 낫지만 인코딩·디코딩이 느려 지연이 길다. 네트워크 왕복 16 ms는 전체 추가분에 비해 작다.
- 한계: 제품 1종, 한 환경, 한 시점. 제품명이 가려져 재현할 수 없다. 스크롤 비교는 로컬의 부드러운 스크롤 설정 때문에 공정하지 않다고 저자가 밝혔다. 센서가 화면 위쪽에 있다. Parsec과 Teradici는 재지 않았다.
- 함의(추론): 가장 직접적인 근거다. "변경 영역만 전달"이 사무·모니터링 작업의 지연에 결정적이라는 것을 수치로 보여 준다(전체 프레임 인코딩에서는 해상도가 커질수록 83 → 99 → 212 ms). 우리가 택한 타일 변경분 방식의 설계 방향을 지지한다. 동시에 목표치도 준다: 타이핑 기준 로컬 대비 추가분을 45 ms 안쪽으로 줄이면 이 상용 제품보다 낫다.

### 7.6 Sh3b0/realtime-web (WebSocket 대 WebRTC 대 WebTransport 실험) — **[전문 읽음(README)]**, 독립이나 정성적
- 저자/연도: GitHub 사용자 Sh3b0. 날짜는 README에 없다.
- URL: https://github.com/Sh3b0/realtime-web
- 무엇을 어떻게 쟀나: Go 서버(gorilla/websocket, pion/webrtc, webtransport-go)에서 브라우저로 좌표 2,500개를 보내고 그리는 시간을 비교. `tc qdisc ... netem loss 15%`를 loopback에 적용.
- 핵심 결과(수치 없음): 손실 0%에서는 차이가 거의 없다. 15%에서 WebSocket은 TCP 순서 대기로 느려졌고, 비신뢰 모드에서는 WebTransport가 WebRTC보다 꾸준히 더 많이 전달했다. 신뢰 모드에서는 WebTransport가 안정적이었고 WebRTC는 송신 쪽 순서 대기로 보이는 현상을 보였다.
- 한계: 결과가 영상 데모와 서술뿐이고 표가 없다. loopback 단일 장비, 균일 손실 15% 한 가지(현실보다 훨씬 높음), 실행마다 결과가 달랐다고 적혀 있다. 화면 영상이 아니라 작은 메시지다. 브라우저·라이브러리 버전 미기재.
- 함의(추론): "손실이 없으면 WebSocket으로 충분하다"는 판단을 약하게 뒷받침할 뿐, 정량적 근거로 쓰기에는 부족하다. 보고서에서는 보조 자료로만 써야 한다.

### 7.7 Transitive Robotics, "Where does latency in WebRTC video streaming come from? An analysis" — **[토론 글 읽음, 블로그 원문은 미확인]**, 독립
- 저자/연도: chfritz (Transitive Robotics), ROS Discourse, 2026-05-06.
- URL: https://discourse.openrobotics.org/t/where-does-latency-in-webrtc-video-streaming-come-from-an-analysis/54566
- 무엇을 어떻게 쟀나: "무한 거울"(카메라가 자기 영상이 나오는 화면과 정밀 시계를 함께 비춤)로 유리에서 유리까지 지연을 측정. 카메라 직접 표시, 로컬 WebRTC(H.264), 원격 WebRTC(캘리포니아 → AWS 오리건 강제 중계, ping 약 30 ms) 세 가지를 비교.
- 핵심 수치: 원격 총 150~180 ms. 캡처(카메라 + USB) 약 100 ms, H.264 인코딩 약 10 ms 이하, 지터 버퍼 약 10 ms, 디코딩 약 10 ms 이하, 나머지는 네트워크.
- 한계: USB 카메라 대상이며 화면 캡처가 아니다(화면 캡처에는 100 ms짜리 카메라 지연이 없다). 단계별 값은 대략치이고 표시 단계는 따로 재지 않았다. 손실·혼잡은 다루지 않았다. 카메라 모델 미기재.
- 함의(추론): WebRTC 전송 계층 자체의 비용이 약 10 ms로 작다는 점은, 나중에 WebRTC/H.264를 더해도 지연 측면의 손해가 크지 않다는 근거가 된다. 2021 TOMM의 "WebRTC 120 ms"를 현재 WebRTC의 고정 비용으로 읽으면 안 된다는 반례이기도 하다.

### 7.8 selkies-project/selkies-gstreamer issue #152 — **[전문 읽음]**, 프로젝트 유지보수자 진술
- 저자/연도: ehfd(유지보수자), 2024-05-09 개설, 2026-07-14 완료로 닫힘.
- URL: https://www.github.com/selkies-project/selkies-gstreamer/issues/152
- 내용: 2 Mbps 미만에서 Selkies(WebRTC 영상 코덱)가 1920x1080부터 VNC보다 못하다는 것을 인정하고 원인 세 가지(XDamage 미사용, 인코더 설정, MJPEG가 WebRTC MediaStream과 맞지 않음)를 제시. 측정 수치는 없다.
- 한계: 수치가 없는 설계 논의다. Linux/X11 맥락이다.
- 함의(추론): 변경 영역 감지 + JPEG 부분 갱신 + WebSocket이라는 우리 초기 설계가 저대역폭·정적 화면에서 영상 코덱보다 유리하다는 것을 경쟁 프로젝트 쪽에서 확인해 준 자료다. 반대로 Selkies가 이미 그 모드를 추가했으므로, Linux만이라면 Selkies 채택이 자체 제작보다 싸다.

### 7.9 RustDesk 블로그 "RustDesk Web Client V2 Preview" — **[전문 읽음]**, 벤더 자료
- 발행: RustDesk Team, 2024-10-12.
- URL: https://rustdesk.com/blog/2024/10/rustdesk-web-client-v2-preview/
- 내용: V2 기능(코덱·디코딩 개선, 키보드, 클립보드, 파일 전송), 자체 서버 연결 시 WSS 필요(21118/21119, Nginx 프록시 예시), 안정화 후 Pro에 포함 예정.
- 한계: 성능 수치가 전혀 없다. 코덱 이름이 없다. 2024-10 시점 미리보기이며 2026년 현재 상태는 확인하지 못했다.
- 함의(추론): RustDesk를 채택해 "웹으로 보기"를 얻으려면 Pro 서버(유료)와 WSS 중계 구성이 필요할 가능성이 높다. 비용과 라이선스(RustDesk 본체는 AGPL로 알려져 있음 — 조사자의 기억, 미확인)를 채택 검토 때 확인해야 한다.

### 7.10 Magaña et al., "Remote access protocols for Desktop-as-a-Service solutions" — **[열람 실패, 초록 수준 요약만]**, 독립
- 저자/연도/게재: Magaña, Sesma, Morató, Izal. PLoS ONE, 2019년 1월, DOI 10.1371/journal.pone.0207512.
- URL: https://pmc.ncbi.nlm.nih.gov/articles/PMC6320061
- 무엇을 쟀나(초록 기준): AWS에 올린 가상 호스트에서 ICA HDX, RFB(VNC), RDP, TeamViewer를 Amazon WorkSpaces(PCoIP)와 비교. 자기 유사 과정 기반 트래픽 모델로 필요한 네트워크 자원을 추정하고, 화질과 상호작용성을 MOS로 표현.
- 핵심 결론(수치 미확인): PCoIP는 품질이 괜찮지만 대역폭이 크다. TeamViewer는 대역폭을 줄이려고 화질과 상호작용성을 희생한다.
- 한계: 본문을 열지 못해 수치, 버전, 해상도를 확인하지 못했다. 2018년 이전 버전이다.
- 함의(추론): 상용 VDI 프로토콜 사이에서도 "품질 대 대역폭"의 맞교환이 뚜렷하다는 일반론 이상은 이 요약만으로 말할 수 없다. 보고서에 수치를 쓰려면 원문 표를 직접 확인해야 한다.

### 7.11 열어 보지 못했거나 요약만 본 그 밖의 자료
- Yang, Nieh et al., "The Performance of Remote Display Mechanisms for Thin-Client Computing", USENIX 2002 — https://www.usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/index.html — **[요약만]**. RDP, VNC 등 6개 씬 클라이언트를 slow-motion 벤치마킹으로 비교. 20년 넘은 자료라 수치는 현재 제품과 무관하고 방법론만 참고할 만하다.
- Lai & Nieh, ACM TOCS 2003 — https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf — **[요약만]**. 네트워크 지연이 씬 클라이언트 성능의 핵심 요인이라는 결론.
- Di Domenico et al., MDPI Network 2021 — https://iris.polito.it/bitstream/11583/2933532/1/network-01-00015.pdf — **[요약만]**. Stadia, GeForce Now, PS Now의 트래픽 분석. Stadia와 GeForce Now는 RTP를 쓴다.
- Lyu et al., arXiv 2401.06366 (2024) — https://arxiv.org/pdf/2401.06366v2 — **[요약만]**. GeForce NOW 트래픽에서 지연·프레임률·해상도를 실시간 추정하는 방법.
- ScienceSoft AnyDesk 성능 시험 보고서 — https://www.scnsoft.com/files/performance-testing/performance-testing-report-anydesk.pdf — **[열람 안 함]**.
- DeepWiki RustDesk web client — https://deepwiki.com/rustdesk/rustdesk/4.3-web-client — **[열람 실패(HTTP 429)]**. 자동 생성 문서라 신뢰도가 낮다.

---

## 8. 종합: 만들지 채택할지 판단에 쓸 수 있는 것

### Takeaway
공개 자료만으로는 "기존 제품이 우리 요구(Windows·Linux 에이전트, 브라우저에서 여러 대 감시)를 수치상 충족한다"거나 "충족하지 못한다"고 단정할 수 없다. 독립 측정이 거의 없기 때문이다. 다만 자료는 타일 변경분 + WebSocket으로 시작하는 설계가 정적 화면·좋은 망에서 합리적이라는 점과, 그 방식이 약한 조건(동영상, 원거리, 손실)을 일관되게 가리킨다.

### Cited Findings
- 타일·프리미티브 기반(VNC 계열)은 이상적 망에서 지연이 가장 짧고(7~54 ms) 대역폭이 가장 크다(38~41 Mbps, 720p 동영상형 콘텐츠) — [Huang et al., ACM TOMM 2021](https://people.cs.nycu.edu.tw/~chuang/pubs/pdf/2021tomm.pdf)
- 전체 프레임 영상 인코딩은 작은 변화에도 해상도에 비례해 지연이 는다(83 → 99 → 212 ms) — [Tristan Hume, 2022](https://thume.ca/2022/05/15/latency-testing-streaming/)
- WebRTC 영상 방식의 프로젝트도 저대역폭에서는 변경 영역 + JPEG 방식이 낫다고 인정했다 — [selkies issue #152](https://www.github.com/selkies-project/selkies-gstreamer/issues/152)
- JPEG/WEBP 모드는 동영상에서 H.264의 2.3배 대역폭, 클라이언트 CPU 5배다(벤더 수치) — [Kasm Performance](https://docs.kasm.com/docs/reference/kasm-performance/index.html)

### Inferences
- (추론) 자체 제작을 정당화하려면 지연이 아니라 기능 요구로 논증해야 한다: Windows와 Linux를 한 에이전트로, 설치 없는 브라우저 뷰어, 여러 대 동시 감시, 기존 서버와의 통합. 지연만 놓고 보면 Parsec이나 Sunshine/Moonlight 같은 네이티브 + GPU 방식을 이길 수 없다.
- (추론) 채택 후보를 좁히면: Linux만 → KasmVNC 또는 Selkies. Windows 포함 원격 조작 → RustDesk(웹 클라이언트는 중계 경유). Windows·Linux 혼합을 브라우저 게이트웨이로 → Guacamole(RDP/VNC를 뒤에 둠). 이 중 "여러 대를 한 화면에서 감시"를 기본 제공하는 것은 이번 조사에서 확인하지 못했다.
- (추론) 자체 벤치마크 권장 구성: TOMM의 5가지 네트워크 조건(이상 / 손실 2% / 지연 200 ms / 4 Mbps / 셋 모두)에 IMC의 "경쟁 TCP 흐름" 조건을 더하고, 콘텐츠는 정적 문서·스크롤·동영상 세 가지, 지표는 종단 지연(빛 센서나 240 fps 이상 카메라, 로컬 기준값 차감)·대역폭·fps·에이전트 CPU·브라우저 CPU. 비교 대상으로 noVNC + TigerVNC, KasmVNC, RustDesk를 같은 장비에서 함께 재면 이 자료의 빈칸을 직접 메울 수 있다.

### Gaps
- 여러 대를 동시에 감시할 때의 뷰어 쪽 부하(브라우저 한 탭에 N개 스트림)에 대한 공개 측정은 찾지 못했다.
- 2025~2026년 버전의 제품을 대상으로 한 독립 비교 측정은 하나도 찾지 못했다. 이 문서의 독립 수치는 2019~2022년 버전 기준이다.
- 조사 한계: 권장 호출 횟수를 넘겨 조사를 마쳤고, PMC·DeepWiki·Selkies 설계 문서는 접근 문제로 본문을 읽지 못했다. GitHub 이슈는 검색 엔진으로만 찾아봤으며 저장소 내 검색은 하지 않았다.
