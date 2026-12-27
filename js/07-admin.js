/* 리얼픽 중개사 광고 안내·스토어핏 연결·관리자
 * 들어 있는 부분: 중개사 광고 안내 · 관리자: 회원 · 이벤트
 * 주요 함수: adMock, viewAds, storefitPlan, storefitBox, viewSpace, viewTerms, viewPrivacy, footerInfo, loadAdminMembers
 * 모든 js/*.js는 index.html에서 번호 순서대로 읽는 일반 스크립트라 서로의 함수·변수를 그대로 쓴다 (전역). 순서를 바꾸지 말 것.
 * 고친 뒤에는 node scripts/stamp.mjs 로 index.html의 파일 지문(?v=)을 갱신할 것 */
/* ================= 중개사 광고 안내 ================= */
const AD_PRODUCTS = [
  {
    key: "top",
    name: "매물 상단 노출",
    price: "매물 1건당 월 30,000원",
    where: "매물 검색·지역 목록 맨 위",
    desc: '내 매물을 매물 검색과 지역 목록 상단에 "추천" 표시와 함께 먼저 보여 드려요.',
    points: ["검색 조건이 맞는 이용자에게 먼저 노출", '"광고 · 추천" 표시로 일반 매물과 구분', "노출 기간 동안 매물 수정 가능"],
  },
  {
    key: "banner",
    name: "지역 배너 광고",
    price: "지역(시·군·구) 1곳당 월 200,000원",
    where: "메인 화면 · 지역 검색 결과 배너",
    desc: "고른 지역을 보는 이용자에게 중개사무소 배너를 보여 드려요.",
    points: ["메인 화면과 해당 지역 검색 결과에 게재", "사무소 이름·대표 문구·연락처 표시", "지역 1곳당 게재 수 제한"],
  },
  {
    key: "office",
    name: "추천 중개사무소",
    price: "월 100,000원",
    where: "경매·공매 물건 상세 화면 오른쪽",
    desc: "경매·공매 물건을 보는 이용자에게 근처 중개사무소로 소개해 드려요.",
    points: ["물건 위치와 가까운 사무소 우선 표시", "상호·대표자·연락처·주요 지역 표시", "명도·임대 상담 수요가 있는 이용자에게 노출"],
  },
];
function adMock(k) {
  if (k === "top")
    return `<div class="admock"><div class="am-bar"></div><div class="am-row hl"><i>광고 · 추천</i><b></b></div><div class="am-row"><b></b></div><div class="am-row"><b></b></div></div>`;
  if (k === "banner")
    return `<div class="admock"><div class="am-bar"></div><div class="am-banner"><i>광고</i><b>○○공인중개사사무소</b><span>수성구 아파트 전문 · 053-000-0000</span></div><div class="am-row"><b></b></div></div>`;
  return `<div class="admock am-split"><div><div class="am-photo"></div><div class="am-row"><b></b></div></div><div class="am-side"><i>광고</i><b>추천 중개사무소</b><span></span><span></span></div></div>`;
}
function viewAds() {
  const mail = `mailto:${COMPANY.email}?subject=${encodeURIComponent("[리얼픽] 중개사 광고 신청·문의")}&body=${encodeURIComponent("중개사무소 이름:\n대표자:\n연락처:\n관심 상품(매물 상단 노출 / 지역 배너 / 추천 중개사무소):\n희망 지역:\n")}`;
  return `<section class="block ads">${secHead("중개사 회원 전용", "중개사 광고 안내")}
  <div class="ads-hero"><div><h2>리얼픽에서 내 매물과 사무소를<br>먼저 보여 주세요</h2><p>리얼픽은 공매·매물·실거래를 한곳에서 비교하는 부동산 플랫폼이에요. 매물을 찾는 이용자와 경매·공매 물건을 보는 투자자에게 중개사무소를 알릴 수 있어요.</p>
    <div class="ads-cta"><a class="btn primary" href="${mail}">광고 신청·문의</a><a class="btn" href="#signup">중개사 회원 가입</a></div></div>
    <ul class="ads-facts"><li><b>3가지</b><span>광고 상품</span></li><li><b>"광고"</b><span>표시로 일반 정보와 구분</span></li><li><b>월 단위</b><span>신청·해지</span></li></ul></div>
  <h2 class="mk-h">광고 상품</h2>
  <div class="ads-grid">${AD_PRODUCTS.map((a) => `<article class="panel ads-card">${adMock(a.key)}<h3>${a.name}</h3><p class="ads-where">노출 위치 · ${a.where}</p><p>${a.desc}</p><ul>${a.points.map((x) => `<li>${x}</li>`).join("")}</ul><div class="ads-price">${a.price}</div></article>`).join("")}</div>
  <p class="note">※ 위 가격은 정식 오픈(2027년 1월 예정) 기준 예정 금액이며, 운영 결과에 따라 바뀔 수 있어요. 오픈 초기에 처음 가입한 중개사 회원에게 일정 기간 무료 노출을 제공하는 것을 검토하고 있어요.</p>
  <h2 class="mk-h">신청 방법</h2>
  <ol class="ads-steps"><li><b>중개사 회원 가입</b><span>회원가입에서 "중개사 회원"을 고르세요.</span></li><li><b>중개사무소 등록</b><span>중개사무소 등록번호와 정보를 등록하면 운영자가 확인해요.</span></li><li><b>상품 신청</b><span>원하는 상품과 지역·매물을 골라 신청하세요.</span></li><li><b>결제 후 게재</b><span>결제가 끝나면 신청한 위치에 광고가 게재돼요.</span></li></ol>
  <h2 class="mk-h">유의사항</h2>
  <div class="panel ads-notice"><ul>
    <li>광고는 「공인중개사법」에 따라 등록된 개업공인중개사만 신청할 수 있어요.</li>
    <li>광고 영역에는 항상 <b>"광고"</b> 표시가 붙어 일반 정보와 구분돼요.</li>
    <li>매물 광고에는 중개사무소 정보와 소재지·면적·가격 등 법령이 정한 표시 항목을 사실대로 적어야 해요. 허위·과장 매물로 확인되면 광고가 중단될 수 있어요.</li>
    <li>게재 시작 전 취소하면 전액, 게재 중 해지하면 남은 기간만큼 돌려드려요. 자세한 내용은 <a href="#terms">이용약관 제8조(광고 서비스)</a>를 확인해 주세요.</li>
  </ul></div>
  <p class="note" style="margin-top:14px">광고 문의: ${esc(COMPANY.email)} · ${esc(COMPANY.name)}</p>
  </section>`;
}
/* 스토어핏 연결: 물건 정보(면적·용도)로 예상 배치를 바로 열기. 경매·공매·분석기 공통 */
function storefitPlan(it) {
  const a = +(it.bldArea || it.area || 0),
    u = String(it.usage || ""),
    c = it.cat || "";
  if (!(a >= 10 && a <= 800) || c === "land" || c === "indu" || /공장|창고|토지|숙박|위험물|분뇨|묘지/.test(u)) return null;
  let concept, kind;
  if (/단독|다가구/.test(u) || (!u && c === "sh")) {
    concept = "house";
    kind = "단독주택";
  } else if (/아파트|다세대|연립|도시형|오피스텔|주거/.test(u) || ["apt", "rh", "offi", "sh"].includes(c)) {
    concept = "apt";
    kind = /오피스텔/.test(u) || c === "offi" ? "오피스텔" : /다세대|연립/.test(u) || c === "rh" ? "빌라" : "아파트";
  } else if (/업무시설|사무/.test(u)) {
    concept = "office";
    kind = "사무실";
  } else {
    concept = "cafe";
    kind = "상가";
  }
  const q = new URLSearchParams({
    area: String(Math.round(a * 10) / 10),
    c: concept,
    k: kind,
    t: String(it.title || "").slice(0, 80),
    from: String(it.id || ""),
  });
  return { href: "#space?" + q.toString(), area: a, concept, kind };
}
function storefitBox(it, opt = {}) {
  const p = storefitPlan(it);
  if (!p) return "";
  const res = p.concept === "apt" || p.concept === "house";
  const href = opt.external ? new URL(p.href, location.href.split("#")[0]).href : p.href;
  return `<div class="panel sfbox"><div class="sf-t"><span class="sf-ic">${svg("cube")}</span><b>스토어핏으로 인테리어 해보기</b></div>
  <p class="note">이 물건 면적(${(Math.round(p.area * 10) / 10).toLocaleString()}㎡)으로 ${res ? esc(p.kind) + " 방·가구" : "매장 가구"} 예상 배치를 3D로 바로 만들어 드려요.${res ? "" : " 업종은 들어가서 바꿀 수 있어요."}</p>
  <a class="btn primary" style="width:100%;justify-content:center" href="${esc(href)}"${opt.external ? ' target="_blank" rel="noopener"' : ""}>3D 배치 해보기</a></div>`;
}
function viewSpace() {
  const q = new URLSearchParams(route().split("?")[1] || ""),
    from = q.get("from") || "";
  const keep = new URLSearchParams();
  ["area", "c", "k", "t"].forEach((k) => {
    if (q.get(k)) keep.set(k, q.get(k));
  });
  const qs = keep.toString(),
    back = from.startsWith("ana-") ? "#analyze" : /^[\w-]+$/.test(from) ? "#auc-" + from : "";
  return `<section class="spacewrap"><div class="space-head"><div>${back ? `<a class="back" href="${esc(back)}">← 물건으로 돌아가기</a>` : ""}<h1>스토어핏 <span class="beta">테스트</span></h1><p>${qs ? esc(q.get("t") || "선택한 물건") + " 정보로 예상 배치를 만들었어요. 가구를 옮기고 업종·치수를 바꿔 보세요." : "도면·현장 사진·계약서·인테리어 시안을 올리고 업종을 고르면 가구를 배치해 3D로 보여줘요. 결과는 참고용 초안이에요."}</p></div><a class="btn" href="space/${qs ? "?" + esc(qs) : ""}" target="_blank" rel="noopener">새 창으로 크게 보기</a></div>
  <iframe class="spaceframe" src="space/?embed=1${qs ? "&amp;" + esc(qs) : ""}" title="리얼픽 스토어핏" allow="fullscreen"></iframe></section>`;
}
function viewTerms() {
  return legalPage(
    "이용약관",
    `
  <h2>제1조 목적</h2><p>이 약관은 ${esc(OPERATOR())}(이하 "운영자")가 제공하는 리얼픽 서비스(공매 물건 정보와 주변 시세 비교, 분양·임대 공고, 실거래 동향, 매물 정보, 정부지원사업 공고, 금리 정보, AI 상담, 커뮤니티 등)의 이용 조건과 절차, 회원과 운영자의 권리·의무를 정합니다.</p>
  <h2>제2조 회원가입</h2><p>회원가입은 만 14세 이상인 사람이 이 약관과 개인정보 수집·이용에 동의하고 이메일 인증을 마치면 이루어집니다. 다른 사람의 정보를 쓰거나 사실과 다른 정보를 입력하면 이용을 제한할 수 있습니다.</p>
  <h2>제3조 중개사 회원</h2><p>매물 광고는 「공인중개사법」에 따라 등록된 개업공인중개사만 할 수 있습니다. 중개사 회원은 중개사무소 등록 정보를 사실대로 제출하고 운영자의 확인을 받은 뒤 매물을 올릴 수 있습니다. 중개사 회원은 의뢰받은 매물만 사실대로 표시·광고하고, 계약이 끝난 매물은 지체 없이 거래완료로 바꿔야 합니다. 허위·과장 광고나 미끼 매물이 확인되면 매물을 내리고 이용을 정지할 수 있습니다.</p>
  <h2>제4조 정보의 성격</h2><p>공매 물건 정보는 한국자산관리공사 온비드, 실거래가와 건축물 정보는 국토교통부, 분양·임대 공고는 한국부동산원 청약홈과 한국토지주택공사(LH), 지원사업 공고는 기업마당, 금리는 한국은행 경제통계시스템의 공개 자료를 자동으로 모은 것입니다. "주변 시세 추정"은 공개 실거래 자료로 계산한 참고치이며 실제 시세·감정가·낙찰가와 다를 수 있습니다. AI 답변도 참고용입니다. 회원은 거래·입찰 전에 원문 공고와 공적 장부를 직접 확인해야 하며, 운영자는 이 정보만을 근거로 한 판단의 결과에 책임지지 않습니다.</p>
  <h2>제5조 금지 행위</h2><p>회원은 다른 사람의 계정 사용, 허위 정보 등록, 자동화 수단을 이용한 대량 수집, 서비스 운영 방해, 다른 사람의 권리 침해, 법령 위반 행위를 해서는 안 됩니다.</p>
  <h2>제6조 게시물</h2><p>회원이 올린 게시물의 책임은 작성자에게 있습니다. 법령이나 이 약관을 어긴 게시물은 알리고 비공개하거나 지울 수 있습니다.</p>
  <h2>제7조 유료 서비스</h2><p>구독 요금제 등 유료 서비스를 시작할 때는 가격, 결제 주기, 해지·환불 방법을 미리 알리고 회원이 직접 동의한 경우에만 결제합니다. 무료에서 유료로 바뀌거나 가격이 오를 때도 미리 알리고 동의를 받습니다.</p>
  <h2>제8조 탈퇴와 이용 제한</h2><p>회원은 마이페이지에서 언제든지 탈퇴할 수 있습니다. 운영자는 이 약관을 어긴 회원의 이용을 제한할 수 있으며, 그 사유를 알립니다.</p>
  <h2>제9조 약관 변경</h2><p>약관을 바꿀 때는 시행 7일 전(회원에게 불리한 변경은 30일 전)부터 서비스 화면에 알립니다.</p>
  <h2>제10조 분쟁 해결</h2><p>서비스 이용과 관련한 분쟁은 대한민국 법을 따르며, 관할 법원은 「민사소송법」에 따릅니다.</p>`,
  );
}
function viewPrivacy() {
  return legalPage(
    "개인정보처리방침",
    `
  <h2>1. 수집하는 개인정보와 목적</h2>
  <div class="tablewrap"><table class="mtable" style="min-width:560px"><thead><tr><th>구분</th><th>항목</th><th>목적</th></tr></thead><tbody>
    <tr><td>회원가입 (필수)</td><td>이메일, 비밀번호(암호화 저장), 닉네임, 약관 동의 일시</td><td>회원 식별, 로그인, 공지 전달</td></tr>
    <tr><td>간편 로그인 (선택)</td><td>카카오·네이버·구글 계정의 이메일, 서비스별 회원 식별값</td><td>회원 식별, 로그인</td></tr>
    <tr><td>서비스 이용 (선택)</td><td>관심 지역, 관심 목록</td><td>맞춤 정보 제공</td></tr>
    <tr><td>커뮤니티 이용</td><td>작성한 글·댓글·사진, 추천·신고 기록</td><td>게시판 운영, 부정 게시물 관리</td></tr>
    <tr><td>AI 상담 이용</td><td>질문 내용 (리얼픽 서버에는 저장하지 않음), 일일 이용 횟수</td><td>AI 답변 생성, 이용 한도 관리</td></tr>
    <tr><td>스토어핏(공간 3D 배치) AI 분석</td><td>올린 도면·현장 사진·계약서·인테리어 시안 이미지 (분석에만 쓰고 저장하지 않음), 이용 기록(일시·이미지 수)</td><td>AI 분석, 이용 관리</td></tr>
    <tr><td>서비스 개선·AI 학습 활용 (선택 동의)</td><td>스토어핏에 올린 도면·인테리어 시안 이미지, AI 분석 결과(면적·용도 등. 계약서의 이름·주소·연락처·보증금·월세는 제외), 직접 고친 최종 배치</td><td>배치 정확도 개선, 리얼픽 배치 AI 학습용 자료</td></tr>
    <tr><td>고객센터 1:1 문의</td><td>문의 종류·제목·내용, 답변 내용, 작성 일시</td><td>문의 응대, 불만·분쟁 처리</td></tr>
    <tr><td>마케팅 (선택)</td><td>이메일, 수신 동의 일시</td><td>새 경공매·급매 소식 안내</td></tr>
    <tr><td>중개사 회원 (필수)</td><td>중개사무소 명칭·등록번호·소재지·연락처, 개업공인중개사 성명, 등록증 사본</td><td>자격 확인, 매물 광고에 법정 표시사항 게재</td></tr>
    <tr><td>자동 수집</td><td>접속 기록, 브라우저 정보</td><td>보안, 부정 이용 방지</td></tr>
  </tbody></table></div>
  <p>만 14세 미만 아동의 회원가입은 받지 않습니다.</p>
  <h2>2. 보유 기간과 파기</h2><p>회원 탈퇴 시 바로 지웁니다. 작성한 글·댓글·사진도 함께 지워집니다. 다만 관계 법령에 따라 보관해야 하는 정보(유료 서비스 도입 후의 계약·결제 기록 5년, 소비자 불만·분쟁 처리 기록 3년, 접속 기록 3개월 등)는 그 기간 동안 따로 보관합니다. 전자 파일은 되살릴 수 없는 방법으로 지웁니다. 서비스 개선·AI 학습 활용에 동의해 저장된 스토어핏 배치 자료는 동의를 철회하거나 탈퇴할 때까지 보관하며, 철회는 스토어핏 화면에서 동의를 끄고 문의 메일로 삭제를 요청하면 됩니다. 동의하지 않아도 모든 기능을 쓸 수 있습니다.</p>
  <h2>3. 처리 위탁과 국외 이전</h2><p>서비스 운영을 위해 아래 업체에 개인정보 처리를 맡기고 있으며, 일부는 국외에 있는 업체입니다. 정보는 서비스 이용 시 네트워크를 통해 전송됩니다.</p>
  <div class="tablewrap"><table class="mtable" style="min-width:560px"><thead><tr><th>받는 곳 (국가)</th><th>맡기는 일</th><th>전송 항목</th><th>보유 기간</th></tr></thead><tbody>
    <tr><td>Supabase Inc. (미국, 데이터는 서울 리전 저장)</td><td>회원 정보 저장, 로그인 처리, 게시물·사진 저장</td><td>회원가입·이용 정보 전체</td><td>회원 탈퇴 또는 위탁 계약 종료 시까지</td></tr>
    <tr><td>Anthropic, PBC (미국)</td><td>AI 상담 답변 생성, 스토어핏 배치 분석</td><td>AI 상담 질문 내용, 스토어핏에 올린 이미지 (이메일·닉네임 등 회원 정보는 보내지 않음)</td><td>업체 정책에 따라 일정 기간 후 삭제</td></tr>
    <tr><td>Google LLC (구글 애널리틱스, 미국)</td><td>서비스 이용 통계</td><td>방문한 화면, 기기·브라우저 종류, 대략적인 지역, 쿠키 식별값 (이름·이메일 등 회원 정보는 보내지 않음)</td><td>보관 기간 설정(최대 14개월)에 따라 자동 삭제</td></tr>
    <tr><td>Functional Software, Inc. (Sentry, 미국)</td><td>서비스 오류 기록·분석</td><td>오류가 난 화면 주소, 오류 내용, 브라우저·기기 종류 (이름·이메일·IP 등 회원 정보는 보내지 않음)</td><td>업체 보관 정책에 따라 일정 기간 후 삭제</td></tr>
    <tr><td>GitHub, Inc. (미국)</td><td>사이트 화면 제공 (GitHub Pages)</td><td>접속 기록 (회원 정보는 저장하지 않음)</td><td>업체 정책에 따름</td></tr>
    <tr><td>㈜카카오 (대한민국)</td><td>지도 표시, 주소 검색</td><td>지도를 볼 때의 접속 정보 (회원 정보는 보내지 않음)</td><td>업체 정책에 따름</td></tr>
  </tbody></table></div>
  <p>AI 상담에 개인정보(이름, 연락처, 주민등록번호 등)를 적지 마세요. 국외 이전을 원하지 않으면 AI 상담을 이용하지 않거나 회원 탈퇴를 할 수 있으며, 이 경우 해당 기능을 쓸 수 없습니다.</p>
  <h2>4. 제3자 제공</h2><p>회원의 개인정보를 제3자에게 제공하지 않습니다. 다만 중개사 회원의 중개사무소 정보는 공인중개사법에 따라 매물 광고에 공개됩니다.</p>
  <h2>5. 회원의 권리</h2><p>회원은 마이페이지에서 정보를 보고 고치거나 탈퇴할 수 있고, 개인정보 열람·정정·삭제·처리정지를 요청할 수 있습니다.</p>
  <h2>6. 쿠키와 브라우저 저장소</h2><p>로그인 유지와 최근 본 물건·필터 같은 편의 기능을 위해 브라우저 저장소(로컬 스토리지)를 씁니다. 브라우저 설정에서 지울 수 있으며, 지우면 다시 로그인해야 합니다. 광고 추적 쿠키는 쓰지 않습니다.</p>
  <h2>7. 안전성 확보 조치</h2><p>비밀번호 암호화, 데이터베이스 접근 권한 분리(본인 정보만 조회), 등록증 등 민감 자료의 비공개 저장, 전송 구간 암호화(HTTPS)를 적용합니다.</p>
  <h2>8. 개인정보 보호책임자</h2><p>${esc(COMPANY.privacyOfficer || COMPANY.ceo)}${COMPANY.email ? " · " + esc(COMPANY.email) : ""}${COMPANY.phone ? " · " + esc(COMPANY.phone) : ""}</p>
  <h2>9. 권익 침해 구제</h2><p>개인정보 침해에 대한 신고·상담은 개인정보침해신고센터(국번 없이 118, privacy.kisa.or.kr), 개인정보분쟁조정위원회(1833-6972, kopico.go.kr)에 할 수 있습니다.</p>
  <h2>10. 방침 변경</h2><p>이 방침을 바꿀 때는 시행 7일 전부터 서비스 화면에 알립니다.</p>`,
  );
}
function footerInfo() {
  const c = COMPANY,
    parts = [
      ["상호", c.name],
      ["대표", c.ceo],
      ["사업자등록번호", c.bizNo],
      ["통신판매업 신고", c.mailOrderNo],
      ["주소", c.address],
      ["이메일", c.email],
      ["전화", c.phone],
    ].filter(([, v]) => v);
  return `<nav><a href="#space">스토어핏 (3D 배치)</a><a href="#analyze">경매 물건 분석기</a><a href="#market">경공매 시장 리포트</a><a href="#calc">수익률 계산기</a><a href="#help"><b>고객센터</b></a><a href="#terms">이용약관</a><a href="#privacy"><b>개인정보처리방침</b></a><a href="#insight">전문가 인사이트</a><a href="#support">정부지원금</a><a href="#auctions">경매·공매</a></nav>
    ${parts.length ? `<div class="bizinfo">${parts.map(([k, v]) => `<span>${k} ${esc(v)}</span>`).join("")}</div>` : ""}
    <div>리얼픽은 매물 검색, 경매·공매와 실거래가 비교, 지원사업 공고, 금리 정보를 한곳에서 제공합니다. 매물은 등록 심사를 거친 개업공인중개사가 올리며, 정책 해설은 정책브리핑(공공누리 제1유형) 자료를 AI가 요약한 참고용입니다. 공매·실거래·공고 정보는 공공기관 공개 자료이고, 시세 추정과 AI 답변은 참고용입니다.</div>`;
}

