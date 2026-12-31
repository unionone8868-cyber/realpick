/* 리얼픽 법원경매 상세·분석 리포트 화면
 * 들어 있는 부분: 법원경매 상세(로드뷰·사진·권리·이력·매각 정보·공시가격) · 리얼픽 분석 리포트 화면 · AI 의견 · 예상 낙찰가(winRatio) · 수익률 계산기 화면
 * 모든 js/*.js는 하나로 묶여(js/app.min.js) scripts/build.mjs의 FILES 순서대로 실행되는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 묶음(app.min.js)과 파일 지문(?v=)을 갱신할 것 */
/* 명세서 공개 전/후 안내: 매각기일 7일 전 공개 → 그 날짜를 알려 주고, 이미 공개됐는데 못 읽었으면 직접 확인하라고 */
function specOpenMsg(it) {
  const be = String(it.bidEnd || "").slice(0, 10),
    t = be ? new Date(be + "T00:00:00+09:00").getTime() - 7 * 864e5 : 0,
    d = t ? new Date(t + 9 * 3600e3).toISOString().slice(5, 10).replace("-", ". ") + "." : "";
  if (t && t > TODAY.getTime())
    return `등급은 <b>가격·시세·유찰 기준</b>이에요. 매각물건명세서는 보통 매각기일 7일 전(<b>${d}</b>쯤) 공개돼서 <b>권리 관계는 아직 반영 전</b>이에요. 공개되면 리얼픽이 읽어서 등급에 자동으로 반영해요.`;
  return `등급은 <b>가격·시세·유찰 기준</b>이에요. 매각물건명세서가 공개됐을 때인데 <b>리얼픽이 아직 읽지 못해 권리 관계는 반영 전</b>이에요 (하루 여러 번 읽어요). 입찰하실 거라면 법원경매정보에서 매각물건명세서를 꼭 직접 확인하세요.`;
}
/* 법원경매 물건 상세: 온비드 전용 정보(사진·회차·AI) 대신 사건번호·법원·매각기일 */
/* 카카오 로드뷰: 물건 좌표에서 가장 가까운 촬영 지점을 물건 쪽으로 돌려 보여준다 (사진이 없는 법원경매 물건용) */
function showRoadview(it) {
  const sec = $("#rvSec"),
    box = $("#rvBox");
  if (!sec || !box || !it.la) return;
  ensureKakao().then((ok) => {
    if (!ok || !window.kakao?.maps?.Roadview) return;
    const pos = new kakao.maps.LatLng(it.la, it.lo);
    new kakao.maps.RoadviewClient().getNearestPanoId(pos, 80, (pid) => {
      if (!pid || !document.body.contains(box)) return;
      sec.hidden = false;
      const rv = new kakao.maps.Roadview(box);
      rv.setPanoId(pid, pos);
      kakao.maps.event.addListener(rv, "init", () => {
        const p = rv.getPosition(),
          y1 = (p.getLat() * Math.PI) / 180,
          y2 = (it.la * Math.PI) / 180,
          dl = ((it.lo - p.getLng()) * Math.PI) / 180;
        const pan =
          ((Math.atan2(Math.sin(dl) * Math.cos(y2), Math.cos(y1) * Math.sin(y2) - Math.sin(y1) * Math.cos(y2) * Math.cos(dl)) * 180) /
            Math.PI +
            360) %
          360;
        rv.setViewpoint({ pan, tilt: 0, zoom: 0 });
        setTimeout(() => {
          try {
            rv.relayout();
          } catch (e) {}
        }, 300);
      });
    });
  });
}
/* 법원경매 사진: 물건을 열 때만 서버(court-photos)가 법원경매정보에서 받아 전달 (저장하지 않음) */
const CPH_URL = "https://yyfpkwxqgmwqslsdbilf.supabase.co/functions/v1/court-photos";
/* 법원경매 사진은 얼굴·차량 번호판을 가린 뒤에만 보여준다.
   - 썸네일: 가림 처리된 사진(court-photos 보관함의 t.webp)
   - 상세 사진: 서버(court-photos)가 보관함의 가릴 위치(boxes.json)대로 모자이크한 사진만 보낸다(masked). 가릴 위치가 아직 없으면 사진을 보여주지 않는다
     (예전 서버 응답이면 화면에서 가린다 — 배포 순서 대비) */
