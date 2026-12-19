/** 시안용 가짜 캡처 이미지(SVG data URL)를 만든다. */
export type CaptureKind = 'dash' | 'table' | 'term' | 'chart' | 'doc';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function bars(x: number, y: number, n: number, w: number, gap: number, color: string) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const ww = Math.round(w * (0.5 + ((i * 37) % 50) / 100));
    s += `<rect x="${x}" y="${y + i * gap}" width="${ww}" height="12" rx="6" fill="${color}"/>`;
  }
  return s;
}

export function capture(label: string, hue: number, kind: CaptureKind): string {
  const a = `hsl(${hue},55%,42%)`;
  const soft = `hsl(${hue},60%,95%)`;
  const mid = `hsl(${hue},45%,78%)`;
  const line = '#e5e8eb';
  const gray = '#c9cfd6';
  let b = '';

  switch (kind) {
    case 'dash': {
      b += `<rect x="0" y="48" width="220" height="702" fill="#f7f8fa"/>` + bars(28, 92, 9, 150, 44, gray);
      const nums = ['128건', '42%', '7분', '96%'];
      for (let i = 0; i < 4; i++) {
        const x = 250 + i * 232;
        b += `<rect x="${x}" y="80" width="212" height="112" rx="12" fill="${i === 0 ? soft : '#fff'}" stroke="${line}"/>`;
        b += `<rect x="${x + 20}" y="104" width="90" height="10" rx="5" fill="${gray}"/>`;
        b += `<text x="${x + 20}" y="168" font-family="sans-serif" font-size="34" font-weight="700" fill="${i === 0 ? a : '#333d4b'}">${nums[i]}</text>`;
      }
      b += `<rect x="250" y="216" width="908" height="496" rx="12" fill="#fff" stroke="${line}"/>`;
      for (let i = 0; i < 12; i++) {
        const h = 60 + ((i * 53 + hue) % 300);
        b += `<rect x="${292 + i * 72}" y="${676 - h}" width="40" height="${h}" rx="6" fill="${i % 3 === 0 ? a : mid}"/>`;
      }
      break;
    }
    case 'table': {
      b += `<rect x="40" y="80" width="1120" height="52" rx="8" fill="${soft}"/>`;
      for (let c = 0; c < 5; c++) b += `<rect x="${64 + c * 220}" y="100" width="${80 + (c % 2) * 30}" height="12" rx="6" fill="${a}"/>`;
      for (let r = 0; r < 10; r++) {
        const y = 150 + r * 56;
        b += `<rect x="40" y="${y + 50}" width="1120" height="1" fill="${line}"/>`;
        for (let c = 0; c < 4; c++) {
          b += `<rect x="${64 + c * 220}" y="${y + 18}" width="${60 + ((r * 31 + c * 17) % 110)}" height="12" rx="6" fill="${gray}"/>`;
        }
        const ok = (r + hue) % 4 !== 0;
        b += `<rect x="944" y="${y + 12}" width="84" height="26" rx="13" fill="${ok ? soft : '#fff0f0'}"/>`;
        b += `<rect x="964" y="${y + 21}" width="44" height="8" rx="4" fill="${ok ? a : '#e5484d'}"/>`;
      }
      break;
    }
    case 'term': {
      b += `<rect x="0" y="48" width="1200" height="702" fill="#1d2330"/>`;
      const colors = ['#8fd18f', '#e6edf3', '#7aa2f7', '#e6edf3', '#e0af68', '#e6edf3'];
      for (let i = 0; i < 14; i++) {
        const y = 86 + i * 44;
        b += `<text x="40" y="${y + 11}" font-family="monospace" font-size="18" fill="${mid}">$</text>`;
        b += `<rect x="66" y="${y}" width="${120 + ((i * 71 + hue) % 640)}" height="12" rx="3" fill="${colors[i % colors.length]}" opacity="0.85"/>`;
      }
      break;
    }
    case 'chart': {
      b += `<rect x="40" y="80" width="1120" height="630" rx="12" fill="#fff" stroke="${line}"/>`;
      for (let i = 0; i < 6; i++) b += `<rect x="90" y="${140 + i * 96}" width="1020" height="1" fill="${line}"/>`;
      let p1 = '';
      let p2 = '';
      for (let i = 0; i <= 12; i++) {
        const x = 90 + i * 85;
        const y1 = 600 - i * 30 - ((i * 47 + hue) % 70);
        const y2 = 560 - ((i * 29 + hue) % 120);
        p1 += `${i ? 'L' : 'M'}${x},${y1} `;
        p2 += `${i ? 'L' : 'M'}${x},${y2} `;
      }
      b += `<path d="${p2}" fill="none" stroke="${gray}" stroke-width="4"/>`;
      b += `<path d="${p1}" fill="none" stroke="${a}" stroke-width="6" stroke-linejoin="round"/>`;
      break;
    }
    case 'doc': {
      b += `<rect x="0" y="48" width="1200" height="702" fill="#f7f8fa"/>`;
      b += `<rect x="240" y="80" width="720" height="640" rx="8" fill="#fff" stroke="${line}"/>`;
      b += `<rect x="296" y="128" width="380" height="22" rx="8" fill="#333d4b"/>`;
      b += bars(296, 184, 5, 600, 30, gray);
      b += `<rect x="296" y="350" width="220" height="16" rx="8" fill="${a}"/>`;
      b += bars(296, 390, 4, 600, 30, gray);
      b += `<rect x="296" y="530" width="608" height="140" rx="8" fill="${soft}"/>`;
      b += bars(320, 556, 3, 420, 34, mid);
      break;
    }
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 750" width="1200" height="750">` +
    `<rect width="1200" height="750" fill="#fff"/>${b}` +
    `<rect width="1200" height="48" fill="#eef0f3"/>` +
    `<circle cx="26" cy="24" r="6" fill="#ff6b6b"/><circle cx="46" cy="24" r="6" fill="#ffd43b"/><circle cx="66" cy="24" r="6" fill="#51cf66"/>` +
    `<text x="92" y="30" font-family="sans-serif" font-size="16" fill="#4e5968">${esc(label)}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
