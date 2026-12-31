/* 스토어핏 AI 도면 인식 정확도 시험 (관리자용) — 주소 끝에 ?bench=1 을 붙이면 열림
   - 정답을 아는 시험용 도면 8장을 화면에서 직접 그려(파일 없음), 실제 서비스와 같은 지시문·같은 AI 경로(space-ai)로 보낸다
   - AI가 읽은 가로·세로·면적·방 위치를 정답과 비교해 오차를 표로 보여 주고, 결과는 이 브라우저에 남겨 다음 시험과 비교한다
   - 로그인해야 쓸 수 있고, 한 번 돌리면 AI를 8번 부른다 (약 1천 원 이하) */
(function () {
  const A = window.__sfAI;
  if (!A) return;
  const { askAI, parseAI, aiPrompt, CONCEPTS } = A;
  const PLANS = [
    { id: "cafe", name: "카페 · 직사각형", concept: "cafe", W: 12, D: 8, rooms: [["주방", 8.6, 0, 12, 4.2], ["화장실", 9.8, 5.6, 12, 8], ["창고", 8.6, 5.6, 9.8, 8]], dims: "full" },
    { id: "bbq", name: "고깃집 · 방 4개", concept: "bbq", W: 15.4, D: 9.6, rooms: [["주방", 0, 0, 4.8, 4.2], ["룸1", 11.2, 0, 15.4, 3.6], ["화장실", 0, 7.2, 2.6, 9.6], ["창고", 2.6, 7.2, 4.8, 9.6]], dims: "full" },
    { id: "conv", name: "편의점 · 창고 1개", concept: "conv", W: 9.2, D: 6.8, rooms: [["창고", 6.6, 0, 9.2, 2.8]], dims: "full" },
    { id: "lshape", name: "ㄱ자 상가", concept: "cafe", W: 14, D: 10, outside: [[9, 6, 14, 10]], rooms: [["주방", 0, 0, 4, 3.6], ["화장실", 0, 7.8, 2.4, 10]], dims: "full" },
    { id: "apt", name: "아파트 · 방 3개", concept: "apt", W: 11.4, D: 8.2, rooms: [["안방", 0, 0, 4.2, 3.9], ["방2", 7.8, 0, 11.4, 3.3], ["방3", 7.8, 3.3, 11.4, 6.1], ["거실", 4.2, 0, 7.8, 5.2, 0], ["주방", 0, 3.9, 4.2, 8.2, 0], ["화장실", 4.2, 6.2, 6.4, 8.2], ["현관", 6.4, 6.2, 7.8, 8.2, 0]], dims: "full" },
    { id: "outer", name: "바깥 치수만 있음", concept: "cafe", W: 10.8, D: 7.2, rooms: [["주방", 7.4, 0, 10.8, 3.4], ["화장실", 8.8, 5.2, 10.8, 7.2]], dims: "outer" },
    { id: "hand", name: "손그림 실측 스케치", concept: "salon", W: 8.4, D: 6, rooms: [["창고", 6.6, 0, 8.4, 2.2], ["화장실", 6.6, 4.2, 8.4, 6]], dims: "full", hand: 1 },
    { id: "scan", name: "옆으로 돌아간 흐린 스캔", concept: "study", W: 13.2, D: 7.8, rooms: [["스터디룸", 0, 0, 3.6, 3.2], ["휴게실", 9.8, 0, 13.2, 3.2], ["화장실", 11.4, 5.6, 13.2, 7.8]], dims: "full", rotate: 1, blur: 1 },
  ];
  const KEY = "rp_space_bench";
  const fmt = (v, d = 1) => (v == null || !isFinite(v) ? "-" : (+v).toFixed(d));
  const mm = (m) => String(Math.round(m * 1000));

  /* ---------- 시험용 도면 그리기 ---------- */
  function draw(p) {
    const c = document.createElement("canvas"),
      cw = 1500,
      ch = 1100;
    c.width = cw;
    c.height = ch;
    const g = c.getContext("2d");
    const rnd = (() => {
      let s = p.id.split("").reduce((a, ch) => a + ch.charCodeAt(0), 7);
      return () => ((s = (s * 9301 + 49297) % 233280) / 233280 - 0.5);
    })();
    const J = p.hand ? 3 : 0;
    g.fillStyle = p.hand ? "#f4f1e8" : "#fff";
    g.fillRect(0, 0, cw, ch);
    const k = Math.min((cw - 360) / p.W, (ch - 360) / p.D),
      ox = 230,
      oy = 220;
    const X = (x) => ox + x * k,
      Y = (z) => oy + z * k;
    const line = (x0, y0, x1, y1, w) => {
      g.lineWidth = w;
      g.beginPath();
      if (!J) {
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
      } else {
        const n = 6;
        g.moveTo(x0 + rnd() * J, y0 + rnd() * J);
        for (let i = 1; i <= n; i++) g.lineTo(x0 + ((x1 - x0) * i) / n + rnd() * J, y0 + ((y1 - y0) * i) / n + rnd() * J);
      }
      g.stroke();
    };
    const font = (px, b) => (g.font = `${b ? 700 : 400} ${px}px ${p.hand ? '"Comic Sans MS","Nanum Pen Script",cursive' : '"Noto Sans KR","Malgun Gothic",sans-serif'}`);
    g.strokeStyle = p.hand ? "#2a3550" : "#111";
    g.fillStyle = g.strokeStyle;
    // 바깥벽 (ㄱ자면 바깥에서 뺀 칸을 따라 꺾음)
    const o = (p.outside || [])[0];
    const pts = o ? [[0, 0], [p.W, 0], [p.W, o[1]], [o[0], o[1]], [o[0], p.D], [0, p.D]] : [[0, 0], [p.W, 0], [p.W, p.D], [0, p.D]];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      line(X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), 10);
    });
    // 창 (위쪽 벽 가운데 겹선)
    g.strokeStyle = "#fff";
    line(X(p.W * 0.25), Y(0), X(p.W * 0.55), Y(0), 6);
    g.strokeStyle = p.hand ? "#2a3550" : "#111";
    line(X(p.W * 0.25), Y(0) - 4, X(p.W * 0.55), Y(0) - 4, 1.5);
    line(X(p.W * 0.25), Y(0) + 4, X(p.W * 0.55), Y(0) + 4, 1.5);
    // 출입구 (아래 벽 가운데, 문 호)
    const ex = o ? o[0] / 2 : p.W / 2;
    g.strokeStyle = "#fff";
    line(X(ex - 0.6), Y(p.D), X(ex + 0.6), Y(p.D), 12);
    g.strokeStyle = p.hand ? "#2a3550" : "#111";
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(X(ex - 0.6), Y(p.D), 1.2 * k, -Math.PI / 2, 0);
    g.stroke();
    // 방
    for (const r of p.rooms) {
      const [n, x0, z0, x1, z1, closed = 1] = r;
      if (closed) {
        [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]].forEach(([a, b, c2, d]) => {
          const onEdge = (a === 0 && c2 === 0) || (b === 0 && d === 0) || (Math.abs(a - p.W) < 1e-6 && Math.abs(c2 - p.W) < 1e-6) || (Math.abs(b - p.D) < 1e-6 && Math.abs(d - p.D) < 1e-6);
          if (!onEdge) line(X(a), Y(b), X(c2), Y(d), 5);
        });
        // 문 호 (아래쪽 벽 왼쪽, 바깥벽이면 위쪽 벽)
        const dz = Math.abs(z1 - p.D) < 1e-6 ? z0 : z1,
          dx = x0 + 0.25;
        g.strokeStyle = "#fff";
        line(X(dx), Y(dz), X(dx + 0.8), Y(dz), 7);
        g.strokeStyle = p.hand ? "#2a3550" : "#111";
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(X(dx), Y(dz), 0.8 * k, dz === z1 ? 0 : -Math.PI / 2, dz === z1 ? Math.PI / 2 : 0);
        g.stroke();
      }
      font(Math.max(16, Math.min(26, k * 0.38)), 1);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(n, X((x0 + x1) / 2), Y((z0 + z1) / 2));
    }
    font(28, 1);
    g.textAlign = "center";
    g.fillText(p.concept === "apt" ? "거실·주방" .replace("거실·주방", "") : "홀", X(o ? o[0] / 2 : p.W * 0.4), Y(p.D * 0.62));
    // 치수선
    g.lineWidth = 1;
    font(18);
    const dimH = (a, b, y, t) => {
      line(X(a), y, X(b), y, 1);
      [a, b].forEach((v) => line(X(v), y - 8, X(v), y + 8, 1));
      g.textAlign = "center";
      g.textBaseline = "bottom";
      g.fillText(t, (X(a) + X(b)) / 2, y - 4);
    };
    const dimV = (a, b, x, t) => {
      line(x, Y(a), x, Y(b), 1);
      [a, b].forEach((v) => line(x - 8, Y(v), x + 8, Y(v), 1));
      g.save();
      g.translate(x - 6, (Y(a) + Y(b)) / 2);
      g.rotate(-Math.PI / 2);
      g.textAlign = "center";
      g.textBaseline = "bottom";
      g.fillText(t, 0, 0);
      g.restore();
    };
    dimH(0, p.W, Y(0) - 110, mm(p.W));
    dimV(0, p.D, X(0) - 110, mm(p.D));
    if (p.dims === "full") {
      const xs = [...new Set([0, p.W, ...p.rooms.flatMap((r) => [r[1], r[3]]), ...(o ? [o[0]] : [])])].sort((a, b) => a - b);
      const zs = [...new Set([0, p.D, ...p.rooms.flatMap((r) => [r[2], r[4]]), ...(o ? [o[1]] : [])])].sort((a, b) => a - b);
      xs.slice(1).forEach((x, i) => dimH(xs[i], x, Y(0) - 55, mm(x - xs[i])));
      zs.slice(1).forEach((z, i) => dimV(zs[i], z, X(0) - 55, mm(z - zs[i])));
    }
    font(16);
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    g.fillText(p.hand ? "실측 메모 · 단위 mm" : "1층 평면도   S: 1/100   단위: mm", 40, ch - 36);
    let out = c;
    if (p.rotate) {
      const r = document.createElement("canvas");
      r.width = ch;
      r.height = cw;
      const rg = r.getContext("2d");
      rg.translate(ch, 0);
      rg.rotate(Math.PI / 2);
      rg.drawImage(c, 0, 0);
      out = r;
    }
    if (p.blur) {
      const s = document.createElement("canvas");
      s.width = Math.round(out.width * 0.45);
      s.height = Math.round(out.height * 0.45);
      const sg = s.getContext("2d");
      sg.filter = "blur(1.2px) contrast(0.85) brightness(1.05)";
      sg.drawImage(out, 0, 0, s.width, s.height);
      const d = sg.getImageData(0, 0, s.width, s.height);
      for (let i = 0; i < d.data.length; i += 4) {
        const n = rnd() * 28;
        d.data[i] += n;
        d.data[i + 1] += n;
        d.data[i + 2] += n;
      }
      sg.putImageData(d, 0, 0);
      out = s;
    }
    return out;
  }
  const toBlob = (c) => new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.9));

  /* ---------- 정답과 비교 ---------- */
  const norm = (s) => String(s || "").replace(/\s|[()·]/g, "").replace(/^방(\d)$/, "방$1").toLowerCase();
  function iou(a, b) {
    const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])),
      iz = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])),
      I = ix * iz,
      U = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - I;
    return U > 0 ? I / U : 0;
  }
  function score(p, d) {
    const tArea = p.W * p.D - (p.outside || []).reduce((s, o) => s + (o[2] - o[0]) * (o[3] - o[1]), 0);
    const w = +d.width_m || null,
      dep = +d.depth_m || null;
    const sw = w && dep && Math.abs(w - p.D) + Math.abs(dep - p.W) < Math.abs(w - p.W) + Math.abs(dep - p.D); // 가로·세로가 바뀌어 읽힘
    const W = sw ? dep : w,
      D = sw ? w : dep;
    const outA = (d.outside || []).reduce((s, o) => s + Math.max(0, (+o.x1_m - +o.x0_m) * (+o.z1_m - +o.z0_m)), 0);
    const aArea = W && D ? W * D - outA : +d.area_m2 || null;
    const rooms = (d.layout && d.layout.rooms) || [];
    let found = 0,
      ious = [];
    for (const r of p.rooms) {
      const m = rooms.find((x) => norm(x.name) === norm(r[0])) || rooms.find((x) => norm(x.name).includes(norm(r[0])) || norm(r[0]).includes(norm(x.name)));
      if (!m) continue;
      found++;
      let b = [+m.x0_m, +m.z0_m, +m.x1_m, +m.z1_m];
      if (sw) b = [b[1], b[0], b[3], b[2]];
      b = [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])];
      ious.push(iou([r[1], r[2], r[3], r[4]], b));
    }
    return {
      id: p.id,
      name: p.name,
      truth: [p.W, p.D, +tArea.toFixed(2)],
      ai: [W, D, aArea && +aArea.toFixed(2)],
      swapped: !!sw,
      wErr: W ? (Math.abs(W - p.W) / p.W) * 100 : null,
      dErr: D ? (Math.abs(D - p.D) / p.D) * 100 : null,
      areaErr: aArea ? ((aArea - tArea) / tArea) * 100 : null,
      rooms: [found, p.rooms.length],
      iou: ious.length ? ious.reduce((a, b) => a + b, 0) / ious.length : null,
      conf: d.confidence || "",
    };
  }
  const median = (a) => {
    const s = a.filter((x) => x != null && isFinite(x)).sort((x, y) => x - y);
    return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
  };
  function summary(rows) {
    const ok = rows.filter((r) => !r.error);
    const ae = ok.map((r) => (r.areaErr == null ? null : Math.abs(r.areaErr)));
    const f = ok.reduce((s, r) => s + r.rooms[0], 0),
      t = rows.reduce((s, r) => s + (r.rooms ? r.rooms[1] : 0), 0);
    return {
      n: rows.length,
      fail: rows.length - ok.length,
      areaMed: median(ae),
      within5: ok.length ? (ae.filter((x) => x != null && x <= 5).length / rows.length) * 100 : 0,
      roomFound: t ? (f / t) * 100 : null,
      iou: median(ok.map((r) => r.iou)),
    };
  }

  /* ---------- 화면 ---------- */
  const box = document.createElement("div");
  box.id = "benchBox";
  box.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:9999;width:min(760px,calc(100vw - 32px));max-height:80vh;overflow:auto;background:#fff;color:#1b2233;border:1px solid #d9dee8;border-radius:12px;box-shadow:0 12px 40px rgba(20,30,60,.18);padding:16px 18px;font:14px/1.5 'Noto Sans KR',sans-serif";
  document.body.appendChild(box);
  let last = null;
  try {
    last = JSON.parse(localStorage.getItem(KEY) || "null");
  } catch (_) {}
  const sumHtml = (s, prev) => {
    const d = (a, b, lowGood) => (prev && a != null && b != null ? ` <span style="color:${(lowGood ? a <= b : a >= b) ? "#17785a" : "#c8653f"};font-size:12px">(지난번 ${fmt(b)})</span>` : "");
    return `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0">
      <div><div style="color:#6b7385;font-size:12px">면적 오차 중앙값</div><b style="font-size:20px">${fmt(s.areaMed)}%</b>${d(s.areaMed, prev && prev.areaMed, 1)}</div>
      <div><div style="color:#6b7385;font-size:12px">면적 오차 5% 이내</div><b style="font-size:20px">${fmt(s.within5, 0)}%</b>${d(s.within5, prev && prev.within5)}</div>
      <div><div style="color:#6b7385;font-size:12px">방을 찾은 비율</div><b style="font-size:20px">${fmt(s.roomFound, 0)}%</b>${d(s.roomFound, prev && prev.roomFound)}</div>
      <div><div style="color:#6b7385;font-size:12px">방 위치 겹침(중앙값)</div><b style="font-size:20px">${fmt(s.iou == null ? null : s.iou * 100, 0)}%</b>${d(s.iou == null ? null : s.iou * 100, prev && prev.iou != null ? prev.iou * 100 : null)}</div></div>`;
  };
  const rowHtml = (r) =>
    r.error
      ? `<tr><td>${r.name}</td><td colspan="6" style="color:#c8653f">실패 · ${r.error}</td></tr>`
      : `<tr><td>${r.name}${r.swapped ? ' <span style="color:#c8653f;font-size:12px">가로·세로 바뀜</span>' : ""}</td><td>${fmt(r.truth[0], 2)}×${fmt(r.truth[1], 2)}</td><td>${fmt(r.ai[0], 2)}×${fmt(r.ai[1], 2)}</td>
         <td style="color:${r.areaErr != null && Math.abs(r.areaErr) <= 5 ? "#17785a" : "#c8653f"}">${r.areaErr == null ? "-" : (r.areaErr > 0 ? "+" : "") + fmt(r.areaErr) + "%"}</td><td>${r.rooms[0]}/${r.rooms[1]}</td><td>${r.iou == null ? "-" : fmt(r.iou * 100, 0) + "%"}</td><td>${fmt(r.sec, 0)}초</td></tr>`;
  const table = (rows) => `<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="text-align:left;color:#6b7385"><th>도면</th><th>정답 가로×세로(m)</th><th>AI가 읽은 값</th><th>면적 오차</th><th>방 찾음</th><th>방 위치 겹침</th><th>시간</th></tr></thead><tbody>${rows.map(rowHtml).join("")}</tbody></table>`;
  function idle() {
    box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">AI 도면 인식 정확도 시험 <span style="color:#6b7385;font-weight:400;font-size:12px">관리자용</span></b><button id="bClose" style="border:0;background:none;font-size:18px;cursor:pointer">×</button></div>
      <p style="color:#6b7385;margin:6px 0 10px">정답을 아는 시험용 도면 ${PLANS.length}장(직사각형·ㄱ자·아파트·바깥 치수만·손그림·돌아간 흐린 스캔)을 실제 서비스와 같은 지시문으로 AI에 보내 가로·세로·면적·방 위치를 비교해요. AI를 ${PLANS.length}번 불러요(약 1천 원 이하, 3~6분).</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button id="bRun" style="background:#1d2b4f;color:#fff;border:0;border-radius:8px;padding:9px 16px;font-weight:700;cursor:pointer">시험 시작</button><button id="bShow" style="border:1px solid #d9dee8;background:#fff;border-radius:8px;padding:9px 14px;cursor:pointer">시험용 도면 보기</button>${last ? '<button id="bDl" style="border:1px solid #d9dee8;background:#fff;border-radius:8px;padding:9px 14px;cursor:pointer">지난 결과 내려받기</button>' : ""}</div>
      <div id="bThumbs"></div>
      ${last ? `<p style="margin:14px 0 0;color:#6b7385;font-size:12px">지난 시험 · ${new Date(last.at).toLocaleString("ko-KR")}</p>${sumHtml(last.sum)}${table(last.rows)}` : ""}`;
    box.querySelector("#bClose").onclick = () => box.remove();
    box.querySelector("#bRun").onclick = run;
    box.querySelector("#bShow").onclick = () => {
      const t = box.querySelector("#bThumbs");
      t.innerHTML = `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px">${PLANS.map((p) => `<figure style="margin:0"><img src="${draw(p).toDataURL("image/jpeg", 0.8)}" style="width:100%;border:1px solid #e3e7ee;border-radius:6px"><figcaption style="font-size:11px;color:#6b7385">${p.name}</figcaption></figure>`).join("")}</div>`;
    };
    const dl = box.querySelector("#bDl");
    if (dl) dl.onclick = () => download(last);
  }
  function download(r) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }));
    a.download = `storefit-bench-${new Date(r.at).toISOString().slice(0, 16).replace(/[:T]/g, "")}.json`;
    a.click();
  }
  async function run() {
    if (A.proxy && !A.logged()) {
      alertBox("먼저 리얼픽에 로그인해 주세요. 실제 서비스와 같은 AI 경로를 써서 로그인이 필요해요.");
      return;
    }
    const rows = [];
    box.innerHTML = `<b style="font-size:16px">AI 도면 인식 정확도 시험</b><p id="bProg" style="color:#6b7385;margin:6px 0 10px">준비 중…</p><div id="bTbl"></div>`;
    for (const [i, p] of PLANS.entries()) {
      box.querySelector("#bProg").textContent = `${i + 1}/${PLANS.length} · ${p.name} 읽는 중… (한 장에 20~60초)`;
      const t0 = Date.now();
      try {
        const blob = await toBlob(draw(p));
        const txt = await askAI(aiPrompt(["도면"], CONCEPTS[p.concept][0], true, false, true, p.concept, ""), [blob]);
        const r = score(p, parseAI(txt));
        r.sec = (Date.now() - t0) / 1000;
        rows.push(r);
      } catch (e) {
        rows.push({ id: p.id, name: p.name, error: (e && (e.message || e.code)) || String(e), rooms: [0, p.rooms.length] });
        if (e && (e.code === "login" || e.code === "rate_limited")) break;
      }
      box.querySelector("#bTbl").innerHTML = table(rows);
    }
    const res = { at: Date.now(), model: "space-ai 기본 모델", sum: summary(rows), rows };
    const prev = last;
    try {
      localStorage.setItem(KEY, JSON.stringify(res));
    } catch (_) {}
    last = res;
    box.querySelector("#bProg").innerHTML = `끝났어요. <button id="bDl2" style="border:1px solid #d9dee8;background:#fff;border-radius:8px;padding:5px 10px;cursor:pointer">결과 내려받기</button> <button id="bBack" style="border:0;background:none;color:#3b5ba5;cursor:pointer">처음으로</button>`;
    box.querySelector("#bTbl").insertAdjacentHTML("afterbegin", sumHtml(res.sum, prev && prev.sum));
    box.querySelector("#bDl2").onclick = () => download(res);
    box.querySelector("#bBack").onclick = idle;
  }
  function alertBox(t) {
    const p = document.createElement("p");
    p.style.cssText = "color:#c8653f;margin:10px 0 0";
    p.textContent = t;
    box.appendChild(p);
  }
  window.__bench = { PLANS, draw, score, summary }; // 점검용
  idle();
})();