/* ---------- 관리자: 회원 ---------- */
async function loadAdminMembers(box) {
  const { data, error } = await sb.rpc("admin_profiles");
  if (error) {
    box.innerHTML = esc(errMsg(error));
    return;
  }
  const mk = data.filter((p) => p.marketing_opt_in).length;
  box.innerHTML = `<p class="note" style="margin-top:0">전체 <b class="num">${data.length}</b>명 · 마케팅 수신 동의 <b class="num">${mk}</b>명 · 중개사로 가입 <b class="num">${data.filter((p) => p.signup_type === "agent").length}</b>명</p>
    ${data.length ? `<div class="tablewrap"><table class="mtable"><thead><tr><th>닉네임</th><th>이메일</th><th>유형</th><th>요금제</th><th>관심 지역</th><th>마케팅</th><th>가입일</th></tr></thead><tbody>${data.map((p) => `<tr><td><b>${esc(p.nickname)}</b></td><td>${esc(p.email || "")}</td><td>${p.signup_type === "agent" ? "중개사" : "일반"}</td><td>${esc(p.plan)}</td><td>${esc((p.interest_regions || []).join(", "))}</td><td>${p.marketing_opt_in ? "동의" : "-"}</td><td class="num">${kst(p.created_at).slice(0, 10)}</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty">아직 회원이 없어요.</div>'}`;
}

/* ---------- 이벤트 ---------- */
document.addEventListener(
  "click",
  async (e) => {
    const t = e.target;
    const h = t.closest("[data-heart]");
    if (h) {
      e.preventDefault();
      e.stopPropagation();
      const [kind, ...rest] = h.dataset.heart.split("|");
      toggleFav(kind, rest.join("|"), h.dataset.title, h);
      return;
    }
    const mt = t.closest("[data-mytab]");
    if (mt) {
      e.preventDefault();
      MY_TAB = mt.dataset.mytab;
      render();
      return;
    }
    const ct = t.closest("[data-ctest]");
    if (ct) {
      e.preventDefault();
      creditTestCharge(+ct.dataset.ctest);
      return;
    }
    const gc = t.closest("[data-gocredit]");
    if (gc) {
      e.preventDefault();
      MY_TAB = "credit";
      CREDIT.hist = null;
      if (route() === "my") render();
      else location.hash = "#my";
      return;
    }
    const gr = t.closest("[data-goregion]");
    if (gr) {
      AF = Object.assign(AF_DEFAULT(), { view: AF.view, sido: gr.dataset.goregion });
      location.hash = "#auctions";
      return;
    }
  },
  true,
);
document.addEventListener("change", async (e) => {
  if (e.target.id === "agreeAll") {
    document.querySelectorAll("[data-agree]").forEach((c) => (c.checked = e.target.checked));
    return;
  }
  if (e.target.matches("[data-agree]")) {
    const all = [...document.querySelectorAll("[data-agree]")];
    const a = $("#agreeAll");
    if (a) a.checked = all.every((c) => c.checked);
    return;
  }
});
document.addEventListener("focusout", async (e) => {
  if (e.target.id !== "auNick" || !sb) return;
  const v = e.target.value.replace(/\s+/g, ""),
    m = $("#nickMsg");
  if (!m) return;
  if (v.length < 2) {
    m.textContent = "";
    return;
  }
  const { data } = await sb.rpc("nickname_available", { p_nick: v });
  m.textContent = data === false ? "이미 쓰는 닉네임이에요." : data ? "쓸 수 있는 닉네임이에요." : "";
  m.style.color = data === false ? "var(--hot)" : "var(--ok)";
});
document.addEventListener(
  "submit",
  async (e) => {
    const f = e.target;
    if (f.id === "signupForm") {
      e.preventDefault();
      e.stopImmediatePropagation();
      submitSignup(f);
      return;
    }
    if (f.id === "profileForm") {
      e.preventDefault();
      const m = $("#profileMsg");
      m.textContent = "저장하는 중…";
      const nick = f.nickname.value.replace(/\s+/g, "");
      if (nick !== AUTH.profile?.nickname) {
        const ok = await sb.rpc("nickname_available", { p_nick: nick });
        if (ok.data === false) {
          m.textContent = "이미 쓰는 닉네임이에요.";
          return;
        }
      }
      const regions = [...f.querySelectorAll("[name=regions]:checked")].map((c) => c.value);
      const { error } = await sb
        .from("profiles")
        .update({ nickname: nick, interest_regions: regions, marketing_opt_in: f.marketing.checked })
        .eq("id", uid());
      if (error) {
        m.textContent = errMsg(error);
        return;
      }
      await loadMe();
      renderHeader();
      toast("저장했어요");
      render();
      return;
    }
    if (f.id === "pwForm") {
      e.preventDefault();
      const m = $("#pwMsg");
      if (f.pw.value !== f.pw2.value) {
        m.textContent = "비밀번호가 서로 달라요.";
        return;
      }
      const { error } = await sb.auth.updateUser({ password: f.pw.value });
      m.textContent = error ? errMsg(error) : "";
      if (!error) {
        f.reset();
        toast("비밀번호를 바꿨어요");
      }
      return;
    }
    if (f.id === "leaveForm") {
      e.preventDefault();
      const m = $("#leaveMsg");
      if (f.confirm.value.trim() !== "탈퇴합니다") {
        m.textContent = '"탈퇴합니다"라고 정확히 적어주세요.';
        return;
      }
      const btn = f.querySelector("[type=submit]");
      btn.disabled = true;
      m.textContent = "탈퇴 처리 중…";
      try {
        for (const bucket of ["listing-photos", "agent-licenses", "post-photos"]) {
          const { data: files } = await sb.storage.from(bucket).list(uid(), { limit: 1000 });
          if (files?.length) await sb.storage.from(bucket).remove(files.map((x) => `${uid()}/${x.name}`));
        }
        const { error } = await sb.rpc("delete_my_account");
        if (error) throw error;
        await sb.auth.signOut();
        toast("탈퇴했어요. 그동안 이용해 주셔서 고맙습니다.");
        location.hash = "#home";
      } catch (err) {
        m.textContent = errMsg(err);
        btn.disabled = false;
      }
      return;
    }
  },
  true,
);

/* ===== 고객센터 (2026-12-24): 공지사항 · 자주 묻는 질문 · 1:1 문의 =====
   공지는 커뮤니티의 '공지' 글을 그대로 보여 준다 (관리자가 커뮤니티에서 작성)
   1:1 문의는 support_tickets 표 (회원은 자기 문의만 보고, 답변은 관리자 화면 '1:1 문의' 탭에서 admin_answer_ticket) */
const HELP_CATS = ["결제·크레딧", "계정", "물건 정보", "스토어핏", "오류 신고", "제휴·광고", "기타"];
const HELP = { notices: null, mine: null, err: null };
const HELP_FAQ = [
  [
    "서비스 이용",
    [
      [
        "리얼픽은 무료인가요?",
        PAYWALL
          ? "물건 검색, 지도, 사진·기일 내역, 명세서 요약, 등급, 시세 대비 %, 시장 리포트, 커뮤니티는 무료로 쓸 수 있어요. 예상 낙찰가·입찰가 범위·내 자금 계산은 그 물건의 입찰 리포트를 받으면 함께 열려요. 입찰 리포트와 스토어핏 AI 배치 같은 일부 기능은 유료(크레딧)로 바뀔 예정이며, 바뀌기 전에 공지사항으로 먼저 알려 드려요."
          : "물건 검색, 지도, 예상 낙찰가, 참고 입찰가, 시장 리포트, 커뮤니티는 무료로 쓸 수 있어요. AI 분석과 스토어핏 AI 배치 같은 일부 기능은 유료(크레딧)로 바뀔 예정이며, 바뀌기 전에 공지사항으로 먼저 알려 드려요.",
      ],
      [
        "물건 정보는 어디서 가져오나요?",
        "대법원 법원경매정보, 온비드 공매, 국토교통부 실거래가 등 공공기관이 공개한 자료를 매일 새벽에 모아 정리해요. 입찰 전에는 반드시 법원의 매각물건명세서와 공고문 원문을 확인해 주세요.",
      ],
      [
        "예상 낙찰가는 어떻게 계산하나요?",
        "최근 법원경매에서 실제로 낙찰된 결과를 지역·물건 종류·유찰 횟수별로 모아, 최저가 대비 낙찰 비율로 계산해요. 아파트는 면적대도 함께 반영해요. 같은 조건의 과거 결과를 바탕으로 한 참고값이라 실제 낙찰가와 다를 수 있어요.",
      ],
      [
        "AI 분석 결과만 믿고 입찰해도 되나요?",
        "AI 분석은 공개 자료를 정리한 참고 의견이며 법적 효력이 없어요. 권리관계, 점유자, 현장 상태는 서류와 현장 확인이 꼭 필요하고, 복잡한 물건은 전문가 상담을 함께 받아 주세요.",
      ],
      [
        "사진 일부가 가려져 있어요.",
        "개인정보 보호를 위해 법원 사진 속 사람 얼굴, 차량 번호판, 문서 글씨 등을 자동으로 가려서 보여 드려요.",
      ],
    ],
  ],
  [
    "크레딧·결제",
    [
      [
        "크레딧은 무엇인가요?",
        "AI 분석, 스토어핏 AI 배치에 쓰는 충전식 포인트예요. 리얼픽과 스토어핏에서 같은 크레딧을 써요. 금액과 충전 상품은 유료 서비스를 시작할 때 공지해 드려요.",
      ],
      [
        "AI가 답을 못 했는데 크레딧이 빠졌어요.",
        "AI가 답을 끝까지 만들지 못하면 쓴 크레딧은 자동으로 돌려 드려요. 돌아오지 않았다면 1:1 문의로 알려 주세요.",
      ],
      [
        "환불은 어떻게 하나요?",
        "유료 크레딧은 결제 후 7일 안에 쓰지 않았다면 전액 환불돼요. 7일이 지나면 남은 유료 크레딧에서 10%를 뺀 금액을 환불해 드리고, 이벤트로 받은 무료 크레딧은 환불되지 않아요. 자세한 기준은 이용약관을 따라요.",
      ],
    ],
  ],
  [
    "스토어핏",
    [
      [
        "스토어핏은 무엇인가요?",
        "낙찰받거나 계약할 상가·집에 매장과 가구를 어떻게 놓을지 3D로 미리 그려 보는 도구예요. 리얼픽 계정 그대로 쓸 수 있어요.",
      ],
      [
        "도면이 없어도 쓸 수 있나요?",
        "네. 방 크기를 직접 입력하거나, 도면·현장 사진을 올리면 AI가 치수와 방 구조를 읽어 배치 초안을 만들어 드려요. AI 결과는 초안이라 실제 치수와 꼭 맞춰 보세요.",
      ],
    ],
  ],
  [
    "계정",
    [
      [
        "비밀번호를 바꾸거나 탈퇴하려면?",
        "마이페이지 > 계정 관리에서 비밀번호 변경과 회원 탈퇴를 할 수 있어요. 탈퇴하면 관심 목록과 내 정보가 바로 지워지고 되돌릴 수 없어요.",
      ],
      [
        "중개사 회원은 어떻게 가입하나요?",
        "회원가입 후 마이페이지에서 중개사무소 정보를 등록하면, 등록증 확인을 거쳐 매물을 올릴 수 있어요.",
      ],
    ],
  ],
];
function viewHelp(tab) {
  tab = tab || "faq";
  const tabs = [
    ["faq", "자주 묻는 질문"],
    ["notice", "공지사항"],
    ["ask", "1:1 문의"],
  ];
  let body = "";
  if (tab === "faq")
    body =
      HELP_FAQ.map(
        ([g, qs]) =>
          `<h2 class="help-g">${esc(g)}</h2><div class="faq" style="margin-top:8px">${qs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div>`,
      ).join("") +
      `<div class="panel help-more"><b>찾는 답이 없나요?</b><span class="note">1:1 문의를 남기면 영업일 기준 1~2일 안에 답변해 드려요.</span><a class="btn primary" href="#help-ask">1:1 문의하기</a></div>`;
  if (tab === "notice") {
    AFTER.push(loadHelpNotices);
    body = `<div class="panel" id="helpNotices"><div class="note">불러오는 중입니다.</div></div>`;
  }
  if (tab === "ask") {
    if (!sb) body = notConnected();
    else if (!uid())
      body = `<div class="panel help-more"><b>로그인이 필요해요</b><span class="note">문의 내용과 답변을 안전하게 주고받기 위해 회원만 1:1 문의를 쓸 수 있어요. 로그인 없이 문의하려면 <a href="mailto:${esc(COMPANY.email)}">${esc(COMPANY.email)}</a>로 메일을 보내 주세요.</span><a class="btn primary" href="#login">로그인</a></div>`;
    else {
      AFTER.push(loadHelpMine);
      body = `<form id="helpForm" class="formcard wide fgrid" data-keep style="margin:0 0 16px">
      <label class="fld"><span>문의 종류</span><select name="category" required>${HELP_CATS.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label>
      <label class="fld wide"><span>제목</span><input name="title" required minlength="2" maxlength="100" placeholder="예) 크레딧 충전 내역이 보이지 않아요"></label>
      <label class="fld wide"><span>내용</span><textarea name="body" required minlength="5" maxlength="3000" rows="6" placeholder="문제가 생긴 화면, 물건 사건번호, 일시 등을 함께 적어 주시면 더 빨리 도와드릴 수 있어요. 주민등록번호·카드번호 같은 민감한 정보는 적지 마세요."></textarea></label>
      <p class="formmsg wide" id="helpMsg" role="status"></p>
      <div class="wide"><button class="btn primary" type="submit">문의 남기기</button></div></form>
      <h2 class="help-g">내 문의</h2><div class="panel" id="helpMine"><div class="note">불러오는 중입니다.</div></div>`;
    }
  }
  return `<section class="block help"><div class="sec-head"><div><div class="eyebrow">고객센터</div><h2>무엇을 도와드릴까요?</h2></div></div>
    <nav class="subnav">${tabs.map(([k, t]) => `<a href="#help-${k}" ${tab === k ? 'aria-current="page"' : ""}>${t}</a>`).join("")}</nav>
    ${body}
    <p class="note help-co">${esc(COMPANY.name)} · 문의 메일 <a href="mailto:${esc(COMPANY.email)}">${esc(COMPANY.email)}</a>${COMPANY.phone ? " · " + esc(COMPANY.phone) : ""} · 답변 시간 평일 10:00~18:00</p></section>`;
}
async function loadHelpNotices() {
  const box = $("#helpNotices");
  if (!box) return;
  if (!sb) {
    box.innerHTML = notConnected();
    return;
  }
  const { data, error } = await sb
    .from("posts")
    .select("id,title,created_at")
    .eq("status", "active")
    .eq("category", "공지")
    .order("created_at", { ascending: false })
    .limit(30);
  if (!$("#helpNotices")) return;
  if (error) {
    box.innerHTML = `<div class="note">${esc(errMsg(error))}</div>`;
    return;
  }
  box.innerHTML = data.length
    ? `<ul class="help-list">${data.map((p) => `<li><a href="#post-${p.id}"><span class="pinb">공지</span><b>${esc(p.title)}</b><span class="note">${kst(p.created_at).slice(0, 10)}</span></a></li>`).join("")}</ul>`
    : '<div class="note">아직 공지사항이 없어요.</div>';
}
const TICKET_ST = { open: ["답변 대기", "soon"], answered: ["답변 완료", "open"], closed: ["종료", "closed"] };
async function loadHelpMine() {
  const box = $("#helpMine");
  if (!box) return;
  const { data, error } = await sb
    .from("support_tickets")
    .select("id,category,title,body,status,answer,answered_at,created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (!$("#helpMine")) return;
  if (error) {
    box.innerHTML = `<div class="note">${esc(errMsg(error))}</div>`;
    return;
  }
  box.innerHTML = data.length
    ? data
        .map((t) => {
          const [lb, cl] = TICKET_ST[t.status] || TICKET_ST.open;
          return `<details class="ticket"><summary><span class="dday ${cl}">${lb}</span><b>${esc(t.title)}</b><span class="note">${esc(t.category)} · ${kst(t.created_at).slice(0, 10)}</span></summary>
    <p class="tq">${esc(t.body)}</p>${t.answer ? `<div class="ta"><b>리얼픽 답변</b><span class="note">${t.answered_at ? kst(t.answered_at) : ""}</span><p>${esc(t.answer)}</p></div>` : '<p class="note">답변을 준비하고 있어요.</p>'}</details>`;
        })
        .join("")
    : '<div class="note">아직 남긴 문의가 없어요.</div>';
}
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "helpForm") return;
  e.preventDefault();
  const f = e.target,
    msg = $("#helpMsg"),
    btn = f.querySelector("[type=submit]");
  const row = { category: f.category.value, title: f.title.value.trim(), body: f.body.value.trim() };
  if (row.title.length < 2 || row.body.length < 5) {
    msg.textContent = "제목과 내용을 조금 더 적어 주세요.";
    return;
  }
  btn.disabled = true;
  msg.textContent = "보내는 중…";
  const { error } = await sb.from("support_tickets").insert(row);
  btn.disabled = false;
  if (error) {
    msg.textContent = /하루 10건/.test(error.message || "") ? "문의는 하루 10건까지 남길 수 있어요." : errMsg(error);
    return;
  }
  f.reset();
  msg.textContent = "문의를 남겼어요. 답변이 달리면 이 화면에서 확인할 수 있어요.";
  toast("문의를 남겼어요");
  loadHelpMine();
});
/* 관리자: 1:1 문의 답변 */
async function loadAdminTickets(box) {
  const { data, error } = await sb.rpc("admin_tickets");
  if (error) {
    box.innerHTML = esc(errMsg(error));
    return;
  }
  box.innerHTML = data.length
    ? data
        .map((t) => {
          const [lb, cl] = TICKET_ST[t.status] || TICKET_ST.open;
          return `<div class="ticket-adm">
    <div><span class="dday ${cl}">${lb}</span> <b>${esc(t.title)}</b> <span class="note">${esc(t.category)} · ${kst(t.created_at)} · ${esc(t.nickname || "")} ${esc(t.email || "")}</span></div>
    <p class="tq">${esc(t.body)}</p>
    <textarea id="ans-${t.id}" rows="3" maxlength="5000" placeholder="답변 (회원에게 보여요)">${esc(t.answer || "")}</textarea>
    <div class="acts"><button class="btn sm primary" type="button" data-tans="${t.id}" data-tst="answered">답변 저장</button><button class="btn sm" type="button" data-tans="${t.id}" data-tst="closed">종료</button></div></div>`;
        })
        .join("")
    : '<div class="note">문의가 없어요.</div>';
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-tans]");
  if (!b) return;
  const id = b.dataset.tans,
    ans = $("#ans-" + id)?.value || "";
  if (b.dataset.tst === "answered" && !ans.trim()) {
    toast("답변을 적어 주세요");
    return;
  }
  b.disabled = true;
  const { error } = await sb.rpc("admin_answer_ticket", { p_id: id, p_answer: ans, p_status: b.dataset.tst });
  b.disabled = false;
  if (error) {
    toast(errMsg(error));
    return;
  }
  toast("저장했어요");
  const box = $("#adminBox");
  if (box) loadAdminTickets(box);
});
