/**
 * sessionWorker.js
 * 세션 분석을 메인 스레드와 분리해 백그라운드에서 계산합니다.
 * UI가 멈추지 않습니다.
 *
 * 사용법 (renderer/app.js에서):
 *   const worker = new Worker('../workers/sessionWorker.js');
 *   worker.postMessage({ rows, timeoutMin, bucketMin, identMode, excludeBot });
 *   worker.onmessage = ({ data }) => { /* data = 분석 결과 *\/ };
 */

const BOT_PATTERN = /bot|crawl|spider|slurp|wget|curl|python|java|go-http/i;

function simpleHash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return (h >>> 0).toString(16).padStart(8, '0');
}

self.onmessage = function ({ data }) {
  const { rows, timeoutMin, bucketMin, identMode, excludeBot } = data;

  // 봇 필터
  let filtered = rows.filter(r => r.ip && r.ip !== '-' && r.ts);
  if (excludeBot) filtered = filtered.filter(r => !BOT_PATTERN.test(r.url || ''));

  if (!filtered.length) {
    self.postMessage({ error: 'no_data' });
    return;
  }

  // 식별자 결정
  const getIdent = r => {
    const ip = r.ip || 'unknown';
    const cipher = r.cipher || r.tlsVersion || '';
    if (identMode === 'ip')       return ip;
    if (identMode === 'ip_cipher') return cipher ? ip + '|' + cipher : ip;
    return 'user-' + simpleHash(ip);
  };

  // IP별 타임스탬프 수집
  const ipTimes = {};
  filtered.forEach(r => {
    const id = getIdent(r);
    if (!ipTimes[id]) ipTimes[id] = [];
    ipTimes[id].push(r.ts);
  });

  // 전체 범위
  let minTs = Infinity, maxTs = -Infinity;
  filtered.forEach(r => {
    if (r.ts < minTs) minTs = r.ts;
    if (r.ts > maxTs) maxTs = r.ts;
  });

  // 집계 단위 자동 조정
  const MAX_BUCKETS = 300;
  let displayMs = bucketMin * 60000;
  let numBuckets = Math.max(1, Math.ceil((maxTs - minTs + displayMs) / displayMs));
  let autoAdjusted = false;
  if (numBuckets > MAX_BUCKETS) {
    autoAdjusted = true;
    for (const m of [5, 10, 30, 60, 120, 360, 720, 1440]) {
      displayMs  = m * 60000;
      numBuckets = Math.max(1, Math.ceil((maxTs - minTs + displayMs) / displayMs));
      if (numBuckets <= MAX_BUCKETS) break;
    }
    if (numBuckets > MAX_BUCKETS) {
      displayMs  = Math.ceil((maxTs - minTs) / MAX_BUCKETS);
      numBuckets = MAX_BUCKETS;
    }
  }

  // IP별 세션 구간 계산
  const ipSessions = {};
  Object.entries(ipTimes).forEach(([ip, times]) => {
    const sorted = [...times].sort((a, b) => a - b);
    const sessions = [];
    let sS = sorted[0], sE = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sE <= timeoutMin * 60000) {
        sE = sorted[i];
      } else {
        sessions.push({ start: sS, end: sE + timeoutMin * 60000 });
        sS = sorted[i]; sE = sorted[i];
      }
    }
    sessions.push({ start: sS, end: sE + timeoutMin * 60000 });
    ipSessions[ip] = sessions;
  });

  // 버킷별 동시 접속 카운트
  const bucketCounts = Array.from({ length: numBuckets }, (_, bi) => {
    const bS = minTs + bi * displayMs, bE = bS + displayMs;
    let cnt = 0;
    Object.values(ipSessions).forEach(ss => {
      if (ss.some(s => s.start < bE && s.end > bS)) cnt++;
    });
    return cnt;
  });

  const maxConcurrent = bucketCounts.reduce((a, b) => a > b ? a : b, 1);
  const avgConcurrent = (bucketCounts.reduce((a, b) => a + b, 0) / bucketCounts.length).toFixed(1);
  const totalIPs      = Object.keys(ipSessions).length;
  const totalSessions = Object.values(ipSessions).reduce((a, b) => a + b.length, 0);

  // IP별 통계 (상위 20)
  const ipStats = Object.entries(ipSessions).map(([ident, ss]) => {
    const ts = ipTimes[ident];
    let tMin = ts[0], tMax = ts[0];
    ts.forEach(t => { if (t < tMin) tMin = t; if (t > tMax) tMax = t; });
    return { ip: ident, sessions: ss.length, reqCount: ts.length, firstSeen: tMin, lastSeen: tMax };
  }).sort((a, b) => b.reqCount - a.reqCount).slice(0, 20);

  self.postMessage({
    bucketCounts,
    maxConcurrent,
    avgConcurrent,
    totalIPs,
    totalSessions,
    ipStats,
    minTs,
    maxTs,
    displayMs,
    autoAdjusted,
    bucketMin,
  });
};