const CPIX_PUB = "https://yyfpkwxqgmwqslsdbilf.supabase.co/storage/v1/object/public/court-photos/";
let CPIX = { ids: null, ver: "" };
async function loadCourtPix() {
  try {
    const r = await fetch(CPIX_PUB + "index.json?t=" + Math.floor(Date.now() / 3e5));
    if (r.ok) {
      const j = await r.json();
      const ids = j.ids || {};
      for (const [c, d] of Object.entries(j.g || {}))
        for (const [p, v] of Object.entries(d)) for (const x of v.split(",")) ids["C" + c + "-" + p + x] = 1;
      CPIX = { ids, ver: (j.updatedAt || "").replace(/\D/g, "") };
      softRender();
    }
  } catch (e) {}
}
const courtThumb = (it) => AUCX[it.id]?.photos?.[0] || (CPIX.ids?.[it.id] === 1 ? CPIX_PUB + it.id + "/t.webp" : null);
function loadImg(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}
async function maskPhoto(src, boxes) {
  const im = await loadImg(src);
  const W = im.naturalWidth,
    H = im.naturalHeight,
    sc = Math.min(1, 1600 / W);
  const c = document.createElement("canvas");
  c.width = Math.round(W * sc);
  c.height = Math.round(H * sc);
  const g = c.getContext("2d");
  g.drawImage(im, 0, 0, c.width, c.height);
  for (const [x, y, w, h] of boxes || []) {
    const X = Math.round(x * c.width),
      Y = Math.round(y * c.height),
      w2 = Math.max(2, Math.round(w * c.width)),
      h2 = Math.max(2, Math.round(h * c.height));
    const k = Math.max(6, Math.round(Math.min(w2, h2) / 6)),
      t = document.createElement("canvas");
    t.width = Math.max(1, Math.round(w2 / k));
    t.height = Math.max(1, Math.round(h2 / k));
    const tg = t.getContext("2d");
    tg.drawImage(c, X, Y, w2, h2, 0, 0, t.width, t.height);
    g.imageSmoothingEnabled = false;
    g.drawImage(t, 0, 0, t.width, t.height, X, Y, w2, h2);
    g.imageSmoothingEnabled = true;
  }
  return c.toDataURL("image/jpeg", 0.86);
}
/* 물건 카드를 누르는 순간 사진을 미리 받기 시작한다 (마우스만 올려도 받던 것은 서버 호출 제한에 걸려 뺌, 2026-12-28) */
["pointerdown"].forEach((ev) =>
  document.addEventListener(
    ev,
    (e) => {
      const a = e.target.closest?.('a[href^="#auc-C"]');
      if (!a) return;
      const id = decodeURIComponent(a.getAttribute("href").slice(5));
      const it = AUC.items.find((x) => x.id === id);
      if (it) loadCourtPhotos(it);
    },
    { passive: true },
  ),
);
/* 법원 자료 글에 섞여 오는 &apos; &amp;quot; 같은 기호를 원래 글자로 */
const ENT = { apos: "'", quot: '"', lt: "<", gt: ">", amp: "&", nbsp: " ", "#39": "'" };
function decEnt(v) {
  if (typeof v === "string") return v.replace(/&(?:amp;)*(apos|quot|lt|gt|amp|nbsp|#39);/g, (m, k) => ENT[k]);
  if (Array.isArray(v)) return v.map(decEnt);
  if (v && typeof v === "object") {
    const o = {};
    for (const k in v) o[k] = decEnt(v[k]);
    return o;
  }
  return v;
}
const AUCX_RETRY = {};
async function loadCourtPhotos(it) {
  const id = it.id;
  if (AUCX[id]?.photos?.length || AUCX[id]?.none || AUCX[id]?.cphLoading) return;
  AUCX[id] = { ...(AUCX[id] || {}), cphLoading: true };
  let ph = [],
    info = null,
    pending = false;
  let retry = false; // 잠시 막힘(429)·연결 실패면 '사진 없음'으로 굳히지 않고 다시 시도
  const [pr, bx] = await Promise.all([
    fetch(CPH_URL + "?id=" + encodeURIComponent(id))
      .then((r) => {
        if (!r.ok) retry = r.status === 429 || r.status >= 500;
        return r.ok ? r.json() : null;
      })
      .catch(() => ((retry = true), null)),
    fetch(CPIX_PUB + id + "/boxes.json")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);
  if (pr) {
    info = pr.info ? decEnt(pr.info) : null;
    const raw = pr.photos || [];
    if (pr.masked) {
      // 2026-12-28: 서버가 이미 가린 사진만 보낸다 (원본은 서버 밖으로 나오지 않음)
      ph = raw.map((r) => r.src).filter(Boolean);
      pending = !ph.length && (pr.pending || raw.length === 0);
    } else if (raw.length && !bx) pending = true;
    else if (raw.length) {
      // 가릴 위치와 사진을 순서·크기로 맞춘다. 맞지 않는 사진은 보여주지 않는다
      const P = bx.p || [];
      for (let i = 0; i < raw.length; i++) {
        const b = P[i],
          src = raw[i].src || "";
        const len = src.length - src.indexOf(",") - 1;
        if (!b || !b.b || Math.abs(b.len - len) > 4) continue;
        try {
          ph.push(await maskPhoto(src, b.b));
        } catch (e) {}
      }
      if (!ph.length) pending = true;
    }
  }
  AUCX[id] = ph.length ? { photos: ph, cinfo: info } : { none: !retry, pending, cinfo: info };
  if (retry && !ph.length) {
    const n = (AUCX_RETRY[id] || 0) + 1;
    AUCX_RETRY[id] = n;
    if (n <= 3) setTimeout(() => route() === "auc-" + id && loadCourtPhotos(it), 20000 * n); // 20초·40초·60초 뒤 다시
  }
  if (info) courtRights(it, info);
  if (route() !== "auc-" + id) return;
  const el = $("#aucPhotos");
  if (el) el.innerHTML = ph.length ? aucPhotosHtml(id) : courtPendingHtml(id);
  const ci = $("#courtInfo");
  if (ci) ci.innerHTML = courtInfoHtml(id);
  const rp = $("#aucReport");
  if (rp && info) rp.innerHTML = aucReportHtml(it);
  const sl = $("#aucSale");
  if (sl && info) sl.innerHTML = aucSaleHtml(it);
}
/* 매각물건명세서 요약·감정평가 요점으로 권리 위험을 정한다: 높음(인수 권리·임차권등기 등) / 주의(위반건축물·미납관리비 등) / 특이사항 없음 */
const cEmpty = (t) => !t || /^[\s\-–—.·]*(해당\s*사항\s*없음|해당\s*없음|없\s*음|무|-)?[\s\-–—.·]*$/.test(t);
function courtRights(it, info) {
  const sp = info.spec || {};
  for (const k of ["keepRights", "superficies", "remark"]) if (cEmpty(sp[k])) sp[k] = null;
  // 명세서 비고·감정평가 요점에서 판단에 영향을 주는 문구를 찾아 꼬리표로 만든다 (임차인 현황은 자료에 없어 '안전'으로는 표시하지 않음)
  const txt = [sp.remark, ...(info.appraisal || []).map((a) => a.t), ...(info.bld || []).map((b) => b.t)]
    .filter(Boolean)
    .join(" \n ")
    .replace(/\s+/g, " ");
  const H = [],
    C = [],
    add = (arr, re, t) => {
      if (posHit(txt, re) && !arr.includes(t)) arr.push(t); // '○○ 없음'은 빼고
    };
  if (sp.keepRights) H.push("인수되는 권리 있음");
  if (sp.superficies) H.push("법정지상권");
  add(H, /유치권/, "유치권 신고");
  add(H, /임차권\s*등기/, "임차권등기 · 대항력 임차인 가능성");
  add(H, /대항력\s*(있|이 있)/, "대항력 있는 임차인");
  add(H, /대지권\s*(이\s*)?(없|미등기|불명)/, "대지권 없음·미등기");
  add(H, /선순위\s*(전세권|가처분|가등기|임차)/, "선순위 권리");
  // 지분 매각: 제목에 '지분'이 있거나 명세서 비고에 공유지분·지분 매각이 적힌 경우만 (아파트 대지권 비율 '○분의 ○'은 지분 매각이 아님)
  if (/지분/.test(it.title || "") || /공유\s*지분|지분\s*(만\s*)?매각|지분\s*\d+\s*분의/.test(sp.remark || "")) H.push("지분 매각");
  add(C, /위반\s*건축물|무단\s*(증축|용도|구조)/, "위반건축물");
  const mg = txt.match(/(미납|체납)\s*관리비\s*([\d,]+)\s*원/);
  if (mg) C.push(`미납관리비 ${wonKRW(+mg[2].replace(/,/g, ""))}`);
  else add(C, /(미납|체납)\s*관리비/, "미납관리비");
  add(C, /일괄\s*매각/, "일괄매각");
  add(C, /제시\s*외/, "제시외 건물");
  add(C, /재매각/, "재매각");
  add(C, /단전|단수/, "단전·단수");
  add(C, /농지취득|농취증/, "농취증 필요");
  add(C, /분묘/, "분묘");
  add(C, /맹지|도로\s*(에\s*)?(접하지|없)/, "맹지");
  add(C, /토지\s*별도\s*등기/, "토지별도등기");
  add(C, /특별\s*매각\s*조건/, "특별매각조건");
  if (+sp.depositRate > 10 && !C.includes("재매각")) C.push(`보증금 ${sp.depositRate}%`);
  it._rights = H.length
    ? { level: "high", tags: H.concat(C), why: [H.concat(C).join(" · ")] }
    : C.length
      ? { level: "caution", court: 1, tags: C, why: [C.join(" · ") + " · 임차인 대항력은 명세서 원문 확인"] }
      : { level: "none", court: 1, tags: [], why: ["명세서상 특이사항 없음 · 임차인 대항력만 원문으로 확인하세요"] };
}
function courtInfoHtml(id) {
  const x = AUCX[id];
  if (!x || x.cphLoading) return '<div class="dsec"><h2>매각물건명세서 요약</h2><p class="note">법원경매정보에서 불러오는 중…</p></div>';
  const i = x.cinfo;
  if (!i)
    return '<div class="dsec"><h2>매각물건명세서 요약</h2><p class="note">명세서 정보를 받지 못했어요. 법원경매정보에서 원문을 확인하세요.</p></div>';
  const sp = i.spec || {},
    cs = i.cs || {},
    M = (v) => (v ? wonKRW(v) : "-"),
    D = (d) => (d ? d.slice(2).replace(/-/g, ".") : "-");
  const row = (k, v, warn) =>
    v ? `<dt>${k}</dt><dd${warn ? ' style="color:var(--hot,#d93025);font-weight:700"' : ""}>${esc(v)}</dd>` : "";
  const spec = `<div class="dsec"><h2>매각물건명세서 요약</h2>
    <dl class="facts" style="background:transparent;padding:0;gap:8px 16px">
      ${row("사건 종류", cs.name)}${cs.claim ? `<dt>청구금액</dt><dd class="num">${M(cs.claim)}</dd>` : ""}${row("경매 개시", cs.started && D(cs.started))}${row("배당요구 종기", sp.demandEnd && D(sp.demandEnd))}
      ${row('최선순위 설정 <small class="note">(말소기준등기)</small>', sp.baseRight)}
      <dt>인수되는 권리</dt><dd${sp.keepRights ? ' style="color:var(--hot,#d93025);font-weight:700"' : ""}>${sp.keepRights ? esc(sp.keepRights) : "명세서에 표시 없음"}</dd>
      <dt>법정지상권</dt><dd${sp.superficies ? ' style="color:var(--hot,#d93025);font-weight:700"' : ""}>${sp.superficies ? esc(sp.superficies) : "명세서에 표시 없음"}</dd>
      ${row("비고", sp.remark)}${sp.depositRate ? `<dt>입찰보증금</dt><dd>최저매각가격의 ${sp.depositRate}%</dd>` : ""}${row("매각결정기일", sp.decision && D(sp.decision))}
    </dl>
    <p class="note" style="margin-top:10px">${sp.writtenAt ? `명세서 작성일 ${D(sp.writtenAt)} · ` : ""}임차인 현황은 아래 정밀 리포트의 '현황조사서 임차인 요약'에서 볼 수 있어요(매각 8일 안쪽 주거용). 입찰 전에 법원경매정보에서 <b>매각물건명세서 원문과 현황조사서</b>를 꼭 확인하세요. 개인 이름은 가렸어요.</p></div>`;
  const ds = (i.dates || []).filter((d) => d.date);
  const dates = ds.length
    ? `<div class="dsec"><h2>기일 내역</h2><div class="tablewrap"><table class="mtable" style="min-width:440px"><thead><tr><th>날짜</th><th>구분</th><th class="r">최저매각가격</th><th>결과</th></tr></thead><tbody>
    ${ds.map((d) => `<tr><td class="num">${D(d.date)}${d.time ? " " + esc(d.time) : ""}</td><td>${esc(d.kind || "")}</td><td class="r num">${d.minp ? M(d.minp) : "-"}</td><td>${d.amt ? `<b>매각 ${M(d.amt)}</b>` : esc(d.result || "-")}</td></tr>`).join("")}
    </tbody></table></div><p class="note" style="margin-top:8px">유찰될 때마다 다음 기일의 최저가가 내려가요. 일정은 바뀔 수 있으니 매각기일 전에 법원경매정보에서 다시 확인하세요.</p></div>`
    : "";
  const ap = (i.appraisal || []).length
    ? `<details class="dsec"><summary style="cursor:pointer"><h2 style="display:inline">감정평가 요점</h2> <span class="note">펼쳐 보기</span></summary><dl class="facts" style="background:transparent;padding:0;gap:8px 16px;margin-top:10px">${i.appraisal.map((a) => `<dt>${esc(a.k)}</dt><dd style="white-space:pre-line">${esc(a.t)}</dd>`).join("")}${(i.bld || []).map((b) => `<dt>건물 ${esc(b.k)}</dt><dd style="white-space:pre-line">${esc(b.t)}</dd>`).join("")}${(
        i.land || []
      )
        .filter((l) => l.area)
        .map(
          (l) => `<dt>대지 ${esc(l.k)}</dt><dd>${esc(l.jimok || "")} ${esc(l.area)}${l.share ? " 중 " + esc(l.share) + " 지분" : ""}</dd>`,
        )
        .join("")}</dl></details>`
    : "";
  return spec + dates + ap;
}
/* 같은 건물·단지 지난 경매 이력 (최근 2개월 법원경매 매각결과, court-hist/00~31.json)
   건물 열쇠 = '시군구|동(리) 본번' — scripts/court-results.mjs의 bldKey와 같은 규칙. 참고 정보로만 보여준다
   (2026-12 시험: 같은 건물 이전 낙찰가를 예상 낙찰가에 섞으면 오히려 오차가 커져 계산에는 쓰지 않음) */
const bldKey = (it) => {
  const m = String(it.title || "")
    .replace(/\s+/g, " ")
    .match(/(\S+?(?:동|리|가)\d*)\s+(?:산\s*)?(\d+)(?:-\d+)?/);
  return m ? `${it.sgg || ""}|${m[1]} ${m[2]}` : null;
};
const BLDH = {},
  bldShard = (k) => {
    let h = 0;
    for (const ch of String(k)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h % 32;
  };
function loadBldHist(it) {
  const k = bldKey(it);
  if (!k || k in BLDH) return;
  BLDH[k] = null;
  fetch(`court-hist/${String(bldShard(k)).padStart(2, "0")}.json`, { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      BLDH[k] = (j?.k?.[k] || []).filter((r) => r[0] !== it.id);
      const el = $("#bldHist");
      if (el && route() === "auc-" + it.id) el.innerHTML = bldHistHtml(it);
    })
    .catch(() => {
      delete BLDH[k];
    });
}
function bldHistHtml(it) {
  const k = bldKey(it);
  if (!k) return "";
  const L = BLDH[k];
  if (!L || !L.length) return "";
  const CN = {
    apt: "아파트",
    offi: "오피스텔",
    rh: "빌라",
    sh: "단독·다가구",
    land: "토지",
    nrg: "상가·업무",
    indu: "공장·창고",
    etc: "기타",
  };
  const sold = L.filter((r) => r[2] && r[3] && r[5]),
    avg = sold.length ? Math.round((sold.reduce((s, r) => s + r[3] / r[5], 0) / sold.length) * 100) : null;
  const rows = L.slice(0, 8)
    .map(
      (r) =>
        `<tr><td class="num">${r[1].slice(2).replace(/-/g, ".")}</td><td>${esc(doneCaseNo(r[0]) || "")}<br><span class="note">${CN[r[8]] || ""} · 유찰 ${r[6]}회</span></td><td class="r num">${r[5] ? wonKRW(r[5]) : "-"}</td><td class="r num">${r[2] ? `<b>${wonKRW(r[3])}</b>${r[5] ? `<br><span class="note">감정가의 ${Math.round((r[3] / r[5]) * 100)}%</span>` : ""}` : '<span class="note">유찰</span>'}</td></tr>`,
    )
    .join("");
  return `<div class="dsec"><h2>같은 건물·단지 최근 경매</h2><p class="note" style="margin:0 0 10px">${esc(k.split("|")[1])} 주소의 최근 2개월 법원경매 매각기일 결과예요${sold.length ? ` · 낙찰 ${sold.length}건 평균 <b>감정가의 ${avg}%</b>` : ""}. 호수·면적·권리관계가 달라 이 물건 가격과 직접 같지는 않아요.</p>
  <div class="tablewrap"><table class="mtable" style="min-width:420px"><thead><tr><th>매각일</th><th>사건</th><th class="r">감정가</th><th class="r">결과</th></tr></thead><tbody>${rows}</tbody></table></div>${L.length > 8 ? `<p class="note" style="margin-top:6px">외 ${L.length - 8}건</p>` : ""}</div>`;
}
function viewCourtAuction(it) {
  if (it._d === false)
    AFTER.push(() =>
      ensureDetail(it).then(() => {
        if (route() === "auc-" + it.id) softRender();
      }),
    );
  if (AUCX[it.id]?.cinfo && !it._rights) courtRights(it, AUCX[it.id].cinfo);
  AFTER.push(() => loadAucAI(it.id));
  AFTER.push(() => showRoadview(it));
  AFTER.push(() => loadCourtPhotos(it));
  AFTER.push(() => loadBldHist(it));
  const [dl, dc] = aucDday(it),
    c = it.compare,
    per = (a) => (a ? Math.round(a / 10000).toLocaleString() + "만/㎡" : "-");
  return `<a class="back" href="#auctions">← 경매·공매 목록</a>
  <div class="dgrid"><div style="min-width:0">
    <div class="dhead"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="dday ${dc}">${dl}</span><span class="reg" style="font-size:12px;font-weight:700;color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:2px 7px">${esc(it.sido)} ${esc(it.sgg)}</span><span style="font-size:12px;font-weight:700;color:var(--accent)">${esc(it.usage)}</span><span class="chip-s">법원경매</span>${it.share ? '<span class="dday soon">지분</span>' : ""}</div>${it.plan ? `<p class="note" style="margin:8px 0 0;padding:8px 10px;border:1px solid var(--line);border-radius:8px"><b>공고 전 예정 물건</b>이에요. 매각기일은 잡혔지만 아직 법원 매각 공고 전이라 일정·최저가가 바뀌거나 취하될 수 있어요. AI 의견은 공고가 나면 받을 수 있어요.</p>` : ""}
      <h1>${esc(it.title)}</h1><p class="note" style="margin:4px 0 0">${esc(it.court || "")} · <b class="num">${esc(it.caseNo || "")}</b>${it.itemNo > 1 ? ` (물건번호 ${it.itemNo})` : ""}</p></div>
    <div id="aucPhotos">${AUCX[it.id]?.photos?.length ? aucPhotosHtml(it.id) : AUCX[it.id]?.none ? courtPendingHtml(it.id) : '<div class="aphotos loading"><div class="aph-main skel"></div></div><p class="note" style="margin:6px 0 0">법원경매정보에서 사진을 불러오는 중…</p>'}</div>
    <div class="dsec" id="rvSec" hidden style="padding:0;overflow:hidden"><div id="rvBox" style="height:300px;background:#eef1f5"></div><p class="note" style="margin:0;padding:8px 14px">카카오 로드뷰 · 물건에서 가장 가까운 촬영 지점이에요. 촬영 시기가 지금과 다를 수 있어요.</p></div>
    <div class="ticket"><div><div class="k">최저매각가격</div><div class="v num">${wonKRW(it.minp)}</div></div><div><div class="k">감정가</div><div class="v num">${it.apsl ? wonKRW(it.apsl) : "-"}</div></div><div><div class="k">감정가 대비</div><div class="v num">${it.ratio ? it.ratio + "%" : "-"}</div></div><div><div class="k">유찰</div><div class="v num">${it.fails || 0}회</div></div></div>
    ${courtStaleHtml()}<div id="aucSale">${aucSaleHtml(it)}</div>
    <div id="aucReport">${aucReportHtml(it)}</div>
    <div class="dsec aisum"><h2>주변 실거래 비교</h2>
      ${
        !c
          ? '<p class="note" style="font-size:14px">이 종류의 물건은 실거래가 비교 대상이 아니에요.</p>'
          : c.skip
            ? `<p class="note" style="font-size:14px">${esc(c.skip)}</p>`
            : `${compareBadge(c, true)}
      <dl class="facts" style="margin-top:12px"><dt>비교 기준</dt><dd>${esc(c.basis)}</dd><dt>㎡당 중앙값</dt><dd class="num">${per(c.perM2)}</dd><dt>물건 면적</dt><dd class="num">${(+c.area).toLocaleString()}㎡ (${pyeong(c.area)}평)</dd><dt>주변 시세 추정</dt><dd class="num">${wonKRW(c.est)}</dd></dl>
      ${c.samples?.length ? `<div class="tablewrap" style="margin-top:12px"><table class="mtable" style="min-width:480px"><thead><tr><th>거래일</th><th>동</th><th class="r">면적</th><th class="r">거래가</th><th class="r">㎡당</th></tr></thead><tbody>${c.samples.map((s) => `<tr><td class="num">${esc(s.date)}</td><td>${esc(s.dong)}${s.tag ? ` <span class="note">${esc(s.tag)}</span>` : ""}</td><td class="num r">${(+s.area).toLocaleString()}㎡</td><td class="num r">${wonKRW(s.amount)}</td><td class="num r">${per(s.amount / s.area)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      <p class="note" style="margin-top:10px">같은 동네·같은 종류 거래의 ㎡당 중앙값으로 계산한 참고치예요. 호실 위치·건물 상태·권리관계는 반영하지 못합니다.</p>`
      }</div>
    <div id="courtInfo">${courtInfoHtml(it.id)}</div>
    <div id="bldHist">${bldHistHtml(it)}</div>
  </div>
  <aside class="side"><div class="panel"><div style="font-weight:800;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center">입찰은 법원에서 ${heartBtn("auction", it.id, it.title)}</div><p class="note" style="font-size:13px;margin:0 0 12px">법원경매정보 <b>경매사건검색</b>에서 법원을 <b>${esc(it.court || "")}</b>으로 고르고 사건번호를 넣으면 명세서를 볼 수 있어요.</p>
    <button type="button" class="btn" style="width:100%;justify-content:center;margin-bottom:8px" data-copy="${esc(it.caseNo || "")}">사건번호 복사 (${esc(it.caseNo || "")})</button>
    <a class="btn primary" style="width:100%;justify-content:center" href="${esc(COURT_CASE_URL)}" target="_blank" rel="noopener">법원경매정보 열기</a></div>
    ${storefitBox(it)}
    <div class="panel note" style="font-size:13px">자료: 대법원 법원경매정보, 국토교통부 실거래가${COURT.updatedAt && fmtTime(COURT.updatedAt) ? "<br>" + fmtTime(COURT.updatedAt) + " 갱신" : ""}</div></aside></div>`;
}
/* 개별공시지가(국토교통부, 브이월드): it.gsj = [기준연도, ㎡당 원] · 토지는 면적을 곱한 금액과 감정가 배율도 */
function gsjRow(it) {
  const g = it.gsj;
  if (!g || !g[1]) return "";
  const per = g[1] >= 1e4 ? `${(Math.round(g[1] / 1e3) / 10).toLocaleString()}만 원` : `${g[1].toLocaleString()}원`;
  const land = it.cat === "land" && +it.area > 0,
    tot = land ? Math.round(g[1] * it.area) : 0;
  return `<dt>개별공시지가</dt><dd class="num">㎡당 <b>${per}</b> <span class="note">(${g[0]}년 기준${land ? "" : " · 건물이 있는 땅(필지) 전체 기준"})</span>${land ? `<br>× 토지 ${(+it.area).toLocaleString()}㎡ = <b>${wonKRW(tot)}</b>${it.apsl && tot ? ` <span class="note">· 감정가는 공시지가의 ${(it.apsl / tot).toFixed(1)}배</span>` : ""}` : ""}</dd>`;
}
/* 주택 공시가격(국토교통부, 브이월드): it.hpc = [기준연도, 원] · 아파트·빌라는 공동주택가격(해당 동·호), 단독주택은 개별주택가격 */
function hpcRow(it) {
  const h = it.hpc;
  if (!h || !h[1]) return "";
  return `<dt>${it.cat === "sh" ? "개별주택가격" : "공동주택가격"}</dt><dd class="num"><b>${wonKRW(h[1])}</b> <span class="note">(${h[0]}년 공시${it.apsl ? ` · 감정가는 공시가격의 ${(it.apsl / h[1]).toFixed(1)}배` : ""})</span></dd>`;
}
function aucSaleHtml(it) {
  return `<div class="dsec dsale"><h2>매각 정보</h2><dl class="facts" style="background:transparent;padding:0;gap:8px 16px"><dt>매각기일</dt><dd class="num"><b>${esc(it.bidEnd || "-")}</b>${(() => {
    const [dl] = aucDday(it);
    return dl ? ` <span class="note">(${esc(dl)})</span>` : "";
  })()}</dd><dt>매각장소</dt><dd>${esc(it.place || "-")}</dd><dt>법원·담당</dt><dd>${esc(it.org || it.court || "-")}${it.tel ? ` · <span class="num">${esc(it.tel)}</span>` : ""}</dd><dt>사건번호</dt><dd class="num">${esc(it.caseNo || "-")}${it.itemNo > 1 ? ` · 물건번호 ${it.itemNo}` : ""}</dd>${
    it.minp
      ? `<dt>입찰보증금</dt><dd class="num">${(() => {
          const r = +AUCX[it.id]?.cinfo?.spec?.depositRate || 10;
          return `약 ${wonKRW(Math.round((it.minp * r) / 100))} <span class="note">(최저가의 ${r}%${r > 10 ? " · 특별매각조건" : ""})</span>`;
        })()}</dd>`
      : ""
  }${hpcRow(it)}${gsjRow(it)}<dt>소재지</dt><dd>${esc(it.title)}</dd>${it.struct ? `<dt>구조·면적</dt><dd>${esc(it.struct)}</dd>` : ""}${it.area ? `<dt>면적</dt><dd class="num">${(+it.area).toLocaleString()}㎡ (${pyeong(it.area)}평)</dd>` : ""}</dl></div>`;
}
function aucReportHtml(it) {
  const h = aucReportHtml0(it);
  return it.src === "court"
    ? h
        .replace(/공매재산명세서/g, "매각물건명세서")
        .replace(/온비드 물건 상세의/g, "법원경매정보 사건 상세의")
        .replace(/온비드 공고에/g, "법원경매 목록에")
        .replace(/온비드 원문/g, "법원경매정보")
        .replace(
          /위 자료와 온비드 공고를 AI가 읽고 장단점과/g,
          "매각물건명세서 요약·법원경매 낙찰 통계와 위 자료를 AI가 읽고 장단점·입찰가 범위와",
        )
    : h;
}
/* 상세 리포트 = ① 무료 요약(등급·시세 대비·권리 단계·예상 낙찰가) + ② 리얼픽 정밀 리포트(권리 종합·현황조사서 임차인·입찰가 가이드·수익·AI 해설·체크리스트·인쇄)
 * 2026-12-27: 따로 있던 'AI 의견'을 정밀 리포트의 마지막 해설로 합침. REPORT_LOCK(00-core)를 켜면 정밀 리포트 본문이 회원 전용(결제 준비 후) */
function tenantHtml(it) {
  const r = it.rt,
    t = r && r[4];
  if (!Array.isArray(t)) return "";
  const [n, senior, first, dep, conf, own] = t,
    D = (v) => (v && String(v).length === 8 ? `${String(v).slice(0, 4)}. ${+String(v).slice(4, 6)}. ${+String(v).slice(6)}.` : "-");
  const verdict =
    senior === 1
      ? `<b class="rk-hot">최선순위 설정일보다 먼저 전입한 임차인이 있어요</b> — 대항력이 있으면 배당받지 못한 보증금을 낙찰자가 떠안을 수 있어요 (배당요구·확정일자에 따라 달라짐)`
      : senior === 0
        ? n
          ? `<b class="rk-ok">임차인 모두 최선순위 설정일 뒤에 전입했어요</b> — 대항력이 없을 가능성이 커요`
          : own
            ? "<b>소유자(채무자)가 살고 있어요</b> — 조사된 임차인 없음"
            : "<b>조사된 임차인이 없어요</b>"
        : "전입일을 최선순위 설정일과 비교하지 못했어요 — 원본 확인 필요";
  return `<div class="rpt-ten"><h4>현황조사서 임차인 요약 <small class="note">법원 집행관 조사 기준 · 이름은 저장하지 않아요</small></h4>
    <div class="rpt-ten-g"><div><span>조사된 임차인</span><b>${n}명</b></div><div><span>최선순위 설정일</span><b>${D(r[2])}</b></div><div><span>가장 이른 전입일</span><b>${n ? D(first) : "-"}</b></div><div><span>보증금 합계</span><b>${dep ? (+dep).toLocaleString() + "만 원" : n ? "미상" : "-"}</b></div><div><span>확정일자</span><b>${n ? (conf ? "받은 임차인 있음" : "확인 안 됨") : "-"}</b></div></div>
    <p>${verdict}</p></div>`;
}
/* 유료 정보(예상 낙찰가·입찰가 범위·내 자금 계산)를 보여 줄지: 입찰 리포트를 받은 물건이거나, 리포트 대상이 아닌 물건(내 물건 분석 등) */
const aucOpen = (it) =>
  !PAYWALL ||
  (it._lockAs
    ? !!AUCAI[it._lockAs]?.data // 분석기에서 진행 중인 물건을 불러온 경우: 그 물건의 리포트를 받았을 때만
    : !!it._noAI || String(it.id).startsWith("ana-") || !!AUCAI[it.id]?.data);
/* 잠긴 칸: 흐린 자리 + 리포트 받으면 공개 */
const lockTile = (label, sub, extra = "") =>
  `<div class="pw-tile"><span>${label}</span><b class="num pw-blur" aria-hidden="true">0억 0,000만원</b><em>🔒 ${sub || "입찰 리포트를 받으면 공개돼요"}</em>${extra}</div>`;
/* ③ 내 자금 계산 (2026-12-27): 목적·입찰가·현금·대출·보유 주택을 넣으면 낙찰 후 실제로 필요한 내 돈을 계산 (AI 아님, 수익률 계산기와 같은 식)
   입력값은 이 기기에만 저장 (rp_myfund) */
let MYF = { goal: "live", cash: "", ltv: 70, own: 0, bid: {} };
try {
  Object.assign(MYF, JSON.parse(localStorage.getItem("rp_myfund") || "{}"));
} catch (_) {
  /* 저장소를 못 쓰면 기본값 */
}
const myfSave = () => {
  try {
    localStorage.setItem("rp_myfund", JSON.stringify(MYF));
  } catch (_) {
    /* 무시 */
  }
};
function myFundCalc(it, a) {
  const range = AUCAI[it.id]?.data?.range,
    expW = a.sim ? a.sim.assume_.avgBid : null;
  const bidW = MYF.bid[it.id] ? +MYF.bid[it.id] * 1e4 : range?.mid || expW || it.minp;
  const house = CAT_TYPE(it.cat) === "house";
  const sell = MYF.goal === "inv" && a.est;
  const r = calcRun({
    ...CALC_DEF(),
    ...calcPrefill(it, a, bidW),
    ltv: +MYF.ltv || 0,
    houses: house ? 1 + (+MYF.own || 0) : 1,
    exit: sell ? "sell" : "hold",
  });
  const t = it.rt && it.rt[4],
    senior = Array.isArray(t) && t[1] === 1 && t[3] ? t[3] * 1e4 : 0;
  return { r, bidW, house, sell, senior, range, expW };
}
function myFundOut(it, a) {
  const { r, house, sell, senior } = myFundCalc(it, a);
  const cash = +String(MYF.cash).replace(/,/g, "") * 1e4 || 0,
    gap = cash ? cash - r.upfront : null;
  const row = (k, v, s = "") => `<tr><th>${k}</th><td class="num">${v}</td><td class="note">${s}</td></tr>`;
  return `<table class="mf-tbl">
      ${row("입찰 당일 보증금", M(r.deposit), r.depRate && r.depRate !== 10 ? `명세서 기준 최저가의 ${r.depRate}%` : "최저가의 10% · 재매각이면 20~30%일 수 있어요")}
      ${row("잔금 (낙찰가 − 대출)", M(r.bid - r.loan), r.loan ? `대출 ${M(r.loan)} (${+MYF.ltv}%) 가정` : "대출 없이")}
      ${row("취득세 등", M(r.acq), `${r.acqRate}%${house ? ` · 이 물건 포함 ${r.n}주택` : ""}`)}
      ${row("법무·등기 비용", M(r.legal), "대략")}
      ${r.evict ? row("명도 비용", M(r.evict), "점유자 이사비·집행 비용 대략") : ""}
      ${row("수리비", M(r.fix), "내부를 못 봐서 면적·종류 기준 대략")}
      ${r.assume ? row("인수할 수 있는 보증금", M(r.assume), "명세서·현황조사서 기준 최대치 · 배당에 따라 줄 수 있음") : ""}
      <tr class="mf-sum"><th>낙찰 후 필요한 내 돈</th><td class="num"><b>${M(r.upfront)}</b></td><td class="note">${r.loan ? `대출 이자 월 약 ${M(r.interest / r.months)} (연 ${r.rate}%)` : ""}</td></tr>
      ${gap != null ? `<tr class="mf-gap ${gap < 0 ? "neg" : "pos"}"><th>내 현금과 비교</th><td class="num"><b>${gap < 0 ? "부족 " + M(-gap) : "여유 " + M(gap)}</b></td><td class="note">${gap < 0 ? "대출 비율을 높이거나 입찰가를 낮춰야 해요" : ""}</td></tr>` : ""}
      ${sell ? `<tr><th>2년 뒤 시세에 팔면</th><td class="num ${r.profit < 0 ? "rk-hot" : ""}"><b>${M(r.profit)}</b></td><td class="note">내 돈 대비 ${pctTxt(r.roi)} · 세금·이자·중개비 뺀 순수익</td></tr>` : ""}
    </table>
    ${r.assume ? `<p class="mf-warn">⚠ 낙찰자가 떠안을 수 있는 보증금 <b>최대 ${M(r.assume)}</b>를 위 금액에 넣었어요. 배당요구·확정일자에 따라 실제로는 줄거나 없을 수 있어요.</p>` : senior ? `<p class="mf-warn">⚠ 현황조사서상 선순위 임차인이 있어요. 배당을 못 받은 보증금을 떠안으면 <b>최대 ${M(senior)}</b>가 더 들 수 있어요 (배당요구·확정일자에 따라 달라짐).</p>` : ""}
    <p class="note">실제 대출 한도는 지역 규제·소득·은행에 따라 달라요(경락잔금대출은 은행에 확인). 명도·수리비는 대략치예요. <a href="#calc" data-calcfrom="${esc(it.id)}">세금까지 자세히 계산하기</a></p>`;
}
function myFundHtml(it, a) {
  if (!it.minp) return "";
  const { bidW, house, range, expW } = myFundCalc(it, a);
  const chip = (k, v, label) =>
    `<button type="button" class="mf-chip${String(MYF[k]) === String(v) ? " on" : ""}" data-mf="${k}" data-v="${v}">${label}</button>`;
  const bidChips = (
    range
      ? [
          ["보수적", range.lo],
          ["보통", range.mid],
          ["적극적", range.hi],
        ]
      : [["최저가", it.minp], ...(expW ? [["예상 낙찰가", expW]] : [])]
  )
    .map(
      ([l, v]) =>
        `<button type="button" class="mf-chip${Math.round(bidW / 1e4) === Math.round(v / 1e4) ? " on" : ""}" data-mfbid="${esc(it.id)}" data-v="${Math.round(v / 1e4)}">${l} ${M(v)}</button>`,
    )
    .join("");
  return `<div class="rpt-sec mf" data-mfsec="${esc(it.id)}"><h3>③ 내 자금 계산 <span class="note" style="font-weight:400">내 상황을 넣으면 낙찰 후 실제로 필요한 돈을 계산해요</span></h3>
    <div class="mf-in">
      <div class="mf-row"><span>목적</span>${chip("goal", "live", "실거주")}${chip("goal", "inv", "투자 (2년 뒤 매도)")}</div>
      <div class="mf-row"><span>입찰가</span>${bidChips}<label class="mf-num"><input data-mfbidin="${esc(it.id)}" inputmode="numeric" value="${Math.round(bidW / 1e4)}" aria-label="입찰가 직접 입력(만원)"><i>만원</i></label></div>
      <div class="mf-row"><span>대출</span>${[0, 50, 60, 70, 80].map((v) => chip("ltv", v, v ? v + "%" : "안 받음")).join("")}</div>
      ${house ? `<div class="mf-row"><span>지금 가진 집</span>${chip("own", 0, "없음")}${chip("own", 1, "1채")}${chip("own", 2, "2채 이상")}</div>` : ""}
      <div class="mf-row"><span>가진 현금</span><label class="mf-num"><input data-mfcash inputmode="numeric" value="${esc(String(MYF.cash || ""))}" placeholder="예: 5000" aria-label="가진 현금(만원)"><i>만원</i></label><span class="note">넣으면 여유·부족을 알려 드려요</span></div>
    </div>
    <div class="mf-out">${myFundOut(it, a)}</div></div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-mf],[data-mfbid]");
  if (!b) return;
  if (b.dataset.mfbid) MYF.bid[b.dataset.mfbid] = +b.dataset.v;
  else MYF[b.dataset.mf] = b.dataset.mf === "goal" ? b.dataset.v : +b.dataset.v;
  myfSave();
  const it = AUC.items.find((x) => String(x.id) === (b.dataset.mfbid || b.closest("[data-mfsec]")?.dataset.mfsec));
  if (!it) return;
  const sec = document.querySelector(`[data-mfsec="${CSS.escape(String(it.id))}"]`);
  if (sec) mfRefresh(sec, it);
  else if (route() === "auc-" + it.id) softRender();
});
/* 버튼을 눌러도 페이지 전체를 다시 그리지 않고(깜빡임 방지) ③ 칸만 고친다: 고른 버튼 표시 · 입찰가 칸 · 결과표 숫자를 부드럽게 바꿈 */
function mfRefresh(sec, it) {
  const a = aucAnalyze(it),
    { bidW } = myFundCalc(it, a),
    man = Math.round(bidW / 1e4);
  sec.querySelectorAll("[data-mf]").forEach((c) => c.classList.toggle("on", String(MYF[c.dataset.mf]) === c.dataset.v));
  sec.querySelectorAll("[data-mfbid]").forEach((c) => c.classList.toggle("on", +c.dataset.v === man));
  const inp = sec.querySelector("[data-mfbidin]");
  if (inp && document.activeElement !== inp) inp.value = man;
  mfAnimate(sec.querySelector(".mf-out"), myFundOut(it, a));
}
// "1억 4,520만원" 같은 금액 글자 → 만원 단위 숫자와 앞뒤 글자
function mfMoney(s) {
  const m = /(−)?(?:(\d+)억\s?)?(?:([\d,]+)만)?원/.exec(s || "");
  if (!m || (!m[2] && !m[3])) return null;
  const v = (+m[2] || 0) * 1e4 + (+String(m[3] || "0").replace(/,/g, "") || 0);
  return { v: m[1] ? -v : v, pre: s.slice(0, m.index), post: s.slice(m.index + m[0].length) };
}
function mfAnimate(box, html) {
  if (!box) return;
  const old = {};
  box.querySelectorAll("tr").forEach((tr) => {
    const k = tr.querySelector("th")?.textContent,
      td = tr.querySelector("td.num");
    if (k && td) old[k] = td.textContent;
  });
  box.innerHTML = html;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  box.querySelectorAll("tr").forEach((tr) => {
    const k = tr.querySelector("th")?.textContent,
      td = tr.querySelector("td.num"),
      el = td && (td.querySelector("b") || td);
    if (!el || !(k in old)) return;
    const from = mfMoney(old[k]),
      to = mfMoney(el.textContent);
    if (!from || !to || from.v === to.v || from.pre !== to.pre) return;
    el.textContent = from.pre + M(from.v * 1e4) + from.post; // 첫 화면부터 이전 숫자에서 출발 (새 숫자가 한 번 번쩍이지 않게)
    const t0 = performance.now(),
      dur = 380;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur),
        e = 1 - Math.pow(1 - p, 3);
      el.textContent = to.pre + M((from.v + (to.v - from.v) * e) * 1e4) + to.post;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
document.addEventListener("input", (e) => {
  const el = e.target;
  if (!el.matches("[data-mfcash],[data-mfbidin]")) return;
  const v = el.value.replace(/[^\d]/g, "");
  if (el.dataset.mfbidin) MYF.bid[el.dataset.mfbidin] = v ? +v : 0;
  else MYF.cash = v;
  myfSave();
  const sec = el.closest("[data-mfsec]"),
    it = sec && AUC.items.find((x) => String(x.id) === sec.dataset.mfsec);
  if (it) {
    mfAnimate(sec.querySelector(".mf-out"), myFundOut(it, aucAnalyze(it)));
    if (el.dataset.mfbidin) sec.querySelectorAll("[data-mfbid]").forEach((c) => c.classList.toggle("on", +c.dataset.v === +v));
  }
});
function aucReportHtml0(it) {
  const a = aucAnalyze(it);
  const [rk, rc] = RISK_TXT[a.rights.level];
  const sim = a.sim;
  const ai = AUCAI[it.id];
  const court = it.src === "court";
  const noMk = !a.est,
    noRk = a.rights.level === "unknown";
  // 예상 낙찰가: 비슷한 물건(지역·종류·유찰 횟수) 낙찰가율 × 최저가
  const wr = it.minp ? winRatio(it.sido, it.cat, court || !!it._court, it.fails, it.sgg, it.area) : null,
    expW = sim ? sim.assume_.avgBid : wr ? Math.round((it.minp * wr.r) / 100 / 1e5) * 1e5 : null;
  /* ① 무료 요약 */
  const sumTiles = [
    !noMk
      ? `<div><span>${it.compare?.src === "gsj" ? "공시지가 기반 시세 추정" : "주변 시세 추정"}</span><b class="num">${M(a.est)}</b><em>${a.disc != null ? `최저가 ${pctTxt(a.disc)}` : ""}</em></div>`
      : "",
    noRk
      ? `<div><span>권리 위험</span><b class="rk-${RISK_TXT.unknown[1]}">${RISK_TXT.unknown[0]}</b><em>${court ? "명세서 공개 후 반영" : "명세서 직접 확인"}</em></div>`
      : `<div><span>권리 위험${a.rights.spec ? ` <small>명세서${a.rights.specDay ? " " + a.rights.specDay : ""}${a.rights.ten ? " · 현황조사서" : ""}</small>` : ""}</span><b class="rk-${rc}">${rk}</b><em>${esc(a.rights.why[0] || "")}</em></div>`,
    expW && !aucOpen(it)
      ? lockTile("예상 낙찰가 <small>비슷한 물건 낙찰 기준</small>", "", court ? trackBadge(it) : "")
      : expW
        ? `<div><span>예상 낙찰가 <small>비슷한 물건 낙찰 기준</small></span><b class="num">${M(expW)}</b><em>최저가의 ${Math.round(sim ? sim.assume_.ratio : wr.r)}% · ${esc(sim ? sim.assume_.basis : wr.basis || "")}</em>${court ? trackBadge(it) : ""}</div>`
        : "",
  ].filter(Boolean);
  const miss = [];
  if (noMk)
    miss.push(
      `주변에 비교할 실거래가 부족해 <b>시세·참고 입찰가·예상 수익</b>은 계산하지 않았어요.${it.compare?.skip ? " (" + esc(it.compare.skip) + ")" : ""} ${a.basis === "apsl" ? `그래서 등급은 <b>감정가(${it.apslAdj ? `지금 가격 환산 ${M(it.apslAdj)}` : M(it.apsl)}) 대비 최저가</b>와 유찰·권리만으로 매겼어요. 실제 시세와 다를 수 있어 최고 B등급까지만 줘요.` : "감정가와 최저입찰가를 기준으로 판단해 주세요."}`,
    );
  if (noRk)
    miss.push(
      court
        ? specOpenMsg(it)
        : "등급은 <b>가격·시세·유찰 기준</b>이에요. 온비드 공고에 권리 관계 정보가 없어 <b>권리 관계는 반영 전</b>이에요. 입찰 전에 등기부등본과 공매재산명세서를 꼭 확인하세요.",
    );
  const rkc = String(it.id).startsWith("ana-") || (it._rights && !RCK.get(it.id)) ? null : RCK.get(it.id) || { checked: false, rights: {} };
  const rckUI =
    rkc && (noRk || rkc.checked)
      ? `<details class="rck"${!rkc.checked || RCK_OPEN.has(String(it.id)) ? " open" : ""}><summary>${rkc.checked ? `<b>내가 체크한 권리 결과를 등급에 반영했어요</b> · 고치기` : "<b>공매재산명세서를 보고 직접 체크하기</b> · 체크하면 권리 위험과 등급에 바로 반영돼요"}</summary>
        <p class="note">온비드 물건 상세의 <b>공매재산명세서·감정평가서</b>를 열어 해당하는 항목만 체크하세요. 체크 결과는 이 기기에만 저장돼요.</p>
        <div class="rck-list">${ANA_RIGHTS.map(([k, l, lv]) => `<label class="lv-${lv}"><input type="checkbox" data-rck="${esc(it.id)}" data-k="${k}" ${rkc.rights?.[k] ? "checked" : ""}> ${l}</label>`).join("")}</div>
        <div class="rck-act"><label class="rck-ok"><input type="checkbox" data-rck="${esc(it.id)}" data-k="__checked" ${rkc.checked ? "checked" : ""}> 명세서를 확인했어요 ${Object.values(rkc.rights || {}).some(Boolean) ? "" : "(해당 항목 없음)"}</label>${rkc.checked || Object.values(rkc.rights || {}).some(Boolean) ? `<button type="button" class="btn sm" data-rck-reset="${esc(it.id)}">지우기</button>` : ""}</div></details>`
      : "";
  /* ② 정밀 리포트 */
  const consList = [
    ...a.cons,
    ...(noRk
      ? [
          court
            ? "권리 관계(임차인·인수할 권리)는 아직 확인 전이에요 — 매각물건명세서가 나오면 꼭 확인하세요"
            : "권리 관계(임차인·인수할 권리)는 아직 확인 전이에요 — 등기부등본·공매재산명세서를 꼭 확인하세요",
        ]
      : []),
  ].filter((v, i, s2) => s2.indexOf(v) === i);
  const rightsSec = `<div class="rpt-sec"><h3>① 권리 종합</h3>
    ${noRk ? `<p class="note">${court ? "매각물건명세서가 공개되면(보통 매각기일 7일 전) 인수 권리와 임차인 요약이 여기에 정리돼요." : "온비드 공고에는 권리 정보가 없어요. 위 '직접 체크하기'로 반영할 수 있어요."}</p>` : `<p class="rpt-rk"><b class="rk-${rc}">권리 위험 ${rk}</b>${a.rights.spec ? ` <span class="note">매각물건명세서${a.rights.specDay ? " " + a.rights.specDay + " 작성" : ""} 요약${a.rights.ten ? " + 현황조사서" : ""} 기준</span>` : ""}</p><ul>${a.rights.why.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`}
    ${court ? tenantHtml(it) : ""}
    ${ai?.data?.rights?.length ? `<div class="rpt-ailine"><span class="aibadge">입찰 리포트</span><ul>${ai.data.rights.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}</div>`;
  // ② 입찰가 가이드 (2026-12-28 결정, 실장님 피드백): 고객에게 큰 숫자는 한 범위만
  //  - 법원경매(입찰 리포트의 range 있음): 큰 숫자 = 실제 낙찰 기준 보수·보통·적극, 시세 기준은 '넘지 말 상한선' 한 줄
  //  - 공매 등 range 없음: '시세 기준 상한선(시세의 78~88%)' + 유찰 반영 예상 낙찰가보다 높을 수 있다는 안내
  const rg = ai?.data?.range,
    cap = a.fair && !a.fair.tight ? a.fair.hi : null;
  const capLine = cap
    ? `<p class="note bid-gap">시세 기준 상한선 <b>${M(cap)}</b> (시세의 88%) — 이보다 높게 쓰면 시세보다 싸게 사는 의미가 줄어요.</p>`
    : "";
  const tightBox =
    a.fair && a.fair.tight
      ? `<div class="rpt-tiles few"><div class="hl hl-warn"><span>시세 기준 상한선</span><b class="num">이번 회차는 유찰 후 검토</b><em>시세 기준 상한선은 <b>${M(a.fair.rawHi)}</b>(시세의 88%)인데 최저가(${M(it.minp)})가 이보다 높아요</em><em>유찰되면 다음 최저가 약 <b>${M(a.fair.next)}</b> (보통 ${a.fair.stepPct}% 하락${a.fair.court ? ", 법원에 따라 30%" : ""})${a.fair.rounds > 1 ? ` · 상한선 아래까지 유찰 약 ${a.fair.rounds}회` : ""}</em></div></div>`
      : "";
  const rgTile = (label, v, cls = "") =>
    `<button type="button" class="${cls}" data-mfbid="${esc(it.id)}" data-v="${Math.round(v / 1e4)}" title="③ 내 자금 계산에 이 금액으로 반영"><span>${label}</span><b class="num">${wonKRW(v)}</b>${cap && v > cap ? '<em class="over">상한선 초과</em>' : ""}</button>`;
  const rgBox = rg
    ? `<div class="aiop-bid"><div class="rg">${rgTile("보수적 (하위 25%)", rg.lo)}${rgTile("보통 (중간값)", rg.mid, "mid")}${rgTile("적극적 (상위 25%)", rg.hi)}</div><p class="note">비슷한 물건 실제 낙찰 기준 · 하나를 누르면 ③ 내 자금 계산에 바로 반영돼요. ${esc(rg.basis)}${rg.sell ? ` · ${esc(rg.sell)}` : ""}. 인수되는 권리·수리비·명도 비용은 빠져 있어요.</p></div>`
    : "";
  const fairBox =
    !rg && a.fair && !a.fair.tight
      ? `<div class="rpt-tiles few"><div class="hl"><span>시세 기준 상한선 <small>시세의 78~88%</small></span><b class="num">${a.fair.lo === a.fair.hi ? M(a.fair.lo) : `${M(a.fair.lo).replace("원", "")}~${M(a.fair.hi)}`}</b><em>넘지 않을 금액으로 보세요</em></div></div>${expW ? `<p class="note bid-gap">유찰 반영 예상 낙찰가(${M(expW)})보다 높을 수 있어요. 예상 낙찰가는 실제 낙찰 수준, 상한선은 넘지 않을 금액으로 보세요.</p>` : ""}`
      : "";
  const bidSec = !aucOpen(it)
    ? `<div class="rpt-sec"><h3>② 입찰가 가이드</h3><div class="rpt-tiles few pw-row">${lockTile("보수적 · 보통 · 적극적 입찰가 · 시세 기준 상한선")}</div></div>`
    : `<div class="rpt-sec"><h3>② 입찰가 가이드</h3>
    ${rg ? rgBox + (tightBox || capLine) : tightBox || fairBox || '<p class="note">시세 추정이 없어 시세 기준 상한선은 계산하지 않았어요.</p>'}
    ${ai?.data?.bid?.length || ai?.data?.price?.length ? `<div class="rpt-ailine"><span class="aibadge">입찰 리포트</span><ul>${[...(ai.data.price || []), ...(ai.data.bid || [])].map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}</div>`;
  const simSec = aucOpen(it)
    ? myFundHtml(it, a)
    : `<div class="rpt-sec"><h3>③ 내 자금 계산</h3><p class="note pw-note">🔒 입찰 리포트를 받으면, 목적·대출·가진 현금을 넣어 <b>낙찰 후 실제로 필요한 내 돈</b>과 여유·부족을 계산해 드려요.</p></div>`;
  const pc =
    ai?.data?.pros?.length || ai?.data?.risks?.length
      ? { p: ai.data.pros || [], c: ai.data.risks || [], ai: true }
      : aucOpen(it)
        ? { p: a.pros, c: consList, ai: false }
        : { p: a.pros.map((t) => a.lockTxt?.[t] || t), c: consList.map((t) => a.lockTxt?.[t] || t), ai: false }; // 잠긴 상태: 참고 입찰가 금액·수익률 빼기
  const pcSec = `<div class="rpt-sec"><h3>④ 좋은 점 · 확인할 점${pc.ai ? ' <span class="aibadge">입찰 리포트</span>' : ""}</h3><div class="rpt-pc"><div class="pro"><h3>좋은 점</h3>${pc.p.length ? `<ul>${pc.p.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : '<p class="note">눈에 띄는 장점이 없어요</p>'}</div>
      <div class="con"><h3>확인할 점</h3><ul>${pc.c.map((t) => `<li>${esc(t)}</li>`).join("") || `<li>${a.rights.spec ? "명세서 요약상 특별히 걸리는 점이 없어요 — 점유 상태는 현장에서 확인하세요" : "특별히 걸리는 점이 없어요"}</li>`}</ul></div></div></div>`;
  const aiCost = CREDIT.cfg?.enforce
    ? `회원 · ${(+CREDIT.cfg.ai_cost || 0).toLocaleString()}크레딧, 같은 물건은 다시 볼 때 차감 없음`
    : "회원 · 하루 사용 횟수에서 1회 차감 · 참고용 리포트예요";
  const aiD = ai?.data || ai?.live,
    v7 = aiD && (aiD.v || 0) >= 7;
  const aiH = `<span class="aigen" title="인공지능기본법에 따라 AI가 만든 글임을 표시해요">AI 생성</span>`;
  const aiSec =
    it._noAI || !aiD
      ? ""
      : `<div class="rpt-sec"><h3>⑤ ${v7 ? "입찰까지 할 일" : "입찰 리포트"} ${aiH}</h3>${aiOpinionHtml(aiD, ai?.data ? it.id : null, !ai?.data)}</div>`;
  // v7: 입찰 리포트의 결론·목적별 판단은 정밀 리포트 맨 위에 (화면 숫자를 되풀이하지 않는 결론부터)
  const goalLine = (t) => (MYF.goal === "inv" ? /^투자/.test(t) : /^실거주/.test(t));
  const aiTop =
    v7 && !it._noAI
      ? `<div class="rpt-ai-top"><div class="rpt-ai-top-h"><b>입찰 리포트 결론</b>${aiH}</div>${aiD.summary ? `<p class="sum">${esc(aiD.summary)}</p>` : ai?.live ? '<p class="note"><span class="aiop-dot"></span>작성 중이에요… 끝까지 1분 안쪽</p>' : ""}${aiD.purpose?.length ? `<ul class="rpt-ai-goal">${aiD.purpose.map((t) => `<li class="${goalLine(t) ? "on" : ""}">${esc(t)}</li>`).join("")}</ul><p class="note" style="margin:4px 0 0">아래 ③에서 목적을 바꾸면 해당 줄이 강조돼요.</p>` : ""}</div>`
      : "";
  // 입찰 리포트 받기: 요약 바로 아래 큰 안내 카드의 버튼 하나만 (2026-12-27 피드백: 버튼이 여러 개면 산만함)
  const aiBtnTxt = ai?.loading
    ? "작성 중…"
    : CREDIT.cfg?.enforce
      ? `입찰 리포트 받기 · ${(+CREDIT.cfg.ai_cost || 0).toLocaleString()}크레딧`
      : "입찰 리포트 받기";
  const aiPromo =
    it._noAI || ai?.data || ai?.live
      ? ""
      : `<div class="rpt-ai-promo"><div class="rpt-ai-promo-t"><b>✨ 이 물건의 입찰 리포트를 만들어 드려요</b><ul>${PAYWALL ? '<li><b style="display:inline;font-size:inherit;color:inherit">예상 낙찰가·입찰가 범위·내 자금 계산</b>이 함께 열려요</li>' : ""}<li>${court ? "명세서·현황조사서로 본 권리 관계와 임차인 대항력" : "공고 자료로 본 권리·점유 관계"}</li><li>근처 실제 낙찰 사례로 본 입찰가 판단과, 위험이 돈으로 얼마나 되는지</li><li>실거주·투자 목적별 판단과 매각기일까지 날짜별 할 일</li></ul><span class="note">${aiCost}</span></div><button type="button" class="btn primary rpt-ai-go" data-aucai="${esc(it.id)}" ${ai?.loading ? "disabled" : ""}>${aiBtnTxt}</button>${ai?.stale ? `<p class="note rpt-ai-err" style="color:inherit">최저가가 바뀌어 이전 리포트는 숨겼어요. 새 가격으로 다시 받아 보세요.</p>` : ""}${ai?.error ? `<p class="note rpt-ai-err">${esc(ai.error)}${ai.credit ? ` <a href="#my" data-gocredit>크레딧 충전하기</a>` : ""}</p>` : ""}</div>`;
  const locked = REPORT_LOCK && !(typeof AUTH !== "undefined" && AUTH.session);
  const proBody = `${rightsSec}${bidSec}${simSec}${pcSec}${aiSec}`;
  return `<div class="rpt" data-rpt="${esc(it.id)}">
    <div class="rpt-head"><div><b>리얼픽 요약</b><span class="note">자동 계산한 참고 자료</span></div><span class="rpt-score g-${a.grade === "-" ? "x" : a.grade}"><i>${a.grade}</i><small>${noRk && a.grade === "A" ? "가격 조건 좋음" : noRk && a.grade === "B" ? "가격 조건 괜찮음" : GRADE_TXT[a.grade]}${noRk && a.grade !== "-" ? '<em class="rpt-basis rpt-rk0">권리 확인 전</em>' : ""}${a.basis === "apsl" ? '<em class="rpt-basis">감정가 기준</em>' : a.basis === "gsj" ? '<em class="rpt-basis">공시지가 추정</em>' : ""}</small></span></div>
    ${sumTiles.length ? `<div class="rpt-tiles${sumTiles.length < 4 ? " few" : ""}">${sumTiles.join("")}</div>` : ""}
    ${miss.length ? `<div class="rpt-miss">${miss.map((m) => `<p>${m}</p>`).join("")}</div>` : ""}
    ${aiPromo}
    ${rckUI}
    <div class="rpt-pro"><div class="rpt-pro-head"><div><b>리얼픽 정밀 리포트</b><span class="note">권리 종합 · 입찰가 가이드 · 내 자금 계산 · 좋은 점과 확인할 점 · 입찰까지 할 일</span></div><div class="rpt-pro-act"><button type="button" class="btn sm" data-rptprint="${esc(it.id)}">🖨 인쇄·PDF</button></div></div>
      ${locked ? "" : aiTop}
      ${locked ? `<div class="rpt-lock"><div class="rpt-lock-blur" aria-hidden="true">${proBody}</div><div class="rpt-lock-cta"><b>정밀 리포트는 회원 전용이에요</b><a class="btn primary" href="#login">로그인하고 보기</a></div></div>` : proBody}
    </div>
    <div class="rpt-foot"><a class="btn primary" href="#calc" data-calcfrom="${esc(it.id)}">수익률·세금 직접 계산해 보기 →</a><span class="note">등급·예상 낙찰가·입찰가는 참고용 계산이고 입찰 리포트는 참고용이며 틀릴 수 있어요. 투자 권유가 아니며, 입찰 전 공고문·명세서·현장을 꼭 확인하세요.</span></div>
  </div>`;
}
/* AI 의견 👍/👎: 로그인 회원 1명당 물건 1개에 1표 (ai_feedback 표, 본인 것만 읽고 씀) */
const AIFB = {};
async function aiFbLoad(id) {
  if (!sb || !AUTH.session || id in AIFB) return;
  try {
    const { data } = await sb.from("ai_feedback").select("vote").eq("id", id).maybeSingle();
    AIFB[id] = data?.vote ?? 0;
    if (AIFB[id]) paintAucReport(id);
  } catch (e) {}
}
async function aiFbSave(id, v, btn) {
  const box = btn.closest(".aifb"),
    msg = box?.querySelector("[data-aifbmsg]");
  if (!sb || !AUTH.session) {
    if (msg) msg.innerHTML = '<a href="#login">로그인</a>하면 평가할 수 있어요.';
    return;
  }
  const ver = AUCAI[id]?.data?.v ?? null;
  const { error } = await sb.from("ai_feedback").upsert({ id, vote: v, ver, user_id: AUTH.session.user.id });
  if (error) {
    if (msg) msg.textContent = "저장하지 못했어요. 잠시 후 다시 눌러 주세요.";
    return;
  }
  AIFB[id] = v;
  box.querySelectorAll("[data-aifb]").forEach((b) => {
    const on = +b.dataset.v === v;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  });
  if (msg) msg.textContent = "고마워요. 의견 개선에 쓸게요.";
}
function aiOpinionHtml(d, id, writing) {
  // v7: 결론·목적별 판단은 정밀 리포트 맨 위(aiTop), 권리·입찰가·장단점은 ①②④, 여기는 날짜별 할 일(일정)과 의견 버튼
  // v6 이하: 요약·종합 해설·확인할 일 (예전 리포트는 그대로 보여 주고 새로 받기 안내)
  if (id) aiFbLoad(id);
  const li = (a) => (a || []).map((t) => `<li>${esc(t)}</li>`).join("");
  const v7 = (d.v || 0) >= 7,
    old = (d.v || 0) < 7;
  const plan = (d.plan || []).map((t) => {
    const m = t.match(/^(.{2,24}?)\s*[—–:-]\s+(.+)$/);
    return m ? `<li><b>${esc(m[1])}</b><span>${esc(m[2])}</span></li>` : `<li><span>${esc(t)}</span></li>`;
  });
  return `<div class="rpt-aiop${writing ? " writing" : ""}"><p class="note" style="margin:0 0 6px">${writing ? '<span class="aiop-dot"></span>작성 중이에요… 끝까지 1분 안쪽' : d.at ? fmtTime(d.at) + " 작성" : ""}</p>
    ${id && old ? `<div class="aiop-old"><span class="note">예전 방식으로 만든 리포트예요. 결론·실제 낙찰 사례·위험 금액·날짜별 할 일을 담은 새 입찰 리포트를 받을 수 있어요.</span><button type="button" class="btn sm" data-aucai="${esc(id)}">새로 받기</button></div>` : ""}
    ${v7 ? (plan.length ? `<ol class="aiop-plan">${plan.join("")}</ol>` : "") : `${d.summary ? `<p class="sum">${esc(d.summary)}</p>` : ""}${d.fit?.length ? `<div class="aiop-fit"><h4>이런 분께 맞는 물건이에요</h4><ul>${li(d.fit)}</ul></div>` : ""}`}
    ${!v7 && writing && (d.rights?.length || d.price?.length || d.bid?.length || d.pros?.length || d.risks?.length) ? `<ul class="aiop-live">${li([...(d.rights || []), ...(d.price || []), ...(d.bid || []), ...(d.pros || []), ...(d.risks || [])])}</ul>` : ""}
    ${!v7 && (d.v || 0) < 6 && !writing ? `${d.price?.length ? `<ul>${li(d.price)}</ul>` : ""}${d.bid?.length ? `<ul>${li(d.bid)}</ul>` : ""}` : ""}
    ${!v7 && d.checklist?.length ? `<div class="chkl"><h4>입찰 전에 확인할 것</h4><ol>${li(d.checklist)}</ol></div>` : ""}
    ${id ? `<div class="aifb"><span>이 입찰 리포트가 도움이 됐나요?</span><button type="button" class="btn sm${AIFB[id] === 1 ? " on" : ""}" data-aifb="${esc(id)}" data-v="1" aria-pressed="${AIFB[id] === 1}">👍 도움 됐어요</button><button type="button" class="btn sm${AIFB[id] === -1 ? " on" : ""}" data-aifb="${esc(id)}" data-v="-1" aria-pressed="${AIFB[id] === -1}">👎 아쉬워요</button><span class="note" data-aifbmsg></span></div>` : ""}
    ${writing ? "" : '<p class="note" style="margin-top:8px">이 리포트는 참고용이며 틀릴 수 있어요. 금액은 위 자료에 있는 값만 쓰도록 확인했어요. 날짜는 보통의 절차 기준이라 법원 사정에 따라 달라질 수 있어요. 투자 권유가 아니며, 입찰 전 법원·온비드 원문과 현장을 꼭 확인하세요. <span class="aigen">AI 생성</span></p>'}</div>`;
}
/* 목록 파일을 가볍게 하려고 따로 둔 자료: 사진 주소 앞부분, 최근 거래 사례 */
const PH_PREFIX = "https://www.onbid.co.kr/op/cm/syc/filemng/filemngprcs/FileMngPrcsController/dnldFile.do?";
const phU = (s) => (typeof s === "string" && s[0] === "~" ? PH_PREFIX + s.slice(1) : s);
let SAMPLES = null,
  SAMPLES_P = null;
let CSAMPLES = null,
  CSAMPLES_P = null;
function loadSamples(it) {
  const c = it.compare;
  if (!c || c.skip || c.samples) return;
  if (it.src === "court") {
    if (CSAMPLES) {
      c.samples = CSAMPLES[it.id] || [];
      return;
    }
    if (!CSAMPLES_P)
      CSAMPLES_P = fetch("court-samples.json?" + Date.now().toString().slice(0, -5))
        .then((r) => (r.ok ? r.json() : {}))
        .then((j) => {
          CSAMPLES = j.samples || {};
        })
        .catch(() => {
          CSAMPLES = {};
        });
    CSAMPLES_P.then(() => {
      if (c.samples) return;
      c.samples = CSAMPLES[it.id] || [];
      if (c.samples.length && route() === "auc-" + it.id) render();
    });
    return;
  }
  if (SAMPLES) {
    c.samples = SAMPLES[it.id] || [];
    return;
  }
  if (!SAMPLES_P)
    SAMPLES_P = fetch("auction-samples.json?" + Date.now().toString().slice(0, -5))
      .then((r) => (r.ok ? r.json() : {}))
      .then((j) => {
        SAMPLES = j.samples || {};
      })
      .catch(() => {
        SAMPLES = {};
      });
  SAMPLES_P.then(() => {
    if (c.samples) return;
    c.samples = SAMPLES[it.id] || [];
    if (c.samples.length && route() === "auc-" + it.id) render();
  });
}
const AUCAI = {};
async function loadAucAI(id, force) {
  if (!CFG.supabaseUrl) return;
  if (!force && AUCAI[id]) return;
  // 1) 저장된 의견이 있으면 그것을 보여준다 (모든 이용자 공유, 비용 없음)
  if (!force) {
    AUCAI[id] = { checked: true };
    if (sb && (await creditCfg()).enforce) {
      paintAucReport(id);
      return;
    } // 크레딧 차감 중에는 저장된 의견도 서버를 거쳐 받는다
    if (sb) {
      const { data } = await sb.from("auction_ai").select("data,created_at").eq("id", id).maybeSingle();
      if (data && data.data && data.data.v >= 4) {
        const it = AUC.items.find((x) => x.id === id);
        if (it && data.data.minp && +(data.data.listMinp ?? data.data.minp) !== +it.minp) {
          AUCAI[id] = { checked: true, stale: true };
          paintAucReport(id);
        } else {
          AUCAI[id] = { data: { ...data.data, at: data.created_at } };
          paintAucReport(id);
        }
      }
    }
    return;
  }
  if (!AUTH.session) {
    toast("AI 의견은 로그인 후 볼 수 있어요");
    location.hash = "#login";
    return;
  }
  AUCAI[id] = { loading: true };
  paintAucReport(id);
  try {
    const r = await fetch(`${CFG.supabaseUrl}/functions/v1/auction-ai`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: CFG.supabaseAnonKey, Authorization: "Bearer " + AUTH.session.access_token },
      body: JSON.stringify({ id, stream: true }),
    });
    // 스트리밍(줄 단위 JSON): 글이 만들어지는 대로 칸별로 채워 보여 주고, 마지막 done이 저장된 최종본
    if (r.ok && /ndjson/.test(r.headers.get("content-type") || "") && r.body) {
      const F = {
        결론: "summary",
        목적: "purpose",
        일정: "plan",
        요약: "summary",
        권리: "rights",
        가격: "price",
        입찰가: "bid",
        장점: "pros",
        위험: "risks",
        해설: "fit",
        확인: "checklist",
      };
      const live = {
        v: 7,
        summary: "",
        rights: [],
        fit: [],
        price: [],
        bid: [],
        pros: [],
        risks: [],
        checklist: [],
        purpose: [],
        plan: [],
      };
      let fin = null,
        err = null,
        t = 0;
      const paint = () => {
        const n = Date.now();
        if (n - t > 250) {
          t = n;
          paintAucReport(id);
        }
      };
      const rd = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const l = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!l) continue;
          let e;
          try {
            e = JSON.parse(l);
          } catch (_) {
            continue;
          }
          if (e.t === "start") {
            Object.assign(live, { range: e.range, nums: e.nums, src: e.src });
            AUCAI[id] = { loading: true, live };
            paint();
          } else if (e.t === "line" && F[e.k]) {
            const f = F[e.k];
            if (f === "summary") live.summary = (live.summary ? live.summary + " " : "") + e.v;
            else live[f].push(e.v);
            AUCAI[id] = { loading: true, live };
            paint();
          } else if (e.t === "done") fin = e;
          else if (e.t === "error") {
            err = e.message;
            creditSeen(e.credit);
          }
        }
      }
      creditSeen(fin?.credit);
      AUCAI[id] = fin?.data
        ? { data: { ...fin.data, at: fin.created_at } }
        : { error: err || "AI 의견을 만들지 못했어요. 잠시 후 다시 시도해 주세요." };
      paintAucReport(id);
      return;
    }
    const j = await r.json().catch(() => ({}));
    creditSeen(j.credit);
    AUCAI[id] =
      r.ok && j.data
        ? { data: { ...j.data, at: j.created_at } }
        : {
            credit: j.error === "credit",
            error:
              r.status === 404
                ? "AI 분석 서버 기능(auction-ai)이 아직 배포되지 않았어요."
                : j.message || "AI 의견을 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
          };
  } catch (e) {
    AUCAI[id] = { error: "AI 의견을 만들지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  paintAucReport(id);
}
function paintAucReport(id) {
  if (route() === "auc-" + id) {
    const it = AUC.items.find((x) => x.id === id),
      e = $("#aucReport");
    if (it && e) e.innerHTML = aucReportHtml(it);
  }
}
/* 비슷한 물건이 실제로 최저가의 몇 %에 낙찰됐는지 (최근 6개월, 시·도+종류 → 전국 종류 → 전체 순) */
const WINR_C = {};
// 아파트는 전용면적대(60㎡ 미만·60~85㎡·85㎡ 이상) 값 쪽으로 건수만큼 당겨 쓴다 (scripts/market.mjs ratioA · 2026-12-23 검증 아파트 ±10% 61.9%→63.7%)
function aptAdj(d0, sido, sgg, cat, f, area, m) {
  if (cat !== "apt" || !area || !d0?.ratioA) return m;
  const A = area < 60 ? "s" : area < 85 ? "m" : "l";
  for (const k of [`*|apt|${f}|${A}`, `${sido}|apt|${f}|${A}`, `${sido}|${sgg}|apt|${f}|${A}`]) {
    const v = d0.ratioA[k];
    if (v) {
      const w = v[1] / (v[1] + 20);
      m = Math.exp(w * Math.log(v[0]) + (1 - w) * Math.log(m));
    }
  }
  return m;
}
function winRatio(sido, cat, court, fails, sgg, area) {
  const d0 = MKT.data;
  if (!d0 || !d0.months) return { r: 110, basis: "기본값" };
  // 법원경매: 지역·종류·유찰횟수별 '최저가 대비 낙찰가' 중간값 (2026-12 검증: 오차 중간값 12% → 8.8%)
  if (court && d0.ratioC) {
    const f = Math.min(+fails || 0, 3),
      cn = AUC_CATS.find((c) => c[1] && c[1].includes(cat))?.[0] || "전체";
    for (const [k, lab] of [
      [`${sido}|${sgg}|${cat}|${f}`, `${sido} ${sgg} ${cn}`],
      [`${sido}|${cat}|${f}`, `${sido} ${cn}`],
      [`*|${cat}|${f}`, `전국 ${cn}`],
      [`*|*|${f}`, "전국 전체"],
    ]) {
      const v = d0.ratioC[k];
      if (v) {
        const r = Math.round(aptAdj(d0, sido, sgg, cat, f, area, v[0]) * 10) / 10;
        return {
          r,
          basis: `법원경매 ${lab} 유찰 ${f >= 3 ? "3회 이상" : f + "회"} 낙찰 ${v[1].toLocaleString()}건 기준${r !== v[0] ? " · 면적대 반영" : ""}`,
        };
      }
    }
  }
  // 법원경매 물건은 법원경매 낙찰 결과가 충분하면(10건 이상) 그것으로, 아니면 온비드 결과로
  const useC =
    court && Object.values(d0.monthsC || {}).reduce((n, m) => n + Object.values(m).reduce((k, b) => k + (b.rn || 0), 0), 0) >= 30;
  const d = { months: useC ? d0.monthsC : d0.months };
  const key = (useC ? "C|" : "") + sido + "|" + cat;
  if (WINR_C[key]) return WINR_C[key];
  const ms = Object.keys(d.months).sort().slice(-6);
  const sum = (f) => {
    let m = 0,
      n = 0;
    for (const mm of ms)
      for (const [k, b] of Object.entries(d.months[mm] || {})) {
        if (f(k) && b.rn) {
          m += b.m || 0;
          n += b.rn;
        }
      }
    return n ? { r: m / n, n } : { r: null, n: 0 };
  };
  let x = sum((k) => k === sido + "|" + cat),
    basis = `${sido} ${AUC_CATS.find((c) => c[1] && c[1].includes(cat))?.[0] || ""}`.trim();
  if (x.n < 10) {
    x = sum((k) => k.endsWith("|" + cat));
    basis = `전국 ${AUC_CATS.find((c) => c[1] && c[1].includes(cat))?.[0] || ""}`.trim();
  }
  if (x.n < 10) {
    x = sum(() => true);
    basis = "전국 전체";
  }
  const r = x.r ? Math.max(100, Math.min(160, x.r)) : 110;
  return (WINR_C[key] = { r, basis: x.r ? `${useC ? "법원경매 " : ""}${basis} 최근 6개월 ${x.n.toLocaleString()}건` : "기본값" });
}
/* 낙찰자가 떠안을 수 있는 보증금(만 원, 최대치): 명세서상 인수 보증금, 없으면 현황조사서에서 최선순위보다 먼저 전입한 임차인의 보증금 합계 */
function assumeOf(it) {
  const r = it.rt;
  if (!Array.isArray(r)) return 0;
  if (+r[1] > 0) return Math.round(+r[1]);
  const t = r[4];
  return Array.isArray(t) && t[1] === 1 && +t[3] > 0 ? Math.round(+t[3]) : 0;
}
function calcPrefill(it, a, bidW) {
  a = a || aucAnalyze(it);
  const bidW0 = bidW || a.expBid || a.fair?.mid || it.minp;
  const area = +(it.area || it.bldArea || 0),
    bid = bidW0 / 1e4,
    cl = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v))),
    land = it.cat === "land";
  return {
    legal: cl(bid * 0.005, 50, 200),
    evict: land ? 0 : cl(bid * 0.01, 100, 500),
    fix: land ? cl(bid * 0.005, 0, 300) : cl(bid * (it.cat === "nrg" || it.cat === "indu" ? 0.03 : 0.02), 200, 2000),
    name: it.title,
    type: CAT_TYPE(it.cat),
    area: area ? Math.round(area * 100) / 100 : "",
    appr: it.apsl ? Math.round(it.apsl / 1e4) : "",
    minp: Math.round(it.minp / 1e4),
    bid: Math.round(bidW0 / 1e4),
    sell: a.est ? Math.round(a.est / 1e4) : it.apsl ? Math.round(it.apsl / 1e4) : "",
    src: { id: it.id, title: it.title },
    adj: TAX.isAdj(it.sido, it.sgg),
    gongsi: land && it.gsj?.[1] && area ? Math.round((it.gsj[1] * area) / 1e4) : it.hpc?.[1] ? Math.round(it.hpc[1] / 1e4) : "",
    assume: assumeOf(it),
    farm: land && (/>\s*(전답|과수원)\s*$/.test(it.usage || "") || /^(전|답|과수원)$/.test(it.jimok || "")), // 농지만인 토지: 취득세 3.4% (대지·임야가 섞이면 일반 4.6%)
    depRate: +AUCX[it.id]?.cinfo?.spec?.depositRate || 10, // 명세서의 입찰보증금 비율 (재매각 20~30%)
  };
}

/* ---- 수익률 계산기 화면 ---- */
const cin = (k, label, unit = "만원", extra = "") =>
  `<label class="cf"><span>${label}</span><div class="cin"><input name="${k}" value="${esc(String(CALC[k] ?? ""))}" inputmode="decimal" autocomplete="off" ${extra}><i>${unit}</i></div>${unit === "만원" ? `<small data-h="${k}"></small>` : ""}</label>`;

/* 정밀 리포트 인쇄·PDF: 리포트와 물건 기본 정보만 따로 모아 인쇄 (브라우저 인쇄 창에서 'PDF로 저장' 선택) */
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-rptprint]");
  if (!b) return;
  const id = b.dataset.rptprint,
    it = AUC.items.find((x) => String(x.id) === id),
    rpt = document.querySelector(`.rpt[data-rpt="${CSS.escape(id)}"]`);
  if (!it || !rpt) return;
  let box = document.getElementById("printArea");
  if (!box) {
    box = document.createElement("div");
    box.id = "printArea";
    document.body.appendChild(box);
  }
  const sale = document.getElementById("aucSale");
  box.innerHTML = `<div class="pr-head"><b>REALPICK 리얼픽 정밀 리포트</b><span>${esc(new Date().toLocaleString("ko-KR"))} 출력</span></div>
    <h1>${esc(it.title || "")}</h1><p class="note">${esc([it.caseNo, it.court, it.addr].filter(Boolean).join(" · "))}</p>
    ${sale ? `<div class="pr-sale">${sale.innerHTML}</div>` : ""}${rpt.outerHTML}
    <p class="pr-foot">리얼픽(unionone8868-cyber.github.io/realpick) · 참고용 자료이며 투자 권유가 아닙니다. 입찰 전 법원경매정보·온비드 원문과 현장을 꼭 확인하세요.</p>`;
  box.querySelectorAll("button, .aifb, .rpt-foot .btn, .rck").forEach((x) => x.remove());
  document.body.classList.add("print-rpt");
  const done = () => {
    document.body.classList.remove("print-rpt");
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
  setTimeout(done, 60e3);
});
