# 로그 분석기 (Electron)

Apache Access / Error / SSL Request / Tomcat 로그 분석 데스크탑 앱

## 빠른 시작

### 1. Node.js 설치 확인
```bash
node -v   # v18 이상 권장
npm -v
```

### 2. 의존성 설치
```bash
npm install
```

### 3. 실행
```bash
npm start
```

### 4. 개발 모드 (DevTools 포함)
```bash
npm run dev
```

---

## 배포 파일 빌드

```bash
# Windows (.exe 설치파일)
npm run build:win

# macOS (.dmg)
npm run build:mac

# Linux (.AppImage)
npm run build:linux
```

빌드 결과는 `dist/` 폴더에 생성됩니다.

---

## 파일 구조

```
log-analyzer/
├── main.js              ← Main Process: 파일 스트리밍 파서, IPC
├── preload.js           ← 보안 브리지 (contextBridge)
├── package.json
├── renderer/
│   ├── index.html       ← UI
│   ├── app.js           ← Renderer 로직 (필터, 렌더링)
│   └── virtualScroll.js ← 가상 스크롤 (대용량 DOM 최적화)
└── workers/
    └── sessionWorker.js ← Web Worker: 세션 분석 백그라운드 계산
```

---

## 주요 기능

- **스트리밍 파서**: 파일 전체를 메모리에 올리지 않고 2000줄 단위 청크로 처리
- **가상 스크롤**: 수십만 건도 화면에 보이는 행만 DOM 생성 → 부드러운 스크롤
- **Web Worker 세션 분석**: UI 멈춤 없이 백그라운드에서 동시 접속자 계산
- **진행률 표시**: 대용량 파일 로딩 시 % 진행바
- **다중 파일**: 여러 로그 파일 동시 열기 및 병합 분석
- **시간 필터**: 날짜/시간 범위 지정, 빠른 선택 버튼
- **CSV 내보내기**

---

## 지원 로그 형식

| 형식 | 예시 |
|------|------|
| Apache Access | `127.0.0.1 - - [01/Mar/2026:09:00:00 +0900] "GET / HTTP/1.1" 200 1234` |
| Apache Error | `[Mon Jan 02 10:30:00.123 2026] [ssl:error] [pid 1234] ...` |
| SSL Request (TLS 포함) | `[01/Mar/2026:09:00:00 +0900] 1.2.3.4 TLSv1.3 CIPHER "GET /path HTTP/1.1" 200 1234` |
| SSL Request (TLS 없음) | `[01/Mar/2026:09:00:00 +0900] 1.2.3.4 - ECDHE-RSA-AES256-GCM-SHA384 "POST http://..." 1234` |
| Tomcat | `2026-03-01 09:00:00,123 INFO [thread] logger - message` |
