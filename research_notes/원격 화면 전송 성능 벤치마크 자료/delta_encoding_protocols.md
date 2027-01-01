# 변경분만 전송하는 원격 화면 프로토콜: 논문·벤치마크 자료 (delta / dirty-rectangle / tile 기반)

> 조사일: 2026-12-28. 대상 설계: Rust 에이전트(Windows/Linux)가 64x64 타일을 이전 프레임과 비교해 바뀐 타일만 JPEG로 브라우저 뷰어에 보내는 자체 원격 모니터링 도구.
>
> 읽기 수준 표기: **[전문]** = 본문 전체를 텍스트로 추출해 읽음, **[부분]** = 해당 페이지/절만 읽음, **[요약만]** = 검색 결과 요약만 확인, **[못 엶]** = 열지 못함.
> "설계 시사점"은 모두 조사자의 **추론**이며 원문에 있는 문장이 아니다.
> 대부분의 측정은 1998~2012년 하드웨어 기준이다. 절대 시간(초, ms)은 오늘날로 옮길 수 없고, **상대 비율과 구조적 결론**만 참고 가치가 있다.

---

## 1. 기초 thin-client 논문은 무엇을 측정했고 어떤 수치를 보고하는가?

### Takeaway
기초 논문들의 공통 결론은 "무엇을 보내느냐(압축률)보다 언제·어떻게 보내느냐(지연, 갱신 정책)가 체감 성능을 좌우한다"는 것이다. 광역망에서는 대역폭보다 왕복 지연(RTT)이 병목이었고, 압축·캐시를 강하게 걸수록 오히려 느려지는 경우가 실측으로 확인되었다.

### Cited Findings

