/* 리얼픽 AI 상담
 * 들어 있는 부분: AI 채팅(Supabase 서버 함수 → Claude) · 질문에 맞는 사이트 데이터 고르기 · 답변 표시
 * 모든 js/*.js는 하나로 묶여(js/app.min.js) scripts/build.mjs의 FILES 순서대로 실행되는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 묶음(app.min.js)과 파일 지문(?v=)을 갱신할 것 */
/* ---------- AI 채팅 (Supabase 서버 함수 → Claude) ---------- */
let chatHistory = [],
  chatBusy = false;
function openChat(prefill) {
  if (DOCK_MQ.matches && !document.body.classList.contains("dock")) {
    lsSet("rp-dock", "1");
    applyDock();
  }
  $("#drawer").hidden = false;
  refreshQuota();
  $("#chatIn").focus();
  if (prefill) {
    $("#chatIn").value = prefill;
    $("#chatForm").requestSubmit();
  }
}
/* 넓은 화면: 오른쪽 여백에 붙어 스크롤해도 따라다니는 상담창 / 좁은 화면: 버튼으로 여닫기 */
const DOCK_MQ = matchMedia("(min-width:1360px)");
const lsGet = (k) => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  },
  lsSet = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  };
function applyDock() {
  const on = !APP_UI && DOCK_MQ.matches && lsGet("rp-dock") !== "0";
  document.body.classList.toggle("dock", on);
  $("#closeChat").setAttribute("aria-label", on ? "상담창 접기" : "닫기");
  if (on) refreshQuota();
}
applyDock();
DOCK_MQ.addEventListener?.("change", applyDock);
$("#fab").onclick = () => {
  if (DOCK_MQ.matches && !APP_UI) {
    lsSet("rp-dock", "1");
    applyDock();
    $("#drawer").hidden = false;
    $("#chatIn").focus();
    return;
  }
  const d = $("#drawer");
  d.hidden = !d.hidden;
  if (!d.hidden) {
    refreshQuota();
    $("#chatIn").focus();
  }
};
$("#closeChat").onclick = () => {
  if (document.body.classList.contains("dock")) {
    lsSet("rp-dock", "0");
    applyDock();
  }
  $("#drawer").hidden = true;
};
function addMsg(cls, html) {
  const m = document.createElement("div");
  m.className = "msg " + cls;
  m.innerHTML = html;
  $("#msgs").appendChild(m);
  $("#msgs").scrollTop = 1e9;
  return m;
}
async function refreshQuota() {
  const el = $("#chatQuota");
  if (!el) return;
  if (!sb) {
    el.textContent = "";
    return;
  }
  if (!AUTH.session) {
    el.innerHTML = '<a href="#login">로그인</a>하면 AI 상담을 쓸 수 있어요';
    return;
  }
  const { data } = await sb.rpc("ai_quota_status");
  if (data?.ok) el.textContent = `오늘 남은 질문 ${Math.max(0, data.limit - data.used)}회`;
}

/* 질문에 맞는 사이트 데이터만 골라 함께 보낸다 */
const AI_CATS = [
  [/아파트/, "apt"],
  [/오피스텔/, "offi"],
  [/빌라|다세대|연립/, "rh"],
  [/단독|다가구|전원주택/, "sh"],
  [/토지|땅|대지|임야|농지|논|밭/, "land"],
  [/상가|사무실|근린|업무|꼬마빌딩|건물|빌딩/, "nrg"],
  [/공장|창고/, "indu"],
];
const AI_STOP =
  /^(이하|미만|이상|정도|근처|주변|추천|추천해줘|알려줘|찾아줘|보여줘|있어|있나요|어때|어떄|투자|공매|경매|법원|법원경매|경공매|매물|물건|싼|싼거|싼것|저렴한|급매|요즘|지금|최근|좀|가능|해줘|뭐|있어\?|어때\?|원|만원)$/;
