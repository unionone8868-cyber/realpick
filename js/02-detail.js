/* 리얼픽 공매 상세 추가 정보·사진 보기
 * 들어 있는 부분: 공매 상세 추가 정보(사진·입찰일정·감정평가·임대차·등기·건축물·주변) · 사진 크게 보기
 * 모든 js/*.js는 하나로 묶여(js/app.min.js) scripts/build.mjs의 FILES 순서대로 실행되는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 묶음(app.min.js)과 파일 지문(?v=)을 갱신할 것 */
/* ---------- 공매 상세 추가 정보 (사진·입찰일정·감정평가·임대차·등기·건축물·주변) ---------- */
const AUCX = {};
// 온비드 응답 필드 이름 → 우리말 (모르는 이름은 그대로 보여준다)
const OB_LABEL = {
  pbctNo: "회차",
  pbctSeq: "회차",
  pbctCdtnNo: "공매조건번호",
  bidBgngDtm: "입찰 시작",
  bidClsDtm: "입찰 마감",
  pbctBgngDtm: "입찰 시작",
  pbctClsDtm: "입찰 마감",
  opbdDtm: "개찰",
  opbdDt: "개찰일",
  lowstBidPrc: "최저입찰가",
  minBidPrc: "최저입찰가",
  lowstBidPrcAmt: "최저입찰가",
  scfbAmt: "낙찰가",
  pbctStatNm: "결과",
  pbctStatCd: "결과코드",
  bidRsltNm: "결과",
  apslEvlAmt: "감정가",
  apslEvlOrgNm: "감정기관",
  apslEvlInstNm: "감정기관",
  apslEvlDt: "평가일",
  apslEvlYmd: "평가일",
  rgstRgtKndNm: "권리 종류",
  rgtrNm: "권리자",
  rgstRcptDt: "접수일",
  stngAmt: "채권 금액",
  lsrNm: "임차인",
  rentDpst: "보증금",
  rentAmt: "월세",
  mvinDt: "전입일",
  fxdtDt: "확정일자",
  urlAdr: "파일",
  fileNm: "파일명",
  atchFileNm: "파일명",
};
const isAmtKey = (k) => /(Amt|Prc|Dpst|amount)$/i.test(k);
const isDateKey = (k) => /(Dt|Dtm|Ymd|Day)$/.test(k);
function obCell(k, v) {
  if (v == null || v === "") return "";
  if (typeof v === "object") return esc(JSON.stringify(v).slice(0, 80));
  const sv = String(v);
  if (isAmtKey(k) && /^\d+(\.\d+)?$/.test(sv)) return `<span class="num">${(+sv).toLocaleString()}원</span>`;
  if (isDateKey(k) && /^\d{8,14}$/.test(sv))
    return `<span class="num">${sv.slice(0, 4)}-${sv.slice(4, 6)}-${sv.slice(6, 8)}${sv.length >= 12 ? " " + sv.slice(8, 10) + ":" + sv.slice(10, 12) : ""}</span>`;
  if (/^https?:\/\//.test(sv)) return `<a href="${esc(sv)}" target="_blank" rel="noopener" style="color:var(--accent)">열기</a>`;
  return esc(sv.length > 120 ? sv.slice(0, 120) + "…" : sv);
}
function obTable(rows, keys) {
  rows = (rows || []).filter((r) => r && typeof r === "object");
  if (!rows.length) return "";
  keys = keys || [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => rows.some((r) => r[k] != null && r[k] !== "")).slice(0, 7);
  return `<div class="tablewrap"><table class="mtable" style="min-width:${Math.min(720, keys.length * 120)}px"><thead><tr>${keys.map((k) => `<th class="${isAmtKey(k) ? "r" : ""}">${esc(OB_LABEL[k] || k)}</th>`).join("")}</tr></thead>
    <tbody>${rows
      .slice(0, 40)
      .map((r) => `<tr>${keys.map((k) => `<td class="${isAmtKey(k) ? "r" : ""}">${obCell(k, r[k])}</td>`).join("")}</tr>`)
      .join("")}</tbody></table></div>`;
}
const OB_SECTIONS = [
  [/apsl|evl/i, "감정평가 정보"],
  [/rent|lsr|lease|imch/i, "임대차 정보"],
  [/rgst|regi|rgt|dngi/i, "등기 주요 정보"],
  [/ntc|anc|pbanc|notice/i, "공고·공지 사항"],
  [/area|ar$|lnd/i, "면적 정보"],
];
const APH = {}; // 물건별로 지금 보고 있는 사진 번호
const ICO_L =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
const ICO_R =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
const ICO_Z =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg>';
const courtPendingHtml = (id) =>
  AUCX[id]?.pending
    ? '<p class="note" style="margin:0 0 12px">사진은 얼굴·차량 번호판을 가리는 처리를 마친 뒤 보여드려요. 보통 하루 안에 올라와요.</p>'
    : "";
function aucPhotosHtml(id) {
  const x = AUCX[id]?.loading ? null : AUCX[id];
  if (!x) {
    // 상세 정보를 받는 동안: 목록에서 이미 알고 있는 대표 사진을 먼저 보여준다
    const it = AUC.items.find((i) => i.id === id);
    if (it?.ph && it.phk === "p")
      return `<div class="aphotos one"><div class="aph-main"><img src="${esc(phU(it.ph))}" alt="물건 사진" fetchpriority="high" onerror="const b=this.closest('#aucPhotos');if(b)b.innerHTML=''"></div></div><p class="note" style="margin:6px 0 0">사진: 한국자산관리공사 온비드 · 나머지 사진을 불러오는 중…</p>`;
    return `<div class="aphotos loading"><div class="aph-main skel"></div></div>`;
  }
  if (!x.photos?.length) {
    // 상세 조회가 안 됐어도 목록에서 받아 둔 대표 사진은 보여준다
    const it = AUC.items.find((i) => i.id === id);
    return it?.ph
      ? `<div class="aphotos one"><div class="aph-main"><img src="${esc(phU(it.ph))}" alt="물건 사진" onerror="const b=this.closest('#aucPhotos');if(b)b.innerHTML=''"></div></div><p class="note" style="margin:6px 0 0">사진: 한국자산관리공사 온비드 · 나머지 사진은 온비드 원문에서 볼 수 있어요</p>`
      : "";
  }
  const p = x.photos,
    n = p.length,
    i = Math.min(APH[id] || 0, n - 1);
  const thumbs =
    n > 1
      ? `<div class="aph-thumbs">${p
          .slice(0, 4)
          .map((u, k) => {
            const last = k === 3 && n > 4;
            return `<button type="button" class="${k === i ? "on" : ""}" data-aphsel="${k}" data-aphid="${esc(id)}" aria-label="사진 ${k + 1} 보기"><img src="${esc(u)}" alt="" loading="lazy">${last ? `<span data-aphopen="3" data-aphid="${esc(id)}">+${n - 4}</span>` : ""}</button>`;
          })
          .join("")}</div>`
      : "";
  return `<div class="aphotos${n === 1 ? " one" : ""}"><div class="aph-main" data-aphswipe="${esc(id)}">
      <button type="button" class="aph-img" data-aphopen="${i}" data-aphid="${esc(id)}" aria-label="사진 크게 보기"><img src="${esc(p[i])}" alt="물건 사진 ${i + 1}" onerror="const b=this.closest('#aucPhotos');if(b&&!this.dataset.r){this.dataset.r=1;b.innerHTML=''}"></button>
      ${n > 1 ? `<button type="button" class="aph-nav prev" data-aphstep="-1" data-aphid="${esc(id)}" aria-label="이전 사진">${ICO_L}</button><button type="button" class="aph-nav next" data-aphstep="1" data-aphid="${esc(id)}" aria-label="다음 사진">${ICO_R}</button>` : ""}
      <button type="button" class="aph-zoom" data-aphopen="${i}" data-aphid="${esc(id)}" aria-label="확대해서 보기">${ICO_Z}</button>
      <span class="aph-cnt num">${i + 1} / ${n}</span></div>${thumbs}</div>
    <p class="note" style="margin:6px 0 0">사진: ${/^C/.test(id) ? "대법원 법원경매정보(감정평가서·현황조사서 첨부 사진)" : "한국자산관리공사 온비드"} · 사진을 누르면 크게 보고 확대할 수 있어요</p>`;
}
function aphSet(id, i) {
  const n = AUCX[id]?.photos?.length || 0;
  if (!n) return;
  APH[id] = (i + n) % n;
  const el = $("#aucPhotos");
  if (el) el.innerHTML = aucPhotosHtml(id);
}
/* 사진 크게 보기 (같은 화면 위에 띄움 · 좌우 넘기기 · 확대/이동) */
const LB = { id: null, i: 0, z: 1, x: 0, y: 0 };
function lbEl() {
  let el = $("#lbox");
  if (el) return el;
  el = document.createElement("div");
  el.id = "lbox";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", "사진 크게 보기");
  el.innerHTML = `<div class="lb-top"><span class="lb-cnt num"></span><div class="lb-zb"><button type="button" data-lbz="-1" aria-label="축소"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg></button><button type="button" data-lbz="1" aria-label="확대"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg></button><button type="button" data-lbclose aria-label="닫기"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div></div>
    <div class="lb-stage"><button type="button" class="lb-nav prev" data-lbstep="-1" aria-label="이전 사진">${ICO_L}</button><img alt=""><button type="button" class="lb-nav next" data-lbstep="1" aria-label="다음 사진">${ICO_R}</button></div><div class="lb-strip"></div>`;
  document.body.appendChild(el);
  const st = el.querySelector(".lb-stage"),
    img = st.querySelector("img");
  // 마우스 휠 확대
  st.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      lbZoom(e.deltaY < 0 ? 1.25 : 0.8);
    },
    { passive: false },
  );
  // 두 번 눌러 확대/원래대로
  st.addEventListener("dblclick", (e) => {
    if (e.target.closest(".lb-nav")) return;
    LB.z > 1 ? lbReset() : lbZoom(2.5);
  });
  // 끌어서 이동 · 손가락 2개로 확대 · 옆으로 밀어 넘기기
  const pts = new Map();
  let start = null,
    pinch = null,
    lastTap = 0;
  st.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".lb-nav")) return;
    st.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) {
      start = { x: e.clientX, y: e.clientY, ox: LB.x, oy: LB.y };
      st.classList.add("drag");
      if (e.pointerType === "touch") {
        const t = Date.now();
        if (t - lastTap < 300) {
          LB.z > 1 ? lbReset() : lbZoom(2.5);
          start = null;
        }
        lastTap = t;
      }
    }
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: LB.z };
      start = null;
    }
  });
  st.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      LB.z = Math.min(5, Math.max(1, (pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.d));
      if (LB.z === 1) {
        LB.x = LB.y = 0;
      }
      lbApply();
      return;
    }
    if (start && LB.z > 1) {
      LB.x = start.ox + (e.clientX - start.x);
      LB.y = start.oy + (e.clientY - start.y);
      lbApply();
    } else if (start) {
      img.style.transform = `translate(calc(-50% + ${e.clientX - start.x}px),-50%)`;
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    st.classList.remove("drag");
    if (start && LB.z === 1) {
      const dx = e.clientX - start.x;
      if (Math.abs(dx) > 60) lbGo(LB.i + (dx < 0 ? 1 : -1));
      else lbApply();
    }
    if (pts.size < 2) pinch = null;
    start = null;
  };
  st.addEventListener("pointerup", up);
  st.addEventListener("pointercancel", up);
  return el;
}
function lbApply() {
  const img = $("#lbox .lb-stage img");
  if (img) img.style.transform = `translate(calc(-50% + ${LB.x}px),calc(-50% + ${LB.y}px)) scale(${LB.z})`;
}
function lbZoom(f) {
  LB.z = Math.min(5, Math.max(1, LB.z * f));
  if (LB.z === 1) {
    LB.x = LB.y = 0;
  }
  lbApply();
}
function lbReset() {
  LB.z = 1;
  LB.x = LB.y = 0;
  lbApply();
}
function lbGo(i) {
  const p = AUCX[LB.id]?.photos || [];
  if (!p.length) return;
  LB.i = (i + p.length) % p.length;
  lbReset();
  const el = lbEl();
  el.querySelector(".lb-stage img").src = p[LB.i];
  el.querySelector(".lb-stage img").alt = `물건 사진 ${LB.i + 1}`;
  el.querySelector(".lb-cnt").textContent = `${LB.i + 1} / ${p.length}`;
  el.querySelectorAll(".lb-nav").forEach((b) => (b.hidden = p.length < 2));
  el.querySelector(".lb-strip").innerHTML =
    p.length > 1
      ? p
          .map(
            (u, k) =>
              `<button type="button" class="${k === LB.i ? "on" : ""}" data-lbgo="${k}" aria-label="사진 ${k + 1}"><img src="${esc(u)}" alt=""></button>`,
          )
          .join("")
      : "";
  aphSet(LB.id, LB.i);
}
function lbOpen(id, i) {
  LB.id = id;
  const el = lbEl();
  el.classList.add("open");
  document.body.style.overflow = "hidden";
  lbGo(i);
  el.querySelector("[data-lbclose]").focus();
}
function lbClose() {
  const el = $("#lbox");
  if (!el) return;
  el.classList.remove("open");
  document.body.style.overflow = "";
}
document.addEventListener(
  "click",
  (e) => {
    const t = e.target;
    const o = t.closest("[data-aphopen]");
    if (o) {
      e.preventDefault();
      if (o.closest("[data-swiped]")) {
        e.stopPropagation();
        return;
      }
      e.stopPropagation();
      lbOpen(o.dataset.aphid, +o.dataset.aphopen);
      return;
    }
    const s = t.closest("[data-aphsel]");
    if (s) {
      aphSet(s.dataset.aphid, +s.dataset.aphsel);
      return;
    }
    const st = t.closest("[data-aphstep]");
    if (st) {
      aphSet(st.dataset.aphid, (APH[st.dataset.aphid] || 0) + +st.dataset.aphstep);
      return;
    }
    if (t.closest("[data-lbclose]")) {
      lbClose();
      return;
    }
    const z = t.closest("[data-lbz]");
    if (z) {
      lbZoom(+z.dataset.lbz > 0 ? 1.5 : 1 / 1.5);
      return;
    }
    const ls = t.closest("[data-lbstep]");
    if (ls) {
      lbGo(LB.i + +ls.dataset.lbstep);
      return;
    }
    const lg = t.closest("[data-lbgo]");
    if (lg) {
      lbGo(+lg.dataset.lbgo);
      return;
    }
  },
  true,
);
document.addEventListener("keydown", (e) => {
  if (!$("#lbox.open")) return;
  if (e.key === "Escape") lbClose();
  else if (e.key === "ArrowLeft") lbGo(LB.i - 1);
  else if (e.key === "ArrowRight") lbGo(LB.i + 1);
  else if (e.key === "+" || e.key === "=") lbZoom(1.5);
  else if (e.key === "-") lbZoom(1 / 1.5);
});
// 상세 화면의 큰 사진: 손가락으로 옆으로 밀어 넘기기
document.addEventListener("pointerdown", (e) => {
  const m = e.target.closest("[data-aphswipe]");
  if (!m || e.pointerType !== "touch" || e.target.closest(".aph-nav,.aph-zoom")) return;
  const id = m.dataset.aphswipe,
    x0 = e.clientX,
    y0 = e.clientY;
  const end = (ev) => {
    document.removeEventListener("pointerup", end);
    const dx = ev.clientX - x0,
      dy = ev.clientY - y0;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      ev.preventDefault();
      aphSet(id, (APH[id] || 0) + (dx < 0 ? 1 : -1));
      m.dataset.swiped = "1";
      setTimeout(() => delete m.dataset.swiped, 350);
    }
  };
  document.addEventListener("pointerup", end);
});
// PC: 목록 카드에 마우스를 올리면 상세 정보를 미리 불러온다 (눌렀을 때 바로 뜨게)
// (마우스를 스치듯 지나가는 카드까지 부르지 않도록 0.2초 이상 머물 때만 — 하루 조회 한도 보호)
let PREF = null;
const prefetchAuc = (a) => {
  const id = a.getAttribute("href").slice(5);
  if (AUCX[id]) return;
  const it = AUC.items.find((i) => i.id === id);
  if (it) loadAucExtra(it);
};
document.addEventListener(
  "pointerover",
  (e) => {
    const a = e.target.closest?.('a[href^="#auc-"]');
    clearTimeout(PREF);
    if (!a || e.pointerType !== "mouse") return;
    PREF = setTimeout(() => prefetchAuc(a), 200);
  },
  { passive: true },
);

