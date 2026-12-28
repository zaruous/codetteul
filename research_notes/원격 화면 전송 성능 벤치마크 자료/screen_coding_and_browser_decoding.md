# 화면 콘텐츠 부호화(Screen Content Coding)와 브라우저 저지연 디코딩·표시

조사일: 2026-12-28 (UTC).

표기 규칙
- **[본문 확인]** = 원문(논문 PDF, 페이지 본문)을 직접 읽고 옮긴 수치
- **[초록만 확인]** = 초록·요약 페이지만 읽음
- **[검색 요약]** = 검색 결과 요약으로만 확인, 원문은 열어보지 못함
- 추론은 각 절의 Inferences 와 출처별 카드의 "시사점(추론)" 항목에만 적었다.

문서 구성: 앞부분(1~7절)은 핵심 질문별 정리, 뒷부분(8절)은 중요한 출처마다 한 장씩 만든 상세 카드다. 8절은 조정자 요청으로 추가했다.

## 1. Screen content coding 논문: HEVC-SCC, AV1, VVC 의 전용 도구와 BD-rate 절감

### Takeaway
텍스트·그래픽 위주 화면(TGM)에서 HEVC-SCC 는 기본 HEVC(RExt) 대비 저지연(LB) 구성 4:2:0 기준 약 33%, 4:4:4 기준 약 41~51%, H.264(JM) 대비 약 60~78% 비트율을 줄인다. 이득의 대부분은 intra block copy(IBC)와 palette 에서 나오고, 카메라 영상에서는 이 도구들의 이득이 0% 이다. AV1 의 palette/IntraBC 에 대한 도구별 BD-rate 수치는 이번 조사에서 찾지 못했다.

### Cited Findings