function aiBudget(q) {
  const m = q.match(/(\d+(?:\.\d+)?)\s*억(?:\s*(\d{1,4})\s*천?만?)?/);
  if (!m) {
    const c = q.match(/(\d{1,4})\s*천\s*만?/);
    return c ? Number(c[1]) * 1e7 : null;
  }
  return Number(m[1]) * 1e8 + (m[2] ? Number(m[2]) * (m[2].length <= 1 ? 1e7 : 1e4) : 0);
}
function buildAiContext(q) {
  const { sidos, words } = splitRegionQuery(q.replace(/[?!.,]/g, " "));
  const cats = AI_CATS.filter(([re]) => re.test(q)).map(([, c]) => c);
  const budget = aiBudget(q);
  const kw = words.filter((w) => w.length >= 2 && !AI_STOP.test(w) && !AI_CATS.some(([re]) => re.test(w)) && !/\d/.test(w));
  const lines = [];
  // 공매
  let au = AUC.items.filter((i) => aucDday(i)[1] !== "closed");
  if (sidos) au = au.filter((i) => sidos.includes(i.sido));
  if (cats.length) au = au.filter((i) => cats.includes(i.cat));
  if (budget) au = au.filter((i) => i.minp && i.minp <= budget * 1.05);
  const auKw = kw.length ? au.filter((i) => kw.some((w) => (i.title + " " + i.addr).includes(w))) : [];
  if (auKw.length) au = auKw;
  const cheapFirst = /싼|저렴|할인|급매|시세보다/.test(q);
  // 싼 순: 비교가 믿을 만한 것(-85% 초과)만 앞으로, 나머지는 뒤로
  const cv = (i) => (cheapOK(i) && i.compare.minVsEst > -85 ? i.compare.minVsEst : 99);
  au.sort((a, b) => (cheapFirst ? cv(a) - cv(b) : (a.bidEnd || "9").localeCompare(b.bidEnd || "9")));
  const aucLine = (i) => {
    const c = i.compare,
      ct = i.src === "court";
    return `[[auc:${i.id}]] ${ct ? `[법원경매 ${i.caseNo || ""}${i.itemNo > 1 ? " 물건" + i.itemNo : ""} · ${i.court || ""}] ` : ""}${i.title} | ${i.addr} | ${(i.usage || "").split(" > ").pop()} | 최저가 ${wonKRW(i.minp)} (감정가 ${wonKRW(i.apsl)}, ${i.ratio ?? "-"}%) | 유찰 ${i.fails || 0}회 | ${ct ? "매각기일" : "입찰마감"} ${i.bidEnd || "-"}${i.landArea ? ` | 토지 ${i.landArea}㎡` : ""}${i.bldArea ? ` | 건물 ${i.bldArea}㎡` : ""}${c && !c.skip ? ` | 주변시세추정 ${wonKRW(c.est)} 대비 최저가 ${c.minVsEst}% (${c.basis})` : ""}${trustOf(i.org) ? " | 신탁공매" : ""}`;
  };
  const wantAuc = /공매|경매|입찰|낙찰|유찰|감정가/.test(q) || !/매물|중개|전세|월세|지원|공고|보조금|정책자금|금리/.test(q);
  // 법원경매와 온비드 공매를 나눠 담는다 ("공매"만 물으면 공매만, "법원"을 말하면 경매만)
  const onlyOb = /공매/.test(q) && !/경매/.test(q),
    onlyCt = /법원/.test(q) && !/공매/.test(q);
  const auC = onlyOb ? [] : au.filter((i) => i.src === "court"),
    auO = onlyCt ? [] : au.filter((i) => i.src !== "court");
  const nC = auO.length ? Math.min(12, auC.length) : Math.min(20, auC.length),
    nO = auC.length ? Math.min(12, auO.length) : Math.min(20, auO.length);
  if (wantAuc && auC.length) {
    lines.push(`# 진행 중인 법원경매 (조건에 맞는 ${auC.length.toLocaleString()}건 중 ${nC}건)`);
    auC.slice(0, nC).forEach((i) => lines.push(aucLine(i)));
  }
  if (wantAuc && auO.length) {
    lines.push(`# 진행 중인 온비드 공매 (조건에 맞는 ${auO.length.toLocaleString()}건 중 ${nO}건)`);
    auO.slice(0, nO).forEach((i) => lines.push(aucLine(i)));
  }
  if (wantAuc && !COURT.loaded && !onlyOb) lines.push("# 법원경매: 전체 목록을 아직 불러오지 못해 일부만 포함됨");
  // 매물
  let ls = MARKET.items.slice();
  if (sidos) ls = ls.filter((l) => sidos.includes(l.sido));
  if (budget) ls = ls.filter((l) => +l.price <= (budget / 1e4) * 1.05);
  if (kw.length) {
    const k = ls.filter((l) => kw.some((w) => (l.title + " " + l.address + " " + l.sigungu).includes(w)));
    if (k.length) ls = k;
  }
  if (ls.length) {
    lines.push(`# 중개사 등록 매물 (${ls.length}건 중 ${Math.min(10, ls.length)}건)`);
    ls.slice(0, 10).forEach((l) => {
      const loss = lossInfo(l);
      lines.push(
        `[[l:${l.id}]] ${l.title} | ${l.sido} ${l.sigungu} | ${l.kind} | ${priceText(l)} | ${l.area_m2}㎡ | 입주 ${l.move_in}${loss ? ` | 직전 실거래가 대비 -${loss.pct}%` : ""} | 중개 ${l.agent?.office_name || ""}`,
      );
    });
  } else lines.push("# 중개사 등록 매물: 조건에 맞는 매물 없음 (아직 등록 매물이 적음)");
  // 지원사업
  if (/지원|공고|보조금|정책자금|창업|소상공인|중소기업|사업자|바우처/.test(q)) {
    let ns = FEED.items.filter((n) => statusOf(n) !== "closed");
    if (sidos) ns = ns.filter((n) => sidos.includes(n.region) || n.region === "전국");
    if (kw.length) {
      const k = ns.filter((n) => kw.some((w) => (n.pblancNm + " " + (n.bsnsSumryCn || "")).includes(w)));
      if (k.length) ns = k;
    }
    lines.push(`# 신청 가능한 정부지원사업 공고 (${ns.length}건 중 ${Math.min(10, ns.length)}건)`);
    ns.slice(0, 10).forEach((n) =>
      lines.push(
        `[[n:${n.pblancId}]] ${n.pblancNm} | ${n.region} | ${n.realm} | ${n.budgetBased ? "예산 소진 시까지" : n.reqstBegin + " ~ " + n.reqstEnd} | 대상 ${n.trgetNm} | ${n.excInsttNm}`,
      ),
    );
  }
  // 금리
  if (RATES.series?.length)
    lines.push(
      `# 금리 (${RATES.source || "참고값"}): ` +
        RATES.series.map((r) => `${r.label} ${r.points.at(-1).v}% (${ym(r.points.at(-1).t)})`).join(", "),
    );
  return lines.join("\n").slice(0, 15000);
}