// 화면을 떠나면 크게 보기 닫기
window.addEventListener("hashchange", lbClose);
// 온비드 날짜 "202611111000" → "2026-11-11 10:00"
const obDt = (v) => {
  const d = String(v || "").replace(/\D/g, "");
  if (/^(2999|9999)/.test(d)) return "";
  return d.length >= 12
    ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)} ${d.slice(8, 10)}:${d.slice(10, 12)}`
    : d.length >= 8
      ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`
      : esc(String(v || ""));
};
const obYn = (v) => (v === "Y" ? "가능" : v === "N" ? "불가" : "");
const obTxt = (v) =>
  esc(
    String(v || "")
      .replace(/\r\n?/g, "\n")
      .trim(),
  ).replace(/\n/g, "<br>");
const obWon = (v) => (v != null && v !== "" && isFinite(+v) ? `<span class="num">${(+v).toLocaleString()}원</span>` : "");
function obList(rows, cols) {
  rows = (rows || []).filter((r) => r && typeof r === "object" && cols.some(([k]) => r[k] != null && r[k] !== ""));
  if (!rows.length) return "";
  return `<div class="tablewrap"><table class="mtable" style="min-width:${Math.min(540, cols.length * 105)}px"><thead><tr>${cols.map(([, l, f]) => `<th class="${f === "won" || f === "m2" ? "r" : ""}">${l}</th>`).join("")}</tr></thead>
    <tbody>${rows
      .slice(0, 40)
      .map(
        (r) =>
          `<tr>${cols
            .map(([k, , f]) => {
              const v = r[k];
              let h;
              if (f === "won") h = obWon(v);
              else if (f === "dt") h = `<span class="num">${obDt(v)}</span>`;
              else if (f === "m2")
                h =
                  v != null && v !== "" && isFinite(+v)
                    ? `<span class="num">${(+v).toLocaleString()}㎡ (${pyeong(v)}평)</span>`
                    : esc(String(v ?? ""));
              else if (f === "link")
                h = onbidLink(v)
                  ? `<a href="${esc(onbidLink(v))}" target="_blank" rel="noopener" style="color:var(--accent)">평가서 보기</a>`
                  : "";
              else h = obTxt(v);
              return `<td class="${f === "won" || f === "m2" ? "r" : ""}">${h}</td>`;
            })
            .join("")}</tr>`,
      )
      .join("")}</tbody></table></div>`;
}
const onbidLink = (u) => {
  try {
    const x = new URL(String(u));
    return /(^|\.)onbid\.co\.kr$/.test(x.hostname) ? x.href : null;
  } catch {
    return null;
  }
};
let ROUNDS = null;
function roundsHtml(it) {
  const r = ROUNDS?.[it.id];
  if (!r?.length) return "";
  const cur = r.findIndex((x) => x[0] === it.bidStart);
  return `<div class="dsec"><h2>회차별 입찰 일정</h2><div class="tablewrap"><table class="mtable" style="min-width:520px"><thead><tr><th>회차</th><th>입찰 시작</th><th>입찰 마감</th><th class="r">최저입찰가</th><th class="r">감정가 대비</th></tr></thead>
    <tbody>${r
      .map((x, i) => {
        const on = i === cur,
          past = cur >= 0 && i < cur;
        return `<tr class="${on ? "rnd-on" : past ? "rnd-past" : ""}"><td>${i + 1}회차${on ? ' <span class="dday soon">진행중</span>' : past ? ' <span class="note">지남</span>' : ""}</td><td class="num">${esc(x[0])}</td><td class="num">${esc(x[1])}</td><td class="num r">${x[2] ? wonKRW(x[2]) : "-"}</td><td class="num r">${x[2] && it.apsl ? Math.round((x[2] / it.apsl) * 100) + "%" : "-"}</td></tr>`;
      })
      .join("")}</tbody></table></div>
    <p class="note" style="margin-top:8px">유찰되면 다음 회차로 넘어가며 최저입찰가가 내려가요. 실제 진행은 온비드 공고를 확인하세요.</p></div>`;
}
function aroundOnly(x) {
  const a = x.around;
  if (!a || !Object.values(a).some((v) => v?.length)) return "";
  return `<div class="dsec"><h2>주변 환경</h2><div class="around">${Object.entries(a)
    .filter(([, v]) => v?.length)
    .map(
      ([k, v]) =>
        `<div class="ar-col"><b>${esc(k)}</b>${v.map((p) => `<span>${esc(p.name)} <span class="note num">${p.dist >= 1000 ? (p.dist / 1000).toFixed(1) + "km" : p.dist + "m"}</span></span>`).join("")}</div>`,
    )
    .join("")}</div><p class="note" style="margin-top:8px">직선거리 기준 · 자료: 카카오 로컬</p></div>`;
}
function aucExtraHtml(it) {
  const x = AUCX[it.id]?.loading ? null : AUCX[it.id];
  const rnd = roundsHtml(it);
  if (!x)
    return rnd + `<div class="dsec"><h2>상세 정보</h2><p class="note">온비드·건축물대장·주변 시설 정보를 불러오는 중이에요…</p></div>`;
  if (x.error) return rnd + `<div class="dsec"><h2>상세 정보</h2><p class="note">${esc(x.error)}</p></div>`;
  if (!x.detail && x.errors?.detail) {
    const quota = /QUOTA|LIMITED|한도/.test(x.errors.detail);
    return (
      rnd +
      `<div class="dsec"><h2>상세 정보</h2><p class="note">${quota ? "오늘 공공데이터 조회 한도를 다 써서 온비드 상세 정보(물건 현황·감정평가·권리관계)를 지금은 불러오지 못했어요. 내일 다시 열면 보여요." : "온비드에서 이 물건의 상세 정보를 받지 못했어요. 잠시 후 다시 열어 주세요."} 지금은 오른쪽 <b>온비드 원문 보기</b>로 확인할 수 있어요.</p></div>` +
      (x.around ? aroundOnly(x) : "")
    );
  }
  const out = [];
  const S = x.detail?.scalars || {},
    L = x.detail?.lists || {};
  const row = (k, v) => (v != null && v !== "" ? `<dt>${k}</dt><dd>${v}</dd>` : "");
  // 물건 개요
  const ov = [
    row("지번 주소", esc(S.zadrNm || "")),
    row("도로명 주소", esc(S.cltrRadr || "")),
    row(
      "회차 / 유찰",
      S.pbctNsq || S.usbdNft != null
        ? `<span class="num">${S.pbctNsq ? S.pbctNsq + "회차" : ""}${S.usbdNft != null ? ` · 유찰 ${S.usbdNft}회` : ""}</span>`
        : "",
    ),
    row("입찰 방식", esc([S.bidMthodNm, S.cptnMthodNm].filter(Boolean).join(" · "))),
    row("처분 방식", esc(S.dspsMthodNm || "")),
    row("재산 구분", esc(S.prptDivNm || "")),
    row("집행 기관", esc(S.orgNm || "")),
    row("명도 책임", esc(S.evcRsbyTrgtCont || "")),
    row("공동입찰", obYn(S.collbBidPsblYn)),
    row("대리입찰", obYn(S.subtBidPsblYn)),
    row("2회 이상 입찰", obYn(S.twtmGthrBidPsblYn)),
    row("수의계약", S.pvctTrgtYn === "Y" ? "대상" : S.pvctTrgtYn === "N" ? "대상 아님" : ""),
    row("일괄입찰", S.batcBidYn === "Y" ? "예 (여러 물건을 한 번에)" : ""),
  ].join("");
  if (ov)
    out.push(
      `<div class="dsec"><h2>물건 개요</h2><dl class="facts" style="background:transparent;padding:0;gap:8px 16px">${ov}</dl></div>`,
    );
  if (rnd) out.push(rnd);
  // 글로 된 현황
  const txt = [
    ["위치 및 부근 현황", S.locVntyPscdCont],
    ["이용 현황", S.utlzPscdCont],
    ["기타 사항", S.cltrEtcCont],
    ["부대 조건", S.icdlCdtnCont],
  ].filter(([, v]) => v && String(v).trim());
  if (txt.length)
    out.push(
      `<div class="dsec"><h2>물건 현황</h2>${txt.map(([k, v]) => `<div class="obtxt"><b>${k}</b><p>${obTxt(v)}</p></div>`).join("")}</div>`,
    );
  // 면적
  const sq = obList(L.sqmsList, [
    ["clandCont", "구분"],
    ["dtlCltrNm", "상세"],
    ["sqmsCont", "면적", "m2"],
    ["pursAlcCont", "지분"],
  ]);
  if (sq) out.push(`<div class="dsec"><h2>면적 정보</h2>${sq}</div>`);
  // 감정평가
  const ap = obList(L.apslEvlClgList, [
    ["apslEvlYmd", "평가일", "dt"],
    ["apslEvlOrgNm", "평가기관"],
    ["apslApprNm", "감정평가사"],
    ["apslEvlAmt", "감정가", "won"],
    ["urlAdr", "평가서", "link"],
  ]);
  if (ap) out.push(`<div class="dsec"><h2>감정평가 정보</h2>${ap}</div>`);
  // 일괄입찰 물건
  const bt = obList(L.batcBidCltrClgList, [
    ["cltrMngNo", "물건관리번호"],
    ["onbidCltrNm", "물건명"],
    ["cltrUsgSclsCtgrNm", "용도"],
    ["landSqms", "토지", "m2"],
    ["bldSqms", "건물", "m2"],
    ["apslEvlAmt", "감정가", "won"],
  ]);
  if (bt) out.push(`<div class="dsec"><h2>함께 입찰하는 물건 <span class="note" style="font-weight:400">일괄입찰</span></h2>${bt}</div>`);
  // 권리 관계 (임대차·등기·배분요구·점유)
  const rights = [
    ["leasInfList", "임대차 정보"],
    ["rgstPrmrInfList", "등기 주요 정보"],
    ["dtbtRqrMtrsList", "배분요구 사항"],
    ["ocpyRelList", "점유 관계"],
  ];
  const rh = [],
    none = [];
  for (const [k, t] of rights) {
    const h = obTable(L[k]);
    h ? rh.push(`<h3 style="font-size:14px;margin:14px 0 6px">${t}</h3>${h}`) : none.push(t);
  }
  out.push(
    `<div class="dsec"><h2>권리 관계</h2>${rh.join("")}${none.length ? `<p class="note" style="margin-top:${rh.length ? 10 : 0}px">${none.join(" · ")}: 온비드에 공고된 내용이 없어요. 신탁공매·국유재산은 비어 있는 경우가 많으니 현장·등기부를 꼭 확인하세요.</p>` : ""}</div>`,
  );
  // 건축물대장
  const b = x.building;
  if (b) {
    const ymd = (v) => (v && /^\d{8}$/.test(String(v)) ? `${String(v).slice(0, 4)}-${String(v).slice(4, 6)}-${String(v).slice(6)}` : v);
    out.push(`<div class="dsec"><h2>건축물 정보 <span class="note" style="font-weight:400">건축물대장 표제부</span></h2><dl class="facts" style="background:transparent;padding:0;gap:8px 16px">
      ${row("건물명", esc([b.name, b.dong].filter(Boolean).join(" ")))}${row("주용도", esc([b.mainUse, b.etcUse && b.etcUse !== b.mainUse ? b.etcUse : ""].filter(Boolean).join(" · ")))}${row("구조", esc(b.structure || ""))}
      ${row("층수", b.floorsUp != null ? `지상 ${b.floorsUp}층${b.floorsDown ? ` · 지하 ${b.floorsDown}층` : ""}` : "")}
      ${row("세대/가구/호", [b.households, b.families, b.units].some((v) => v) ? `${b.households || 0} / ${b.families || 0} / ${b.units || 0}` : "")}
      ${row("대지면적", b.platArea ? `<span class="num">${(+b.platArea).toLocaleString()}㎡ (${pyeong(b.platArea)}평)</span>` : "")}
      ${row("연면적", b.totArea ? `<span class="num">${(+b.totArea).toLocaleString()}㎡ (${pyeong(b.totArea)}평)</span>` : "")}
      ${row("건폐율 / 용적률", b.bcRat || b.vlRat ? `<span class="num">${b.bcRat ?? "-"}% / ${b.vlRat ?? "-"}%</span>` : "")}
      ${row("주차", b.parking ? `<span class="num">${b.parking}대</span>` : "")}${row("승강기", b.elevators ? `<span class="num">${b.elevators}대</span>` : "")}
      ${row("사용승인일", esc(ymd(b.useAprDay) || ""))}</dl>${b.count > 1 ? `<p class="note">같은 지번에 건물이 ${b.count}동 있어 가장 큰 건물 기준이에요.</p>` : ""}</div>`);
  }
  // 주변 시설
  const a = x.around;
  if (a && Object.values(a).some((v) => v?.length)) {
    out.push(`<div class="dsec"><h2>주변 환경</h2><div class="around">${Object.entries(a)
      .filter(([, v]) => v?.length)
      .map(
        ([k, v]) =>
          `<div class="ar-col"><b>${esc(k)}</b>${v.map((p) => `<span>${esc(p.name)} <span class="note num">${p.dist >= 1000 ? (p.dist / 1000).toFixed(1) + "km" : p.dist + "m"}</span></span>`).join("")}</div>`,
      )
      .join("")}</div>
      <p class="note" style="margin-top:8px">직선거리 기준 · 자료: 카카오 로컬</p></div>`);
  }
  if (isAdmin() && x.errors && Object.keys(x.errors).length)
    out.push(
      `<details class="dsec"><summary style="cursor:pointer;font-weight:700">관리자용: 조회 오류 ${Object.keys(x.errors).length}개</summary><pre class="note" style="white-space:pre-wrap">${esc(JSON.stringify(x.errors, null, 1))}</pre></details>`,
    );
  return (
    out.join("") +
    `<p class="note" style="margin-top:8px">${x.fetchedAt ? fmtTime(x.fetchedAt) + " 기준 · " : ""}자료: 한국자산관리공사 온비드, 국토교통부 건축물대장, 카카오</p>`
  );
}
async function loadAucExtra(it) {
  if (AUCX[it.id] || !CFG.supabaseUrl) return;
  AUCX[it.id] = { loading: true };
  if (!ROUNDS)
    fetch("auction-rounds.json?" + Date.now().toString().slice(0, -5))
      .then((r) => (r.ok ? r.json() : {}))
      .then((j) => {
        ROUNDS = j.rounds || {};
        if (route() === "auc-" + it.id && AUCX[it.id] && !AUCX[it.id].loading) {
          const e = $("#aucExtra");
          if (e) e.innerHTML = aucExtraHtml(it);
        }
      })
      .catch(() => {
        ROUNDS = {};
      });
  let x;
  try {
    const u = `${CFG.supabaseUrl}/functions/v1/onbid-detail?id=${encodeURIComponent(it.id)}&cond=${encodeURIComponent(it.link?.[3] || "")}${it.la ? `&la=${it.la}&lo=${it.lo}` : ""}`;
    const r = await fetch(u, { headers: { apikey: CFG.supabaseAnonKey, Authorization: "Bearer " + CFG.supabaseAnonKey } });
    const j = await r.json().catch(() => ({}));
    x =
      r.status === 404
        ? { error: "상세 정보 서버 기능(onbid-detail)이 아직 배포되지 않았어요.", photos: [] }
        : j.error && !j.detail
          ? { error: j.message || "상세 정보를 불러오지 못했어요.", photos: [] }
          : j;
  } catch (e) {
    x = { error: "상세 정보를 불러오지 못했어요. 잠시 후 다시 열어 주세요.", photos: [] };
  }
  if (!x.detail) x.failed = true; // 다음에 열 때 다시 시도
  AUCX[it.id] = x;
  if (route() === "auc-" + it.id) {
    const p = $("#aucPhotos"),
      e = $("#aucExtra");
    if (p) p.innerHTML = aucPhotosHtml(it.id);
    if (e) e.innerHTML = aucExtraHtml(it);
    paintAucReport(it.id);
  }
}