#### 1-1. "Virtual Network Computing" — Richardson, Stafford-Fraser, Wood, Hopper (IEEE Internet Computing, 1998) **[전문]**
- URL: https://www.cl.cam.ac.uk/research/dtg/attarchive/pub/docs/att/tr.98.1.pdf
- 무엇을/어떻게: 성능 측정 논문이 아니라 **설계 설명 논문**이다. 정량 벤치마크 표는 없다.
- 핵심 내용
  - 프로토콜의 유일한 그리기 기본 연산은 "픽셀 사각형을 x,y 위치에 놓는다"이며, 한 번의 update는 여러 사각형으로 구성되고 보통 프레임버퍼의 작은 영역만 건드린다. 사각형마다 다른 인코딩을 쓸 수 있다 — [VNC 1998](https://www.cl.cam.ac.uk/research/dtg/attarchive/pub/docs/att/tr.98.1.pdf)
  - 갱신은 클라이언트 요청 기반(demand-driven)이다. 클라이언트가 마지막으로 요청한 뒤의 모든 화면 변화는 하나의 update로 합쳐진다. 클라이언트·망이 느릴수록 갱신 빈도가 자동으로 낮아진다 — [VNC 1998](https://www.cl.cam.ac.uk/research/dtg/attarchive/pub/docs/att/tr.98.1.pdf)
  - 출발점은 원격 화면을 통째로 비디오처럼 보내던 실험(Videotile)이었고 대역폭을 많이 써서, "바뀐 부분만 보내는" 방식으로 발전했다고 저자들이 직접 서술한다 — [VNC 1998](https://www.cl.cam.ac.uk/research/dtg/attarchive/pub/docs/att/tr.98.1.pdf)
- 측정 조건의 한계: 수치 없음. 1998년 모뎀·LAN 환경을 전제로 한 서술.
- 설계 시사점(추론): 계획 중인 "타일 diff 후 변경 타일만 전송"은 VNC의 원형 그대로이다. 눈여겨볼 것은 **요청 기반 합치기(coalescing)**로, 뷰어가 이전 프레임을 다 처리하기 전에는 새 프레임을 만들지 않고 그동안의 변경을 누적해 한 번에 보내는 구조가 느린 망에서의 자동 적응을 준다.

#### 1-2. "The Performance of Remote Display Mechanisms for Thin-Client Computing" — Yang, Nieh, Selsky, Tiwari (USENIX ATC 2002) **[전문(HTML판), 그림 속 수치는 못 읽음]**
- URL: https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/
- 무엇을/어떻게: 6개 플랫폼(Citrix MetaFrame 1.8/ICA, Windows 2000 Terminal Services/RDP, Tarantella/AIP, AT&T VNC, Sun Ray I, XFree86 3.3.6)을 **slow-motion benchmarking**으로 비교. 화면 이벤트(웹 페이지, 비디오 프레임) 사이에 지연을 넣어 패킷 트레이스에서 이벤트별 지연·전송량을 분리 측정한다. 비공개 제품을 내부 계측 없이 잴 수 있는 방법이다 — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
- 조건: 클라이언트·서버 450MHz Pentium II / 128MB RAM, 1024x768, 8-bit 컬러(Sun Ray만 24-bit), 대역폭 128Kbps·768Kbps·1.5Mbps·10Mbps·100Mbps 에뮬레이션. 웹은 i-Bench 54페이지 2회(108회 로드), 비디오는 352x240 MPEG1 34.75초 834프레임(5.11MB) — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
- 핵심 수치
  - 100Mbps에서 X·AIP는 페이지당 평균 300ms 미만, 나머지는 약 500ms. 128Kbps에서는 어떤 thin client도 1초 미만을 못 냈다 — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
  - 압축·캐시를 끈 순수 픽셀(RAW) VNC는 100Mbps에서도 페이지 평균 4초 초과, 비디오 품질 15% 미만 — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
  - 압축은 ICA·RDP·AIP에서 전송량을 최소 2배 줄였다. 반면 ICA 캐시는 100Mbps에서 웹 지연을 약 40% 늘렸고(전송량은 약 1/3), ICA 디스크 캐시는 전체 지연을 44% 늘렸다. 디스크 캐시는 768Kbps 미만에서만 이득 — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
  - 비디오: ICA는 캐시를 켜면 품질이 약 50%에서 5% 미만으로, AIP는 압축을 강제로 켜면 90% 초과에서 30% 미만으로 떨어졌다 — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
  - X와 VNC는 24-bit에서 8-bit 대비 약 3배 데이터를 보냈다 — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
  - 설계 결론: 서버가 즉시 밀어내는(eager server-push) 방식이 lazy 방식보다 특히 비디오에서 좋았고, VNC는 client-pull이라 부하 걸린 클라이언트가 병목이 되었다 — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
- 한계: 450MHz PII, 8-bit 컬러, 1024x768. 플랫폼별·대역폭별 지연과 페이지당 전송량 값은 Figure 1, 2에만 있어 텍스트로 확인하지 못했다.
- 설계 시사점(추론): (a) 캐시 조회·압축 CPU 비용이 망 절감보다 큰 구간이 실제로 있다. 타일 해시 캐시를 넣더라도 대역폭이 충분한 LAN에서는 끄는 옵션이 있어야 한다. (b) 비디오 영역에 타일 캐시·무거운 압축을 걸면 역효과가 난다.

#### 1-3. "On the Performance of Wide-Area Thin-Client Computing" — Lai, Nieh (ACM TOCS 24(2), 2006; SIGMETRICS 2002 확장판) **[전문 PDF 텍스트 추출, 그림 속 수치는 본문에 인용된 것만]**
- URL: https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf (파일명은 2003이지만 지면은 TOCS 2006년 5월호 pp.175–209)
- 무엇을/어떻게: 위 1-2와 같은 6개 플랫폼을 Stanford–Columbia 간 Internet2 대륙횡단 링크에서 slow-motion benchmarking으로 측정. 지연 마이크로벤치(문자 입력·스크롤·채우기·비트맵·이미지), 웹(54페이지), 비디오 — [Lai & Nieh 2006](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
- 조건: 1024x768, ICA·RDP·AIP는 8-bit, Sun Ray·X·VNC는 24-bit(X·VNC는 8-bit도 측정). 평균 RTT 66.35ms(표준편차 4.52ms), 패킷 손실 0.05% 미만, 링크 용량 100Mbps 중 iperf 실측 가용 약 45Mbps — [Lai & Nieh 2006](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
- 핵심 수치
  - Windows 기본 TCP 윈도 16KB와 RTT 66ms 조합이면 이론 최대 처리량이 1.9Mbps에 그친다. 100Mbps를 다 쓰려면 825KB 윈도가 필요해 실험은 1MB로 맞췄다 — [Lai & Nieh 2006](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
  - 페이지당 전송량이 가장 적은 것은 ICA(30KB)와 RDP(41KB)였지만, Internet2에서 가장 빠른 것은 VNC(평균 410ms)로 ICA보다 50% 빠르고 RDP의 2배 속도였다 — [Lai & Nieh 2006](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
  - Sun Ray는 ICA보다 거의 10배 많은 데이터를 보내고도 웹 지연이 ICA와 비슷하고 RDP보다 좋았다 — [Lai & Nieh 2006](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
  - 웹 벤치에서 어떤 플랫폼도 평균 5Mbps를 넘지 않았다. 대역폭은 병목이 아니었다 — [Lai & Nieh 2006](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
  - 비디오는 Sun Ray만 Internet2에서 약 70% 품질, 나머지는 35% 미만 — [Lai & Nieh 2006](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
  - 단순 조작(타이핑, 커서 이동)의 응답은 인지 임계인 50–150ms 아래여야 한다는 기준을 사용 — [Lai & Nieh 2006](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
  - 초록의 결론: 광역 thin-client 성능을 제한하는 것은 대개 망 지연이며, 대역폭 효율을 높이는 기법이 광역망에서는 전체 성능을 악화시키는 경우가 많다 — [Lai & Nieh 2006](https://www.cs.columbia.edu/~nieh/pubs/tocs2003_i2thin.pdf)
- 한계: 2001~2002년 측정. 8-bit 컬러 위주. 연구망(손실 0.05% 미만)이라 일반 인터넷·무선의 손실/지터는 반영되지 않았다.
- 설계 시사점(추론): 브라우저 뷰어가 WebSocket(TCP)을 쓴다면 왕복 횟수가 지연을 결정한다. 프레임마다 요청-응답을 주고받는 pull 구조보다 서버 push + 수신 확인 기반 흐름 제어가 유리하다. 타일을 조금 덜 압축하더라도 인코딩 지연을 줄이는 편이 WAN에서 낫다는 방향성을 준다.

#### 1-4. "THINC: A Virtual Display Architecture for Thin-Client Computing" — Baratto, Kim, Nieh (SOSP 2005) **[전문 PDF 텍스트 추출, 그래프 막대값은 판독 불가]**
- URL: https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf
- 무엇을/어떻게: 가상 디스플레이 드라이버 층에서 그리기 명령을 가로채 5개의 저수준 명령으로 번역하는 구조를 제안하고, ICA·RDP 5.2·GoToMyPC 4.1·X·NX 1.4·Sun Ray 3.0·VNC 4.0과 비교 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
- 프로토콜: RAW(압축 가능한 유일한 명령, 최후 수단), COPY(클라이언트 프레임버퍼 내 영역 복사로 스크롤·창 이동 가속), SFILL(단색 채움), PFILL(타일 패턴 반복), BITMAP(1bpp 스티플 + 전경/배경색). RAW에만 PNG 압축 적용 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
- 전달 정책: 영역별 명령 큐에서 덮어써진 옛 명령을 제거하고, 바이트 크기가 작은 명령부터 보내는 Shortest-Remaining-Size-First 스케줄러(2의 거듭제곱 경계의 큐 10개)를 사용 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
- 조건: 서버 2x933MHz Pentium III/512MB, 클라이언트 450MHz PII/128MB, 1024x768 24-bit, 모든 트래픽 RC4 암호화. LAN 100Mbps, WAN 100Mbps + RTT 66ms(NISTNet 에뮬레이션), 802.11g PDA 24Mbps/320x240. 추가로 PlanetLab 등 11개 원격지(뉴욕~서울 6885마일) — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
- 핵심 수치
  - 웹 페이지 지연이 다른 시스템 대비 LAN에서 최대 1.7배, WAN에서 최대 4.8배 빠름. 대부분 시스템이 LAN/WAN 모두 1초 임계 아래 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
  - VNC 대비 LAN에서 더 빠르면서 전송량은 거의 절반. Sun Ray 대비 LAN 22%, WAN 16% 빠름 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
  - 전체화면 A/V 재생: THINC만 모든 환경에서 100% 품질. 타 시스템 대비 LAN 최대 8배, WAN 최대 140배. NX는 LAN에서 12%, GoToMyPC는 WAN에서 2% 미만 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
  - 대가: 100% 품질에 117MB(약 24Mbps) 전송. 로컬 PC는 같은 클립에 6MB 미만(약 1.2Mbps). 서버측 축소로 320x240에서는 3.5Mbps — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
  - 저자 해석: 다른 시스템은 비디오를 일반 화면 갱신과 구분하지 못하고 비효율적이고 비싼 압축을 적용해 갱신 속도를 따라가지 못했다. VNC는 client-pull 때문에 WAN에서 품질이 절반으로 떨어졌다 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
  - GoToMyPC(8-bit)가 WAN에서 thin client 중 전송량 최소였는데, 저자는 "픽셀 압축은 큰 연산 비용을 치르면 효과적일 수 있다"는 예로 든다 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
- 한계: 2005년 하드웨어, 저자 자신의 시스템 평가. 패킷 캡처 기반이라 Windows 계열·Sun Ray의 클라이언트 처리 시간은 포함되지 않음(저자 명시). 시스템별 페이지 지연·전송량 값은 Figure 2~6에 있어 추출 텍스트로는 어느 막대의 값인지 확정할 수 없었다. THINC의 24Mbps 비디오는 비압축 YV12 전송이라 오늘날 기준으로는 매우 크다.
- 설계 시사점(추론): (a) 프레임버퍼 diff 방식은 THINC가 얻은 의미 정보(스크롤=COPY, 단색=SFILL)를 잃는다. 타일 단계에서 "단색 타일"과 "이동(스크롤) 감지"를 값싸게 복원하면 그 차이를 일부 메울 수 있다. (b) 작은 갱신 먼저 보내기는 타일 전송에도 그대로 쓸 수 있다(커서 주변·작은 변경 타일을 큰 영역보다 먼저).

#### 1-5. "Quantifying Interactive User Experience on Thin Clients" — Tolia, Andersen, Satyanarayanan (IEEE Computer 39(3), 2006) **[전문 PDF 텍스트 추출]**
- URL: https://www.cs.cmu.edu/~dga/papers/tolia06-ieee.pdf (PDL 사본 https://www.pdl.cmu.edu/ftp/associated/tolia06-ieee.pdf 는 503으로 **못 엶**)
- 무엇을/어떻게: Xnee로 기록한 사용자 입력을 VNC(hextile)에 재생해 패킷 트레이스를 얻고, VNC 프로토콜을 이해하는 ns-2 시뮬레이터에 넣어 대역폭·지연 조합별 **조작 응답 시간** 분포를 계산 — [Tolia et al. 2006](https://www.cs.cmu.edu/~dga/papers/tolia06-ieee.pdf)
- 조건: 3.2GHz Pentium 4 / 2GB, 1600x1200 16bpp, 기록은 100Mbps LAN(RTT 1ms 미만). 시뮬레이션은 10Mbps·100Mbps × RTT 1/20/66/100ms. 응용은 GIMP(약 5분), OpenOffice Impress(약 10분), Writer(변경 추적, 타이핑; 합계 약 9분) — [Tolia et al. 2006](https://www.cs.cmu.edu/~dga/papers/tolia06-ieee.pdf)
- 응답 시간 구간: Crisp 150ms 미만 / Noticeable 150ms~1초 / Annoying 1~2초 / Unacceptable 2~5초 / Unusable 5초 초과 — [Tolia et al. 2006](https://www.cs.cmu.edu/~dga/papers/tolia06-ieee.pdf)
- 핵심 수치(Table 1, 100Mbps, 조작 건수: Crisp / Noticeable / Annoying / Unacceptable / Unusable)
  - GIMP: RTT 1ms 3,278/40/0/0/0 → 20ms 3,214/82/4/18/0 → 66ms 2,710/572/12/3/21 → 100ms 2,296/973/20/6/23 — [Tolia et al. 2006](https://www.cs.cmu.edu/~dga/papers/tolia06-ieee.pdf)
  - Impress: 1ms 5,879/15/1/0/0 → 100ms 5,520/363/9/1/2 — [Tolia et al. 2006](https://www.cs.cmu.edu/~dga/papers/tolia06-ieee.pdf)
  - Writer 타이핑: 1ms 2,911/56/0/0/0 → 100ms 2,887/77/1/0/2 — [Tolia et al. 2006](https://www.cs.cmu.edu/~dga/papers/tolia06-ieee.pdf)
  - Table 2(10Mbps) GIMP: 1ms 3,244/51/3/20/0, 100ms 2,129/1,140/20/6/23 — [Tolia et al. 2006](https://www.cs.cmu.edu/~dga/papers/tolia06-ieee.pdf)
- 한계: 실측이 아니라 트레이스 기반 **시뮬레이션**이다. 시뮬레이터는 갱신을 버리지 않고 실제 VNC보다 더 공격적으로 묶어 보낸다고 저자가 명시. hextile 한 가지 인코딩, 조작형(원격 제어) 작업 기준.
- 설계 시사점(추론): 표에서 계산하면 GIMP의 Crisp 비율은 RTT 1ms에서 약 98.8%, 100ms에서 약 69.2%로 떨어지고, 대역폭을 100→10Mbps로 줄인 영향(69.2%→약 64.2%)보다 훨씬 크다. 다만 이번 도구는 조작이 아니라 **모니터링(관찰)** 이라 입력-응답 지연 민감도는 이보다 낮다. 150ms 기준은 "화면 변화가 뷰어에 보이기까지"의 목표치로 참고할 수 있다.

### Inferences
- 다섯 편 모두에서 반복되는 구조적 결론은 (1) 변경 영역만 보내기, (2) 오래된 갱신 버리기/합치기, (3) 비디오성 영역을 일반 갱신과 구분하기, (4) 왕복 횟수 줄이기이다. 64x64 타일 diff + JPEG 설계는 (1)만 충족하므로 (2)~(4)를 전송 계층에서 따로 설계해야 한다.
- "압축·캐시를 강화하면 느려질 수 있다"는 결과는 450MHz~933MHz CPU 시대의 것이다. 오늘날 SIMD JPEG 인코더에서는 CPU 병목 구간이 훨씬 좁아졌을 가능성이 높지만, 이번 조사에서 최신 하드웨어로 같은 비교를 다시 한 논문은 찾지 못했다.

### Gaps
- 과제에 적힌 "The Case for VM-based Cloudlets"는 thin-client 벤치마크 논문이 아니어서 조사하지 않았다. slow-motion benchmarking 원 논문(Nieh, Yang, Novik, ACM TOCS 2003 "Measuring Thin-Client Performance Using Slow-Motion Benchmarking")은 **열어 보지 않았다**. 방법론은 이를 사용한 1-2, 1-3 논문의 설명으로 갈음했다.
- THINC와 Lai & Nieh의 플랫폼별 지연·전송량 상세 값은 그래프에만 있어 확정 수치를 적지 못했다.
- Schmidt et al. "The Interactive Performance of SLIM"(SOSP 1999)은 관련성이 높지만 이번에 열지 않았다.

---

## 2. VNC 인코딩(Raw, RRE, Hextile, ZRLE, Tight, Tight+JPEG, H.264)은 어떻게 비교되는가?

### Takeaway
공개된 체계적 비교는 TightVNC 원 연구(2001)와 이를 재현·확장한 VirtualGL Project 보고서 2편(2008년 분석/2012·2015 개정)뿐이며, 모두 "세션 캡처를 재인코딩해 압축률과 CPU 시간을 잰" 저수준 실험이다. 결론은 일관된다: 색 수가 적은 영역은 팔레트(indexed) + 약한 zlib, 색 수가 많은 영역은 JPEG로 나누고, zlib 레벨을 올리는 것은 CPU만 쓰고 거의 이득이 없다.

### Cited Findings

#### 2-1. RFC 6143 "The Remote Framebuffer Protocol" — Richardson, Levine (IETF, 2011) **[부분: 인코딩 절]**
- URL: https://www.rfc-editor.org/rfc/rfc6143.txt
- 내용
  - CopyRect: 클라이언트가 이미 가진 픽셀을 복사하라는 지시로, 전송 내용은 원본 X,Y 좌표뿐이다. 창 이동과 스크롤이 대표 용도 — [RFC 6143](https://www.rfc-editor.org/rfc/rfc6143.txt)
  - Hextile은 RRE의 변형으로 사각형을 16x16 타일로 나눈다. TRLE도 16x16 타일을 좌→우, 상→하 순서로 보낸다. ZRLE는 TRLE와 비슷하지만 타일 크기가 64x64이고 zlib 스트림을 쓴다 — [RFC 6143](https://www.rfc-editor.org/rfc/rfc6143.txt)
- 한계: 규격 문서라 성능 수치 없음. Tight, JPEG, H.264는 RFC 6143 범위 밖이다.
- 설계 시사점(추론): 64x64는 ZRLE가 쓰는 타일 크기와 같다. 표준 VNC에서 타일 크기는 16(Hextile/TRLE)과 64(ZRLE) 두 가지가 실사용되었다.

#### 2-2. "VNC Tight Encoder — Comparison Results" — Constantin Kaplinsky, TightVNC (2001) **[전문]**
- URL: https://www.tightvnc.com/archive/compare.html
- 무엇을/어떻게: rfbproxy로 실제 세션 8개를 hextile로 녹화한 뒤, 각 사각형을 Raw/Hextile/Zlib/Tight로 다시 인코딩해 총 바이트와 압축 시간을 비교 — [TightVNC compare](https://www.tightvnc.com/archive/compare.html)
- 조건: Pentium II 350MHz, 64MB RAM, Linux 2.2.10, Xvnc 3.3.3r1. 데이터셋은 8/16/24-bit 웹·컴파일·사진 편집·KDE 세션 — [TightVNC compare](https://www.tightvnc.com/archive/compare.html)
- 핵심 수치(바이트 / 압축 시간)
  - bugzilla-16(웹): Raw 32,729,254 / Hextile 1,590,721 (1.3초) / Zlib 652,572 (25.8초) / Tight-1.1 499,140 (14.9초) — [TightVNC compare](https://www.tightvnc.com/archive/compare.html)
  - compilation-16(터미널 텍스트): Raw 111,178,662 / Hextile 2,788,259 (5.2초) / Zlib 1,836,495 (231.5초) / Tight-1.1 454,748 (21.3초). Tight 압축비 244.48 — [TightVNC compare](https://www.tightvnc.com/archive/compare.html)
  - slashdot-24: Raw 271,717,540 / Hextile 8,716,348 (5.7초) / Zlib 4,487,303 (341.8초) / Tight-1.1 3,297,038 (134.2초) — [TightVNC compare](https://www.tightvnc.com/archive/compare.html)
  - photos-24(사진): Raw 25,569,676 / Hextile 16,781,057 (1.6초) / Zlib 10,657,746 (24.1초) / Tight-1.1 6,130,479 (35.3초) — [TightVNC compare](https://www.tightvnc.com/archive/compare.html)
  - Tight-1.1은 Hextile 대비 52.59%~91.07%의 대역폭을 절감했다(세션별) — [TightVNC compare](https://www.tightvnc.com/archive/compare.html)
- 한계: 350MHz CPU, JPEG 없는 무손실 Tight 1.1, RRE와 ZRLE는 포함되지 않음. 절대 시간은 의미 없음.
- 설계 시사점(추론): 위 수치로 계산하면 사진 콘텐츠에서 무손실 방식은 Raw 대비 Hextile 약 1.5배, Tight 약 4.2배밖에 못 줄인다. 사진·영상 타일에는 JPEG 같은 손실 압축이 필수라는 근거이다. 반대로 텍스트 화면은 무손실로도 60~240배가 나오므로 텍스트 타일을 JPEG로 보내는 것은 화질도 압축률도 손해일 수 있다.

#### 2-3. "From Tight to Turbo and Back Again: Designing a Better Encoding Method for TurboVNC" — The VirtualGL Project (2008년 분석, Version 2b 2015-07-29) **[전문 PDF 텍스트 추출, 그래프 값은 일부만]**
- URL: https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf
- 무엇을/어떻게: Kaplinsky의 방법(`compare-encodings`)을 확장해 2D 8개 + 3D 12개(Viewperf 9.0, Google Earth, Quake 3 등, 주로 1280x1024) 데이터셋을 재인코딩. 지표는 압축비(비압축/압축 크기)와 압축 시간. 도구: https://github.com/TurboVNC/vncbenchtools — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
- 조건: Dell Precision T3500, 쿼드코어 2.8GHz Xeon W3530, 4GB, CentOS 5.6, 32-bit 빌드, 단일 스레드 인코더, TurboJPEG/OSS(libjpeg-turbo) — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
- 핵심 수치(기준선 표: TightVNC 1.3.9 무손실 gradient + 레벨 9 대 TurboVNC 0.4 "거의 순수 JPEG" Q95 4:4:4; 압축비 / 시간)
  - slashdot-24(웹·텍스트): TightVNC 88.38 / 15.2초 대 TurboVNC 0.4 7.812 / 2.69초 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
  - photos-24: 4.255 / 3.57초 대 10.42 / 0.355초 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
  - kde-hearts-24: 19.05 / 2.05초 대 4.839 / 0.791초 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
  - catia-02-24(CAD 와이어프레임): 38.08 / 79.5초 대 9.825 / 5.88초 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
  - googleearth-24: 3.038 / 78.2초 대 8.313 / 3.58초. q3demo-24: 4.188 / 29.7초 대 10.36 / 0.897초 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
  - 순수 JPEG가 더 잘 압축한 것은 Quake 3, Google Earth, GLXspheres, Photos 네 개(색 수가 많은 콘텐츠)뿐이었다 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
- 설계 과정에서 나온 결론
  - Tight는 먼저 단색 영역을 찾아 따로 보내고, 나머지 subrectangle은 색 수에 따라 2색(1bpp 비트맵), 3~256색(8bpp 인덱스), 그 이상(gradient/JPEG/raw)으로 나눈다 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
  - 압축 레벨 0·1이 쓰는 작은 subrectangle(최대 512, 2048픽셀)은 망·CPU 오버헤드가 "엄청났다". JPEG는 헤더 오버헤드를 숨기려면 큰 subrectangle이 중요하고, 인덱스 컬러도 팔레트 오버헤드를 숨길 만큼 커야 한다. TurboVNC는 레벨 9의 크기 파라미터(최대 65,536픽셀)를 쓴다 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
  - smoothness 검사를 없애고 "팔레트 임계값(픽셀 수/divisor) 초과면 무조건 JPEG"로 단순화하자 거의 모든 데이터셋이 TurboVNC 0.4보다 빠르고 더 잘 압축되었다. 임계 divisor는 24~96이 균형점이고 TurboVNC 0.5는 24를 채택 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
  - zlib을 0으로 하면 속도 목표는 넘지만 압축이 크게 나빠지고, zlib 레벨 1을 주면 CATIA를 빼고 3D 데이터셋이 TightVNC 기준선 대비 30% 이내로 들어왔다 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
  - 인덱스 컬러가 유리한 영역은 휘도·색차가 급격히 바뀌는 영역(와이어프레임 등)이며 이런 영역은 색 수도 적다 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
- 한계: 프로젝트 자체 보고서(독립 검증 아님). 2011년경 Xeon, 32-bit 빌드, 단일 스레드. 프레임 간 비교나 망 전송은 포함하지 않는 순수 인코더 실험. 데이터셋은 1280x1024급. 3.8절 이후(중간 화질 JPEG, 무손실 모드)는 그래프 위주라 수치를 다 읽지 못했다.
- 설계 시사점(추론): 가장 직접적인 근거 자료이다. (a) **모든 변경 타일을 JPEG로** 보내는 계획은 TurboVNC 0.4와 같은 설계이며, 텍스트·UI 화면에서 팔레트 방식보다 약 4~11배 큰 데이터를 낸 전례가 있다(slashdot 88.38 대 7.812, kde-hearts 19.05 대 4.839). (b) 타일의 색 수를 세어 "단색 / 소수 색(팔레트+deflate 또는 PNG) / 다색(JPEG)" 세 갈래로 나누는 것이 실측으로 뒷받침된 최소 개선이다. (c) 64x64 = 4,096픽셀 JPEG는 타일마다 헤더·양자화표·허프만표를 실으면 오버헤드 비중이 크다. 인접 변경 타일을 큰 사각형으로 병합해 한 장의 JPEG로 보내는 편이 보고서 결론과 맞는다.

#### 2-4. "From Turbo to Tiger: Designing a Better Encoding Method for TigerVNC" — The VirtualGL Project (Version 1d, 2012-03-09) **[전문 PDF 텍스트 추출]**
- URL: https://turbovnc.org/pmwiki/uploads/About/turbototiger.pdf
- 무엇을/어떻게: 같은 벤치로 TigerVNC 1.1 인코더를 TurboVNC 기준선과 비교. 지표는 상대 압축비(신/기준)와 Speedup(기준 CPU 시간/신 CPU 시간) — [turbototiger](https://turbovnc.org/pmwiki/uploads/About/turbototiger.pdf)
- 핵심 수치(거의 무손실 JPEG, TigerVNC 1.1 대 TurboVNC; 평균 상대 압축비 / 평균 Speedup)
  - 레벨 1: 0.903 / 0.709, 레벨 2: 1.05 / 0.732, 레벨 3: 1.15 / 0.652, 레벨 6(기본): 1.20 / 0.417, 레벨 9: 1.16 / 0.0949 — [turbototiger](https://turbovnc.org/pmwiki/uploads/About/turbototiger.pdf)
  - 레벨 6→9: 거의 모든 데이터셋에서 압축비가 오히려 줄고 평균 CPU 시간은 4.4배. 레벨 3→6: 압축비 평균 4.3% 증가에 CPU 시간 평균 56% 증가 — [turbototiger](https://turbovnc.org/pmwiki/uploads/About/turbototiger.pdf)
  - 중간 화질 JPEG(Q77, 4:2:2)에서도 레벨 9는 0.0756배 속도 — [turbototiger](https://turbovnc.org/pmwiki/uploads/About/turbototiger.pdf)
  - 원인으로 지목된 차이 네 가지: 단색 영역을 분할 전에 먼저 찾지 않음, 팔레트 임계값 처리 차이, 압축 레벨에 따라 작은 subrectangle 사용, 1024픽셀 미만이거나 한 변이 8 미만인 subrectangle에는 JPEG를 쓰지 않음 — [turbototiger](https://turbovnc.org/pmwiki/uploads/About/turbototiger.pdf)
  - 개선판(TigerVNC 1.2)은 최대 subrectangle 65,536픽셀·최대 폭 2048로 통일. 레벨 1에서 TurboVNC와 2% 이내 동일 출력, 속도는 약 6% 빠름. 레벨 2를 넘으면 압축비 이득이 사실상 없음 — [turbototiger](https://turbovnc.org/pmwiki/uploads/About/turbototiger.pdf)
- 한계: 2-3과 같음(자체 보고서, 2012년, 저수준 인코더만).
- 설계 시사점(추론): (a) deflate/zlib은 레벨 1~2로 충분하다는 강한 근거. (b) 단색 영역을 타일 분할보다 **먼저** 찾아야 한다. 64x64 고정 격자에서는 큰 단색 영역이 수많은 타일로 쪼개지므로, 단색 타일 연속 구간을 하나의 fill 명령으로 합치는 단계가 필요하다. (c) 아주 작은 조각에는 JPEG를 쓰지 않는다는 TigerVNC의 관행(1024픽셀 미만 제외)은 64x64(4,096픽셀) 타일이 JPEG 하한선에 가깝다는 점을 시사한다.

#### 2-5. TurboVNC H.264 검토 페이지 **[요약만]**
- URL: https://turbovnc.org/About/H264
- 검색 결과에 제목만 나왔고 본문은 열지 않았다. 내용은 인용하지 않는다.

### Inferences
- Raw < Hextile < Zlib/ZRLE < Tight 순의 압축률 서열과 "사진에는 손실, 텍스트에는 팔레트" 원칙은 2001년부터 2015년 보고서까지 일관되게 재현되었으므로 하드웨어 세대와 무관한 콘텐츠 통계의 성질로 볼 수 있다. CPU 시간 수치는 세대에 묶여 있어 옮길 수 없다.
- 브라우저 뷰어에서는 팔레트 타일을 PNG(indexed)나 WebP lossless로 보내면 별도 디코더 없이 2-3의 3분기 구조를 구현할 수 있을 것으로 보이지만, 이는 조사 자료에 없는 조합이라 직접 측정이 필요하다.

### Gaps
- RRE와 ZRLE를 같은 조건에서 Tight와 비교한 공개 수치는 찾지 못했다.
- TigerVNC의 H.264 인코딩(1.13 이후)에 대한 압축률·fps 측정 자료는 찾지 못했다.
- "인코딩별 초당 프레임 수"를 직접 보고한 자료는 확인하지 못했다. 위 보고서들은 총 CPU 시간과 압축비만 준다. TurboVNC User's Guide의 "TightVNC 최고 압축보다 잘 압축하면서 CPU 시간은 15~20%"라는 문구는 검색 요약으로만 보았다([TurboVNC 1.2 User's Guide](https://rawcdn.githack.com/TurboVNC/turbovnc/1.2beta1/doc/index.html)).
- TurboVNC의 interframe comparison(이전 프레임과 같은 영역을 걸러내는 기능)에 대한 측정 보고서는 이번에 확인하지 못했다.

---

## 3. RDP RemoteFX / Progressive / AVC444와 SPICE는 변경 영역을 어떻게 다루며 어떤 측정이 있는가?

### Takeaway
RDP와 SPICE 모두 "바뀐 영역만 + 콘텐츠 종류별 코덱 + 클라이언트 캐시 + 비디오 영역 별도 스트림"의 조합이다. 공개된 정량 자료는 Microsoft의 시나리오별 대역폭 표(1080p) 정도이고, 규격 문서와 SPICE 문서는 구조만 설명하며 통제된 벤치마크 수치는 거의 없다.

### Cited Findings

#### 3-1. [MS-RDPEGFX] Remote Desktop Protocol: Graphics Pipeline Extension — Microsoft Open Specifications **[부분: 1.3 Overview, 3.2.8.1 절]**
- URL: https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/5229ee1e-1cb4-4178-9739-a36f1258b685 , https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/f8c3c134-bf99-45eb-be7e-d22c8178255f
- 내용
  - 명령은 다섯 범주: 캐시 관리, surface 관리, 프레임 구분(START_FRAME / END_FRAME / FRAME_ACKNOWLEDGE), 기능 교환, blit — [MS-RDPEGFX 1.3](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/5229ee1e-1cb4-4178-9739-a36f1258b685)
  - blit 명령에는 서버→surface 비트맵 전송(WIRE_TO_SURFACE), 단색 채움(SOLIDFILL), surface 간 복사(SURFACE_TO_SURFACE), surface↔비트맵 캐시(SURFACE_TO_CACHE, CACHE_TO_SURFACE)가 있다 — [MS-RDPEGFX 1.3](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/5229ee1e-1cb4-4178-9739-a36f1258b685)
  - 클라이언트 측 영구 비트맵 캐시를 서버에 알리는 CACHE_IMPORT_OFFER/REPLY가 있다 — [MS-RDPEGFX 1.3](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/5229ee1e-1cb4-4178-9739-a36f1258b685)
  - RemoteFX Progressive 코덱은 [MS-RDPRFX] 인코딩 경로와 비교해 "differencing이 제거되고, sub-band diffing이 추가되고, progressive 인코딩이 엔트로피 인코더에 통합"되었다 — [MS-RDPEGFX 3.2.8.1](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/f8c3c134-bf99-45eb-be7e-d22c8178255f)
  - Progressive 타일은 첫 패스(RFX_PROGRESSIVE_TILE_FIRST)와 이후 품질 향상 패스(RFX_PROGRESSIVE_TILE_UPGRADE)로 나뉜다(검색 요약으로 확인) — [RFX_PROGRESSIVE_TILE_UPGRADE](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/ed6495ce-0849-4718-96f4-84596cc57969)
- 한계: 규격이라 성능 수치가 없다. [MS-RDPRFX] 인코딩 절(https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdprfx/2e35cbc5-dba2-4105-bd80-9c931da6ef96)은 열었으나 그림만 있고 단계 설명은 하위 절에 있어 읽지 못했다.
- 설계 시사점(추론): 자체 프로토콜에 최소한 (a) 프레임 시작/끝 표시와 **프레임 수신 확인**(뷰어 처리 속도에 맞춘 흐름 제어), (b) 단색 채움, (c) 화면 내 복사, (d) 타일 캐시 참조 네 가지 메시지를 두는 것이 RDP와 같은 구성이다. Progressive의 "거칠게 먼저, 나중에 선명하게"는 JPEG 타일에서는 저화질 즉시 전송 후 정지 시 고화질 재전송으로 흉내 낼 수 있다.

#### 3-2. "Remote Desktop Protocol (RDP) 10 AVC/H.264 improvements in Windows 10 and Windows Server 2016 Technical Preview" — Microsoft 블로그 (2016-01-11, Tech Community 재게시 2018) **[전문]**
- URL: https://techcommunity.microsoft.com/t5/microsoft-security-and/remote-desktop-protocol-rdp-10-avc-h-264-improvements-in-windows/ba-p/249588
- 내용
  - RDP 8.1은 혼합 방식이었다: 이미지는 AVC/H.264, 텍스트는 독자 코덱 — [Microsoft RDP 10 blog](https://techcommunity.microsoft.com/t5/microsoft-security-and/remote-desktop-protocol-rdp-10-avc-h-264-improvements-in-windows/ba-p/249588)
  - 일반적인 4:2:0 H.264는 색차 손실 때문에 텍스트 주변에 halo가 생긴다. AVC 444 모드는 4:2:0 하드웨어 인코더·디코더로 4:4:4 품질 텍스트를 얻는 것이 목적 — [Microsoft RDP 10 blog](https://techcommunity.microsoft.com/t5/microsoft-security-and/remote-desktop-protocol-rdp-10-avc-h-264-improvements-in-windows/ba-p/249588)
  - 유일한 성능 수치: 1440p에서 "표준 하드웨어로 최대 50fps를 일관되게" 달성 — [Microsoft RDP 10 blog](https://techcommunity.microsoft.com/t5/microsoft-security-and/remote-desktop-protocol-rdp-10-avc-h-264-improvements-in-windows/ba-p/249588)
- 한계: 벤더 주장. 측정 장비, 비트레이트, 워크로드가 전혀 제시되지 않았다. 이 글은 두 개의 4:2:0 스트림을 합치는 메커니즘을 설명하지 않는다(그 구조는 [RFX_AVC444_BITMAP_STREAM](https://msdn.microsoft.com/en-us/library/3b337b87-f478-4786-a63b-97794aa72075) 규격에 있으나 검색 요약만 확인).
- 설계 시사점(추론): JPEG도 4:2:0 서브샘플링을 쓰면 색 있는 텍스트가 번진다. 텍스트성 타일을 JPEG로 보낼 수밖에 없다면 4:4:4를 써야 한다는 근거로 쓸 수 있다.

#### 3-3. "Remote Desktop Protocol (RDP) bandwidth requirements" / 현재 제목 "Direct Stream bandwidth requirements Azure Virtual Desktop" — Microsoft Learn (문서 갱신일 2026-11-17) **[전문]**
- URL: https://learn.microsoft.com/azure/virtual-desktop/rdp-bandwidth
- 내용
  - 1080p 비압축 화면은 약 8MB이고 30Hz로 보내려면 약 237Mbps가 필요하다고 설명 — [Microsoft Learn](https://learn.microsoft.com/azure/virtual-desktop/rdp-bandwidth)
  - 데이터 절감 기법으로 프레임률 최적화, 화면 콘텐츠 분류, 콘텐츠별 코덱, progressive 이미지 인코딩, 클라이언트 측 캐시를 나열 — [Microsoft Learn](https://learn.microsoft.com/azure/virtual-desktop/rdp-bandwidth)
  - "화면의 바뀐 부분만 전송한다. 보이는 갱신이 없으면 아무것도 보내지 않는다." 텍스트·UI·단색 영역이 가장 적게 쓰고 자연 이미지가 가장 많이 쓴다. 클라이언트 창이 최소화되면 그래픽 갱신을 보내지 않는다 — [Microsoft Learn](https://learn.microsoft.com/azure/virtual-desktop/rdp-bandwidth)
  - 시나리오별 대역폭(단일 1920x1080 모니터; 기본 모드 / H.264 AVC 444 모드)
    - Idle: 0.3Kbps / 0.3Kbps
    - Word: 100–150Kbps / 200–300Kbps
    - Excel: 150–200Kbps / 400–500Kbps
    - PowerPoint: 4–4.5Mbps / 1.6–1.8Mbps
    - 웹 브라우징(이미지 많은 사이트, 스크롤): 6–6.5Mbps / 0.9–1Mbps
    - 이미지 갤러리: 3.3–3.6Mbps / 0.7–0.8Mbps
    - 화면 절반 30fps 비디오: 8.5–9.5Mbps / 2.5–2.8Mbps
    - 전체화면 30fps 비디오: 7.5–8.5Mbps / 2.5–3.1Mbps
    — [Microsoft Learn](https://learn.microsoft.com/azure/virtual-desktop/rdp-bandwidth)
- 한계: 벤더의 가이드 수치. 측정 방법, 하드웨어, 화질 설정, 표본 수가 공개되지 않았다. 1080p 단일 모니터 한정.
- 설계 시사점(추론): 이 표는 "콘텐츠별 코덱(기본 모드)"과 "전면 비디오 코덱(AVC 444)"의 교차점을 보여 주는 드문 공개 수치이다. 텍스트 작업(Word, Excel)은 영역별 코덱 방식이 약 2~2.5배 적게 쓰고, 이미지·스크롤·비디오는 비디오 코덱이 약 3~6배 적게 쓴다. 타일 JPEG 방식은 프레임 간 예측이 없어 스크롤·비디오에서 기본 모드와 같은 쪽(수 Mbps)에 놓일 가능성이 높다. 1080p에서 목표 대역폭을 잡을 때 "유휴 약 0, 문서 작업 수백 Kbps, 스크롤·영상 수 Mbps"를 현실적 기준선으로 삼을 수 있다.

#### 3-4. "Spice for Newbies" — SPICE project 문서 **[전문(HTML을 텍스트로 변환)]**
- URL: https://www.spice-space.org/spice-for-newbies.html (freedesktop 사본 https://people.freedesktop.org/~teuf/spice-doc/html/ch01s02.html 는 403으로 **못 엶**)
- 내용
  - 서버는 그래픽 명령 트리를 유지하고, 다른 명령에 가려진 명령을 버려 전송을 줄인다. 이 트리는 비디오 스트림 감지에도 쓰인다 — [Spice for Newbies](https://www.spice-space.org/spice-for-newbies.html)
  - 이미지 압축: Quic(SFALIC 기반 자체 무손실), LZ(LZSS를 이미지에 맞춘 것), GLZ(이미지 간 반복 패턴을 쓰는 히스토리 기반 전역 사전 LZ; WAN에서 중요). Quic·LZ는 이미지마다 독립 인코딩 — [Spice for Newbies](https://www.spice-space.org/spice-for-newbies.html)
  - 자동 모드는 이미지마다 LZ/GLZ와 Quic 중 하나를 휴리스틱으로 고른다. "인공적 이미지는 LZ/GLZ, 실사 이미지는 Quic이 더 잘 압축한다" — [Spice for Newbies](https://www.spice-space.org/spice-for-newbies.html)
  - 이미지는 기본적으로 무손실로 보내지만, **높은 빈도로 갱신되는 영역**을 휴리스틱으로 비디오 영역으로 식별해 손실 M-JPEG 스트림으로 보낸다. 갱신된 텍스트 영역을 비디오로 오인하면 화질이 나빠질 수 있다고 문서가 직접 경고 — [Spice for Newbies](https://www.spice-space.org/spice-for-newbies.html)
  - 캐시: 픽스맵·팔레트·커서를 클라이언트에 캐시. 이미지마다 고유 id와 cache hint가 오고, 서버가 클라이언트 캐시 내용을 정확히 알며 추가·제거를 결정. 공간 부족 시 LRU로 제거하고 invalidate 명령을 보냄. 캐시 크기는 클라이언트가 정해 초기화 메시지로 알림 — [Spice for Newbies](https://www.spice-space.org/spice-for-newbies.html)
  - WAN 최적화: 초기 ping으로 지연·대역폭을 재서 임계보다 나쁘면 색 깊이 축소, 애니메이션·배경화면 끄기, 이미지를 "lossless jpeg and zlib-glz"로 압축한다고 적혀 있다(원문 표기 그대로임. 바로 뒤에 "다른 연산에 필요하면 무손실 인코딩으로 다시 보낸다"는 문장이 이어지므로 실제로는 손실 JPEG를 뜻하는 오기일 가능성이 있다는 것은 조사자의 추정) — [Spice for Newbies](https://www.spice-space.org/spice-for-newbies.html)
- 한계: 구조 설명 문서로 **측정 수치가 전혀 없다**. 사전 크기, 스트림 감지 임계값도 이 문서에는 없다. LZ4 옵션은 이 문서에 나오지 않으며, 버전에 따라 지원 여부가 다르다는 것은 Red Hat Bugzilla 검색 요약으로만 확인([Bug 1460191](https://bugzilla.redhat.com/show_bug.cgi?id=1460191)).
- 설계 시사점(추론): (a) "갱신 빈도가 높은 영역 = 비디오"라는 SPICE의 휴리스틱은 타일 방식에 그대로 옮길 수 있다. 타일별로 최근 N프레임 중 변경 횟수를 세어 임계를 넘으면 저화질 JPEG로, 정지하면 고화질(또는 무손실)로 다시 보낸다. (b) 오분류(타이핑 중인 텍스트를 비디오로 판단) 위험은 SPICE 문서가 인정한 실제 문제이므로 색 수 검사와 함께 써야 한다. (c) 서버가 클라이언트 캐시 상태를 정확히 추적하는 동기식 캐시는 타일 해시 캐시 설계의 참고 모델이다.

### Inferences
- RDP 기본 모드, SPICE, TurboVNC 세 계열이 독립적으로 같은 구조(변경 영역 + 콘텐츠 분류 + 종류별 코덱)에 도달했다. "모든 타일 JPEG" 단일 코덱 설계는 이 계열들이 초기에 거쳐 간 단계에 해당한다.
- 64x64가 RemoteFX의 타일 크기라는 점은 FreeRDP 구현이 64픽셀 단위 격자를 쓴다는 검색 요약([FreeRDP progressive.c](https://git.stg.centos.org/source-git/freerdp/blob/1c2678d2c7121bd8f1b51c4947283a9d16fe0ccc/f/libfreerdp/codec/progressive.c))과 부합하지만, 규격 본문에서 직접 확인하지는 못했다.

### Gaps
- RemoteFX / RemoteFX Progressive의 압축률·CPU·지연을 통제 조건에서 측정한 논문이나 Microsoft 공식 수치는 찾지 못했다.
- AVC 444와 기본 모드의 화질(PSNR/SSIM) 비교, 인코딩 지연 수치는 찾지 못했다. 제3자 블로그의 "AVC 444가 비디오에서 약 10% 더 쓴다"는 주장([msandbu.org](https://msandbu.org/windows-server-2016-and-introducing-avc-444-mode/))은 검색 요약만 보았고 Microsoft 표(비디오에서 AVC 444가 훨씬 적음)와 방향이 **상충**한다. 측정 조건이 달라 어느 쪽이 옳다고 단정할 수 없다.
- SPICE의 Quic/GLZ/LZ4 압축률·속도 비교 측정 자료는 찾지 못했다.
- [MS-RDPRFX]의 타일 크기·DWT·RLGR 세부는 이번에 읽지 못했다.

---

## 4. 타일 크기, 타일/글리프 캐시, 콘텐츠 분류, 이동·스크롤 감지에 대해 무엇이 발표되어 있고 측정된 이득은?

### Takeaway
타일 크기를 직접 변수로 삼아 측정한 공개 연구는 찾지 못했다. 간접 증거는 "너무 작은 조각은 헤더·팔레트 오버헤드와 CPU 비용 때문에 손해"(TurboVNC 보고서)와 "캐시는 낮은 대역폭에서만 이득, 높은 대역폭에서는 손해"(Yang et al.) 두 가지이다.

### Cited Findings
- **타일/조각 크기**: 표준 RFB에서 Hextile·TRLE는 16x16, ZRLE는 64x64 타일을 쓴다 — [RFC 6143](https://www.rfc-editor.org/rfc/rfc6143.txt)
- TightVNC 압축 레벨 0·1의 작은 subrectangle(최대 512, 2048픽셀)은 "엄청난 망·CPU 오버헤드"를 냈고, JPEG에는 헤더 오버헤드를 숨길 큰 subrectangle이 중요하다. TurboVNC는 최대 65,536픽셀을 사용 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
- TigerVNC 1.1은 1024픽셀 미만이거나 한 변이 8 미만인 subrectangle에는 JPEG를 쓰지 않았다. 개선판은 최대 65,536픽셀, 최대 폭 2048로 통일 — [turbototiger](https://turbovnc.org/pmwiki/uploads/About/turbototiger.pdf)
- 작은 subrectangle이 유리한 경우도 있다: 2000색 영역과 20색 영역이 붙어 있으면 따로 나눠 하나는 raw, 하나는 인덱스로 보내는 편이 효율적 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
- **콘텐츠 분류**: Tight 계열은 색 수 세기로 단색 / 2색 / 256색 이하 / 그 이상을 나눈다. TurboVNC는 smoothness 검사를 버리고 색 수 임계만으로 JPEG 여부를 정해 속도와 압축을 모두 개선했다 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
- SPICE는 이미지 속성 휴리스틱으로 인공 이미지(LZ/GLZ)와 실사 이미지(Quic)를 나누고, 갱신 빈도로 비디오 영역을 식별한다 — [Spice for Newbies](https://www.spice-space.org/spice-for-newbies.html)
- RDP에서 텍스트만 보낼 때 전송량은 이미지+텍스트의 5% 미만이었다(RDP, 2002년 측정) — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
- **캐시**: ICA 메모리 캐시(8MB)는 성능 저하 없이 전송량을 약 절반으로 줄였다. 디스크 캐시(39MB, 캐시 대상 최소 8KB 비트맵)는 1회차 77%, 2회차 48%로 전송량을 줄였지만 100Mbps에서 지연이 44% 늘었고 768Kbps 미만에서만 이득이었다. RDP 캐시는 차이가 거의 없었다 — [Yang et al. 2002](https://usenix.org/legacy/event/usenix02/full_papers/yang/yang_html/)
- 자연 이미지가 대역폭의 최대 기여자이지만 클라이언트 측 캐시가 이를 줄여 준다(정성적 서술) — [Microsoft Learn](https://learn.microsoft.com/azure/virtual-desktop/rdp-bandwidth)
- VNC 원 논문은 같은 문자의 반복 출현을 첫 출현 참조로 인코딩하는 캐시 방식의 가능성을 언급한다(구현·측정 아님) — [VNC 1998](https://www.cl.cam.ac.uk/research/dtg/attarchive/pub/docs/att/tr.98.1.pdf)
- **이동/스크롤 감지**: CopyRect는 좌표만 보내며 창 이동과 스크롤이 주 용도 — [RFC 6143](https://www.rfc-editor.org/rfc/rfc6143.txt). THINC의 COPY도 스크롤과 불투명 창 이동을 화면 데이터 재전송 없이 가속한다 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf). RDP는 SURFACE_TO_SURFACE blit을 갖는다 — [MS-RDPEGFX 1.3](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rdpegfx/5229ee1e-1cb4-4178-9739-a36f1258b685)
- Sun Ray는 THINC와 비슷한 저수준 프로토콜을 쓰지만 오프스크린 그리기의 의미 정보를 잃어 픽셀 데이터에서 명령을 역추정해야 했고, 그 차이로 THINC가 LAN 22%, WAN 16% 빨랐다 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
- 웹 브라우징(스크롤 포함)에서 RDP 기본 모드는 6–6.5Mbps, AVC 444 모드는 0.9–1Mbps — [Microsoft Learn](https://learn.microsoft.com/azure/virtual-desktop/rdp-bandwidth)

### Inferences
- 64x64 타일(4,096픽셀)은 TigerVNC의 JPEG 하한(1,024픽셀)보다는 크지만 TurboVNC가 권하는 크기(최대 65,536픽셀)보다 훨씬 작다. **변경 감지 격자는 64x64(또는 더 작게)로 두되, 인코딩 단위는 인접 변경 타일을 병합한 사각형**으로 분리하는 것이 문헌과 맞는 구성이다. 이것은 추론이며 타일 크기별 실측은 직접 해야 한다.
- 프레임버퍼를 긁는 방식에서는 스크롤이 "화면 대부분의 타일 변경"으로 보인다. 위 Microsoft 표의 웹 브라우징 수치 차이(약 6배)는 프레임 간 움직임 보상이 없을 때 스크롤 비용이 얼마나 큰지에 대한 간접 증거이다. 세로 이동량 추정 후 복사 명령을 보내는 스크롤 감지는 타일 JPEG 설계에서 효과가 가장 클 후보이다.
- 타일 해시 캐시는 2002년 결과로 보면 "메모리 캐시는 안전, 디스크 캐시는 저대역폭에서만"이다. 오늘날 해시 계산은 훨씬 싸므로 손해 구간은 줄었겠지만 확인된 수치는 없다.

### Gaps
- 타일 크기(16/32/64/128)를 바꿔 가며 압축률·CPU·지연을 잰 논문이나 보고서는 찾지 못했다.
- 글리프 캐시의 이득을 따로 측정한 자료는 찾지 못했다(RDP에 글리프 캐시가 있다는 것은 조사자의 기억일 뿐 이번에 출처를 확인하지 않았다).
- CopyRect/스크롤 감지를 켰을 때와 껐을 때의 대역폭 차이를 직접 잰 공개 수치는 찾지 못했다.
- 프레임버퍼 diff에서 스크롤을 감지하는 알고리즘(x11vnc의 scroll detection 등)에 대한 측정 자료는 조사하지 못했다.

---

## 5. 혼합 방식(텍스트는 무손실 + 움직임 영역은 손실 비디오)에 대한 논문과 수치는?

### Takeaway
혼합 방식은 제품(RDP 8.1 혼합 모드, SPICE, Citrix Thinwire)과 특허에 널리 구현되어 있으나, 이번 조사에서 통제된 수치를 제시하는 **학술 논문은 직접 읽지 못했다**. 쓸 수 있는 정량 근거는 Microsoft의 시나리오별 대역폭 표와 TurboVNC 보고서의 "순수 JPEG 대 팔레트+JPEG 혼합" 비교이다.

### Cited Findings
- TurboVNC 0.4(거의 순수 JPEG)를 0.5(팔레트 임계 24 + zlib 1 + JPEG 혼합)로 바꾼 결과, 압축비는 모든 데이터셋에서 0.4보다 좋아졌고 속도는 Pro/E(16% 느림)를 빼고 모두 빨라졌다 — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
- 순수 JPEG는 웹·텍스트 세션에서 팔레트 방식보다 훨씬 크다(slashdot-24: 88.38 대 7.812) — [tighttoturbo](https://turbovnc.org/pmwiki/uploads/About/tighttoturbo.pdf)
- RDP 8.1은 이미지에 H.264, 텍스트에 독자 코덱을 쓰는 혼합 모드였고, RDP 10은 전체를 H.264 4:4:4로 보내는 AVC 444를 추가했다 — [Microsoft RDP 10 blog](https://techcommunity.microsoft.com/t5/microsoft-security-and/remote-desktop-protocol-rdp-10-avc-h-264-improvements-in-windows/ba-p/249588)
- 1080p에서 영역별 코덱(기본 모드) 대 AVC 444: Word 100–150 대 200–300Kbps, Excel 150–200 대 400–500Kbps, 웹 6–6.5 대 0.9–1Mbps, 전체화면 비디오 7.5–8.5 대 2.5–3.1Mbps — [Microsoft Learn](https://learn.microsoft.com/azure/virtual-desktop/rdp-bandwidth)
- SPICE는 기본 무손실 + 고빈도 갱신 영역만 M-JPEG로 보내며, 텍스트를 비디오로 오인하는 경우의 화질 저하를 문서에서 인정한다 — [Spice for Newbies](https://www.spice-space.org/spice-for-newbies.html)
- 비디오를 일반 갱신과 구분하지 못한 시스템들은 2005년 측정에서 A/V 품질이 2~12% 수준까지 떨어졌다 — [THINC](https://www.cs.columbia.edu/~nieh/pubs/sosp2005_fordist.pdf)
- (요약만 확인) Citrix Thinwire 문서는 움직임이 있는 곳에만 H.264/H.265를 쓰고 활동이 멈추면 무손실로 수렴하는 "Build to lossless"를 설명한다고 검색 요약에 나온다 — [Citrix Thinwire docs](https://docs.citrix.com/en-us/citrix-virtual-apps-desktops/2203-ltsr/graphics/thinwire)
- (요약만 확인) 특허 US 9578336은 움직임 벡터 검사로 움직임 영역은 H.264, 정적 콘텐츠는 무손실로 가르는 구성을, US 8687702는 대부분 H.264 + 텍스트 등 고화질 영역 무손실 구성을 기술한다. 대역폭 측정치는 검색 결과에 없었다 — [US 9578336](https://patents.google.com/patent/US9578336), [US 8687702](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/8687702)
- (요약만 확인) NVIDIA vGPU 백서가 비트맵 원격 방식과 비디오 코덱 방식, 텍스트에서의 색차 서브샘플링 문제를 비교한다고 검색 요약에 나온다 — [NVIDIA whitepaper](https://www.Nvidia.com/content/dam/en-zz/Solutions/design-visualization/solutions/resources/documents1/NVIDIA-vgpu-choosing-the-right-remoting-protocol-whitepaper.pdf)

### Inferences
- 문서 작업 위주의 모니터링이면 "타일 분류 + 팔레트/무손실 + JPEG" 혼합이 유리하고, 스크롤·영상이 많으면 프레임 간 예측이 있는 비디오 코덱이 3~6배 유리하다는 것이 Microsoft 표에서 읽힌다. 브라우저 뷰어에서는 WebCodecs로 H.264를 디코딩할 수 있으므로, 고빈도 변경 영역만 비디오 스트림으로 넘기는 2단계 확장이 장기적으로 타당해 보인다. 단, 이 조합을 직접 측정한 자료는 없다.
- 1단계로는 JPEG만으로도 "움직이는 동안 저화질, 멈추면 고화질 재전송"(Citrix의 build-to-lossless, RDP Progressive와 같은 발상)을 구현할 수 있다.

### Gaps
- 텍스트 블록 무손실 + 영상 블록 손실 구성의 비트레이트 절감률을 보고하는 학술 논문(예: 화면 콘텐츠 블록 분류, HEVC-SCC 계열)은 검색에 걸리지 않았거나 열어 보지 못했다. arXiv의 화면 콘텐츠 무손실 압축 논문([2305.05996](https://arxiv.org/pdf/2305.05996), [2212.01122](https://arxiv.org/pdf/2212.01122))은 검색 요약만 보았고 원격 데스크톱 측정이 아니다.
- Citrix, NVIDIA, 특허 문서는 본문을 열지 않아 수치를 확인하지 못했다.
- 2015년 이후 하드웨어에서 타일 JPEG 방식과 H.264/AV1 화면 스트리밍을 같은 워크로드로 비교한 독립 벤치마크는 찾지 못했다.