/* 이용자가 보고 있는(또는 사건번호로 물은) 물건 하나는 자세히 넘긴다: 예상 낙찰가·입찰가 범위·매각 비율·명세서 요약·AI 의견 */
async function aiFocusCtx(q) {
  let it = null;
  const cn = q.match(/(\d{4})\s*타경\s*(\d+)/),
    r = route();
  if (cn) it = AUC.items.find((i) => String(i.caseNo || "").replace(/\s/g, "") === `${cn[1]}타경${cn[2]}`);
  if (!it && r.startsWith("auc-")) it = AUC.items.find((i) => i.id === r.slice(4));
  if (!it) return "";
  await ensureDetail(it);
  const ct = it.src === "court",
    c = it.compare,
    L = [`# 이용자가 지금 보고 있는 물건 [[auc:${it.id}]] (질문이 이 물건에 관한 것일 때 아래 자료를 근거로 답할 것)`];
  L.push(
    `${ct ? `법원경매 ${it.caseNo || ""}${it.itemNo > 1 ? " 물건" + it.itemNo : ""} · ${it.court || ""} ${it.dept || ""}` : "온비드 공매"} | ${it.title} | ${(it.usage || "").split(" > ").pop()} | 감정가 ${wonKRW(it.apsl)} | 최저가 ${wonKRW(it.minp)} (${it.ratio ?? "-"}%) | 유찰 ${it.fails || 0}회 | ${ct ? "매각기일" : "입찰마감"} ${it.bidEnd || "-"}`,
  );
  if (c && !c.skip)
    L.push(`주변 시세 추정 ${wonKRW(c.est)} · 최저가는 시세 대비 ${c.minVsEst}% (${c.basis}${c.low ? " · 거래가 적어 참고용" : ""})`);
  const d0 = MKT.data;
  if (ct && d0?.ratioC) {
    const f = Math.min(+it.fails || 0, 3);
    let v = null,
      lab = "";
    for (const [k, l] of [
      [`${it.sido}|${it.sgg}|${it.cat}|${f}`, `${it.sido} ${it.sgg}`],
      [`${it.sido}|${it.cat}|${f}`, it.sido],
      [`*|${it.cat}|${f}`, "전국"],
      [`*|*|${f}`, "전국 전체"],
    ]) {
      if (d0.ratioC[k]) {
        v = d0.ratioC[k];
        lab = l;
        break;
      }
    }
    if (v && !aucOpen(it)) {
      L.push(
        "예상 낙찰가·입찰가 범위: 이 물건은 아직 입찰 리포트를 받지 않아 공개하지 않음. 물으면 숫자를 짐작하지 말고, 물건 화면에서 [입찰 리포트 받기]를 누르면 예상 낙찰가·입찰가 범위·내 자금 계산이 열린다고 안내할 것",
      );
      v = null;
    }
    if (v) {
      const a = aptAdj(d0, it.sido, it.sgg, it.cat, f, it.area, v[0]) / v[0];
      v = v.map((x, i) => (i === 1 || x == null ? x : Math.round(x * a * 10) / 10));
      const w = (x) => wonKRW(Math.ceil((it.minp * x) / 100 / 1e5) * 1e5);
      L.push(
        `예상 낙찰가 ${w(v[0])} (${lab} 같은 종류·유찰 ${f >= 3 ? "3회 이상" : f + "회"} 낙찰 ${v[1]}건 기준, 최저가의 ${v[0]}%)` +
          (v[2] != null
            ? ` · 입찰가 범위: 보수적 ${w(Math.max(100, v[2]))} / 보통 ${w(Math.max(100, v[0]))} / 적극적 ${w(Math.max(100, v[3]))} (과거 비슷한 물건 약 절반이 이 범위에서 낙찰)`
            : ""),
      );
    }
    const S = d0.sellC || {};
    const sv = S[`${it.sido}|${it.cat}|${f}`] || S[`*|${it.cat}|${f}`] || S[`*|*|${f}`];
    if (sv && sv[1] >= 20)
      L.push(`이 유찰 횟수에서 매각기일에 실제 팔린 비율 ${Math.round((sv[0] / sv[1]) * 100)}% (${sv[1]}건 중 ${sv[0]}건)`);
  }
  if (ct) {
    let info = AUCX[it.id]?.cinfo;
    if (!info) {
      try {
        info =
          (
            await Promise.race([
              fetch(CPH_URL + "?info=1&id=" + encodeURIComponent(it.id)).then((r) => (r.ok ? r.json() : null)),
              new Promise((r) => setTimeout(() => r(null), 6000)),
            ])
          )?.info || null;
        if (info) info = decEnt(info);
      } catch (e) {}
    }
    if (info) {
      const sp = info.spec || {},
        t = (v) => (cEmpty(v) ? "" : String(v).replace(/\s+/g, " ").slice(0, 300));
      L.push(
        `매각물건명세서 요약: 최선순위 설정 ${t(sp.baseRight) || "표시 없음"} · 인수되는 권리 ${t(sp.keepRights) || "표시 없음"} · 법정지상권 ${t(sp.superficies) || "표시 없음"}${t(sp.remark) ? " · 비고 " + t(sp.remark) : ""}${sp.depositRate ? ` · 입찰보증금 최저가의 ${sp.depositRate}%` : ""} (임차인·대항력은 이 요약에 없음, 원문 확인 필요)`,
      );
      const ds = (info.dates || []).filter((x) => x.date && x.kind !== "매각결정기일").slice(-6);
      if (ds.length)
        L.push(
          "기일 내역: " +
            ds
              .map((x) => `${x.date} 최저가 ${x.minp ? wonKRW(x.minp) : "-"} → ${x.amt ? "매각 " + wonKRW(x.amt) : x.result || "-"}`)
              .join(" / "),
        );
      if (!it._rights) courtRights(it, info);
      if (it._rights)
        L.push(`리얼픽 권리 판단(명세서 비고·감정평가 문구 기준): ${RISK_TXT[it._rights.level]?.[0] || ""} — ${it._rights.why[0] || ""}`);
      const ap = (info.appraisal || []).slice(0, 6);
      if (ap.length)
        L.push(
          "감정평가 요점: " +
            ap
              .map(
                (a) =>
                  `${a.k}: ${String(a.t || "")
                    .replace(/\s+/g, " ")
                    .slice(0, 160)}`,
              )
              .join(" / "),
        );
    }
  }
  const ai = AUCAI[it.id]?.data;
  if (ai?.summary) L.push(`리얼픽 AI 의견 요약: ${ai.summary}${ai.bid?.length ? " / 입찰가 참고: " + ai.bid.join(" ") : ""}`);
  return L.join("\n").slice(0, 5000) + "\n";
}
/* 답변 표시: 안전하게 이스케이프한 뒤 굵게·목록·물건 링크만 살린다 */
function renderAnswer(text) {
  let h = esc(text);
  h = h.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  h = h.replace(/^#{1,4}\s*(.+)$/gm, "<b>$1</b>");
  h = h.replace(/^\s*[-*]\s+/gm, "• ");
  h = h.replace(/\[\[(auc|l|n):([A-Za-z0-9_\-]+)\]\]/g, (m, k, id) => {
    if (k === "auc") {
      const it = AUC.items.find((i) => i.id === id);
      return it
        ? `<a class="chatlink" href="#auc-${esc(id)}">${it.src === "court" ? "경매" : "공매"} ${esc(it.title.slice(0, 24))}${it.title.length > 24 ? "…" : ""}</a>`
        : "";
    }
    if (k === "l") {
      const l = MARKET.items.find((x) => x.id === id);
      return l ? `<a class="chatlink" href="#l-${esc(id)}">매물 ${esc(l.title.slice(0, 24))}</a>` : "";
    }
    const n = FEED.items.find((x) => x.pblancId === id);
    return n ? `<a class="chatlink" href="#notice-${nid(n)}">공고 ${esc(n.pblancNm.slice(0, 24))}…</a>` : "";
  });
  return h;
}
$("#chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (chatBusy) return;
  const q = $("#chatIn").value.trim();
  if (!q) return;
  if (!sb) {
    addMsg("ai", "AI 상담은 서버 연결 후 열려요.");
    return;
  }
  if (!AUTH.session) {
    addMsg("me", esc(q));
    addMsg("ai", 'AI 상담은 회원 전용이에요. <a href="#login">로그인</a>하거나 <a href="#signup">회원가입</a>하면 바로 쓸 수 있어요.');
    return;
  }
  $("#chatIn").value = "";
  chatBusy = true;
  $("#chatForm [type=submit]").disabled = true;
  addMsg("me", esc(q));
  const out = addMsg("ai", '<span class="note">자료를 찾고 답을 쓰는 중…</span>');
  chatHistory.push({ role: "user", content: q });
  // 법원경매 전체 목록은 커서 평소엔 안 받는다. 경매·공매 질문이면 이때 받아 함께 찾는다
  if (!COURT.loaded && !(/공매/.test(q) && !/경매/.test(q)) && !/매물|중개|전세|월세|지원|공고|보조금|정책자금|금리/.test(q)) {
    out.innerHTML = '<span class="note">법원경매 물건을 불러오는 중…</span>';
    await Promise.race([loadCourt(), new Promise((r) => setTimeout(r, 8000))]);
    out.innerHTML = '<span class="note">자료를 찾고 답을 쓰는 중…</span>';
  }
  try {
    const res = await fetch(`${CFG.supabaseUrl}/functions/v1/ai-chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + AUTH.session.access_token, apikey: CFG.supabaseAnonKey },
      body: JSON.stringify({
        messages: chatHistory.slice(-12),
        context: ((await aiFocusCtx(q).catch(() => "")) + buildAiContext(q)).slice(0, 16000),
      }),
    });
    if (!res.ok) {
      let msg = "답변을 받지 못했어요. 잠시 후 다시 시도해 주세요.";
      try {
        const j = await res.json();
        if (j.message) msg = j.message;
      } catch (_) {}
      if (res.status === 404) msg = "AI 서버 기능(ai-chat)이 아직 배포되지 않았어요.";
      out.textContent = msg;
      chatHistory.pop();
      return;
    }
    const left = res.headers.get("x-ai-remaining");
    if (left !== null && $("#chatQuota")) $("#chatQuota").textContent = `오늘 남은 질문 ${left}회`;
    const reader = res.body.getReader(),
      dec = new TextDecoder();
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += dec.decode(value, { stream: true });
      out.innerHTML = renderAnswer(text);
      $("#msgs").scrollTop = 1e9;
    }
    text += dec.decode();
    out.innerHTML = renderAnswer(text || "(빈 답변이에요. 다시 물어봐 주세요.)");
    chatHistory.push({ role: "assistant", content: text });
  } catch (err) {
    out.textContent = "연결이 끊겼어요. 다시 시도해 주세요.";
    chatHistory.pop();
  } finally {
    chatBusy = false;
    $("#chatForm [type=submit]").disabled = false;
    $("#msgs").scrollTop = 1e9;
  }
});