**HEVC-SCC 개요 논문 (2016)** — J. Xu, R. Joshi, R. A. Cohen, "Overview of the Emerging HEVC Screen Content Coding Extension", IEEE TCSVT vol.26 no.1 pp.50-62, 2016년 1월호(온라인 2015-09), DOI 10.1109/TCSVT.2015.2478706. **[본문 확인]** — [MERL TR2015-126 PDF](https://www.merl.com/publications/docs/TR2015-126.pdf)
- 측정 조건: 참조 소프트웨어 JM-18.6(H.264), HM-16.4(HEVC-RExt), SCM-3.0/4.0(HEVC-SCC). JCT-VC 공통 시험 조건(CTC), QP {22,27,32,37}, 구성 3종 AI(all intra)/RA(random access)/LB(low-delay B). 시퀀스 분류 TGM(text and graphics with motion)/M(mixed)/A(animation)/CC(camera-captured). 참조 인코더(실시간 아님)의 압축 효율만 측정했고 속도·지연 수치는 없다. — [같은 PDF](https://www.merl.com/publications/docs/TR2015-126.pdf)
- 도구별 on/off (SCM-3.0, 4:4:4, 첫 번째 색 성분의 BD-rate 변화, AI / RA / LB 순) — [같은 PDF, Table V~VIII](https://www.merl.com/publications/docs/TR2015-126.pdf)

| 도구 | 색 형식 | TGM | M | A | CC |
|---|---|---|---|---|---|
| IBC | RGB | -31.3% / -19.1% / -10.6% | -28.9% / -19.2% / -8.9% | -1.1% / -0.5% / -0.1% | -0.1% / 0.0% / 0.0% |
| IBC | YUV | -32.5% / -19.1% / -9.8% | -29.5% / -19.9% / -8.9% | -1.6% / -0.5% / 0.1% | -0.2% / 0.0% / 0.1% |
| Palette | RGB | -15.5% / -10.5% / -6.8% | -3.7% / -2.6% / -1.5% | 0.0% / -0.1% / 0.0% | 0.0% / 0.0% / 0.0% |
| Palette | YUV | -16.2% / -11.1% / -6.8% | -5.9% / -4.4% / -2.7% | 0.1% / 0.2% / 0.1% | 0.0% / 0.1% / 0.1% |
| ACT(adaptive colour transform) | RGB | -9.6% / -11.6% / -11.1% | -16.6% / -23.1% / -23.7% | -24.5% / -24.9% / -24.0% | -24.5% / -27.5% / -26.1% |
| ACT | YUV | -0.4% / -0.7% / -1.0% | 0.1% / 0.4% / 0.4% | 0.1% / -0.1% / 0.0% | 0.1% / 0.5% / 0.3% |
| AMVR(adaptive MV resolution, RA / LB 만) | RGB | -1.4% / -2.2% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |

- 논문의 해석: IBC 와 palette 는 TGM·M 에서 매우 효과적이고 카메라 영상에서는 득도 실도 없다. 두 도구가 인트라 부호화용이라 AI 의 이득이 RA·LB 보다 크다. ACT 는 RGB 입력에서만 큰 이득이 있고 이미 YUV 인 입력에서는 이득이 제한적이다. — [같은 PDF, V-B절](https://www.merl.com/publications/docs/TR2015-126.pdf)
- SCM-4.0 대 HM-16.4, 손실 부호화, 첫 번째 색 성분(G/Y) BD-rate, AI / RA / LB — [같은 PDF, Table IX·X](https://www.merl.com/publications/docs/TR2015-126.pdf)

| 형식 | TGM | M | A | CC |
|---|---|---|---|---|
| 4:4:4 RGB | -64.5% / -56.9% / -50.8% | -54.8% / -50.2% / -41.7% | -26.3% / -26.2% / -24.4% | -25.6% / -28.3% / -26.1% |
| 4:4:4 YUV | -57.4% / -48.0% / -40.5% | -45.2% / -36.7% / -23.8% | -1.2% / -0.4% / 0.0% | 0.4% / 0.6% / 0.6% |
| 4:2:0 YUV | -49.0% / -39.4% / -32.7% | -36.6% / -29.4% / -18.0% | -7.3% / -3.8% / -2.0% | (표에 없음) |

- SCM-4.0 대 JM-18.6(H.264), 손실 부호화, G/Y BD-rate, AI / RA / LB — [같은 PDF, Table XIII·XIV](https://www.merl.com/publications/docs/TR2015-126.pdf)

| 형식 | TGM | M | A | CC |
|---|---|---|---|---|
| 4:4:4 RGB | -86.1% / -80.4% / -77.7% | -80.1% / -74.3% / -69.7% | -52.4% / -54.8% / -56.4% | -58.4% / -63.3% / -60.1% |
| 4:4:4 YUV | -74.6% / -68.1% / -65.4% | -63.6% / -56.9% / -51.5% | -23.4% / -32.2% / -39.0% | -26.5% / -40.0% / -39.8% |
| 4:2:0 YUV | -69.9% / -62.3% / -60.3% | -57.4% / -51.8% / -47.0% | -31.7% / -36.4% / -39.5% | (표에 없음) |

- 무손실 부호화, SCM-4.0 대 HM-16.4 평균 비트 절감(AI / RA / LB): 4:4:4 YUV TGM -46.7% / -36.4% / -33.3%, 4:2:0 TGM -34.1% / -23.9% / -21.1%. SCM-4.0 대 JM-18.6: 4:4:4 YUV TGM -53.5% / -47.7% / -47.4%, 4:2:0 TGM -44.2% / -39.8% / -36.6%. — [같은 PDF, Table XI·XII·XV·XVI](https://www.merl.com/publications/docs/TR2015-126.pdf)
- 논문 결론 문장: 텍스트·그래픽 또는 혼합 콘텐츠에서 HEVC-SCC 는 HEVC-RExt 대비 2배 이상의 압축 효율을 낼 수 있다. — [같은 PDF, VI절](https://www.merl.com/publications/docs/TR2015-126.pdf)
- 전용 도구 이전 단계 참고치: transform skip 만으로 4:2:0 화면 콘텐츠에서 약 7.5%, 4:4:4 에서 5.5~34.8% 비트 절감(논문이 JCT-VC 기고문을 인용한 수치). — [같은 PDF, II-A절](https://www.merl.com/publications/docs/TR2015-126.pdf)

**VVC 화면 콘텐츠 (2021)** — T. Nguyen 외, "Overview of the Screen Content Support in VVC: Applications, Coding Tools, and Performance", IEEE TCSVT vol.31 no.10 pp.3801-3817, 2021, DOI 10.1109/TCSVT.2021.3074312. **[초록만 확인]** — [Microsoft Research 논문 페이지](https://www.microsoft.com/en-us/research/?p=798274)
- VTM 대 HM, 4:2:0 화면 콘텐츠 평균 비트율 절감: HM Main 10 대비 약 41~61%, HM Screen-Extended Main 10(=HEVC-SCC) 대비 약 19~25%. — [같은 페이지](https://www.microsoft.com/en-us/research/?p=798274)
- 4:4:4: Screen-Extended Main 4:4:4 10 대비 Y'CbCr 약 13~27%, R'G'B' 약 6~14%. HEVC v4 화면 콘텐츠 확장이 없는 HM 대비 Y'CbCr 약 33~64%, R'G'B' 약 43~66%. — [같은 페이지](https://www.microsoft.com/en-us/research/?p=798274)
- VVC 의 화면용 저수준 도구로 IBC, palette, ACT, BDPCM, transform skip residual coding 5가지를 든다. 도구별 수치와 구성, 시퀀스 수는 초록 페이지에 없다. — [같은 페이지](https://www.microsoft.com/en-us/research/?p=798274)

**AV1 화면 도구** — J. Han 외, "A Technical Overview of AV1", arXiv:2008.06091 (2020). **[본문 확인, 화면 도구 수치 없음]** — [arXiv PDF](https://arxiv.org/pdf/2008.06091)
- IntraBC 는 인트라 부호화 프레임에서만 쓸 수 있고, IntraBC 를 허용한 프레임에서는 후처리(루프) 필터가 모두 꺼진다. 논문은 IntraBC 가 텍스트가 많거나 반복 패턴이 있는 이미지에서 유용하고, 자연 영상에서는 필터가 꺼지는 탓에 거친 양자화에서 시각적 결함이 생길 수 있어 인코더가 신중해야 한다고 적는다. — [arXiv PDF, IV절 5)](https://arxiv.org/pdf/2008.06091)
- palette 는 평면별 2~8색 팔레트와 화소별 색 인덱스로 블록을 표현한다. **[검색 요약]** — [arXiv PDF](https://arxiv.org/pdf/2008.06091)
- SVT-AV1 변경 이력에 RTC(저지연)용 화면 콘텐츠 도구가 추가되어 있다: I 프레임의 IntraBC, 인터 프레임 인트라 블록의 palette, 정지 블록 ME 생략 등. 속도 수치는 없다. **[검색 요약]** — [VideoHelp SVT-AV1 version history](https://www.videohelp.com/software/SVT-AV1/version-history)
- Meta 는 2026-06-22 글에서 palette 와 intra block copy 가 화면 콘텐츠 성능을 "크게 개선한다"고 쓰지만 화면 공유에 대한 수치는 주지 않는다. 같은 글의 수치는 카메라 영상 통화 기준 H.264 대비 최소 20% 비트율 절감(저·중급 기기, 오프라인 시험), 공개 AV1 인코더가 Pixel 8 에서 H.264 보다 전력 14% 더 사용이다. **[본문 확인]** — [Meta Engineering](https://engineering.fb.com/2026/06/22/video-engineering/adopting-av1-for-real-time-communication-rtc-meta/)

### Inferences
- 원격 모니터링은 저지연 P 프레임 구성에 해당하므로 위 표에서 LB 열이 가장 가까운 기준이다. LB 에서 IBC 이득은 약 10%, palette 는 약 7% 로 AI(31%, 16%)보다 훨씬 작다. 화면 전용 도구의 가치는 키프레임과 새로 나타난 영역(창 전환, 스크롤로 드러난 부분)에 집중된다고 볼 수 있다.
- H.264 → HEVC-SCC 로 가면 TGM 에서 60% 이상 절감되지만, 이 수치는 참조 인코더끼리의 비교다. 실시간 하드웨어 인코더는 대개 SCC 도구(IBC, palette)를 구현하지 않으므로 같은 이득을 기대할 수 없다. 브라우저의 HEVC-SCC 프로파일 디코딩 가능 여부도 확인하지 못했다.
- 카메라 영상(CC)에서 IBC·palette 이득이 0% 라는 점은, 감시 대상 화면이 동영상 재생 위주라면 화면 전용 도구가 의미가 없음을 뜻한다.

### Gaps
- AV1 의 palette, IntraBC 각각의 on/off BD-rate 수치를 담은 1차 자료를 찾지 못했다. "Analysis of AV1 Coding Tools"(Meta), AOMedia CWG 문서가 후보지만 본문을 확인하지 못했다.
- AV2(AVM)의 화면 콘텐츠 결과는 찾지 못했다. 검색에 걸린 "Study On Coding Tools Beyond AV1"(arXiv:2012.13491)의 수치(AI 구성 평균 8.0%, 최대 22.0% 절감)는 화면 전용 결과가 아니다.
- VVC 논문의 도구별 수치는 본문(IEEE)을 열지 못해 확인하지 못했다.
- 실시간 인코더(x264, NVENC, SVT-AV1 RTC 모드)로 화면 콘텐츠 도구를 켰을 때의 BD-rate 측정은 찾지 못했다.

## 2. 텍스트 가독성과 chroma subsampling (4:2:0 대 4:4:4)

### Takeaway
4:2:0 은 선명한 경계의 텍스트·그래픽에서 색 번짐(halo, blurring)을 만든다는 점을 Microsoft 가 문서와 논문으로 명시했고, 대응책은 (a) 4:4:4 프레임을 4:2:0 스트림 두 개로 나눠 보내는 AVC444, (b) 네이티브 4:4:4 프로파일, (c) 텍스트 영역만 다른 코덱으로 보내는 혼합 방식이다. 가독성을 사람 대상으로 정량 측정한 연구는 찾지 못했다.

### Cited Findings
- Microsoft RDP 팀 블로그(2016-01-11, Windows 10 1511 / Windows Server 2016 TP4 대상): H.264 를 유일한 코덱으로 쓸 때의 주된 문제는 텍스트에 "halo effect" 가 생기는 것이고, 원인은 색 변환 과정에서 색차 정보 일부를 버리는 4:2:0 이며, 텍스트가 주인 원격 데스크톱에서는 사용자가 흐릿하게 인식한다고 설명한다. **[본문 확인]** — [Microsoft Tech Community](https://techcommunity.microsoft.com/t5/microsoft-security-and/remote-desktop-protocol-rdp-10-avc-h-264-improvements-in-windows/ba-p/249588)
- 같은 글: AVC 444 모드는 4:2:0 하드웨어 인코더·디코더로 4:4:4 품질의 텍스트를 얻는 방식이고, 표준 하드웨어에서 1440p 최대 50 fps 를 일관되게 낸다고 한다. 클라이언트는 DirectX 11.0 GPU 와 H.264 Level 4.1, BT.709 full range 를 지원하는 하드웨어 디코더가 필요하다. 대역폭·CPU 수치는 없다. — [같은 글](https://techcommunity.microsoft.com/t5/microsoft-security-and/remote-desktop-protocol-rdp-10-avc-h-264-improvements-in-windows/ba-p/249588)
- 프로토콜 규격 MS-RDPEGFX: YUV444 프레임의 색차 전체를 보내려고 RFX_AVC420_BITMAP_STREAM 두 개를 쓰고, 두 YUV420p 스트림을 합쳐 YUV444 프레임을 만든다(3.3.8.3.2 절). **[검색 요약]** — [MS-RDPEGFX 3.3.8.3.2](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/8131c1bc-1af8-4907-a05a-f72f4581160f)
- 설계 근거 논문 MSR-TR-2014-31 (2014): 4:4:4 프레임을 main view 와 auxiliary view(둘 다 4:2:0 상당)로 frame packing 한다. 서론에서 원격 데스크톱·무선 디스플레이 같은 용도에서는 4:2:0 이 "noticeable blurring" 을 만든다고 적는다. **[본문 확인]** — [MSR-TR-2014-31 PDF](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/MSR-TR-2014-31.pdf)
- 같은 논문: 필터 없이 색차를 직접 솎아내면(direct sub-sampling) 일부 화면 콘텐츠에서 aliasing 결함이 생기므로, main view 는 필터를 거친 색차로 만들 수 있다. — [같은 PDF, 3절](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/MSR-TR-2014-31.pdf)
- 같은 논문의 수치(색차 BD-rate, HM 12.1 + RExt 5.1, Low Delay Main, main-tier QP 17~37): band-separation 방식이 "direct" packing 대비 WebBrowsing -44%, WordEditing -47%, Programming -56%, Map -61%, SlideShow -57%, PPT -36%. lifting 기반은 그 위에 WordEditing -13%, Programming -6%, Map -8%, WebBrowsing -1%(PCBlayout +6%, Waveform +7% 는 악화). packing 방식끼리의 색차 비교이며 네이티브 4:4:4 나 4:2:0 단독 대비 수치가 아니다. — [같은 PDF, Table 1·2](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/MSR-TR-2014-31.pdf)
- Azure Virtual Desktop 대역폭 문서(갱신일 2026-11-17, 단일 모니터 1920x1080): 기본 모드 대 H.264/AVC 444 모드. Word 100~150 Kbps 대 200~300 Kbps, Excel 150~200 Kbps 대 400~500 Kbps, PowerPoint 4~4.5 Mbps 대 1.6~1.8 Mbps, 웹 브라우징 6~6.5 Mbps 대 0.9~1 Mbps, 이미지 갤러리 3.3~3.6 Mbps 대 0.7~0.8 Mbps, 화면 절반 30fps 동영상 8.5~9.5 Mbps 대 2.5~2.8 Mbps, 전체 화면 동영상 7.5~8.5 Mbps 대 2.5~3.1 Mbps, 유휴 0.3 Kbps 대 0.3 Kbps. **[본문 확인]** — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/virtual-desktop/rdp-bandwidth)
- HEVC-SCC 논문의 같은 시퀀스 4:4:4 판과 4:2:0 판 결과를 보면 SCC 도구의 이득은 4:4:4 에서 더 크다(LB, TGM: 4:4:4 YUV -40.5%, 4:2:0 -32.7%). — [MERL TR2015-126 PDF](https://www.merl.com/publications/docs/TR2015-126.pdf)
- 사용자 보고(비공식): GPU 가속이 없으면 AVC444 모드가 CPU 사용을 크게 늘린다는 보고, AVC444 우선 정책이 멀티미디어 체감을 나쁘게 했다는 보고, Windows Server 2016 은 AVC444, Windows 10 은 AVC444v2 코덱 ID 를 써서 혼용 환경에서 표시 문제가 날 수 있다는 보고가 있다. **[검색 요약, 미검증]** — [Microsoft Tech Community 포럼](https://techcommunity.microsoft.com/discussions/azurevirtualdesktopforum/h-264avc-444-mode-on-non-gpu-enabled-series-in-azure-virtual-desktop/4054633/replies/4498482)

### Inferences
- AVD 표를 보면 텍스트 작업(Word, Excel)에서는 H.264 444 모드가 기본 모드(여러 코덱 혼합 + 변경 영역 전송 + 캐시)보다 대역폭을 2~2.5배 더 쓰고, 이미지·스크롤·동영상이 섞이면 반대로 3~7배 덜 쓴다. "텍스트 위주 정적 화면은 영역 델타 방식, 움직임이 많은 화면은 영상 코덱"이라는 구분을 뒷받침하는 가장 직접적인 공개 수치다. 단, 두 모드의 화질이 같다는 보장은 문서에 없다.
- 브라우저 뷰어에서 4:4:4 를 쓰려면 디코더가 H.264 High 4:4:4 Predictive 나 HEVC RExt, AV1 High 프로파일을 지원해야 하는데 하드웨어 디코더는 대개 4:2:0 만 지원한다. AVC444 식 이중 4:2:0 스트림을 WebCodecs 로 받아 WebGL/WebGPU 셰이더에서 합치는 구성이 이론상 가능하지만, 이를 브라우저에서 측정한 자료는 찾지 못했다.
- JPEG 타일 경로는 타일별로 4:4:4(색차 솎기 없음)를 고를 수 있으므로, 텍스트 영역의 색 번짐 문제를 코덱 프로파일 지원과 무관하게 피할 수 있다.

### Gaps
- 색 있는 텍스트에서 4:2:0 과 4:4:4 의 가독성 차이를 사람 대상(읽기 속도, MOS)으로 측정한 논문은 찾지 못했다.
- AVC444 가 같은 화질에서 단일 4:2:0 스트림보다 비트율·인코딩 시간을 얼마나 더 쓰는지에 대한 Microsoft 의 공식 수치는 찾지 못했다.
- 브라우저별 WebCodecs 4:4:4 디코딩 지원 현황은 확인하지 못했다. w3c/webcodecs 이슈 #698 에 123x190 yuv444p H.264 비트스트림을 Chrome 128 에서 디코딩한 사례가 있으나 일반적인 지원 보장의 근거는 아니다. — [w3c/webcodecs#698](https://github.com/w3c/webcodecs/issues/698)

## 3. 인코더 지연: x264 zerolatency, OpenH264, NVENC, QSV, AMF, VAAPI, SVT-AV1

### Takeaway
1080p 화면 콘텐츠에서 "프레임당 인코딩 ms" 를 통제된 조건으로 비교한 공개 자료는 찾지 못했다. 가장 가까운 것은 2025년 4K 60p 논문으로, 하드웨어 인코더는 WebRTC 종단 지연 5~12프레임(83~200 ms), 소프트웨어는 x264 zerolatency 만 7프레임 수준이고 x265·SVT-AV1 은 85~100프레임이었다.

### Cited Findings
- K. Arunruangsirilert, J. Katto(와세다대), "Evaluation of GPU Video Encoder for Low-Latency Real-Time 4K UHD Encoding", arXiv:2511.18688v2 (2025-12-02). **[본문 확인]** — [arXiv](https://arxiv.org/html/2511.18688v2)
  - 조건: RTX 5070 Ti + Intel Arc A770(Ryzen 9 5900X, Windows 10), Radeon 780M 내장(Ryzen 7 8840HS, Windows 11). x264 v0.165.3222, x265 4.1, SVT-AV1 v3.0.2, FFmpeg 2025-06-28, OBS 31.1.1. 종단 시험은 OBS → SRS 6.0.166(WHIP) → 웹 플레이어(WHEP), 25 Mbps, 로컬 기가비트망, 60 fps 타임코드를 모니터에 띄워 사진으로 측정. 콘텐츠는 ITE UHD/WCG Series A 4K 59.94fps 10편(자연 영상). 화면 콘텐츠가 아니고 1080p 도 아니다.
  - 종단 지연(60p 프레임 수, 1프레임 ≈ 16.7 ms): 하드웨어 인코더는 Normal 튜닝에서도 대체로 12프레임(200 ms) 이하. Intel 은 Normal/Low 10~12프레임(167~200 ms), Ultra Low 에서 H.264 8, H.265 5, AV1 6프레임(최저 83 ms). AMD 는 약 6~9프레임(100~150 ms). NVIDIA 는 거의 모든 경우 약 7프레임이나 H.264 Quality+Normal 은 2-pass 강제로 37프레임.
  - 소프트웨어: 약 41~90프레임 이상이 필요했고 일부 구성은 실시간 처리 실패. Ultra Low 상당 설정에서 x264 는 7프레임, H.265·AV1 소프트웨어는 85~100프레임.
  - 화질 비용: 하드웨어 H.264 의 Low-Latency 튜닝은 평균 약 0.27 dB PSNR 손실, Ultra Low 는 추가 손실 없음. x264 는 Normal→Low(fastdecode)에서 PSNR 0.888 dB, VMAF 2.385 점 하락, zerolatency 는 fastdecode 대비 PSNR +0.585 dB, VMAF +1.426.
- NVIDIA 개발자 포럼의 개별 보고(통제되지 않은 사용자 측정): NVENC low-latency 프리셋에서 1080p 한 프레임 인코딩 지연 약 1 ms 라는 보고, GTX 1050 Ti 에서 1920x1200 최선 약 3 ms 라는 보고, 60 fps 실시간 부하에서 초기 약 3 ms 가 약 10 ms 까지 늘었다는 보고, FFmpeg NVENC 경로가 첫 출력 전에 3프레임을 요구했다는 보고. **[검색 요약, 미검증]** — [NVIDIA forum: H.264 video encoder latency](https://forums.developer.nvidia.com/t/h-264-video-encoder-latency/69872), [NVENC H.264 Encoder MFT latency](https://forums.developer.nvidia.com/t/nvenc-h-264-encoder-mft-latency-increases-when-framerate-is-limited/63930), [NVENC HEVC ultra low latency with FFmpeg](https://forums.developer.nvidia.com/t/nvenc-hevc-ultra-low-latency-with-ffmpeg-libraries-what-should-be-my-expectations/143954)
- W3C WebCodecs 이슈에서 Bernard Aboba 의 시험: 500 Kbps 에서 인코딩 10 ms 미만, 디코딩 2 ms 미만(Chrome Canary, 해상도·하드웨어는 확인 못 함). **[이슈 요약 확인]** — [w3c/webcodecs#698](https://github.com/w3c/webcodecs/issues/698)
- x264 의 화면(2D) 워크로드 처리량(2014년 측정, Xeon W3530 2.8 GHz 4코어): 약 80~90 프레임/초/코어이지만 갱신마다 전체 프레임버퍼를 다시 인코딩하므로 유효 처리량은 1 Megapixel/초 미만. 프레임률을 25 fps 로 제한하면 모든 경우 단일 코어로 15 Megapixel/초 이상. 1 Megapixel 3D 앱을 대화형 속도로 보내려면 대략 코어 하나가 통째로 필요. **[본문 확인]** — [TurboVNC: H.264 연구](https://turbovnc.org/About/H264)
- KasmVNC 서버 CPU(벤더 측정, 1080p, 24 fps 상한, 품질 Medium, glxgears 전체 화면): 소프트웨어 H.264 69%, 소프트웨어 HEVC 260%, JPEG/WebP 64% (AMD EPYC 7J13). VAAPI 하드웨어 H.264 는 전체 화면 동영상에서 43% (Intel i5-10400H 내장 GPU). 프레임당 ms 는 없다. **[본문 확인]** — [Kasm Performance](https://docs.kasm.com/docs/reference/kasm-performance/index.html)

### Inferences
- 위 4K 논문의 5~12프레임 지연은 인코더 단독이 아니라 캡처·OBS·WebRTC 지터 버퍼·디코딩·표시를 모두 포함한 값이다. 인코더별 차이(Intel ULL 5프레임 대 Normal 12프레임)는 주로 인코더 내부 버퍼링(B 프레임, lookahead, 2-pass)에서 온다고 볼 수 있다. 즉 프레임당 연산 시간보다 "몇 프레임을 쌓아 두는가"가 지연을 좌우한다.
- 소프트웨어 중에서는 x264 zerolatency 만 하드웨어와 같은 수준(7프레임)이었으므로, GPU 가 없는 감시 대상 PC 의 폴백 인코더로는 x264 계열이 근거가 있는 선택이다. x265·SVT-AV1 의 85~100프레임은 4K 60p 기준이라 1080p 저프레임 화면 감시에 그대로 적용할 수는 없다.

### Gaps
- OpenH264 의 프레임당 인코딩 시간·CPU 사용 수치는 찾지 못했다.
- VAAPI 의 프레임당 지연 수치는 찾지 못했다(Kasm 의 CPU 점유율만 있음).
- SVT-AV1 실시간(RTC) 모드에서 1080p 화면 콘텐츠의 fps 측정치는 찾지 못했다.
- Sunshine/Moonlight 계열의 인코딩 단계 ms 통계를 정리한 공개 자료는 찾지 못했다.
- 화면 콘텐츠(텍스트, 스크롤)를 입력으로 한 인코더 지연 비교는 전혀 찾지 못했다. 위 수치는 모두 자연 영상 또는 통제되지 않은 조건이다.

## 4. JPEG·이미지 코덱 델타 대 영상 코덱 (데스크톱 콘텐츠 직접 비교)

### Takeaway
공개된 직접 비교는 세 건(TurboVNC 2014, KasmVNC 벤더 표, Azure Virtual Desktop 표)이고 결론이 일치한다. 2D·텍스트 위주에서는 영역 기반 JPEG/Tight 가 CPU 는 수십 배 싸고 대역폭도 비슷하거나 더 적고, 동영상·게임·스크롤처럼 화면 대부분이 계속 바뀌는 경우에는 영상 코덱이 대역폭을 2~10배 줄인다.

### Cited Findings
- TurboVNC 의 x264 실험(2014, Xeon W3530 4코어, CentOS 5.9, x264 소프트웨어, NVENC 미시험). **[본문 확인]** — [TurboVNC: H.264](https://turbovnc.org/About/H264)
  - H.264 가 뚜렷하게 더 잘 압축한 데이터셋 7개: Photos 16~19% 감소, KDE Hearts 31%(저화질 설정에서만), TeamCenter Vis 13~14%, UGS/NX 15~24%, GLXSpheres 51~60%, Google Earth 56~67%, Quake3 44~62%.
  - 프레임률을 25 fps 로 제한하면 그 7개 데이터셋에서 스트림이 23~85% 작아지지만 CPU 시간은 2.2~6.5배.
  - 나머지 3D 데이터셋 대부분은 H.264 가 더 나빴고, 3D 전체 합계 크기는 TurboVNC 의 가장 빠른 모드와 대략 같았다.
  - 2D 데이터셋에서 TurboVNC 인코더는 초당 20,000~30,000 갱신(50~80 Megapixel/초), x264 는 1 Megapixel/초 미만. TurboVNC Compression Level 9 가 H.264 보다 2D 에서 약 80~90배, 3D 에서 5~6배 빠르다.
  - 저자 결론: "H.264 is definitely not a suitable general-purpose replacement for the TurboVNC encoder."
- KasmVNC 성능 표(벤더 자체 측정, 1080p 세션, 24 fps 상한). **[본문 확인]** — [Kasm Performance](https://docs.kasm.com/docs/reference/kasm-performance/index.html)

| 시험 | 코덱 | 서버 CPU | 클라이언트 CPU | fps | 비트율 |
|---|---|---|---|---|---|
| 전체 화면 동영상, Medium, EPYC 7J13 | SW H.264 | 74% | 3.5% | 21 | 14.35 Mbit/s |
| 〃 | SW HEVC | 230% | 3.5% | 13.2 | 6.53 Mbit/s |
| 〃 | JPEG/WebP | 64% | 18% | 21 | 33.48 Mbit/s |
| 전체 화면 동영상, Medium, i5-10400H | HW H.264 (VAAPI) | 43% | 1.5% | 22 | 7.78 Mbit/s |
| glxgears 전체 화면("중간 움직임"), Medium, EPYC 7J13 | SW H.264 | 69% | 3.5% | 24 | 9.85 Mbit/s |
| 〃 | SW HEVC | 260% | 3.5% | 21.6 | 12.69 Mbit/s |
| 〃 | JPEG/WebP | 64% | 18% | 24 | 8.22 Mbit/s |
| 전체 화면 동영상, Low | SW H.264 | 48% | 3.5% | 20 | 1.01 Mbit/s |
| 〃 | HW H.264 (VAAPI) | 36% | 1.5% | 20 | 731 kbit/s |
| 〃 | SW HEVC | 175% | 3.5% | 21.6 | 531 kbit/s |
| 〃 | JPEG/WebP | 72% | 4.7% | 24 | 9.82 Mbit/s |

- Azure Virtual Desktop(1920x1080 단일 모니터): 텍스트 작업은 기본 모드가 대역폭을 덜 쓰고(Word 100~150 대 200~300 Kbps), 웹 브라우징·이미지·동영상은 H.264 444 모드가 3~7배 덜 쓴다(웹 6~6.5 Mbps 대 0.9~1 Mbps). 2절 참조. **[본문 확인]** — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/virtual-desktop/rdp-bandwidth)
- 실무 사례(개인 개발자 글, 2026-06-10, iOS 시뮬레이터 화면을 Mac 에서 브라우저로 전송): 스크롤 중 전체 프레임 JPEG 한 장 약 590 KB, LAN 에서 12~16 MB/s, 역압으로 16~27 fps 드롭. H.264 로 바꾸니 정지 화면에서 약 140배, 스크롤 중 약 5배 대역폭 감소. 비교 대상 JPEG 은 변경 영역 델타가 아니라 전체 프레임 전송이다. **[본문 확인]** — [DEV Community 글](https://dev.to/joduchan/we-switched-simulator-streaming-to-h264-and-it-felt-worse-heres-how-we-fixed-the-latency-pk9)
- KasmVNC 는 libjpeg-turbo 정적 링크, WebP, 서버 CPU 여유에 따른 WebP/JPEG 자동 혼합을 기능으로 든다. **[검색 요약]** — [KasmVNC GitHub](https://github.com/kasmtech/KasmVNC)

### Inferences
- JPEG 타일 델타가 부족해지는 조건을 위 자료로 추리면 다음과 같다. (1) 화면의 큰 비율이 초당 여러 번 바뀐다(동영상, 스크롤, 3D). Kasm 표에서 전체 화면 동영상의 JPEG 비트율은 H.264 의 2.3배(Medium)에서 9.7배(Low)다. (2) 회선이 수 Mbps 이하로 제한된다. (3) 뷰어 쪽 CPU 가 약하다(Kasm 에서 JPEG 클라이언트 CPU 18% 대 H.264 3.5%). 반대로 화면 변화가 작고 드문 사무 화면에서는 타일 델타가 대역폭·서버 CPU 모두 유리하거나 대등하다(glxgears 8.22 대 9.85 Mbit/s, AVD Word/Excel).
- 그래서 두 경로를 모두 갖추고 변경 면적·빈도에 따라 전환하는 구성이 자료와 가장 잘 맞는다. Microsoft 문서가 "screen content classification", "content-specific codecs" 를 기법으로 드는 것도 같은 방향이다. 전환 임계값(변경 면적 몇 % 에서 바꿀지)을 제시한 공개 측정은 찾지 못했으므로 직접 재야 한다.
- TurboVNC 의 "한 화소만 바뀌어도 전체 프레임 재인코딩" 지적은 x264 를 그대로 쓸 때의 이야기다. 변경 없는 매크로블록은 skip 으로 거의 비용 없이 부호화되므로 비트율 면에서는 문제가 작지만, 색 변환과 움직임 탐색에 드는 CPU 는 프레임 면적에 비례한다는 점은 여전히 유효하다고 본다.

### Gaps
- 같은 화질(PSNR/SSIM/VMAF 동일)에서 JPEG 타일 델타와 H.264/AV1 의 대역폭·CPU 를 비교한 학술 논문은 찾지 못했다.
- KasmVNC 대 TurboVNC 의 직접 비교, 하드웨어 인코더(NVENC)를 넣은 VNC 계열 비교는 찾지 못했다.
- 텍스트 편집·IDE·터미널 같은 실제 사무 화면에서의 코덱 비교 측정은 AVD 표(방법 미공개) 외에는 찾지 못했다.

## 5. 브라우저 측: WebCodecs 대 MSE 대 WebRTC 대 img/createImageBitmap + canvas

### Takeaway
같은 조건에서 네 경로를 모두 잰 공인 벤치마크는 없다. 찾은 수치 중 가장 직접적인 것은 2026년 개인 개발자 측정으로, localhost 에서 디코딩→표시 p50 이 WebCodecs 2.5 ms, JPEG 9~12 ms, WASM H.264 9~14 ms, MSE 약 230~240 ms 였다. WebCodecs 의 지연은 `optimizeForLatency` 보다 비트스트림의 재정렬 설정(SPS)에 더 크게 좌우된다.

### Cited Findings
- 디코딩→표시 지연(같은 Mac 안 localhost, p50 / p95, ms). 개인 개발자 측정, 2026-06-10 게시. 브라우저 종류·버전, 해상도, 하드웨어 모델 미기재. 인코더는 VideoToolbox baseline H.264, B 프레임 없음. **[본문 확인]** — [DEV Community 글](https://dev.to/joduchan/we-switched-simulator-streaming-to-h264-and-it-felt-worse-heres-how-we-fixed-the-latency-pk9)

| 경로 | 정지 화면 p50 / p95 | 스크롤 p50 / p95 |
|---|---|---|
| JPEG | 12.4 / 15.4 | 9.4 / 11.6 |
| H.264 WebCodecs, SPS 수정 전 | 267 / 274 | (없음) |
| H.264 WebCodecs, SPS 수정 후 | 2.5 / 4 | 2.1 / 3.9 |
| H.264 MSE | 239 / 254 | 229 / 244 |
| H.264 WASM(tinyh264) | 8.7 / 30.4 | 14.3 / 37.9 |

  - 수정 내용: 키프레임 SPS 에서 `max_num_reorder_frames = 0`, `max_dec_frame_buffering = num_ref_frames` 로 고쳐 WebCodecs 디코딩→표시가 약 267 ms 에서 약 2.5 ms 로 줄었다.
  - MSE 는 미디어 요소 버퍼가 약 235 ms 를 더했고 인코더 설정으로는 줄일 수 없었다고 적는다.
  - 다른 기기 간(LAN) 측정에서는 두 디코더 모두 스크롤 p95 가 약 50 ms 였고 저자는 원인을 부하와 전송으로 본다.
- `optimizeForLatency` 의 실제 효과(w3c/webcodecs 이슈 #698, 2023-06-30 개설, 2024-09 까지 논의). **[이슈 요약 확인]** — [w3c/webcodecs#698](https://github.com/w3c/webcodecs/issues/698)
  - sandersdan: Chrome 에서 이 플래그는 소프트웨어 디코딩의 백그라운드 스레드 구성 같은 코덱 설정에 영향을 준다. dalecurtis(2024-09): 이 플래그는 키프레임 감지를 바꾸거나 flush 를 일으키지 않고, Chromium 에서는 FFmpeg 디코딩 스레드를 끈다. (두 사람이 Chromium 개발자라는 것은 발언 맥락에서 본 추정이다.)
  - 1-in-1-out 여부는 비트스트림 구성에 달려 있고 재정렬이 가장 흔한 원인이다. 하드웨어 디코더와 OS 제약 때문에 규격에 MUST 로 넣을 수 없고, 많은 Android 디코더는 그렇게 동작하지 않는다고 했다.
  - 사례: 한 개발자는 첫 출력까지 258프레임 지연을 겪었고, 첫 키프레임이 올 때까지 NAL 단위를 모았다가 넣는 것으로 해결했다.
- `optimizeForLatency: true` 가 `false` 보다 느렸다는 Chrome 101 시점 보고가 있다. **[검색 요약, 미검증]** — [w3c/webcodecs#491](https://github.com/w3c/webcodecs/issues/491)
- Safari 의 WebCodecs H.264 디코더가 출력 순서를 잘못 내던 버그 보고가 있다. **[검색 요약]** — [WebKit bug 287516](https://bugs.webkit.org/show_bug.cgi?id=287516), [WebKit bug 263901](https://bugs.webkit.org/show_bug.cgi?id=263901)
- MSE 의 버퍼링 성향: W3C 버그 논의에서 원격 데스크톱 용도로는 저지연이 우선인데 Chrome 구현은 작은 네트워크 끊김에도 버퍼링에 들어가 영상이 멈춘다는 문제 제기에, 규격 관리자가 MSE 는 저지연보다 매끄러운 재생 쪽으로 치우쳐 있으니 저지연이 목적이면 WebRTC 를 보라고 답했다. **[검색 요약]** — [W3C Bug 28379](https://www.w3.org/Bugs/Public/show_bug.cgi?id=28379)
- Mozilla 버그 보고에는 video 요소가 최소 약 0.5초의 버퍼링·지연을 갖는다는 서술이 있다. **[검색 요약]** — [Mozilla bug 1290840](https://bugzilla.mozilla.org/show_bug.cgi?id=1290840)
- MSE `sequence` 모드는 append 순서대로 타임스탬프를 새로 매겨 연속 재생을 보장한다(Chrome 문서). 한 개발자는 sequence 모드에서 오히려 드리프트가 더 심했다고 보고했다. **[검색 요약]** — [Chrome for Developers: MSE SourceBuffer](https://developer.chrome.com/blog/mse-sourcebuffer/), [w3c/media-source#160](https://github.com/w3c/media-source/issues/160)
- WebRTC: 로봇 영상 스트리밍 분석 글은 원격 WebRTC glass-to-glass 를 약 150~180 ms 로 보고하고, WebRTC 지터 버퍼의 기여는 약 10 ms 이며 네트워크 지연이 지배적이라고 한다. **[검색 요약, 측정 조건 미확인]** — [Open Robotics Discourse](https://discourse.openrobotics.org/t/where-does-latency-in-webrtc-video-streaming-come-from-an-analysis/54566)
- WebRTC(WHIP/WHEP, 4K 60p, 로컬 기가비트): 하드웨어 인코더로 종단 83~200 ms. **[본문 확인]** — [arXiv:2511.18688](https://arxiv.org/html/2511.18688v2)
- WebCodecs + WebTransport 데모가 약 300 ms(WebRTC 와 비슷)였다는 webrtcHacks 글이 있다. **[검색 요약, 작성 연도·조건 미확인]** — [webrtcHacks](https://webrtchacks.com/webcodecs-webtransport-and-webrtc/)
- 타일·canvas 관련 단편 자료(모두 직접 비교는 아님):
  - Firefox Nightly 106 시점에 Canvas2D drawImage 를 OffscreenCanvas.transferToImageBitmap / ImageBitmapRenderingContext 로 바꿔도 성능이 좋아지지 않았고 transferToImageBitmap 이 복사를 일으킨다는 버그 보고. **[검색 요약]** — [Mozilla bug 1788206](https://bugzilla.mozilla.org/show_bug.cgi?id=1788206)
  - 2018년 Safari 에서 8x8 작은 스프라이트 다수를 drawImage 로 그릴 때 Chrome 보다 크게 느리다는 버그 보고(현재 상태 미확인). **[검색 요약]** — [WebKit bug 181244](https://bugs.webkit.org/show_bug.cgi?id=181244)
  - Kasm 표에서 JPEG/WebP 경로의 클라이언트 CPU 는 18%, H.264 경로는 1.5~3.5%. **[본문 확인]** — [Kasm Performance](https://docs.kasm.com/docs/reference/kasm-performance/index.html)

### Inferences
- 찾은 수치로 순위를 매기면 표시 지연은 WebCodecs(수 ms) < JPEG 디코딩(약 10 ms) ≈ WASM 디코더 < WebRTC(지터 버퍼 포함 수십 ms 이상) < MSE(200 ms 이상)다. 근거가 단일 개인 측정(브라우저 미기재)이라 확정된 사실이 아니라 자체 재현이 필요한 가설로 다뤄야 한다.
- WebCodecs 로 H.264 를 보낼 때 에이전트 쪽에서 반드시 맞춰야 하는 것은 B 프레임 금지와 SPS VUI 의 `max_num_reorder_frames = 0` 이다. 하드웨어 인코더가 이 필드를 내보내지 않는 경우가 있어 SPS 를 직접 고쳐 쓰는 처리가 필요할 수 있다. 267 ms → 2.5 ms 사례가 그 근거다.
- JPEG 타일 경로는 지연이 이미 약 10 ms 수준이므로, 영상 코덱으로 바꾸는 이유는 지연이 아니라 대역폭과 뷰어 CPU 다.
- 위 사례가 비보안 컨텍스트용 WASM 폴백을 둔 것처럼, 사내망에서 HTTP 로 뷰어를 띄울 계획이면 WebCodecs 를 못 쓰는 경우의 폴백 경로가 필요하다.

### Gaps
- WebCodecs, MSE, WebRTC, img/createImageBitmap 네 경로를 같은 영상·같은 기기·명시된 브라우저 버전으로 잰 측정은 찾지 못했다.
- `optimizeForLatency` on/off 의 지연 차이를 ms 로 잰 자료는 찾지 못했다.
- 작은 JPEG 타일 여러 장을 createImageBitmap 으로 디코딩하는 비용과 큰 이미지 한 장의 비용을 비교한 측정은 찾지 못했다. 검색에 걸린 MeasureThat/BenchmarkLab 마이크로벤치는 조건이 불명확해 인용하지 않았다.
- OffscreenCanvas + worker 렌더링이 주 스레드 렌더링보다 표시 지연을 얼마나 줄이는지에 대한 측정은 찾지 못했다.
- MSE 저지연 우회책(playbackRate 로 따라잡기, 버퍼 끝으로 seek, `ManagedMediaSource`)의 효과를 ms 로 잰 자료는 찾지 못했다.

## 6. WebTransport 와 Media over QUIC(MoQ): 2026년 지원 현황과 지연 측정

### Takeaway
WebTransport 는 Safari 26.4(2026-03) 출시로 주요 브라우저 전부에서 쓸 수 있게 되어 Baseline 2026(Newly available)이 됐다. MoQ 는 2026-11 기준 여전히 IETF 초안(draft-23)이고 브라우저 내장 API 가 아니라 WebTransport + WebCodecs 위에 JS 로 구현한다. 브라우저에서 WebTransport/MoQ 대 WebSocket 지연을 잰 공개 측정은 찾지 못했다.

### Cited Findings
- WebTransport 지원: Chrome 97 부터, Firefox 114 부터, Safari 26.4 부터(데스크톱·iOS 모두). MDN 은 Baseline 2026, Newly available 로 표시한다. **[검색 요약: caniuse·MDN]** — [caniuse: WebTransport](https://caniuse.com/webtransport), [MDN: WebTransport](https://developer.mozilla.org/docs/Web/API/WebTransport)
- "As of March 2026, Safari 26.4 ships WebTransport out of the box"(2026-04-23 글). 같은 글: WebTransport 에는 WebRTC 수준으로 성숙한 혼잡 제어가 없고, 소규모 회의에는 여전히 WebRTC 가 낫다. 지연 수치는 없다. **[본문 확인]** — [WebRTC.ventures](https://webrtc.ventures/2026/04/webtransport-is-now-baseline-what-it-means-for-real-time-media/)
- Baseline 편입은 web.dev 의 2026년 3월 Baseline 다이제스트에 실렸다. **[검색 결과 제목만 확인]** — [web.dev Baseline digest Mar 2026](https://web.dev/blog/baseline-digest-mar-2026)
- 서버 쪽: Node.js 와 Deno 에는 내장 WebTransport 지원이 없다는 개발자 블로그 서술. **[검색 요약, 2차 자료]** — [CoderCops blog](https://blog.codercops.com/blog/webtransport-explained-websocket-alternative-2026)
- MoQ 규격 상태: draft-ietf-moq-transport 최신판은 draft-23(2026-11-02 갱신). 작업반 일정표에는 2026-12 에 IESG 로 발행 요청이 목표로 올라 있다. RFC 는 아직 아니다. **[검색 요약: datatracker]** — [IETF datatracker: draft-ietf-moq-transport](https://datatracker.ietf.org/doc/draft-ietf-moq-transport/), [MoQ WG](https://datatracker.ietf.org/wg/moq/about/)
- 2026-03 시점에는 draft-17 이었고, 통제된 환경의 운영 배포는 있으나 브라우저 전반의 MoQ 는 "2026~2027년 이야기"라는 평가. **[본문 확인]** — [WebRTC.ventures](https://webrtc.ventures/2026/04/webtransport-is-now-baseline-what-it-means-for-real-time-media/)
- Cloudflare MoQ 문서에는 Safari 의 WebTransport 지원이 아직 완전하지 않다는 문구가 있다(문서 날짜 미상, Safari 26.4 이전 서술일 수 있음). **[검색 요약]** — [Cloudflare MoQ docs](https://developers.cloudflare.com/moq); 상충: [caniuse: WebTransport](https://caniuse.com/webtransport)
- 지연 측정(브라우저 아님): D. Mejías 외, arXiv:2505.22132 (2025-05-28). **[본문 확인]** — [arXiv](https://arxiv.org/html/2505.22132v1)

| 조건 | 시작 시간 WebRTC / RoQ / MoQ (ms) | 지연 WebRTC / RoQ / MoQ (ms) |
|---|---|---|
| Wi-Fi 1080p 15 Mbps | 1421.0 / 948.4 / 532.2 | 288.83 / 215.00 / 559.83 |
| Wi-Fi 720p 10 Mbps | 1451.2 / 877.8 / 525.0 | 259.92 / 189.83 / 537.25 |
| Wi-Fi 480p 5 Mbps | 1498.6 / 797.4 / 495.2 | 249.08 / 167.83 / 431.67 |
| 5G 1080p 15 Mbps | 1635.4 / 1101.0 / 810.4 | 269.92 / 125.67 / 538.00 |
| 5G 720p 10 Mbps | 1703.2 / 988.4 / 670.8 | 253.08 / 122.17 / 524.08 |
| 5G 480p 5 Mbps | 1567.4 / 892.4 / 626.2 | 234.08 / 129.25 / 533.92 |

- MoQ 전용 프레임 단위 계측 도구 FrameTrace(ACM EMS '25, 2025)가 있고 저자들은 MoQ 가 지연을 줄인다고 주장한다. 수치는 확인하지 못했다. **[검색 요약]** — [TUHH 저장소 PDF](https://tore.tuhh.de/bitstreams/882f98d5-c81d-4154-9463-62bd95ef1347/download)

### Inferences
- 2026년 말 기준 WebTransport 는 "모든 주요 브라우저에서 사용 가능"이라고 말할 수 있지만, Safari 는 26.4 이상이어야 하므로 구형 기기용 WebSocket 폴백이 여전히 필요하다.
- WebSocket(TCP)은 손실 시 head-of-line blocking 이 생기고 WebTransport datagram/독립 stream 은 이를 피한다는 구조적 차이는 분명하다. 그러나 사내 LAN 처럼 손실이 거의 없는 망에서 둘의 지연 차이를 보인 측정은 없으므로, LAN 위주 감시 도구라면 WebSocket 으로 시작하는 것이 자료상 불리하다고 볼 근거가 없다.
- 유일한 MoQ 실측에서 MoQ 지연이 WebRTC 보다 2배 컸다는 점은 프로토콜 한계가 아니라 구현 성숙도 문제일 가능성이 크지만, 2026년 시점에 MoQ 를 원격 화면 전송의 기본 전송으로 삼기에는 근거가 부족하다.

### Gaps
- 브라우저에서 WebTransport(datagram 또는 stream) 대 WebSocket 대 WebRTC DataChannel 의 영상 프레임 전달 지연을 잰 공개 측정은 찾지 못했다.
- Chrome, Firefox 의 WebTransport 최초 지원 버전은 검색 요약으로만 확인했고 해당 페이지 본문을 직접 열지 않았다.
- Safari 26.4 가 datagram 과 stream 을 모두 지원하는지, 세부 옵션의 브라우저별 차이는 확인하지 못했다.
- Cloudflare 등 MoQ 릴레이의 측정된 지연 수치는 찾지 못했다.

## 7. WebCodecs 브라우저 지원 현황 (2026년 말)과 H.264/HEVC/AV1 디코딩 차이

### Takeaway
WebCodecs 는 Chrome/Edge 94+, Firefox 130+(데스크톱), Safari 26.0+ 에서 완전 지원이고 Safari 16.4~18.7 은 부분 지원, Firefox for Android 는 미지원이다. H.264 디코딩만 사실상 어디서나 되고, HEVC 는 하드웨어 의존, AV1 은 Safari 에서 기기 의존이므로 런타임에 `VideoDecoder.isConfigSupported()` 로 확인해야 한다.

### Cited Findings
- caniuse "WebCodecs API"(조회일 2026-12-28): Chrome 94 이상 지원(표는 162 까지 표시), Edge 94 이상, Firefox 130 이상(2~129 미지원), Firefox for Android 미지원, Safari macOS 16.4~18.7 부분 지원·26.0 이상 지원, Safari iOS 16.4~18.7 부분 지원·26.0 이상 지원, Samsung Internet 17.0 이상 지원. 전 세계 사용 비율 95.86%(완전 91.89% + 부분 3.97%). **[본문 확인]** — [caniuse: WebCodecs](https://caniuse.com/webcodecs)
- Mozilla 의 WebCodecs 추적 버그(1746557)는 여전히 열려 있다. **[검색 요약]** — [Mozilla bug 1746557](https://bugzilla.mozilla.org/show_bug.cgi?id=1746557)
- H.264: MDN Codec selection 문서는 브라우저 벤더들이 WebCodecs 가 쓰는 H.264 인코더 구현에 대한 라이선스를 보유한다고 적는다. **[검색 요약]** — [MDN: WebCodecs Codec selection](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection)
- HEVC: MDN 은 Apple 플랫폼 밖에서는 브라우저 지원에 큰 공백이 있다고 적는다. **[검색 요약]** — [MDN: WebCodecs Codec selection](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection)
- HEVC(Chrome): Chromium intent-to-ship 스레드에 따르면 WebCodecs 의 HEVC 지원은 M130 에서 Windows, macOS, Android 기본 활성화됐다. WebRTC 의 HEVC 는 하드웨어 전용이고 소프트웨어 폴백이 없다는 방침이 별도 스레드에 있다. caniuse 의 HEVC 표는 Chrome 107 이후를 부분 지원으로 표시한다. **[검색 요약]** — [blink-dev: H26x Codec support updates](https://groups.google.com/a/chromium.org/g/blink-dev/c/YJ1QijNiHeM), [blink-dev: H265 in WebRTC](https://groups.google.com/a/chromium.org/g/blink-dev/c/3h8lL8a377c), [caniuse: HEVC](https://caniuse.com/hevc)
- HEVC(Safari): Safari 17.4 릴리스 노트에 "Added WebCodecs HEVC support". **[검색 요약]** — [Safari 17.4 release notes](https://developer.apple.com/tutorials/data/documentation/safari-release-notes/safari-17_4-release-notes.md)
- AV1: MDN 은 디코더 지원은 넓고 하드웨어 인코더 지원은 아직 제한적이라고 적는다. caniuse 는 Safari 의 AV1 을 17 이후 부분 지원으로 표시한다. 2024년 보도에 따르면 Safari 의 WebCodecs AV1 은 AV1 하드웨어 디코더가 있는 Mac(M3 이후)에서만 됐다. **[검색 요약]** — [MDN: WebCodecs Codec selection](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection), [caniuse: AV1](https://caniuse.com/av1), [MacGeneration 2024-03](https://www.macg.co/logiciels/2024/03/safari-va-bientot-gerer-lav1-avec-webcodecs-142969)
- Firefox 는 H.265 계획이 없다는 padenot 의 발언이 2023~2024년 이슈에 있다(이후 변경 여부 미확인). **[이슈 요약 확인]** — [w3c/webcodecs#698](https://github.com/w3c/webcodecs/issues/698)
- W3C WebCodecs 규격은 2026-11-19 자 Working Draft 가 있다. **[검색 결과 URL 만 확인]** — [W3C WD-webcodecs-20261119](https://www.w3.org/TR/2026/WD-webcodecs-20261119/)

### Inferences
- 뷰어의 기본 코덱은 H.264(B 프레임 없음)가 가장 안전하다. 세 엔진 모두에서 디코딩되고 하드웨어 디코더가 거의 항상 있기 때문이다. HEVC·AV1 은 `isConfigSupported()` 로 확인한 뒤 선택적으로 올리는 방식이 맞다.
- Safari 16.4~18.7 사용자와 Firefox Android 사용자는 WebCodecs 를 온전히 쓸 수 없으므로, JPEG 타일 + canvas 경로를 폴백으로 유지하면 지원 범위 문제가 해소된다. 4절의 "두 경로 병행" 결론과 맞물린다.
- AV1 의 화면 콘텐츠 도구(palette, IntraBC)는 별도 프로파일이 아니라 기본 규격에 들어 있으므로 AV1 디코딩이 되는 브라우저라면 받을 수 있다고 본다. 반면 HEVC-SCC 는 별도 프로파일이라 브라우저·하드웨어 디코더 지원을 기대하기 어렵다. 둘 다 브라우저 실측으로 확인하지는 못했다.

### Gaps
- Safari 26 릴리스 노트 원문에서 WebCodecs 완전 지원과 AV1 디코딩 조건을 직접 확인하지 못했다. Safari 16.4~18.7 의 "부분 지원"이 무엇을 빼는지도 확인하지 못했다.
- Firefox 130+ 의 코덱별(H.264, HEVC, AV1) WebCodecs 디코딩 지원과 OS 별 하드웨어 가속 여부를 1차 자료로 확인하지 못했다.
- 브라우저별 4:4:4 프로파일 디코딩 지원, HEVC-SCC·AV1 화면 도구가 들어간 스트림의 실제 디코딩 가능 여부는 자료를 찾지 못했다.
- 검색에 걸린 "WebCodecs Codec Support Dataset"(Zenodo 19187467)은 기기별 코덱 지원 실측 데이터일 가능성이 있으나 내용을 확인하지 못했다. — [Zenodo](https://zenodo.org/records/19187467)

## 8. 출처별 상세 카드

각 카드의 수치는 위 1~7절과 같은 원문에서 온 것이다. "시사점(추론)"은 원문에 없는 조사자의 해석이다.

### 8.1 Overview of the Emerging HEVC Screen Content Coding Extension

- 서지: J. Xu, R. Joshi, R. A. Cohen. IEEE Transactions on Circuits and Systems for Video Technology, vol.26, no.1, pp.50-62, 2016년 1월(온라인 2015-09). DOI 10.1109/TCSVT.2015.2478706. — [MERL TR2015-126 PDF](https://www.merl.com/publications/docs/TR2015-126.pdf)
- 열람 수준: **전문 확인**(MERL 공개본 PDF 에서 텍스트를 추출해 표를 직접 읽음).
- 무엇을 어떻게 쟀나: HEVC-SCC 참조 소프트웨어 SCM-3.0(도구별 on/off)과 SCM-4.0(표준 간 비교)을 HM-16.4(HEVC-RExt), JM-18.6(H.264)과 비교. JCT-VC 공통 시험 조건, QP {22,27,32,37}, 구성 AI/RA/LB, 손실과 무손실 모두. 지표는 BD-rate(같은 PSNR 에서의 비트율 변화).
- 시험 시퀀스: 4:4:4 는 1920x1080(sc_flyingGraphics, sc_desktop, sc_console, MissionControlClip3, EBURainFruits, Kimono1), 1280x720(sc_web_browsing, sc_map, sc_programming, sc_SlideShow, sc_robot), 2560x1440(Basketball_Screen, MissionControlClip2). 4:2:0 은 같은 시퀀스의 4:2:0 판과 ChinaSpeed 1024x768. RGB 와 YCbCr 두 색 형식.
- 핵심 수치(TGM, 첫 번째 색 성분):
  - IBC 단독: AI -31~33%, RA -19%, LB -10~11%.
  - Palette 단독: AI -16%, RA -11%, LB -7%.
  - ACT 단독: RGB 입력에서 -10~-12%(TGM), -24~-27%(카메라 영상). YUV 입력에서는 ±1% 이내.
  - AMVR 단독: RA -1.4~-1.5%, LB -2.2~-2.4%.
  - SCM-4.0 대 HEVC-RExt: 4:4:4 YUV 에서 AI -57.4%, RA -48.0%, LB -40.5%. 4:2:0 에서 AI -49.0%, RA -39.4%, LB -32.7%.
  - SCM-4.0 대 H.264: 4:4:4 YUV 에서 AI -74.6%, RA -68.1%, LB -65.4%. 4:2:0 에서 AI -69.9%, RA -62.3%, LB -60.3%.
  - 카메라 영상(CC), YUV 4:4:4: SCM-4.0 대 HEVC-RExt 는 +0.4~+0.6%(이득 없음).
- 측정 조건의 한계: 실시간이 아닌 참조 인코더(전수 탐색에 가까운 RD 최적화). 인코딩 시간·지연·복잡도 수치가 이 개요 논문에는 없다(ACT 는 두 모드를 모두 시도하므로 인코딩 시간이 늘어난다는 정성적 언급만 있음). 화질 지표는 PSNR 뿐이고 텍스트 가독성 평가는 없다. 2015년 시점 시퀀스라 고해상도(4K) 데스크톱은 없다.
- 시사점(추론):
  - JPEG 타일 대 영상 코덱: 화면 전용 도구가 없는 H.264 대비 HEVC-SCC 가 LB 에서 60% 이상 줄인다는 것은, 일반 H.264 가 텍스트 화면에서는 비효율적인 코덱이라는 뜻이다. 텍스트 화면에서 "H.264 가 JPEG 타일 델타를 크게 이긴다"고 가정할 근거가 약해진다. 화면 전용 도구를 쓸 수 없다면 텍스트 구간은 타일 델타를 유지하는 쪽이 안전하다.
  - 저지연 구성(LB)에서 IBC·palette 의 이득은 AI 의 1/3~1/2 수준이므로, 화면 전용 도구가 주는 실익은 키프레임 크기 축소와 새로 드러난 영역의 부호화에 집중된다. 키프레임을 자주 보내야 하는 설계(뷰어 중도 접속, 손실 복구)일수록 가치가 크다.
  - 브라우저 뷰어: HEVC-SCC 프로파일은 브라우저 디코딩 지원을 확인하지 못했으므로 이 논문의 수치를 그대로 얻을 길은 현재로서는 AV1(palette, IntraBC 내장)뿐이라고 본다.

### 8.2 Overview of the Screen Content Support in VVC: Applications, Coding Tools, and Performance

- 서지: T. Nguyen, X. Xu, F. Henry, R.-L. Liao, M. G. Sarwer, M. Karczewicz, Y.-H. Chao, J. Xu, S. Liu, D. Marpe, G. J. Sullivan. IEEE TCSVT vol.31 no.10 pp.3801-3817, 2021년 10월. DOI 10.1109/TCSVT.2021.3074312. — [Microsoft Research 논문 페이지](https://www.microsoft.com/en-us/research/?p=798274)
- 열람 수준: **초록만 확인**. IEEE 본문은 열지 못했다.
- 무엇을 어떻게 쟀나: VVC 참조 소프트웨어 VTM 을 HEVC 참조 소프트웨어 HM 의 세 가지 기준(Main 10, Screen-Extended Main 10, 화면 확장이 없는 4:4:4)과 비교한 평균 비트율 절감. 4:2:0 과 4:4:4, Y'CbCr 와 R'G'B'.
- 핵심 수치:
  - 4:2:0: HM Main 10 대비 약 41~61%, HM Screen-Extended Main 10 대비 약 19~25%.
  - 4:4:4: Screen-Extended Main 4:4:4 10 대비 Y'CbCr 약 13~27%, R'G'B' 약 6~14%. 화면 확장 없는 HM 대비 Y'CbCr 약 33~64%, R'G'B' 약 43~66%.
  - 화면용 저수준 도구 5종: IBC, palette, ACT, BDPCM, transform skip residual coding.
- 측정 조건의 한계: 초록에는 구성(AI/RA/LB)별 구분, QP, 시퀀스 목록, 도구별 기여가 없다. 범위로만 제시된다. 참조 인코더 기준이고 속도 수치는 초록에 없다.
- 시사점(추론):
  - 화면 전용 도구를 이미 갖춘 HEVC-SCC 에서 VVC 로 갈 때의 추가 이득(19~25%)은, 일반 코덱에서 화면 전용 도구를 얻을 때의 이득(8.1 의 33~57%)보다 작다. 코덱 세대를 올리는 것보다 화면 전용 도구의 유무가 더 큰 변수라는 뜻으로 읽힌다.
  - 브라우저 뷰어: VVC 디코딩은 이번 조사 범위에서 브라우저 지원을 확인하지 않았다. 설계 선택지로 넣을 근거는 없다.

### 8.3 A Technical Overview of AV1

- 서지: J. Han 외(Google 및 AOMedia 참여자). arXiv:2008.06091, 2020 (Proceedings of the IEEE 2021 게재본의 프리프린트). — [arXiv PDF](https://arxiv.org/pdf/2008.06091)
- 열람 수준: **부분 확인**. PDF 에서 텍스트를 추출해 Intra Block Copy 와 Color Palette 문단만 읽었다. 성능 평가 절은 읽지 않았다.
- 무엇을 다루나: AV1 부호화 도구의 설계 설명. 화면 관련해서는 IntraBC 와 palette 의 동작과 제약.
- 핵심 내용:
  - IntraBC 는 인트라 부호화 프레임에서만 사용 가능하다.
  - IntraBC 를 허용한 프레임에서는 모든 후처리 필터가 꺼진다(복원 전 화소를 참조해야 하는 하드웨어 설계 제약 때문).
  - IntraBC 는 텍스트가 많거나 반복 패턴이 있는 이미지에 유용하고, 자연 영상에서는 필터 부재로 거친 양자화 시 결함이 생길 수 있다.
  - palette 는 평면별 2~8색.
- 측정 조건의 한계: 읽은 범위에는 IntraBC, palette 의 BD-rate 수치가 없다.
- 시사점(추론):
  - AV1 의 IntraBC 는 키프레임(인트라 프레임) 전용이므로, 저지연 P 프레임 흐름에서는 palette 만 상시 효과가 있다. HEVC-SCC 의 IBC(인터 프레임에서도 사용)보다 적용 범위가 좁다.
  - 화면이 텍스트와 동영상이 섞여 있으면 IntraBC 프레임에서 필터가 꺼져 동영상 영역 화질이 떨어질 수 있으므로, 인코더의 콘텐츠 판별(screen content detection) 품질이 중요하다.

### 8.4 Adopting AV1 for Real-Time Communication (Meta)

- 서지: Meta Engineering 블로그, 2026-06-22. — [Meta Engineering](https://engineering.fb.com/2026/06/22/video-engineering/adopting-av1-for-real-time-communication-rtc-meta/)
- 열람 수준: **전문 확인**(요약 도구를 통한 본문 확인).
- 무엇을 어떻게 쟀나: 모바일 영상 통화에서 AV1 과 H.264 비교. 오프라인 시험과 기기 전력 측정.
- 핵심 수치:
  - 저·중급 기기에서 Meta 제품 설정 기준 H.264 대비 최소 20% 비트율 절감.
  - 공개 AV1 인코더는 Pixel 8 영상 통화에서 H.264 보다 전력 14% 더 사용. Meta 가 채택한 저복잡도 인코더는 H.264 와 비슷한 전력.
  - 실제 RTC 비트율은 신흥 시장에서 10~400 kbps.
  - RTC 종단 영상 지연은 이상적으로 300 ms 미만이어야 한다고 서술. **[검색 요약]**
- 측정 조건의 한계: 카메라 영상 통화 기준이다. 화면 공유에 대한 수치가 없고 4:4:4 언급도 없다. palette 와 intra block copy 가 화면 콘텐츠 성능을 크게 개선한다는 문장은 수치 없는 정성적 서술이다. 인코더 이름·설정 세부가 공개되지 않았다.
- 시사점(추론): 실시간 AV1 소프트웨어 인코딩이 2026년에 모바일에서도 운영 가능한 수준이라는 근거는 되지만, 화면 콘텐츠에서 AV1 이 H.264 나 JPEG 타일보다 얼마나 나은지는 이 글로 판단할 수 없다.

### 8.5 Subband Decomposition for High-Resolution Color in HEVC and AVC 4:2:0 Video Coding Systems (MSR-TR-2014-31)

- 서지: S. Reddy, S. Kanumuri, Y. Wu, S. Sadhwani, G. J. Sullivan, H. S. Malvar. Microsoft Research Tech Report MSR-TR-2014-31, 2014. — [PDF](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/MSR-TR-2014-31.pdf)
- 열람 수준: **전문 확인**(PDF 텍스트 추출, 실험 절과 표 1·2 를 직접 읽음. PSNR 곡선 그림은 텍스트로 읽지 못함).
- 무엇을 어떻게 쟀나: 4:4:4 프레임을 4:2:0 프레임 두 장(main view, auxiliary view)으로 포장하는 세 가지 방식("direct", band-separation, lifting 기반 band-separation)을 비교. 4:4:4 입력 → 높이 2배의 4:2:0 프레임(위 절반 main, 아래 절반 auxiliary) → 인코딩 → 디코딩 후 4:4:4 재조립. HM 12.1 + RExt 5.1, Low Delay Main 구성, main frame luma QP 17~37. 지표는 색차 BD-rate. 초기 시험은 Microsoft AVC 소프트웨어 코덱의 IPPP 구조로 수행했다고 적는다.
- 핵심 수치:
  - band-separation 대 direct(색차 BD-rate): WebBrowsing -44%, WordEditing -47%, Programming -56%, Map -61%, SlideShow -57%, PCBlayout -36%, PPT -36%, VideoConferencing -39%, Waveform -40%, Viking -87%, Robot -87%.
  - lifting 대 band-separation: WordEditing -13%, Programming -6%, Map -8%, Viking -10%, Robot -13%, TwistTunnel -14%, WebBrowsing -1%, SlideShow -3%, PPT -2%. 악화: PCBlayout +6%, VideoConferencing +5%, Waveform +7%.
  - 정성적 서술: 4:2:0 은 선명한 경계의 텍스트·그래픽이 있는 화면 콘텐츠에서 눈에 띄는 흐림을 만든다. 필터 없는 직접 솎기는 일부 화면 콘텐츠에서 aliasing 을 만든다.
- 측정 조건의 한계: 세 포장 방식끼리의 비교다. 네이티브 4:4:4 부호화 대비, 또는 4:2:0 단독 대비 총 비트율 증가는 표에 없다. BirdsInCage 는 저자 스스로 비정상 값이라고 밝혔다. 가독성 주관 평가는 "비공식 시청"뿐이다.
- 시사점(추론):
  - RDP 의 AVC444 는 이 계열 방식(두 개의 4:2:0 스트림)을 제품화한 것으로 보인다(MS-RDPEGFX 규격의 구조와 일치). 4:2:0 하드웨어 인코더·디코더만으로 4:4:4 를 얻는 검증된 설계다.
  - 브라우저 뷰어: WebCodecs 로 4:2:0 프레임을 받아 셰이더에서 재조립하면 같은 방식을 쓸 수 있다고 보지만, 프레임당 화소 수가 2배가 되어 인코더·디코더 부하와 비트율이 늘어난다. 그 비용을 잰 자료는 없다.
  - JPEG 타일 대 영상 코덱: 텍스트 색 번짐을 피하려고 영상 코덱 쪽에 이만큼의 장치가 필요하다는 것 자체가, 텍스트 영역은 4:4:4 JPEG/무손실 타일로 보내는 혼합 설계의 근거가 된다.

### 8.6 Remote Desktop Protocol (RDP) 10 AVC/H.264 improvements in Windows 10 and Windows Server 2016 Technical Preview

- 서지: Jeroen van Eesteren(Microsoft Remote Desktop 팀). 2016-01-11 CloudBlogs 게시, 2018-09-08 Tech Community 로 재게시. — [Microsoft Tech Community](https://techcommunity.microsoft.com/t5/microsoft-security-and/remote-desktop-protocol-rdp-10-avc-h-264-improvements-in-windows/ba-p/249588)
- 열람 수준: **전문 확인**(요약 도구를 통한 본문 확인).
- 무엇을 다루나: RDP 10 의 전체 화면 H.264 부호화와 AVC 444 모드 소개. 측정 보고서가 아니라 기능 발표다.
- 핵심 내용과 수치:
  - 문제 서술: 일반적인 H.264 구현은 텍스트에 halo effect 를 보인다. 원인은 4:2:0 이 색차 정보를 버리기 때문이다.
  - AVC 444 모드: 4:2:0 하드웨어 인코더·디코더로 4:4:4 품질 텍스트를 제공.
  - 성능 주장: 표준 하드웨어에서 1440p 최대 50 fps.
  - 요구 사항: 클라이언트 DirectX 11.0 GPU, H.264 Level 4.1 과 BT.709 full range 하드웨어 디코더(DXVA). 서버는 Media Foundation Transform 으로 노출된 하드웨어 인코더, 모니터당 인코더 하나, 부족하면 소프트웨어로 폴백.
  - 제한: 발표 시점에는 RemoteFX vGPU 에서만 기본 활성, 그 외는 그룹 정책 필요. RemoteApp 은 미지원. 지원 클라이언트는 Windows 10 MSTSC 뿐.
- 측정 조건의 한계: 50 fps 수치의 하드웨어·콘텐츠·측정 방법이 없다. 대역폭과 CPU 수치가 없다. 2016년 Technical Preview 기준이다.
- 시사점(추론): Microsoft 는 전체 화면 H.264 를 쓰려면 4:4:4 대책과 하드웨어 인코더·디코더가 사실상 전제라고 본 것이다. 감시 대상 PC 에 하드웨어 인코더가 없을 수 있는 도구라면 소프트웨어 폴백 비용(8.9, 8.10)을 함께 봐야 한다.

### 8.7 Azure Virtual Desktop 대역폭 요구 사항 문서

- 서지: Microsoft Learn, "Remote Desktop Protocol (RDP) bandwidth requirements" 계열 문서. 페이지 메타데이터의 갱신일 2026-11-17. 이번에 받은 본문은 프로토콜을 "Direct Stream (DS)" 로 표기하고 있었다(검색 결과의 제목은 RDP 표기). — [Microsoft Learn](https://learn.microsoft.com/en-us/azure/virtual-desktop/rdp-bandwidth)
- 열람 수준: **전문 확인**.
- 무엇을 어떻게 쟀나: 단일 모니터 1920x1080 에서 사용 시나리오별 대역폭 추정치를 기본 그래픽 모드와 H.264/AVC 444 모드로 나란히 제시. 측정 방법, 하드웨어, 프레임률(동영상 30 FPS 외), 화질 동등성은 적혀 있지 않다.
- 핵심 수치:

| 시나리오 | 기본 모드 | H.264/AVC 444 모드 |
|---|---|---|
| 유휴 | 0.3 Kbps | 0.3 Kbps |
| Word(타이핑, 붙여넣기, 문서 전환) | 100~150 Kbps | 200~300 Kbps |
| Excel(여러 셀·차트 동시 갱신) | 150~200 Kbps | 400~500 Kbps |
| PowerPoint(전환 효과 포함) | 4~4.5 Mbps | 1.6~1.8 Mbps |
| 웹 브라우징(이미지 많은 사이트, 스크롤) | 6~6.5 Mbps | 0.9~1 Mbps |
| 이미지 갤러리 | 3.3~3.6 Mbps | 0.7~0.8 Mbps |
| 동영상(화면 절반, 30 FPS) | 8.5~9.5 Mbps | 2.5~2.8 Mbps |
| 동영상(전체 화면, 30 FPS) | 7.5~8.5 Mbps | 2.5~3.1 Mbps |

  - 그 외 서술: 1080p 비압축 화면 한 장은 약 8 MB, 30 Hz 면 약 237 Mbps. 변경된 부분만 전송하고 변화가 없으면 보내지 않는다. 기법으로 frame rate optimization, screen content classification, content-specific codecs, progressive image encoding, client-side caching 을 든다. 텍스트·UI·단색 영역이 대역폭을 가장 적게 쓰고 자연 이미지가 가장 많이 쓴다.
- 측정 조건의 한계: 추정 지침용 범위 값이다. 재현 가능한 방법이 없고 두 모드의 화질이 같은지 알 수 없다. 기본 모드의 내부 코덱 구성도 이 문서에는 없다.
- 시사점(추론):
  - JPEG 타일 대 영상 코덱에 대한 이번 조사에서 가장 직접적인 근거다. 텍스트 작업에서는 영역·콘텐츠별 코덱 혼합 방식이 전체 화면 H.264 보다 대역폭을 절반 이하로 쓰고, 이미지·스크롤·동영상에서는 전체 화면 H.264 가 1/3~1/7 로 줄인다. 전환 기준을 "화면 변화의 종류와 면적"에 두어야 한다는 뜻이다.
  - 유휴 0.3 Kbps 는 두 방식 모두 변화가 없으면 보내지 않는다는 뜻이다. 영상 코덱 경로에서도 변화 없는 구간에 프레임을 보내지 않는 설계가 필요하다.

### 8.8 Evaluation of GPU Video Encoder for Low-Latency Real-Time 4K UHD Encoding

- 서지: K. Arunruangsirilert, J. Katto(와세다대). arXiv:2511.18688v2, 2025-12-02(©2026 IEEE 표기). — [arXiv](https://arxiv.org/html/2511.18688v2)
- 열람 수준: **전문 확인**(HTML 판, 요약 도구를 통한 본문 확인).
- 무엇을 어떻게 쟀나: NVIDIA NVENC, Intel QSV, AMD AMF 와 소프트웨어 x264, x265, SVT-AV1 을 H.264/H.265/AV1 세 코덱, 프리셋 3단계, 지연 튜닝 3단계(Normal, Low, Ultra Low)로 비교.
  - RD 시험: CBR, GOP 2초, 10~50 Mbps(5 Mbps 간격), lookahead·2-pass·AQ 끔. PSNR 과 VMAF(vmaf_4k_v0.6.1neg).
  - 종단 지연 시험: OBS 31.1.1 → SRS 6.0.166(WHIP) → 웹 플레이어(WHEP), 25 Mbps, 로컬 기가비트망, 60 fps 타임코드를 모니터에 띄우고 사진으로 차이를 읽음.
  - 장비: RTX 5070 Ti, Arc A770(Ryzen 9 5900X, Windows 10 Pro), Radeon 780M 내장(Ryzen 7 8840HS, Windows 11 Pro). 드라이버 NVIDIA 572.42, Intel 32.0.101.6913, AMD 25.6.1. x264 v0.165.3222, x265 4.1, SVT-AV1 v3.0.2.
  - 콘텐츠: ITE UHD/WCG Series A 4K 59.94 fps 10편, 8비트 SDR 4:2:0 으로 변환.
- 핵심 수치(종단 지연, 60p 프레임 수):
  - Intel: Normal/Low 10~12프레임(167~200 ms). Ultra Low 평균 H.264 8, H.265 5, AV1 6프레임. 최저 5프레임(83 ms).
  - AMD: 약 6~9프레임(100~150 ms).
  - NVIDIA: 대부분 약 7프레임. H.264 Quality + Normal 은 37프레임(2-pass 강제).
  - 소프트웨어: 약 41~90프레임 이상, 일부는 실시간 실패. Ultra Low 상당에서 x264 7프레임, H.265·AV1 소프트웨어 85~100프레임.
  - 화질 비용: 하드웨어 H.264 Low-Latency 약 -0.27 dB PSNR, Ultra Low 추가 손실 없음. x264 zerolatency 는 fastdecode 대비 +0.585 dB PSNR, +1.426 VMAF. NVIDIA AV1 Normal→Low 약 -0.316 dB.
- 측정 조건의 한계: 4K 60p 자연 영상이고 화면 콘텐츠·1080p 가 아니다. GPU 세대가 서로 다르다. 지연은 사진 판독이라 1프레임(16.7 ms) 단위 해상도다. 인코더 단독 지연이 아니라 캡처부터 표시까지의 합이다. x265 는 OBS·FFmpeg WHIP 제약으로 종단 지연을 재지 못했다. 처리량(fps)과 BD-rate 는 보고하지 않는다. 네트워크 손실·지터 없음.
- 시사점(추론):
  - 영상 코덱 경로를 택하면 하드웨어 인코더 + WebRTC 로 100 ms 안팎이 현실적인 종단 지연이고, 저지연 튜닝의 화질 비용은 0.3 dB 정도로 작다. 저지연 설정을 기본으로 두는 것이 맞다.
  - 소프트웨어 폴백은 x264 zerolatency 만 하드웨어와 같은 지연 등급이다. GPU 없는 PC 에서 HEVC·AV1 소프트웨어 인코딩을 저지연 기본값으로 삼을 근거는 이 논문에 없다(단, 4K 60p 기준이므로 1080p 저프레임에서는 달라질 수 있다).
  - JPEG 타일 경로와의 비교: 8.11 의 JPEG 디코딩→표시 약 10 ms 와 직접 견줄 수는 없다(측정 구간이 다름). 화면 콘텐츠로 양쪽을 같은 구간에서 재는 자체 측정이 필요하다.

### 8.9 TurboVNC: A Study on the Usefulness of H.264 Encoding in a VNC Environment

- 서지: TurboVNC 프로젝트(D. R. Commander). 실험은 2014년(문서 내 갱신 2014-08-19), 페이지 최종 수정 2021-02-24. — [TurboVNC: H.264](https://turbovnc.org/About/H264)
- 열람 수준: **전문 확인**(요약 도구를 통한 본문 확인).
- 무엇을 어떻게 쟀나: TurboVNC 서버에 x264 기반 H.264 인코더 시제품을 넣고, TurboVNC 가 써 온 2D·3D 세션 캡처 데이터셋으로 압축률과 CPU 시간을 TurboVNC 기본 인코더(Tight + libjpeg-turbo, 변경 영역 기반)와 비교. Dell Precision T3500, Xeon W3530 2.8 GHz 4코어, 4 GB, CentOS 5.9.
- 핵심 수치:
  - H.264 가 뚜렷이 더 잘 압축한 7개 데이터셋: Photos 16~19%, KDE Hearts 31%(저화질 설정만), TeamCenter Vis 13~14%, UGS/NX 15~24%, GLXSpheres 51~60%, Google Earth 56~67%, Quake3 44~62%.
  - 프레임률 25 fps 제한 시: 그 7개에서 스트림 23~85% 감소, CPU 시간 2.2~6.5배.
  - 그 밖의 3D 데이터셋 대부분은 H.264 가 더 나쁨. 3D 합계는 TurboVNC 최고속 모드와 대략 같음.
  - i_keyint_max 를 키우면 2D 압축률이 2~3배 개선.
  - 2D 처리량: TurboVNC 초당 20,000~30,000 갱신(50~80 Megapixel/초), x264 는 80~90 프레임/초/코어이나 1 Megapixel/초 미만.
  - TurboVNC Compression Level 9 가 H.264 보다 2D 에서 약 80~90배, 3D 에서 5~6배 빠름.
  - 1 Megapixel 3D 앱에 대략 코어 하나 필요. 1→4코어로 x264 처리량 2배 이상.
- 측정 조건의 한계: 2014년 CPU 와 x264. H.264 인코더는 시제품이고 변경 영역만 넘기는 최적화가 없다(갱신마다 전체 프레임버퍼 인코딩). 하드웨어 인코더(NVENC) 미시험. frame spoiling 이 H.264 의 프레임 간 예측을 방해했을 수 있다고 저자가 밝힌다. 화질 동등성은 품질 설정 대응으로 맞춘 것이다.
- 시사점(추론):
  - 변경 영역 기반 JPEG 인코더는 2D 화면에서 CPU 가 압도적으로 싸다. 다수 PC 를 동시에 감시하거나 감시 대상 PC 의 CPU 를 아껴야 하면 타일 델타가 기본값으로 타당하다.
  - 영상 코덱이 이기는 조건은 "화면 전체가 예측 가능한 움직임으로 계속 바뀌는 경우"(게임, 지도, 동영상)와 초저대역 회선이다.
  - 하드웨어 인코더가 있으면 CPU 논거의 상당 부분이 사라진다. 이 문서는 그 경우를 재지 않았다.

### 8.10 Kasm Workspaces: KasmVNC 성능 문서

- 서지: Kasm Technologies, "Kasm Performance" 참조 문서. 게시일·KasmVNC 버전 미기재(조회 2026-12-28). — [Kasm Performance](https://docs.kasm.com/docs/reference/kasm-performance/index.html)
- 열람 수준: **전문 확인**(요약 도구를 통한 본문 확인).
- 무엇을 어떻게 쟀나: KasmVNC 의 스트리밍 모드별(소프트웨어 H.264, 소프트웨어 HEVC, VAAPI H.264, JPEG/WebP) 서버 CPU, 클라이언트 CPU, 프레임률, 비트율. 1080p 세션, 24 fps 상한. 소프트웨어 시험은 AMD EPYC 7J13, 하드웨어 시험은 Intel i5-10400H 내장 GPU. 콘텐츠는 전체 화면 동영상과 전체 화면 glxgears.
- 핵심 수치: 4절의 표 전체. 요점만 다시 적으면
  - 전체 화면 동영상 Medium: JPEG/WebP 33.48 Mbit/s 대 SW H.264 14.35 Mbit/s 대 SW HEVC 6.53 Mbit/s(HEVC 는 13.2 fps 로 실시간 미달, 서버 CPU 230%).
  - 전체 화면 동영상 Low: JPEG/WebP 9.82 Mbit/s 대 SW H.264 1.01 Mbit/s 대 VAAPI H.264 731 kbit/s 대 SW HEVC 531 kbit/s.
  - glxgears Medium: JPEG/WebP 8.22 Mbit/s 대 SW H.264 9.85 Mbit/s(JPEG 이 더 적음).
  - 서버 CPU: JPEG/WebP 64~72%, SW H.264 48~74%, VAAPI H.264 36~43%.
  - 클라이언트 CPU: JPEG/WebP 18%(Low 에서는 4.7%), H.264 1.5~3.5%.
- 측정 조건의 한계: 벤더 자체 측정. 버전, 날짜, 클라이언트 하드웨어, 브라우저, 네트워크, 측정 시간이 없다. "같은 품질 프리셋"일 뿐 화질 지표로 맞춘 비교가 아니다. 텍스트·사무 화면 시험이 없다(glxgears 로 대체). 하드웨어 시험과 소프트웨어 시험의 서버가 달라 CPU% 를 직접 비교할 수 없다.
- 시사점(추론):
  - 전체 화면이 계속 바뀌는 콘텐츠에서 JPEG 은 H.264 의 2.3~9.7배 대역폭을 쓴다. 감시 대상 화면에서 동영상 재생이 흔하면 영상 코덱 경로가 필요하다.
  - 움직임이 부분적이면(glxgears) JPEG 이 대역폭에서도 뒤지지 않는다.
  - 브라우저 뷰어 CPU 는 JPEG 경로가 5배쯤 높았다. 한 화면에 여러 PC 를 동시에 띄우는 관제형 뷰어라면 뷰어 CPU 가 먼저 한계에 닿을 수 있으므로, 다중 표시에서는 하드웨어 디코딩되는 영상 코덱이 유리할 수 있다. 다만 하드웨어 디코더의 동시 세션 수 제한은 이 자료에 없다.

### 8.11 "We switched simulator streaming to H.264 and it felt worse" (개인 개발자 측정)

- 서지: DEV Community 글(작성자 joduchan, tapflow 프로젝트), 2026-06-10 게시, 2026-06-17 수정. 원 데이터 로그가 저장소에 공개돼 있다. — [DEV Community 글](https://dev.to/joduchan/we-switched-simulator-streaming-to-h264-and-it-felt-worse-heres-how-we-fixed-the-latency-pk9), [streaming-latency-log.md](https://raw.githubusercontent.com/jo-duchan/tapflow/main/contributing/streaming-latency-log.md)
- 열람 수준: 블로그 글은 **전문 확인**(요약 도구를 통한 본문 확인). 저장소의 로그 파일은 **열지 않음**(검색 결과로만 존재 확인).
- 무엇을 어떻게 쟀나: iOS 시뮬레이터 화면을 Mac 에서 캡처해 브라우저로 보내는 도구에서 JPEG 전체 프레임 전송을 H.264 로 바꾼 전후 비교. 지표는 디코딩→표시(decode→present) 시간의 p50/p95, 같은 Mac 안 localhost. 인코더는 VideoToolbox baseline H.264, B 프레임 끔. 디코딩 경로는 WebCodecs, MSE(muxer flushingTime 0), WASM(tinyh264).
- 핵심 수치:
  - 대역폭: 스크롤 중 JPEG 한 장 약 590 KB, LAN 에서 12~16 MB/s, 역압으로 16~27 fps 드롭. H.264 는 정지 화면에서 약 140배, 스크롤 중 약 5배 절감.
  - 디코딩→표시 p50 / p95 (ms): JPEG 정지 12.4 / 15.4, JPEG 스크롤 9.4 / 11.6. WebCodecs 수정 전 정지 267 / 274. WebCodecs 수정 후 정지 2.5 / 4, 스크롤 2.1 / 3.9. MSE 정지 239 / 254, 스크롤 229 / 244. WASM 정지 8.7 / 30.4, 스크롤 14.3 / 37.9.
  - 원인과 수정: SPS 의 `max_num_reorder_frames` 를 0 으로, `max_dec_frame_buffering` 을 `num_ref_frames` 로 고쳐 디코더가 프레임을 쌓아 두지 않게 함. MSE 는 미디어 요소 버퍼가 약 235 ms 를 더해 제거. 역압 시 릴레이가 다음 키프레임까지 버리도록 변경.
  - 다른 기기 간 LAN 에서는 두 디코더 모두 스크롤 p95 약 50 ms.
- 측정 조건의 한계: 단일 개인 측정이고 동료 검토가 없다. 브라우저 종류·버전, 해상도, Mac 모델이 글에 없다. 모바일 시뮬레이터 화면(작은 세로 화면)이라 데스크톱 1080p 와 화소 수가 다르다. JPEG 비교 대상은 변경 영역 델타가 아니라 전체 프레임이다. glass-to-glass 값은 보고하지 않는다. `optimizeForLatency` 설정 여부가 적혀 있지 않다.
- 시사점(추론):
  - 브라우저 뷰어의 저지연 경로는 WebCodecs 가 맞고 MSE 는 피해야 한다는 가장 구체적인 수치 근거다(약 2.5 ms 대 약 240 ms). 재현 측정이 필요하다.
  - 에이전트(Rust)에서 인코더가 내는 SPS 를 검사해 재정렬 관련 필드를 고쳐 쓰는 단계를 설계에 넣어야 한다. Windows Media Foundation, NVENC, VAAPI, x264 각각이 이 필드를 어떻게 내는지는 이번 조사에서 확인하지 못했다.
  - JPEG 경로의 표시 지연은 약 10 ms 로 이미 충분히 낮다. 영상 코덱 전환의 이유는 대역폭이다. 정지 화면에서 140배라는 수치는 JPEG 을 변화가 없어도 계속 보낸 구현과의 비교로 보이므로, 변경 타일만 보내는 설계에는 적용되지 않는다. 스크롤 중 5배가 더 의미 있는 비교값이다.
  - WebCodecs 를 못 쓰는 환경(비보안 컨텍스트 등)용으로 WASM 디코더(p50 9~14 ms)가 MSE 보다 나은 폴백이다.

### 8.12 w3c/webcodecs 이슈 #698 (optimizeForLatency 와 1-in-1-out)

- 서지: W3C WebCodecs 저장소 이슈, 2023-06-30 개설, 2024-05-08 종료, 2024-09-05~10 재논의. 참여자 RogerSanders(작성자), dalecurtis, sandersdan, Djuffin, aboba, padenot, youennf, jvo203. — [w3c/webcodecs#698](https://github.com/w3c/webcodecs/issues/698)
- 열람 수준: **요약 도구를 통한 본문 확인**. 참여자 소속은 페이지에 명시돼 있지 않다(Chromium 개발자라는 판단은 발언 맥락에서 본 추정).
- 무엇을 다루나: 실시간 3D CAD 스트리밍 앱(H.265)에서 디코더 출력이 1프레임 늦는 문제에서 출발해, `optimizeForLatency` 가 무엇을 보장하는지와 즉시 출력 조건을 논의.
- 핵심 내용과 수치:
  - `optimizeForLatency` 는 Chrome 에서 소프트웨어 디코딩의 스레드 구성에 영향을 주는 정도이고(FFmpeg 디코딩 스레드를 끔), 키프레임 감지나 flush 동작을 바꾸지 않는다.
  - 1-in-1-out 은 비트스트림 구성에 달려 있다. 재정렬이 가장 흔한 지연 원인이다. `max_num_reorder_frames` 가 0 이면 즉시 출력을 기대할 수 있다.
  - 규격에 즉시 출력을 MUST 로 넣자는 제안은 하드웨어 디코더·OS 제약(특히 Android MediaCodec) 때문에 받아들여지지 않았다.
  - Chromium 버그 2건: crbug 1352442(H.264 재정렬), crbug 1462868(스트림 끝 마지막 프레임 미출력, 수정 CL 제출).
  - aboba 의 시험: 500 Kbps 에서 인코딩 10 ms 미만, 디코딩 2 ms 미만.
  - jvo203 사례: 첫 출력까지 258프레임 지연 → 첫 키프레임까지 NAL 을 모아서 넣는 것으로 해결. 123x190, 25 fps, yuv444p 비트스트림. Chrome 128 에서 지연 없이 동작 확인(Djuffin). WASM FFmpeg 디코딩은 150x150 에서 1~2 ms, 1024x786 에서 수 ms.
  - padenot: Firefox 는 H.265 계획 없음.
- 측정 조건의 한계: 버그 토론이라 체계적 측정이 아니다. 수치의 해상도·하드웨어가 대부분 없다. 2023~2024년 Chrome 기준이고 2026년 동작은 확인하지 않았다.
- 시사점(추론):
  - 뷰어에서 `optimizeForLatency: true` 를 켜는 것만으로는 지연이 보장되지 않는다. 에이전트가 재정렬 없는 비트스트림을 만들고, 뷰어는 키프레임부터 디코더에 넣어야 한다.
  - Android 브라우저에서는 즉시 출력이 안 되는 디코더가 많다는 언급이 있으므로, 모바일 뷰어 지원이 요구 사항이면 기기별 측정이 필요하다.
  - 스트림을 잠시 멈췄다 재개하는 설계(변화 없을 때 프레임을 안 보냄)에서는 마지막 프레임이 디코더에 남아 표시되지 않는 문제가 생길 수 있다. crbug 1462868 이 그 사례다. 변화가 멈춘 직후의 마지막 프레임이 화면에 반영되는지 확인하는 시험이 필요하다.

### 8.13 WebTransport is now Baseline: what it means for real-time media

- 서지: WebRTC.ventures 블로그, 2026-04-23. — [WebRTC.ventures](https://webrtc.ventures/2026/04/webtransport-is-now-baseline-what-it-means-for-real-time-media/)
- 열람 수준: **전문 확인**(요약 도구를 통한 본문 확인).
- 무엇을 다루나: Safari 26.4 의 WebTransport 탑재로 Baseline 이 된 것의 의미와 MoQ 현황에 대한 컨설팅사 해설. 측정 자료가 아니다.
- 핵심 내용:
  - 2026-03 Safari 26.4 가 플래그 없이 WebTransport 를 탑재. Chrome, Firefox, Edge 는 그 전부터 지원(버전은 글에 없음).
  - WebTransport 의 특성: 한 연결에 여러 독립 stream, 비신뢰 datagram, 신뢰 stream, QUIC 을 쓸 수 없을 때 HTTP/2 폴백.
  - MoQ 는 WebTransport 위에 올라가고 2026-03 기준 IETF draft-17. 통제된 환경의 운영 배포는 있으나 브라우저 전반의 MoQ 는 2026~2027년 이야기. WebCodecs 의존성이 아직 성숙 중.
  - 한계 서술: WebTransport 에는 WebRTC 수준의 혼잡 제어가 없고, 에코 제거 같은 미디어 처리도 직접 구현해야 한다. 소규모 회의는 WebRTC 가 여전히 낫다.
- 측정 조건의 한계: 지연 수치가 전혀 없다. Safari 26.4 가 datagram 과 stream 중 무엇을 지원하는지 개별 기술이 없다. 벤더 블로그다.
- 시사점(추론): WebTransport 를 전송 계층 후보로 넣을 수 있는 시점이 됐지만, 전송률 제어(혼잡 제어, 프레임 드롭 정책)를 직접 만들어야 한다. 화면 감시처럼 "최신 화면만 중요하고 지난 프레임은 버려도 되는" 용도에는 stream 단위 취소가 잘 맞는다고 보지만, 이를 WebSocket 과 비교한 측정은 없다. WebSocket 으로 먼저 만들고 손실 있는 WAN 에서 문제가 확인되면 옮기는 순서가 자료와 어긋나지 않는다.

### 8.14 Streaming Remote rendering services: Comparison of QUIC-based and WebRTC Protocols

- 서지: D. Mejías, I. Yeregui, Á. Martín, R. Viola(Vicomtech), P. Angueira, J. Montalbán(UPV/EHU). arXiv:2505.22132v1, 2025-05-28(IEEE 2025 저작권 표기). — [arXiv](https://arxiv.org/html/2505.22132v1)
- 열람 수준: **전문 확인**(HTML 판, 요약 도구를 통한 본문 확인).
- 무엇을 어떻게 쟀나: 원격 렌더링 영상을 WebRTC, RTP over QUIC(RoQ), MoQ 로 보내 연결 시작 시간과 지연을 비교. 서버는 Unity 원격 렌더러 + GStreamer + NVIDIA 하드웨어 인코더(H.264, 30 fps), Kubernetes VM(8코어, 32 GB, NVIDIA L4 vGPU). 플레이어는 Ryzen 5800H + GTX 1650 노트북의 Rust 전용 플레이어(NVIDIA 하드웨어 디코딩). 네트워크는 Wi-Fi 6(5 GHz)와 사설 5G(AMARI Callbox Mini, N78, 20 MHz). 양단 NTP 동기화, tshark 캡처.
- 핵심 수치: 6절의 표 전체. 요점은
  - 지연: RoQ 가 가장 낮고(Wi-Fi 168~215 ms, 5G 122~129 ms), WebRTC 는 234~289 ms, MoQ 는 432~560 ms.
  - 연결 시작: MoQ 495~810 ms, RoQ 797~1101 ms, WebRTC 1421~1703 ms.
- 측정 조건의 한계: 브라우저가 아닌 네이티브 플레이어다. MoQ 는 비공식 GStreamer 요소이고 오디오 미지원, RoQ 구현은 초기 단계. 초록의 "지연 약 30%, 시작 약 60% 개선"은 기대치로 서술된다. 결론부가 RoQ 의 시작이 가장 빠르다고 쓰지만 표에서는 MoQ 가 가장 빠르다(논문 내부 불일치). 시험 횟수와 분산은 확인하지 못했다.
- 시사점(추론): QUIC 계열 전송이 연결 시작은 확실히 빠르지만, MoQ 의 지연은 2025년 구현 기준 WebRTC 의 약 2배였다. 2026년 시점에 MoQ 를 화면 감시의 전송으로 채택할 측정 근거는 없다. 브라우저 뷰어에 대한 결론을 이 논문에서 끌어낼 수는 없다.

### 8.15 caniuse: WebCodecs API / WebTransport, MDN 지원 표

- 서지: caniuse.com "WebCodecs API"(조회 2026-12-28), caniuse "WebTransport", MDN "WebTransport", MDN "WebCodecs API: Codec selection". — [caniuse: WebCodecs](https://caniuse.com/webcodecs), [caniuse: WebTransport](https://caniuse.com/webtransport), [MDN: WebTransport](https://developer.mozilla.org/docs/Web/API/WebTransport), [MDN: Codec selection](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection)
- 열람 수준: caniuse WebCodecs 표는 **본문 확인**. caniuse WebTransport, MDN 두 문서는 **검색 요약만**.
- 핵심 내용:
  - WebCodecs: Chrome 94+, Edge 94+, Firefox 130+(데스크톱), Firefox for Android 미지원, Safari 16.4~18.7 부분 지원, Safari 26.0+ 지원(macOS, iOS), Samsung Internet 17.0+. 전 세계 사용 비율 95.86%(부분 지원 3.97% 포함).
  - WebTransport: Chrome 97+, Firefox 114+, Safari 26.4+. MDN 표기 Baseline 2026 Newly available.
  - 코덱: H.264 는 폭넓게 가능. HEVC 는 Apple 플랫폼 밖에서 공백이 큼. AV1 은 디코더 지원이 넓고 하드웨어 인코더는 제한적.
- 측정 조건의 한계: API 존재 여부 표이고 코덱별·하드웨어별 디코딩 가능 여부를 보장하지 않는다. Safari 부분 지원의 구체 범위를 표에서 확인하지 못했다.
- 시사점(추론): 2026년 말 기준 데스크톱 브라우저 뷰어는 WebCodecs + H.264 를 기본 경로로 삼을 수 있다. 예외(구형 Safari, Firefox Android, 비보안 컨텍스트)를 위해 JPEG 타일 + canvas 경로를 남겨 두면 지원 범위가 닫힌다. 코덱 선택은 버전 판별이 아니라 `VideoDecoder.isConfigSupported()` 결과로 해야 한다.

### 8.16 열어 보지 못했거나 요약으로만 본 자료 목록

다음은 검색 결과에 나타났으나 본문을 확인하지 못한 자료다. 보고서에서 인용할 때는 "미확인"으로 다뤄야 한다.

- "Analysis of AV1 Coding Tools"(Meta Research): AV1 도구별 on/off 분석. palette·IntraBC 수치가 있을 가능성이 있으나 **열지 않음**. — [PDF](https://research.facebook.com/file/115187374892843/Analysis_of_AV1_Coding_Tools.pdf)
- "Study On Coding Tools Beyond AV1"(arXiv:2012.13491): **검색 요약만**. AI 구성 평균 8.0%(최대 22.0%) 절감은 화면 전용 결과가 아니다. — [arXiv](https://arxiv.org/pdf/2012.13491)
- FrameTrace(ACM EMS '25): MoQ 프레임 단위 계측. **검색 요약만**. — [TUHH 저장소 PDF](https://tore.tuhh.de/bitstreams/882f98d5-c81d-4154-9463-62bd95ef1347/download)
- "Where does latency in WebRTC video streaming come from? An analysis"(Open Robotics Discourse): **검색 요약만**. — [글](https://discourse.openrobotics.org/t/where-does-latency-in-webrtc-video-streaming-come-from-an-analysis/54566)
- webrtcHacks "WebCodecs, WebTransport, and WebRTC": **검색 요약만**. — [글](https://webrtchacks.com/webcodecs-webtransport-and-webrtc/)
- MS-RDPEGFX 규격 3.3.8.3.2 절: **검색 요약만**. — [규격](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/8131c1bc-1af8-4907-a05a-f72f4581160f)
- Cisco 실시간 AV1 데모(Webex, 화면 공유 1080p30): **검색 요약만**, 인코더·수치 미확인. — [Cisco blog](https://blogs.cisco.com/collaboration/cisco-leap-frogs-h-264-video-collaboration-with-real-time-av1-codec?Country_Site=us)
- 실시간 AV1 모드 학술 평가(arXiv:2009.14165): Full HD 인코딩 속도를 쟀다고 하나 **열지 않음**. — [arXiv](https://arxiv.org/abs/2009.14165v1)
- TurboVNC 의 Tight→Turbo, Turbo→Tiger 보고서(JPEG 영역 인코더의 근거 자료): **열지 않음**. — [tighttoturbo.pdf](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf), [turbototiger.pdf](https://turbovnc.org/pmwiki/uploads/About/turbototiger.pdf)
- KasmVNC Performance Testing 위키(단일 스레드 JPEG/WebP 타이밍): **열지 않음**. — [위키 미러](https://gitea.mueller.network/extern/KasmVNC/wiki/Performance-Testing)
