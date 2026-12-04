/* 원어서재 — 개인용 원어 대조 성경
   원어 데이터: STEPBible.org (Tyndale House, Cambridge) CC BY 4.0
   한글 본문: 사용자가 자기 기기에서 불러온 파일 (기기 밖으로 나가지 않음) */
"use strict";

// ---------- 성경 목록 ----------
const BOOKS = [
 ["창세기","창",50],["출애굽기","출",40],["레위기","레",27],["민수기","민",36],["신명기","신",34],["여호수아","수",24],["사사기","삿",21],["룻기","룻",4],
 ["사무엘상","삼상",31],["사무엘하","삼하",24],["열왕기상","왕상",22],["열왕기하","왕하",25],["역대상","대상",29],["역대하","대하",36],["에스라","스",10],["느헤미야","느",13],
 ["에스더","에",10],["욥기","욥",42],["시편","시",150],["잠언","잠",31],["전도서","전",12],["아가","아",8],["이사야","사",66],["예레미야","렘",52],["예레미야애가","애",5],
 ["에스겔","겔",48],["다니엘","단",12],["호세아","호",14],["요엘","욜",3],["아모스","암",9],["오바댜","옵",1],["요나","욘",4],["미가","미",7],["나훔","나",3],["하박국","합",3],
 ["스바냐","습",3],["학개","학",2],["스가랴","슥",14],["말라기","말",4],
 ["마태복음","마",28],["마가복음","막",16],["누가복음","눅",24],["요한복음","요",21],["사도행전","행",28],["로마서","롬",16],["고린도전서","고전",16],["고린도후서","고후",13],
 ["갈라디아서","갈",6],["에베소서","엡",6],["빌립보서","빌",4],["골로새서","골",4],["데살로니가전서","살전",5],["데살로니가후서","살후",3],["디모데전서","딤전",6],["디모데후서","딤후",4],
 ["디도서","딛",3],["빌레몬서","몬",1],["히브리서","히",13],["야고보서","약",5],["베드로전서","벧전",5],["베드로후서","벧후",3],["요한일서","요일",5],["요한이서","요이",1],
 ["요한삼서","요삼",1],["유다서","유",1],["요한계시록","계",22]
];
const isOT = b => b <= 39;
const refStr = (b, c, v) => `${BOOKS[b-1][1]} ${c}${v ? ":" + v : ""}`;
const refKey = (b, c, v) => b * 1000000 + c * 1000 + v;
const fromKey = k => [Math.floor(k / 1000000), Math.floor(k / 1000) % 1000, k % 1000];

// ---------- 작은 도구 ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const store = {
  get(k, d) { try { const v = localStorage.getItem("wb." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("wb." + k, JSON.stringify(v)); } catch {} }
};
let toastTimer;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 2600);
}

// ---------- IndexedDB (한글 본문, 노트) ----------
const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open("wonu-bible", 2);
    r.onupgradeneeded = () => { const d = r.result; for (const n of ["kor", "notes", "meta", "vtext"]) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (name, mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(name, mode); const s = t.objectStore(name);
      let out; const r = fn(s); if (r) r.onsuccess = () => out = r.result;
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  };
  return {
    get: (n, k) => tx(n, "readonly", s => s.get(k)),
    put: (n, k, v) => tx(n, "readwrite", s => s.put(v, k)),
    del: (n, k) => tx(n, "readwrite", s => s.delete(k)),
    clear: n => tx(n, "readwrite", s => s.clear()),
    all: async n => {
      const d = await open();
      return new Promise((res, rej) => {
        const out = []; const t = d.transaction(n, "readonly"); const r = t.objectStore(n).openCursor();
        r.onsuccess = () => { const c = r.result; if (c) { out.push([c.key, c.value]); c.continue(); } };
        t.oncomplete = () => res(out); t.onerror = () => rej(t.error);
      });
    }
  };
})();

// ---------- 데이터 불러오기 ----------
const cache = new Map();
async function getJSON(path) {
  if (cache.has(path)) return cache.get(path);
  const p = fetch(path).then(r => { if (!r.ok) throw new Error(path + " " + r.status); return r.json(); });
  cache.set(path, p);
  try { return await p; } catch (e) { cache.delete(path); throw e; }
}
const loadBook = b => getJSON(`data/books/${String(b).padStart(2, "0")}.json`);
const loadLex = lang => getJSON(`data/lex/${lang}.json`);
const loadConc = lang => getJSON(`data/conc/${lang}.json`);
const loadMorph = () => getJSON("data/morph.json");
const korCache = new Map();
async function loadKor(b) {
  if (korCache.has(b)) return korCache.get(b);
  const v = (await idb.get("kor", b)) || null;
  korCache.set(b, v);
  return v;
}


// ---------- 원어 한글 발음 (관용 표기에 가깝게, 규칙 변환) ----------
const KOR = (() => {
  const L = { g: 0, n: 2, d: 3, l: 5, m: 6, b: 7, s: 9, "": 11, j: 12, ch: 14, k: 15, t: 16, p: 17, h: 18 };
  // 모음: 기본, y(야), w(와), sh(샤) 꼴
  const V = { a: [0, 2, 9, 2], e: [5, 7, 15, 7], i: [20, 20, 16, 16], o: [8, 12, 14, 12], u: [13, 17, 13, 17], ü: [16, 17, 16, 17], ㅡ: [18, 18, 18, 18] };
  const T = { "": 0, k: 1, n: 4, l: 8, m: 16, ng: 21 };
  const syl = (on, vw, glide = 0, coda = "") => String.fromCharCode(0xAC00 + (L[on] * 21 + V[vw][glide]) * 28 + T[coda]);
  // 받침 없이 홀로 남는 자음 → "ㅡ" 음절
  const SOLO = { b: "브", v: "브", g: "그", d: "드", t: "트", k: "크", q: "크", kh: "크", ch: "흐", s: "스", z: "즈", ts: "츠", tz: "츠", sh: "쉬", p: "프", f: "프", ph: "프", r: "르", th: "드", x: "크스", ps: "프스", j: "즈", c: "크" };
  const ON = { b: "b", v: "b", g: "g", d: "d", h: "h", z: "j", ch: "h", kh: "k", t: "t", k: "k", q: "k", l: "l", m: "m", n: "n", s: "s", p: "p", f: "p", ph: "p", ts: "ch", tz: "ch", r: "l", sh: "s", "'": "", th: "d", x: "k", ps: "p", c: "k" };
  // 공통: 소리 단위 목록 → 한글
  function build(units) {
    const out = []; // {on, vw, glide, coda, solo}
    let cons = [];
    const lastOpen = () => out.length && !out[out.length - 1].solo && !out[out.length - 1].coda;
    const flushPending = (keepLast) => {
      const list = keepLast ? cons.slice(0, -1) : cons;
      list.forEach((c, i) => {
        if (i === 0 && ["m", "n", "l", "ng"].includes(c) && lastOpen()) out[out.length - 1].coda = c;
        else if (c === "h" || c === "'" ) {}
        else if (c === "y") out.push({ text: "이", solo: 1 });
        else if (c === "w") out.push({ text: "우", solo: 1 });
        else if (c === "ng") out.push({ text: "응", solo: 1 });
        else if (["m", "n", "l"].includes(c)) out.push({ text: { m: "음", n: "은", l: "을" }[c], solo: 1 });
        else if (c === "x" && i === 0 && lastOpen()) { out[out.length - 1].coda = "k"; out.push({ text: "스", solo: 1 }); }
        else out.push({ text: SOLO[c] || "", solo: 1 });
      });
    };
    for (const u of units) {
      if (u.v) {
        let glide = 0, on = "";
        let c = cons[cons.length - 1];
        if (c === "y" || c === "w") { glide = c === "y" ? 1 : 2; cons.pop(); c = cons[cons.length - 1]; }
        if (c === "sh" && glide === 0) glide = 3;
        if (c !== undefined && c !== "y" && c !== "w") { on = c; } else c = undefined;
        flushPending(c !== undefined);
        if (on === "l" && lastOpen()) out[out.length - 1].coda = "l"; // 엘로힘, 할렐루야
        else if (on === "l" && out.length && out[out.length - 1].solo) { // 에크레시아 → 에클레시아
          const t = out[out.length - 1].text, code = t.charCodeAt(t.length - 1);
          if ((code - 0xAC00) % 28 === 0) out[out.length - 1].text = t.slice(0, -1) + String.fromCharCode(code + 8);
        }
        if (on === "x") { if (lastOpen()) out[out.length - 1].coda = "k"; else out.push({ text: "크", solo: 1 }); on = "s"; }
        if (on === "ps") { out.push({ text: "프", solo: 1 }); on = "s"; }
        out.push({ on: on === "" ? "" : ON[on] ?? "", vw: u.v, glide });
        cons = [];
      } else cons.push(u.c);
    }
    flushPending(false);
    return out.map(s => s.solo ? s.text : syl(s.on, s.vw, s.glide, s.coda || "")).join("");
  }
  // 히브리어: STEP 음역(be.re.Shit) 기준
  const HD = ["ch", "kh", "sh", "ts", "tz", "ph", "th"];
  function heb(tr) {
    if (!tr) return "";
    return tr.split(/[\s\-·]+/).filter(Boolean).map(w => {
      w = w.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\[\]\/]/g, "");
      w = w.replace(/ai\.?(?=y)/g, "a.").replace(/ei/g, "e");
      const sylls = w.split(".");
      const units = [];
      sylls.forEach((s, si) => {
        for (let i = 0; i < s.length;) {
          const two = s.slice(i, i + 2);
          if (HD.includes(two)) { units.push({ c: two }); i += 2; continue; }
          const ch = s[i];
          if ("aeiou".includes(ch)) units.push({ v: ch });
          else if (/[a-z']/.test(ch)) {
            // 음절 끝의 h·'(묵음), y(이), w(우)
            const atEnd = i === s.length - 1;
            if ((ch === "h" || ch === "'") && atEnd) {}
            else units.push({ c: ch });
          }
          i++;
        }
      });
      return build(units);
    }).join(" ");
  }
  // 헬라어: 헬라어 글자에서 바로
  const GM = { α: "a", β: "b", γ: "g", δ: "d", ε: "e", ζ: "z", η: "e", θ: "th", ι: "i", κ: "k", λ: "l", μ: "m", ν: "n", ξ: "x", ο: "o", π: "p", ρ: "r", σ: "s", ς: "s", τ: "t", υ: "ü", φ: "ph", χ: "kh", ψ: "ps", ω: "o" };
  function grk(word) {
    if (!word) return "";
    return word.split(/\s+/).filter(Boolean).map(w => {
      const nfd = w.normalize("NFD").toLowerCase();
      const rough = /^[^\p{L}]*[αεηιουω]+̔|^[^\p{L}]*ῥ|^[^\p{L}]*ῥ/u.test(nfd) && !/^[^\p{L}]*ρ/u.test(nfd);
      const s = nfd.replace(/[^α-ως]/g, "");
      const units = rough ? [{ c: "h" }] : [];
      for (let i = 0; i < s.length;) {
        const a = s[i], b = s[i + 1];
        if (a === "ο" && b === "υ") { units.push({ v: "u" }); i += 2; continue; }
        if (a === "ε" && b === "υ") { units.push({ c: "y" }, { v: "u" }); i += 2; continue; } // 유앙겔리온
        if (a === "υ" && b === "ι") { units.push({ c: "w" }, { v: "i" }); i += 2; continue; } // 휘오스
        if (a === "α" && b === "υ") { units.push({ v: "a" }, { v: "u" }); i += 2; continue; }
        if (a === "γ" && "γκξχ".includes(b || "")) { units.push({ c: "ng" }); i++; continue; }
        if (a === b && ("πτκσρ".includes(a) || !"αεηιουω".includes(s[i + 2] || ""))) { i++; continue; } // 겹자음은 하나로 (λλ μμ νν은 받침으로: 알렐루이아, 요안네스)
        const m = GM[a];
        if (!m) { i++; continue; }
        if ("aeioü".includes(m)) units.push({ v: m }); else units.push({ c: m });
        i++;
      }
      // 첫 ι 뒤에 모음이 오면 반모음: Ἰησοῦς 예수스, Ἰωάννης 요안네스
      const f = units[0] && units[0].c === "h" ? 1 : 0;
      if (units[f] && units[f].v === "i" && units[f + 1] && units[f + 1].v) units[f] = { c: "y" };
      return build(units);
    }).join(" ");
  }
  return { heb, grk };
})();

const korOf = (w, b) => isOT(b) ? KOR.heb(w[1]) : KOR.grk(w[0]);


// ---------- 한국어 뜻 ----------
let GKO = {};
const gkoOf = (strong, lemma, lang) => GKO[strong] || "";
// 단어 하나의 한국어 뜻 (히브리어는 접두어 조각까지: 그리고/사랑하다)
function koWord(w, b) {
  if (!isOT(b) || !w[5] || w[5].length < 2) return GKO[w[3]] || "";
  const parts = w[5].map(([t, s]) => GKO[s] || "").filter(Boolean);
  return parts.length ? parts.join("/") : (GKO[w[3]] || "");
}
const koOr = (ko, en) => ko || en;
// 히브리어 억양(칸틸레이션) 부호와 자료용 기호 빼기: 글꼴에 따라 네모로 깨지는 것을 막음
const plainW = t => String(t || "").replace(/[\u0591-\u05AF\u05BD\u05C0\u05C3\\\/]/g, "").trim();

// ---------- 상태 ----------
const state = {
  b: store.get("b", 1), c: store.get("c", 1),
  fs: store.get("fs", 20), gloss: store.get("gloss", false), kor: store.get("kor", true),
  allOrig: store.get("allOrig", false), allEn: store.get("allEn", false),
  theme: store.get("theme", "dark"), pad: store.get("pad", "home"),
  hasKor: false, notes: new Map(), marks: new Set(), hls: {}, slog: [],
  ver: store.get("ver", ""), cmp: store.get("cmp", "kjv"), cmps: store.get("cmps", null), split: store.get("split", false),
  list: [],          // 지금 화면에 보이는 절 [b,c,v]
  mode: "chapter",   // chapter | range | refs
  terms: [], words: []
};
const loadEn = b => getJSON(`data/en/${String(b).padStart(2, "0")}.json`);
const loadXref = b => getJSON(`data/xref/${String(b).padStart(2, "0")}.json`);
// ---------- 역본 ----------
const PUBVERS = [["krv", "개역한글", "한글"], ["kjv", "KJV", "KJV"], ["bsb", "BSB", "BSB"], ["asv", "ASV", "ASV"], ["ylt", "YLT", "YLT"], ["darby", "Darby", "Darby"]];
let UCOMMS = [];  // 사용자가 불러온 한국어 주석·원전분해 [{id, name, kind:'cdb'|'sdb', count, at}]
let UVERS = [];   // 사용자가 추가한 역본 [{id, name, count, at}]
let MYNAME = "개역개정";
const verCache = new Map();
const wrapPlain = d => { const o = {}; for (const c in d) { o[c] = {}; for (const v in d[c]) o[c][v] = { x: d[c][v] }; } return o; };
async function loadVer(ver, b) {
  const ck = ver + ":" + b;
  if (verCache.has(ck)) return verCache.get(ck);
  let out = null;
  try {
    if (ver === "my") out = await loadKor(b);
    else if (ver.startsWith("u:")) out = (await idb.get("vtext", ver.slice(2) + ":" + b)) || null;
    else if (ver === "kjv") out = wrapPlain(await loadEn(b));
    else out = wrapPlain(await getJSON(`data/ver/${ver}/${String(b).padStart(2, "0")}.json`));
  } catch { out = null; }
  verCache.set(ck, out);
  return out;
}
function verName(ver, short) {
  if (ver === "my") return short ? "개역개정" : MYNAME;
  if (ver.startsWith("u:")) { const u = UVERS.find(x => x.id === ver.slice(2)); return u ? u.name : "내 역본"; }
  const p = PUBVERS.find(x => x[0] === ver); return p ? p[short ? 2 : 1] : ver;
}
function verList() {
  return [...(state.hasKor ? [["my", MYNAME]] : []), ...UVERS.map(u => ["u:" + u.id, u.name]), ...PUBVERS.map(p => [p[0], p[1] + (p[0] === "krv" ? " (1961)" : "")])];
}
function fillVerSel() {
  const opts = sel => verList().map(([id, n]) => `<option value="${esc(id)}"${id === sel ? " selected" : ""}>${esc(n)}</option>`).join("");
  if (!verList().some(([id]) => id === state.ver)) state.ver = state.hasKor ? "my" : "krv";
  if (!verList().some(([id]) => id === state.cmp)) state.cmp = "kjv";
  if (!Array.isArray(state.cmps) || !state.cmps.length) state.cmps = [state.cmp];
  state.cmps = state.cmps.filter(id => verList().some(([x]) => x === id)); if (!state.cmps.length) state.cmps = [state.cmp];
  state.cmps[0] = state.cmp;
  $("#verSel").innerHTML = opts(state.ver); $("#cmpSel").innerHTML = opts(state.cmp);
  const cm = $("#cmpMore"); if (cm) cm.textContent = state.cmps.length > 1 ? `+${state.cmps.length - 1}` : "＋";
  $("#allEn").textContent = verName(state.cmp, true);
}
const korText = async (b, c, v) => { const k = await loadVer(state.ver, b); return k && k[c] && k[c][v] ? k[c][v] : null; };
// 맥락 검색처럼 한국어가 꼭 필요한 곳: 개역개정이 있으면 그것, 없으면 개역한글
const loadKoBook = b => state.hasKor ? loadKor(b) : loadVer("krv", b);

// 장의 절 수: 한글 → 원어 → 영어 순으로 확인
async function verseCount(b, c) {
  const k = (await loadVer(state.ver, b)) || (await loadKor(b));
  if (k && k[c]) return Math.max(...Object.keys(k[c]).map(Number));
  try { const o = await loadBook(b); if (o[c]) return Math.max(...Object.keys(o[c]).map(Number)); } catch {}
  try { const e = await loadEn(b); if (e[c]) return Math.max(...Object.keys(e[c]).map(Number)); } catch {}
  return 0;
}
async function versesOf(b, c) {
  const n = await verseCount(b, c);
  return Array.from({ length: n }, (_, i) => [b, c, i + 1]);
}

// ---------- 목록 그리기 ----------
const hlRe = () => state.terms.length ? new RegExp(state.terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g") : null;

async function drawList(scrollKey) {
  const reader = $("#reader");
  if (state.pad === "plan") return showPlan();
  reader.className = (state.gloss ? "show-gloss " : "") + (state.kor ? "show-kor " : "") + "pad-" + state.pad;
  state.words = [];
  const list = state.list;
  const multiBook = state.mode !== "ctx" && new Set(list.map(r => r[0])).size > 1;
  const books = [...new Set(list.map(r => r[0]))];
  const xrefs = {};
  await Promise.all(books.map(async b => { try { xrefs[b] = await loadXref(b); } catch { xrefs[b] = null; } }));
  const re = hlRe();
  if (list.some(r => r[0] >= 40 && r[0] <= 43)) await loadHarmony().catch(() => {});
  await loadQuotes().catch(() => {});
  const split = state.split && state.mode !== "ctx";
  // 화면 폭에 맞춰 단 수 제한: 휴대폰 세로 1단, 가로·태블릿 2단, 넓은 화면 4단
  const scols = state.cmps.slice(0, innerWidth < 700 ? 1 : innerWidth < 1000 ? 2 : 4);
  const cmpBooks = {};
  if (split) for (const id of scols) for (const b of books) cmpBooks[id + ":" + b] = await loadVer(id, b);
  let h = "";
  if (!state.hasKor && !store.get("hideKorNotice", false)) h += `<div class="notice"><b>지금은 개역한글(1961)로 보여 드립니다.</b><span>개역개정 파일(.bdb)이 있으면 설정(☰)에서 한 번 불러오세요. 이 휴대폰 안에만 저장됩니다.</span><div class="row"><button class="btn" type="button" data-act="settings">파일 불러오기</button><button class="btn plain" type="button" data-act="hideKorNotice">닫기</button></div></div>`;
  if (false) h += `<div class="notice"><b>개역개정 본문이 아직 없습니다.</b><span>설정(☰)에서 갖고 계신 성경 파일(.bdb)을 한 번 불러오면 한글 본문이 나옵니다. 파일은 이 휴대폰 안에만 저장됩니다. 그 전에는 영어(KJV)로 보여 드립니다.</span><div><button class="btn" type="button" data-act="settings">파일 불러오기</button></div></div>`;
  if (state.mode === "chapter") { const n = slogFor(state.b, state.c).length; h += `<div class="headband"><span>${esc(BOOKS[state.b-1][0])} ${state.c}장</span>${n ? `<button class="hb-btn" type="button" data-act="slogChap">📋 사용 ${n}회</button>` : "<span>#</span>"}</div>`; }
  else h += `<div class="headband"><span>${list.length}절</span>${list.length >= 2 && list.length <= 15 ? `<button class="hb-btn" type="button" data-act="studyList">이 구간 연구 노트</button>` : "<span>#</span>"}</div>`;
  if (state.pad === "kateta") h += `<div class="kateta-top">${commChips(curComm(), "pad")}${isUserComm(curComm()) ? "" : isKoComm(curComm()) ? `<p class="small">${esc(KO_COMMS[curComm()])}. 인터넷 없이도 보입니다.</p>` : `<p class="small">영어 주석은 인터넷에서 불러와 한국어로 번역합니다. 한 번 본 장은 휴대폰에 저장됩니다.</p>`}</div>`;
  h += `<div class="list-wrap">`;
  let lastBook = 0;
  for (const [b, c, v] of list) {
    if (multiBook && b !== lastBook) { h += `<p class="group-h">${esc(BOOKS[b-1][0])}</p>`; lastBook = b; }
    const key = refKey(b, c, v);
    const k = await korText(b, c, v);
    let text = "", title = "";
    if (k) { text = k.x; title = k.t || ""; }
    else { try { const e = await loadEn(b); text = e[c] && e[c][v] || ""; } catch {} }
    let th = esc(text); if (re) th = th.replace(re, m => `<mark>${m}</mark>`);
    const xn = xrefs[b] && xrefs[b][c] && xrefs[b][c][v] ? xrefs[b][c][v].length : 0;
    const ot = isOT(b);
    const prefix = multiBook || state.mode !== "chapter" ? `${BOOKS[b-1][1]} ${c}:${v}` : `${c}:${v}`;
    h += `<article class="verse${state.hls[key] ? " mk-" + state.hls[key] : ""}" id="r${key}" data-k="${key}">
      <div class="vrow${split ? " split" : ""}"${split ? ` style="grid-template-columns:repeat(${scols.length + 1},minmax(0,1fr)) auto"` : ""}><div class="vtext">${title ? `<span class="ps-title">${esc(title)}</span>` : ""}<span class="vref">${prefix}</span>${th}${k && k.n ? `<span class="vnote">${esc(k.n)}</span>` : ""}${state.reasons && state.reasons.get(key) ? `<span class="why">${state.reasons.get(key).slice(0, 4).map(r => `<i>${esc(r)}</i>`).join("")}</span>` : ""}</div>${split ? scols.map(id => { const d = cmpBooks[id + ":" + b]; const x = d && d[c] && d[c][v] ? d[c][v].x : ""; return `<div class="vcol${/^(my|krv|u:)/.test(id) ? "" : " en-text"}"><span class="vcol-h">${esc(verName(id, true))}</span>${esc(x) || "—"}</div>`; }).join("") : ""}
      <div class="vside"><span class="vnum">${v}</span><button class="enbtn" type="button" data-tool="en" data-k="${key}" aria-pressed="false" aria-label="대조 역본">${esc(verName(state.cmp, true)).slice(0, 3)}</button></div></div>
      <div class="vtools">
        <button class="vt ${ot ? "he" : "gr"}" type="button" data-tool="orig" data-k="${key}" aria-pressed="false" aria-label="원어">${ot ? "א" : "α"}</button>
        ${ot ? `<button class="vt lx" type="button" data-tool="lxx" data-k="${key}" aria-pressed="false" aria-label="70인역">Λ</button>` : ""}
        <button class="vt xr" type="button" data-tool="xref" data-k="${key}" aria-pressed="false" aria-label="관주">🔗<small>${xn || ""}</small></button>
        <button class="vt cm" type="button" data-tool="comm" data-k="${key}" aria-pressed="false" aria-label="주석">주</button>
        <button class="vt nt${state.notes.has(key) ? " has" : ""}" type="button" data-tool="note" data-k="${key}" aria-label="노트">✎</button>
        <button class="vt nt${state.marks.has(key) || state.hls[key] ? " has" : ""}" type="button" data-tool="mark" data-k="${key}" aria-label="북마크 · 형광펜 · 암송">⚑</button>
        <button class="vt cp" type="button" data-tool="tts" data-k="${key}" aria-label="읽어주기">▶</button>
        <button class="vt cp" type="button" data-tool="copy" data-k="${key}" aria-label="복사">#</button>
        <button class="vt st" type="button" data-tool="study" data-k="${key}" aria-label="본문 연구 노트">연구</button>
        ${parSecs(key).length ? `<button class="vt pl" type="button" data-tool="par" data-k="${key}" aria-label="복음서 병행 본문">병행</button>` : ""}
        ${quotesAt(key).length ? `<button class="vt qt" type="button" data-tool="quote" data-k="${key}" aria-label="${ot ? "신약에서 인용된 곳" : "인용한 구약 본문"}">${ot ? "신약↗" : "구약↙"}</button>` : ""}
      </div>
      ${state.pad === "inter" ? `<div class="inter">${await interHTML(b, c, v)}</div>` : ""}
      ${state.pad === "copy" ? copyHTML(key, text) : ""}
      ${state.pad === "kateta" ? `<div class="kateta">${await katetaHTML(b, c, v)}</div>` : ""}
      <div class="panels"></div></article>`;
  }
  h += `</div>`;
  if (state.mode === "chapter") h += `<nav class="chap-nav"><button type="button" data-act="prev">‹ 이전 장</button><button type="button" data-act="next">다음 장 ›</button></nav>`;
  reader.innerHTML = h;
  if (state.pad === "kateta") setTimeout(() => autoKo(reader), 0);
  // 전체 펼침 설정 적용
  if (state.allOrig || state.allEn) {
    for (const el of reader.querySelectorAll(".verse")) {
      const key = +el.dataset.k;
      if (state.allOrig) await togglePanel(el, "orig", key, true);
      if (state.allEn) await togglePanel(el, "en", key, true);
    }
  }
  if (scrollKey) {
    const el = document.getElementById("r" + scrollKey);
    if (el) { el.classList.add("hl"); el.scrollIntoView({ block: "center" }); setTimeout(() => el.classList.remove("hl"), 2500); }
  }
}

async function showChapter(b, c, v) {
  state.b = b; state.c = Math.min(Math.max(1, c), BOOKS[b-1][2]);
  state.mode = "chapter"; state.terms = []; state.reasons = null;
  store.set("b", state.b); store.set("c", state.c);
  try { history.replaceState(history.state, "", `#${state.b}-${state.c}`); } catch {}
  $("#locText").textContent = `${BOOKS[state.b-1][0]} ${state.c}`;
  document.title = `${refStr(state.b, state.c)} · 원어서재`;
  state.list = await versesOf(state.b, state.c);
  $("#info").textContent = "";
  syncRange(state.b, state.c, 0, state.b, state.c, 0);
  await drawList(v ? refKey(state.b, state.c, v) : 0);
  if (!v) $("#reader").scrollIntoView({ block: "start" });
}
function go(b, c, v) {
  sheetStack = []; hideSheet();
  if (state.pad === "plan") { state.pad = "home"; store.set("pad", "home"); $("#padName").textContent = PADS.home[1]; }
  showChapter(b, c, v);
}
function step(d) {
  let { b, c } = state; c += d;
  if (c < 1) { if (b === 1) return; b--; c = BOOKS[b-1][2]; }
  if (c > BOOKS[b-1][2]) { if (b === 66) return; b++; c = 1; }
  go(b, c);
}

// ---------- 절별 패널 ----------
async function togglePanel(article, tool, key, forceOpen) {
  const btn = article.querySelector(`[data-tool="${tool}"]`);
  const box = article.querySelector(".panels");
  const existing = box.querySelector(`[data-p="${tool}"]`);
  if (existing && !forceOpen) { existing.remove(); btn?.setAttribute("aria-pressed", "false"); return; }
  if (existing) return;
  const [b, c, v] = fromKey(key);
  const div = document.createElement("div");
  div.className = "panel"; div.dataset.p = tool;
  if (tool === "en") {
    let hh = "";
    for (const id of state.cmps) {
      const k = await loadVer(id, b); const t = k && k[c] && k[c][v] ? k[c][v].x : "";
      hh += `<h4>${esc(verName(id))}</h4><div class="${/^(my|krv|u:)/.test(id) ? "vk-cmp" : "en-text"}">${esc(t) || "이 역본에는 이 절이 없습니다."}</div>`;
    }
    div.innerHTML = hh;
  } else if (tool === "orig") {
    let ws = null;
    try { const o = await loadBook(b); ws = o[c] && o[c][v]; } catch {}
    if (!ws || !ws.length) div.innerHTML = `<p class="small">이 절은 원어 데이터의 장절 구분이 달라 원문이 연결되지 않았습니다.</p>`;
    else {
      const lang = isOT(b) ? "he" : "gr";
      let h = `<h4>${lang === "he" ? "히브리어 (WLC)" : "헬라어 (NA28)"} · 단어를 누르세요</h4><div class="vo ${lang}" ${lang === "he" ? 'dir="rtl" lang="he"' : 'lang="grc"'}>`;
      for (const w of ws) {
        const i = state.words.push({ w, b, c, v }) - 1;
        const cls = "w" + (w[6] === 2 ? " var" : "") + (w[6] === 1 ? " ttl" : "");
        h += `<button class="${cls}" type="button" data-w="${i}">${w[6] === 2 ? "[" + esc(w[0]) + "]" : esc(w[0])}<span class="kp">${esc(korOf(w, b))}</span><span class="g">${esc(koOr(koWord(w, b), w[2]))}</span></button>`;
      }
      div.innerHTML = await kstHTML(b, c, v) + h + `</div>` + await sdbHTML(b, c, v);
    }
  } else if (tool === "comm") {
    div.innerHTML = await commPanelHTML(b, c, v);
    setTimeout(() => autoKo(div), 0);
  } else if (tool === "lxx") {
    let lx = null;
    try { const L = await loadLxx(b); lx = L[c] && L[c][v]; } catch {}
    if (!lx || !lx.length) div.innerHTML = `<p class="small">이 절은 70인역과 연결되지 않았습니다 (장절 배열 차이 또는 자료 없음).</p>`;
    else {
      let h = `<h4>70인역 (Swete) · 단어를 누르세요</h4><div class="vo gr" lang="grc">`;
      for (const x of lx) { const i = state.words.push({ lxx: x, b, c, v }) - 1; h += `<button class="w${x[1] ? "" : " var"}" type="button" data-w="${i}">${esc(x[0])}<span class="kp">${esc(KOR.grk(x[0]))}</span></button>`; }
      div.innerHTML = h + `</div>`;
    }
  } else if (tool === "xref") {
    let refs = [];
    try { const x = await loadXref(b); refs = x[c] && x[c][v] || []; } catch {}
    if (!refs.length) div.innerHTML = `<p class="small">관주가 없습니다.</p>`;
    else {
      div.innerHTML = `<h4>관주 ${refs.length}개 · 추천 많은 순</h4><div class="xr-list"></div>`;
      await fillXref(div.querySelector(".xr-list"), refs, 0);
    }
  }
  box.appendChild(div);
  btn?.setAttribute("aria-pressed", "true");
}
async function fillXref(listEl, refs, from) {
  const to = Math.min(refs.length, from + 12);
  let h = "";
  for (let i = from; i < to; i++) {
    const [b, c, v, ve] = refs[i];
    let t = "";
    const parts = [];
    for (let x = v; x <= (ve || v) && x < v + 6; x++) { const k = await korText(b, c, x); if (k) parts.push(k.x); }
    t = parts.join(" ");
    const label = `${BOOKS[b-1][1]} ${c}:${v}${ve ? "-" + ve : ""}`;
    h += `<button class="xr-item" type="button" data-go="${b}.${c}.${v}"><span class="ref">${esc(label)}</span><span class="txt">${esc(t)}</span></button>`;
  }
  listEl.querySelector("[data-more]")?.remove();
  listEl.insertAdjacentHTML("beforeend", h);
  if (to < refs.length) {
    const more = document.createElement("button");
    more.type = "button"; more.className = "btn plain"; more.dataset.more = "1";
    more.textContent = `${refs.length - to}개 더 보기`;
    more.onclick = () => fillXref(listEl, refs, to);
    listEl.appendChild(more);
  }
}

// ---------- 단어 상세 ----------
async function showWord(i) {
  if (state.words[i].lxx) return showLxxWord(i);
  const { w, b, c, v } = state.words[i];
  document.querySelectorAll(".w.sel").forEach(e => e.classList.remove("sel"));
  document.querySelector(`.w[data-w="${i}"]`)?.classList.add("sel");
  const lang = isOT(b) ? "H" : "G";
  const [lex, morph, conc] = await Promise.all([loadLex(lang), loadMorph(), loadConc(lang).catch(() => ({}))]);
  const [surf, translit, eng, main, mcode, segs, flag] = w;
  const cls = lang === "H" ? "he" : "gr";
  let h = `<div class="big ${cls}">${esc(surf)}</div>`;
  h += `<dl class="kv"><dt>한글 발음</dt><dd class="kor">${esc(lang === "H" ? KOR.heb(translit) : KOR.grk(surf)) || "—"}</dd><dt>음역</dt><dd>${esc(translit) || "—"}</dd><dt>뜻</dt><dd class="ko-g">${esc(koWord(w, b)) || (lex[main] && lex[main][2].startsWith("N:") ? "고유명사(이름)" : "—")}</dd><dt>문맥 번역</dt><dd>${esc(eng) || "—"}</dd><dt>본문</dt><dd>${esc(refStr(b, c, v))}</dd></dl>`;
  if (flag === 2) h += `<p class="hint">이 단어는 NA28 비평본문에는 없고 공인본문(TR)에만 있는 이형입니다.</p>`;
  if (lang === "H" && segs.length > 1) {
    h += `<div class="card"><h3>단어 분해</h3><div class="segs">`;
    segs.forEach(([t, s]) => { const L = lex[s]; h += `<button class="seg${s === main ? " main" : ""}" type="button" data-lex="${esc(s)}"><span class="he">${esc(t)}</span><small>${esc(s)} · ${esc(koOr(GKO[s], L ? L[3] : ""))}</small></button>`; });
    h += `</div></div>`;
  }
  const mrows = (mcode || "").split("/").filter(Boolean).map(code => morph[code]).filter(Boolean);
  if (mrows.length) {
    h += `<div class="card"><h3>문법 정보 <span class="small">${esc(mcode)}</span></h3>`;
    mrows.forEach((rows, idx) => {
      if (mrows.length > 1) h += `<p class="small">${idx + 1}번째 조각</p>`;
      h += `<dl class="kv">${rows.map(([k, val]) => `<dt>${esc(k)}</dt><dd>${esc(val)}</dd>`).join("")}</dl>`;
    });
    h += `</div>`;
  }
  const segStrongs = [main, ...(segs || []).map(x => x[1])].filter(Boolean);
  if (segStrongs.some(x => (lex[x] && lex[x][2].startsWith("N:")))) h += await nameCardFor(segStrongs, refKey(b, c, v));
  h += lexCard(lex, main, lang, conc);
  h += `<div class="actions"><button class="btn" type="button" data-conc="${esc(main)}">용례 ${(conc[main] || []).length}곳 보기</button><button class="btn ghost" type="button" data-addword="${i}">노트에 담기</button><button class="btn ghost" type="button" data-addcard="${esc(main)}" data-cw="${esc(surf)}" data-cref="${esc(refStr(b, c, v))}">카드에 담기</button></div>`;
  openSheet(`${refStr(b, c, v)} · ${plainW(surf)}`, h);
}

// ---------- 노트 · 북마크 ----------
async function loadNotes() {
  state.notes = new Map((await idb.all("notes")).map(([k, v]) => [k, v]));
  state.marks = new Set(((await idb.get("meta", "marks")) || []));
  state.hls = (await idb.get("meta", "hls")) || {};
  state.slog = (await idb.get("meta", "slog")) || [];
}
async function showNote(key, append) {
  const [b, c, v] = fromKey(key);
  const n = state.notes.get(key);
  const k = await korText(b, c, v);
  let text = n ? n.text : "";
  if (append) text = (text ? text.replace(/\s+$/, "") + "\n" : "") + append;
  const h = `${k ? `<p style="font-family:var(--f-ko);margin:0">${esc(k.x)}</p>` : ""}
    <div class="field"><label for="noteText">묵상 · 연구 메모</label><textarea id="noteText">${esc(text)}</textarea></div>
    <div class="actions"><button class="btn" type="button" data-savenote="${key}">저장</button>${n ? `<button class="btn plain" type="button" data-delnote="${key}">삭제</button>` : ""}</div>
    <p class="hint">원어 단어 화면의 "노트에 담기"를 누르면 원어 정보가 한 줄씩 추가됩니다.</p>`;
  openSheet(`노트 · ${refStr(b, c, v)}`, h, { push: !!append });
  if (append) toast("단어를 메모에 담았습니다. 저장을 눌러 주세요.");
}
function markTools() {
  document.querySelectorAll('[data-tool="note"]').forEach(el => el.classList.toggle("has", state.notes.has(+el.dataset.k)));
  document.querySelectorAll('[data-tool="mark"]').forEach(el => el.classList.toggle("has", state.marks.has(+el.dataset.k) || !!state.hls[+el.dataset.k]));
  document.querySelectorAll(".verse").forEach(el => { const c = state.hls[+el.dataset.k]; el.className = el.className.replace(/\s*mk-\w/g, "") + (c ? " mk-" + c : ""); });
}
async function saveNote(key) {
  const text = $("#noteText").value.trim();
  if (!text) return delNote(key);
  const n = { text, updated: Date.now() };
  await idb.put("notes", key, n); state.notes.set(key, n);
  sheetStack = []; closeSheet(); toast("저장했습니다"); markTools();
}
async function delNote(key) {
  await idb.del("notes", key); state.notes.delete(key);
  sheetStack = []; closeSheet(); toast("노트를 지웠습니다"); markTools();
}
async function toggleMark(key) {
  if (state.marks.has(key)) state.marks.delete(key); else state.marks.add(key);
  await idb.put("meta", "marks", [...state.marks]);
  markTools(); toast(state.marks.has(key) ? "북마크했습니다" : "북마크를 뺐습니다");
}
// ---------- 형광펜 (절마다 색 하나) ----------
const HLS = [["y", "노랑"], ["g", "초록"], ["b", "파랑"], ["p", "분홍"]];
const hlName = c => (HLS.find(x => x[0] === c) || ["", ""])[1];
async function setHl(key, color) {
  if (!color || state.hls[key] === color) delete state.hls[key]; else state.hls[key] = color;
  await idb.put("meta", "hls", state.hls);
  markTools(); toast(state.hls[key] ? `${hlName(state.hls[key])} 형광펜을 칠했습니다` : "형광펜을 지웠습니다");
}
// ⚑ 버튼: 북마크 · 형광펜 · 구절 암송을 한곳에서
async function showMarkSheet(key) {
  const [b, c, v] = fromKey(key);
  const k = await korText(b, c, v);
  const cur = state.hls[key], inCard = myVCards().includes(key);
  const h = `${k ? `<p class="mk-prev${cur ? " mk-" + cur : ""}">${esc(k.x)}</p>` : ""}
    <div class="card"><h3>형광펜</h3><div class="hl-row">${HLS.map(([id, n]) => `<button class="hl-dot mk-${id}" type="button" data-hl="${key}:${id}" aria-pressed="${cur === id}">${n}</button>`).join("")}${cur ? `<button class="btn plain" type="button" data-hl="${key}:">지우기</button>` : ""}</div></div>
    <div class="actions"><button class="btn${state.marks.has(key) ? " ghost" : ""}" type="button" data-markt="${key}">${state.marks.has(key) ? "북마크 빼기" : "⚑ 북마크"}</button>
    <button class="btn ghost" type="button" data-vcard="${key}" ${inCard ? "disabled" : ""}>${inCard ? "암송 카드에 있음" : "▣ 암송 카드에 담기"}</button>
    <button class="btn ghost" type="button" data-imgcard="${key}">🖼 말씀카드 이미지</button></div>`;
  openSheet(refStr(b, c, v), h);
}
async function showNotes(tab) {
  tab = tab || "notes";
  const notes = [...state.notes.entries()].sort((a, b) => a[0] - b[0]);
  const marks = [...state.marks].sort((a, b) => a - b);
  const hls = Object.keys(state.hls).map(Number).sort((a, b) => a - b);
  let h = `<div class="chips"><button class="chip" type="button" data-ntab="notes" aria-pressed="${tab === "notes"}">노트 ${notes.length}</button><button class="chip" type="button" data-ntab="marks" aria-pressed="${tab === "marks"}">북마크 ${marks.length}</button><button class="chip" type="button" data-ntab="hls" aria-pressed="${tab === "hls"}">형광펜 ${hls.length}</button></div>`;
  if (tab === "notes") {
    h += `<div class="actions"><button class="btn" type="button" data-act="export" ${notes.length ? "" : "disabled"}>말씀서재로 내보내기 (.md)</button><button class="btn ghost" type="button" data-act="copymd" ${notes.length ? "" : "disabled"}>마크다운 복사</button></div>`;
    if (!notes.length) h += `<p class="hint">아직 노트가 없습니다. 절 아래 ✎를 누르면 메모를 남길 수 있습니다.</p>`;
    else if (Date.now() - store.get("lastBackup", 0) > 14 * 86400000) h += `<p class="tip small"><b>백업</b> ${esc(backupInfo())} 노트는 이 휴대폰에만 있습니다. <button class="linklike" type="button" data-act="backup">지금 백업하기</button></p>`;
    h += `<div class="list">`;
    for (const [k, n] of notes) { const [b, c, v] = fromKey(k); h += `<button class="item" type="button" data-go="${b}.${c}.${v}"><span class="ref">${esc(refStr(b, c, v))}</span><span class="txt">${esc(n.text.slice(0, 120))}${n.text.length > 120 ? "…" : ""}</span></button>`; }
    h += `</div>`;
  } else if (tab === "hls") {
    if (!hls.length) h += `<p class="hint">절 아래 ⚑를 누르면 형광펜 색을 고를 수 있습니다.</p>`;
    else h += `<div class="chips">${HLS.map(([id, n]) => { const cnt = hls.filter(k => state.hls[k] === id).length; return cnt ? `<button class="chip hl-chip mk-${id}" type="button" data-showhl="${id}">${n} ${cnt}</button>` : ""; }).join("")}<button class="chip" type="button" data-showhl="all">모두 모아 보기</button></div>`;
    h += `<div class="list">`;
    for (const k of hls) { const [b, c, v] = fromKey(k); const kt = await korText(b, c, v); h += `<button class="item" type="button" data-go="${b}.${c}.${v}"><span class="ref"><i class="hl-sw mk-${state.hls[k]}"></i>${esc(refStr(b, c, v))}</span><span class="txt">${esc(kt ? kt.x : "")}</span></button>`; }
    h += `</div>`;
  } else {
    if (marks.length) h += `<div class="actions"><button class="btn" type="button" data-act="showmarks">북마크 절 모아 보기</button></div>`;
    else h += `<p class="hint">절 아래 ⚑를 누르면 북마크됩니다.</p>`;
    h += `<div class="list">`;
    for (const k of marks) { const [b, c, v] = fromKey(k); const kt = await korText(b, c, v); h += `<button class="item" type="button" data-go="${b}.${c}.${v}"><span class="ref">${esc(refStr(b, c, v))}</span><span class="txt">${esc(kt ? kt.x : "")}</span></button>`; }
    h += `</div>`;
  }
  openSheet("노트 · 북마크", h, { full: true });
}

// ---------- 읽어주기 (TTS) ----------
let ttsQueue = [], ttsAll = [], ttsGen = 0, ttsRound = 0;
function speakKeys(keys) {
  if (!("speechSynthesis" in window)) return toast("이 기기는 읽어주기를 지원하지 않습니다");
  ttsGen++; speechSynthesis.cancel(); ttsQueue = keys.slice(); ttsAll = keys.slice(); ttsRound = 1;
  speakNext();
}
function ttsStopAll() {
  ttsGen++; ttsQueue = []; ttsAll = []; speechSynthesis.cancel(); ttsPaused = false;
  document.querySelectorAll(".verse.hl").forEach(e => e.classList.remove("hl"));
}
async function speakNext() {
  let key = ttsQueue.shift();
  if (!key && store.get("ttsLoop", false) && ttsAll.length) {
    // 구간 반복: 끝까지 읽으면 처음 절부터 다시
    ttsQueue = ttsAll.slice(); key = ttsQueue.shift(); ttsRound++;
    toast(`반복 ${ttsRound}번째`);
  }
  if (!key) { document.querySelectorAll(".verse.hl").forEach(e => e.classList.remove("hl")); return; }
  const gen = ttsGen;
  const [b, c, v] = fromKey(key);
  const k = await korText(b, c, v);
  let text = k ? k.x : "", lang = "ko-KR";
  if (!text) { try { const e = await loadEn(b); text = e[c][v]; lang = "en-US"; } catch {} }
  if (!text) return speakNext();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = store.get("ttsRate", 1);
  u.onend = () => { if (gen === ttsGen) speakNext(); };
  document.querySelectorAll(".verse.hl").forEach(e => e.classList.remove("hl"));
  document.getElementById("r" + key)?.classList.add("hl");
  speechSynthesis.speak(u);
}

// ---------- 책·장 선택 ----------
function showPicker(selB) {
  const b = selB || state.b;
  let h = `<p class="testament">구약</p><div class="books">`;
  BOOKS.forEach(([name, ab], i) => {
    if (i === 39) h += `</div><p class="testament">신약</p><div class="books">`;
    h += `<button type="button" class="${i + 1 === b ? "cur" : ""}" data-pickb="${i + 1}" title="${esc(name)}">${esc(ab)}</button>`;
  });
  h += `</div><p class="testament">${esc(BOOKS[b-1][0])} · 장</p><div class="chaps">`;
  for (let c = 1; c <= BOOKS[b-1][2]; c++) h += `<button type="button" class="${b === state.b && c === state.c ? "cur" : ""}" data-pickc="${b}.${c}">${c}</button>`;
  openSheet("성경 선택", h + `</div>`, { full: true });
}

// ---------- 구간 선택 패널 ----------
function fillBooks(sel, val) {
  sel.innerHTML = BOOKS.map((x, i) => `<option value="${i + 1}"${i + 1 === val ? " selected" : ""}>${esc(x[0])}</option>`).join("");
}
async function fillCV(bSel, cSel, vSel, cVal, vVal) {
  const b = +bSel.value;
  cSel.innerHTML = `<option value="0">장</option>` + Array.from({ length: BOOKS[b-1][2] }, (_, i) => `<option value="${i + 1}"${i + 1 === cVal ? " selected" : ""}>${i + 1}</option>`).join("");
  const c = +cSel.value;
  const n = c ? await verseCount(b, c) : 0;
  vSel.innerHTML = `<option value="0">절</option>` + Array.from({ length: n }, (_, i) => `<option value="${i + 1}"${i + 1 === vVal ? " selected" : ""}>${i + 1}</option>`).join("");
}
async function syncRange(b1, c1, v1, b2, c2, v2) {
  fillBooks($("#b1"), b1); fillBooks($("#b2"), b2);
  await fillCV($("#b1"), $("#c1"), $("#v1"), c1, v1);
  await fillCV($("#b2"), $("#c2"), $("#v2"), c2, v2);
}

// 범위 [b1,c1,v1]~[b2,c2,v2]의 모든 절 (장·절 0이면 처음/끝)
async function collectRange(b1, c1, v1, b2, c2, v2) {
  let a = [b1, c1, v1], z = [b2, c2, v2];
  const startKey = refKey(a[0], a[1] || 1, a[2] || 1), endKey = refKey(z[0], z[1] || 999, z[2] || 999);
  if (startKey > endKey) [a, z] = [z, a];
  const sK = refKey(a[0], a[1] || 1, a[2] || 1), eK = refKey(z[0], z[1] || 999, z[2] || 999);
  const out = [];
  for (let b = a[0]; b <= z[0]; b++) {
    for (let c = 1; c <= BOOKS[b-1][2]; c++) {
      if (refKey(b, c, 999) < sK || refKey(b, c, 0) > eK) continue;
      for (const r of await versesOf(b, c)) { const k = refKey(...r); if (k >= sK && k <= eK) out.push(r); }
    }
  }
  return out;
}
async function filterByTerms(list, terms, mode) {
  if (!terms.length) return { list, hits: 0 };
  const out = []; let hits = 0;
  for (const r of list) {
    const k = await korText(...r);
    let t = k ? k.x : "";
    if (!t) { try { const e = await loadEn(r[0]); t = e[r[1]][r[2]] || ""; } catch {} }
    const counts = terms.map(term => t.split(term).length - 1);
    const ok = mode === "and" ? counts.every(n => n > 0) : counts.some(n => n > 0);
    if (ok) { out.push(r); hits += counts.reduce((a, b) => a + b, 0); }
  }
  return { list: out, hits };
}
const LIMIT = 3000;
async function showList(list, label, terms, andor) {
  state.terms = terms || []; state.reasons = null;
  let info = "";
  if (state.terms.length) {
    const { list: f, hits } = await filterByTerms(list, state.terms, andor || "or");
    list = f;
    info = `<b>${esc(state.terms.join(andor === "and" ? " + " : " / "))}</b> · ${f.length.toLocaleString()}절 · 검색어 ${hits.toLocaleString()}회`;
  } else info = `${esc(label)} · ${list.length.toLocaleString()}절`;
  if (list.length > LIMIT) { info += ` · 처음 ${LIMIT.toLocaleString()}절만 표시`; list = list.slice(0, LIMIT); }
  state.mode = "range"; state.list = list;
  $("#locText").textContent = label;
  $("#info").innerHTML = info;
  await drawList();
  $("#reader").scrollIntoView({ block: "start" });
}

// ---------- 빠른 검색 (파워바이블 문법) ----------
function bookOf(name) {
  name = name.replace(/\s/g, "");
  let b = BOOKS.findIndex(x => x[1] === name || x[0] === name) + 1;
  if (!b) b = BOOKS.findIndex(x => x[0].startsWith(name)) + 1;
  return b;
}
const REF = /^\s*(\d?\s?[가-힣]+)\s*(\d+)(?:\s*[:장]\s*(\d+))?\s*절?\s*$/;
function parseOne(s) {
  const m = s.match(REF); if (!m) return null;
  const b = bookOf(m[1]); if (!b) return null;
  return [b, +m[2], m[3] ? +m[3] : 0];
}
async function quickSearch(q) {
  q = q.trim(); if (!q) return;
  if (/^[HGhg]\s*\d{1,4}[A-Za-z]?$/.test(q) || /[\u0590-\u05FF\u0370-\u03FF\u1F00-\u1FFF]/.test(q)) return showOSearch(q);
  try { const hist = store.get("qhist", []).filter(x => x !== q); hist.unshift(q); store.set("qhist", hist.slice(0, 20)); } catch {}
  // (7) 여러 절: 창 15:1; 출 1:2, 레 2:3
  if (q.includes(";") || /\d\s*,\s*[가-힣]/.test(q)) {
    const parts = q.split(/[;,]/).map(s => s.trim()).filter(Boolean);
    const refs = parts.map(parseOne);
    if (refs.every(Boolean)) {
      const list = [];
      for (const [b, c, v] of refs) list.push(...(v ? [[b, c, v]] : await versesOf(b, c)));
      return showList(list, q);
    }
  }
  // (5) 장 안 검색어: 창 15~아브람
  let m = q.match(/^(.+?)~(.+)$/);
  if (m) {
    const r = parseOne(m[1]);
    if (r) return showList(r[2] ? [[r[0], r[1], r[2]]] : await versesOf(r[0], r[1]), `${refStr(r[0], r[1])}`, m[2].split(/[,\s]+/).filter(Boolean), "and");
  }
  // (3)(4) 구간: 창 15:1-16 / 창 15:1-출 1:2
  m = q.match(/^(.+?\d+(?:\s*[:장]\s*\d+)?)\s*-\s*(.+)$/);
  if (m) {
    const a = parseOne(m[1]);
    let z = /^\d+$/.test(m[2].trim()) ? (a && a[2] ? [a[0], a[1], +m[2]] : a && [a[0], +m[2], 0]) : parseOne(m[2]);
    if (a && z) return showList(await collectRange(a[0], a[1], a[2], z[0], z[1], z[2]), q);
  }
  // (1)(2) 한 절 / 한 장
  const r = parseOne(q);
  if (r && r[1] <= BOOKS[r[0]-1][2]) return go(r[0], r[1], r[2]);
  // 책 이름만: 그 책 1장
  if (/^[가-힣\d\s]+$/.test(q) && BOOKS.some(x => x[0] === q.replace(/\s/g, "") || x[1] === q.replace(/\s/g, ""))) return go(bookOf(q), 1);
  // (6) 전체 검색어: 사랑, 믿음
  const terms = q.split(/[,]+/).map(s => s.trim()).filter(Boolean);
  return showList(await collectRange(1, 0, 0, 66, 0, 0), "성경 전체", terms, $("#andor").value);
}
async function rangeSearch() {
  const g = id => +$(id).value;
  const terms = $("#kw").value.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
  const list = await collectRange(g("#b1"), g("#c1"), g("#v1"), g("#b2"), g("#c2"), g("#v2"));
  const lab = (b, c, v) => `${BOOKS[b-1][1]}${c ? " " + c : ""}${v ? ":" + v : ""}`;
  const label = `${lab(g("#b1"), g("#c1"), g("#v1"))} ~ ${lab(g("#b2"), g("#c2"), g("#v2"))}`;
  if (!terms.length && list.length > LIMIT) toast(`${list.length.toLocaleString()}절이라 검색어 없이 처음 ${LIMIT}절만 보여 드립니다`);
  return showList(list, label, terms, $("#andor").value);
}
function showHelp() {
  const rows = [["창 15:1", "한 절"], ["창 15", "한 장"], ["창 15:1-16", "같은 장 구간"], ["창 15:1-출 1:2", "책을 넘는 구간"], ["창 15~아브람", "한 장 안에서 단어 찾기"], ["사랑, 믿음", "성경 전체에서 단어 찾기 (and/or는 아래 선택값)"], ["창 15:1; 출 1:2, 레 2:3", "떨어진 절 묶어 보기"]];
  const hist = store.get("qhist", []);
  const h = `<dl class="kv help">${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>
    <p class="hint">구간 선택에서 장·절을 비워 두면 책 전체가 범위가 됩니다. 끝 책이 시작 책보다 앞이어도 됩니다.</p>
    ${hist.length ? `<h3 class="small">최근 검색</h3><div class="chips">${hist.map(x => `<button class="chip" type="button" data-q="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""}`;
  openSheet("빠른 검색 문법", h);
}

function lexCard(lex, s, lang, conc) {
  const L = lex[s];
  if (!L) return `<div class="card"><h3>사전</h3><p class="hint">${esc(s)} 항목을 사전에서 찾지 못했습니다.</p></div>`;
  const [lemma, tr, pos, gloss, def, rel, link] = L;
  const cls = lang === "H" ? "he" : "gr";
  let h = `<div class="card"><h3>사전 · ${lang === "H" ? "히브리어" : "헬라어"}</h3>`;
  h += `<div class="lemma"><span class="${cls}" ${cls === "he" ? 'dir="rtl"' : ""}>${esc(lemma)}</span><span class="kor">${esc(lang === "H" ? KOR.heb(tr) : KOR.grk(lemma))}</span><span class="small">${esc(tr)}</span><span class="strong">${esc(s)}</span><b>${esc(koOr(GKO[s], gloss))}</b>${GKO[s] ? `<span class="small">${esc(gloss)}</span>` : ""}</div>`;
  if (rel && link) h += `<p class="small">${esc(relKo(rel))} <button class="linklike" type="button" data-lex="${esc(link)}">${esc(link)}</button></p>`;
  if (def) {
    const lxx = (def.match(/\[in LXX[^\]]*\]/) || [])[0];
    if (lxx) h += `<p class="tip small"><b>70인역</b> ${esc(lxx.replace(/^\[|\]$/g, ""))}</p>`;
    h += `<div class="trbox" data-en="${esc(def)}"><p class="small tr-head">뜻풀이</p><div class="def" id="def">${esc(def)}</div><div class="row">${trBtn()}<button class="linklike" type="button" data-act="moredef">전체 보기</button></div></div>`;
  }
  if (conc && conc[s]) h += `<p class="small">성경 전체 ${conc[s].length}절에 나옵니다.</p>`;
  return h + `</div>`;
}
function relKo(rel) {
  const r = rel.toLowerCase();
  if (r.includes("aramaic")) return "아람어 형태 · 관련 히브리어:";
  if (r.includes("greek of")) return "히브리어 대응어:";
  if (r.includes("name of")) return "같은 이름의 기본 항목:";
  return rel + ":";
}
async function showLex(s) {
  const lang = s[0];
  const [lex, conc] = await Promise.all([loadLex(lang), loadConc(lang).catch(() => ({}))]);
  if (!lex[s]) { const alt = Object.keys(lex).find(k => k.startsWith(s) && /^[A-Z]?$/.test(k.slice(s.length))); if (alt) s = alt; }
  const h = lexCard(lex, s, lang, conc) +
    `<div class="actions"><button class="btn" type="button" data-conc="${esc(s)}">용례 ${(conc[s] || []).length}곳 보기</button></div>`;
  openSheet(`${s} · ${koOr(GKO[s], lex[s] ? lex[s][3] : "")}`, h, { push: true });
}

// ---------- 컨코던스 ----------
const concState = { s: "", refs: [], filter: "all", shown: 0 };
async function showConc(s) {
  const lang = s[0];
  const [conc, lex] = await Promise.all([loadConc(lang), loadLex(lang)]);
  concState.s = s; concState.refs = conc[s] || []; concState.filter = "all"; concState.shown = 0;
  const L = lex[s];
  const head = L ? `<div class="lemma"><span class="${lang === "H" ? "he" : "gr"}">${esc(L[0])}</span><span>${esc(L[1])}</span><span class="kor">${esc(lang === "H" ? KOR.heb(L[1]) : KOR.grk(L[0]))}</span><span class="strong">${esc(s)}</span><b>${esc(koOr(GKO[s], L[3]))}</b></div>` : "";
  const sameBook = concState.refs.filter(k => fromKey(k)[0] === state.b).length;
  const h = `${head}<div class="chips" role="group" aria-label="범위">
    <button class="chip" type="button" data-cf="all" aria-pressed="true">전체 ${concState.refs.length}</button>
    <button class="chip" type="button" data-cf="book" aria-pressed="false">${esc(BOOKS[state.b-1][0])} ${sameBook}</button>
    <button class="chip" type="button" data-cf="ot" aria-pressed="false">구약</button>
    <button class="chip" type="button" data-cf="nt" aria-pressed="false">신약</button></div>

    <div class="list" id="concList"></div><div id="concMore"></div>`;
  openSheet(`용례 · ${L ? L[0] : s}`, h, { push: true, full: true });
  drawConc(true);
}
function concFiltered() {
  const f = concState.filter;
  return concState.refs.filter(k => {
    const b = fromKey(k)[0];
    return f === "all" || (f === "book" && b === state.b) || (f === "ot" && b <= 39) || (f === "nt" && b >= 40);
  });
}
async function drawConc(reset) {
  const list = $("#concList"); if (!list) return;
  const refs = concFiltered();
  if (reset) { list.innerHTML = ""; concState.shown = 0; }
  const from = concState.shown, to = Math.min(refs.length, from + 150);
  let h = "", lastBook = from ? fromKey(refs[from - 1])[0] : 0;
  for (let i = from; i < to; i++) {
    const [b, c, v] = fromKey(refs[i]);
    if (b !== lastBook) { h += `<p class="group-h">${esc(BOOKS[b-1][0])}</p>`; lastBook = b; }
    let txt = "";
    { const k = await korText(b, c, v); txt = k ? k.x : ""; }
    h += `<button class="item" type="button" data-go="${b}.${c}.${v}"><span class="ref">${esc(refStr(b, c, v))}</span>${txt ? `<span class="txt">${esc(txt)}</span>` : ""}</button>`;
  }
  list.insertAdjacentHTML("beforeend", h);
  concState.shown = to;
  $("#concMore").innerHTML = to < refs.length ? `<button class="btn plain" type="button" data-act="concmore">${refs.length - to}곳 더 보기</button>` : (refs.length ? "" : `<p class="hint">이 범위에는 용례가 없습니다.</p>`);
}


async function buildMarkdown() {
  const items = [...state.notes.entries()].sort((a, b) => a[0] - b[0]);
  const today = new Date();
  const d = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  let md = `---\n날짜: ${d}\n도구: 원어서재\n태그: [원어연구, 말씀서재]\n---\n\n# 원어서재 노트 (${d})\n`;
  let lastBook = 0;
  for (const [key, n] of items) {
    const [b, c, v] = fromKey(key);
    if (b !== lastBook) { md += `\n## ${BOOKS[b-1][0]}\n`; lastBook = b; }
    const kk = await korText(b, c, v);
    const kt = kk ? kk.x : "";
    md += `\n### ${refStr(b, c, v)}\n`;
    if (kt) md += `> ${kt}\n\n`;
    md += n.text + "\n";
  }
  md += `\n---\n원어 데이터: STEPBible.org (Tyndale House, Cambridge), CC BY 4.0\n`;
  return { md, name: `원어서재-노트-${d}.md` };
}
async function exportNotes() {
  const { md, name } = await buildMarkdown();
  const file = new File([md], name, { type: "text/markdown" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("다운로드 폴더에 저장했습니다");
}
async function copyMarkdown() {
  const { md } = await buildMarkdown();
  try { await navigator.clipboard.writeText(md); toast("복사했습니다. 옵시디언에 붙여넣으세요."); }
  catch { toast("복사가 막혀 있습니다. 내보내기를 써 주세요."); }
}


// ---------- 설정 · 불러오기 ----------
async function showSettings() {
  const meta = (await idb.get("meta", "kor")) || null;
  // 실제로 들어 있는 본문을 보여 줘서, 다른 번역 파일이 잘못 들어갔는지 바로 알 수 있게
  let sample = ""; if (meta) { try { const g = await loadKor(1); sample = g && g[1] && g[1][1] ? g[1][1].x : ""; } catch {} }
  const h = `<div class="card"><h3>내 성경 파일 (기본 역본)</h3>
    ${meta ? `<p><b>${esc(meta.label || "개역개정")}</b> · ${meta.count.toLocaleString()}절 · ${new Date(meta.at).toLocaleDateString("ko-KR")} 불러옴</p>
      <p class="small">파일 이름: ${esc(meta.name || "")}</p>
      ${sample ? `<p class="small">창세기 1:1 → ${esc(sample)}</p>` : ""}
      ${/하느님/.test(sample) ? `<p class="warn">이 파일은 개역개정이 아닌 것 같습니다(‘하느님’ 표기). 아래에서 개역개정 파일을 다시 골라 주세요.</p>` : ""}` : `<p>아직 불러온 파일이 없습니다. 지금은 개역한글(1961)로 보입니다.</p>`}
    <p class="hint">갖고 계신 성경 파일(.bdb, SQLite 형식)을 고르세요. 이 기기 안에만 저장되고 인터넷으로 보내지지 않습니다. 맥락 검색은 이 역본을 씁니다.</p>
    <label class="field"><span class="small">역본 이름</span><input type="text" id="impName" value="${esc(meta && meta.label || "개역개정")}"></label>
    <input type="file" id="bdbFile" accept=".bdb,.db,.sqlite,.sqlite3,application/octet-stream">
    <div class="progress" hidden id="impProg"><span></span></div><p class="small" id="impMsg"></p>
    ${meta ? `<div><button class="btn plain" type="button" data-act="delkor">이 역본 지우기</button></div>` : ""}</div>
  <div class="card"><h3>한국어 주석 · 원전분해</h3>
    <p class="hint">갖고 계신 주석 파일(.cdb)이나 원전분해 파일(.sdb)을 고르세요. 여러 개를 한꺼번에 골라도 됩니다. 이 기기 안에만 저장됩니다. 주석은 '주' 버튼과 카테타 패드에, 원전분해와 원어 번호 성경은 원어(א·α) 버튼에 나옵니다.</p>
    ${UCOMMS.length ? `<div class="list">${UCOMMS.map(u => `<div class="row"><b>${esc(u.name)}</b><span class="small">${u.kind === "sdb" ? "원전분해" : u.kind === "kst" ? "원어 번호 성경" : "주석"} · ${u.count.toLocaleString()}개</span><button class="linklike" type="button" data-delcomm="${esc(u.id)}">지우기</button></div>`).join("")}</div>` : ""}
    <input type="file" id="commFile" multiple accept=".cdb,.sdb,application/octet-stream">
    <div class="progress" hidden id="cmProg"><span></span></div><p class="small" id="cmMsg"></p></div>
  <div class="card"><h3>다른 역본 추가</h3>
    <p class="hint">새번역, 흠정역, 다른 나라 말 성경처럼 갖고 계신 다른 .bdb 파일도 넣을 수 있습니다. 여러 개를 한꺼번에 고르면 파일 이름이 역본 이름이 됩니다. 위쪽 역본 칸에서 골라 보거나 대조할 수 있습니다.</p>
    ${UVERS.length ? `<div class="list">${UVERS.map(u => `<div class="row"><b>${esc(u.name)}</b><span class="small">${u.count.toLocaleString()}절</span><button class="linklike" type="button" data-delver="${esc(u.id)}">지우기</button></div>`).join("")}</div>` : ""}
    <label class="field"><span class="small">역본 이름</span><input type="text" id="addName" placeholder="예: 새번역"></label>
    <input type="file" id="addFile" multiple accept=".bdb,.cdb,.sdb,.db,.sqlite,.sqlite3,application/octet-stream">
    <div class="progress" hidden id="addProg"><span></span></div><p class="small" id="addMsg"></p></div>
  ${backupCard()}
  <div class="card"><h3>오프라인 저장</h3>
    <p class="hint">지금은 읽은 책만 저장됩니다. 와이파이에서 한 번 눌러 두면 인터넷 없이 모든 기능을 쓸 수 있습니다 (약 30MB 전송).</p>
    <div><button class="btn ghost" type="button" data-act="offline">전체 원어 데이터 저장</button></div>
    <div class="progress" hidden id="offProg"><span></span></div><p class="small" id="offMsg"></p></div>
  <div class="card"><h3>글자 크기</h3><div class="row"><input type="range" id="fs" min="14" max="30" step="1" value="${state.fs}" style="flex:1"><span id="fsv">${state.fs}px</span></div></div>
  <div class="card"><h3>읽어주기 속도</h3><select id="ttsRate">${[0.8,1,1.2,1.5].map(r => `<option value="${r}"${store.get("ttsRate",1)===r?" selected":""}>${r}배</option>`).join("")}</select>
    <p class="hint">한국어 목소리가 어색하면 휴대폰 설정 → 일반 → 글자 읽어주기 → 기본 엔진을 삼성 TTS로 바꿔 보세요.</p></div>
  <div class="card"><h3>자료 출처</h3>
    <p class="small">히브리어·헬라어 원문, 스트롱 번호, 문법 분해, 사전: <b>STEPBible.org</b> (Tyndale House, Cambridge) 데이터, CC BY 4.0. 관주: OpenBible.info, CC BY. 70인역: Swete 판(First1KGreek / nathans/lxx-swete), CC BY-SA 4.0 — 스캔 본문이라 오탈자가 있을 수 있고, 문법 분해는 신약에 같은 형태가 있을 때만 추정으로 붙였습니다. 역본: 개역한글(1961, 저작권 보호 기간 만료), KJV·ASV·YLT·Darby·BSB(퍼블릭 도메인). 헬라어 본문은 NA28 기준이며 공인본문(TR)에만 있는 단어는 [괄호]로 흐리게 표시합니다.</p>
    <p class="small">한글 본문은 사용자가 직접 불러온 개인 파일이며 앱에 포함되어 있지 않습니다.</p></div>`;
  openSheet("설정", h, { full: true });
}

async function importBdb(file, target = "my", label0 = "") {
  const pre = target === "my" ? "imp" : "add";
  const msg = $("#" + pre + "Msg"), prog = $("#" + pre + "Prog"), bar = prog.querySelector("span");
  prog.hidden = false; bar.style.width = "10%"; msg.textContent = "파일을 여는 중…";
  try {
    if (!window.initSqlJs) throw new Error("SQLite 도구를 불러오지 못했습니다. 인터넷 연결 후 다시 시도해 주세요.");
    const SQL = await initSqlJs({ locateFile: f => "vendor/" + f });
    const db = new SQL.Database(new Uint8Array(await file.arrayBuffer()));
    bar.style.width = "35%";
    // 표 이름과 열 이름을 찾는다 (book/chapter/verse/본문)
    const tables = db.exec("select name from sqlite_master where type='table'")[0]?.values.map(r => r[0]) || [];
    let found = null;
    for (const t of tables) {
      const cols = db.exec(`pragma table_info("${t}")`)[0]?.values.map(r => String(r[1])) || [];
      const pick = re => cols.find(c => re.test(c));
      const cb = pick(/^(book|bk|book_?num(ber)?)$/i), cc = pick(/^(chapter|ch|chap)$/i), cv = pick(/^(verse|vs|vn)$/i);
      const ct = pick(/^(btext|text|content|scripture|verse_?text|words?)$/i);
      if (cb && cc && cv && ct) { found = { t, cb, cc, cv, ct }; break; }
    }
    if (!found) throw new Error("성경 표(책·장·절·본문)를 찾지 못했습니다. 파일 형식을 알려 주시면 맞춰 드릴게요.");
    const res = db.exec(`select "${found.cb}","${found.cc}","${found.cv}","${found.ct}" from "${found.t}" order by 1,2,3`)[0];
    db.close();
    const byBook = {};
    let count = 0;
    for (const [b, c, v, raw] of res.values) {
      const bn = +b; if (!(bn >= 1 && bn <= 66)) continue;
      let x = String(raw ?? ""), t = "";
      const tm = x.match(/^\s*<font[^>]*>(.*?)<\/font>\s*(?:<br\s*\/?>)?/i);
      if (tm) { t = tm[1].replace(/<[^>]+>/g, "").trim(); x = x.slice(tm[0].length); }
      x = x.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      // 새번역처럼 "본문 / ①또는 …" 형태의 각주는 따로 떼어 둔다
      let n = ""; const fm = x.match(/^(.*?)\s+\/\s+([①-⑳].*)$/);
      if (fm) { x = fm[1].replace(/[①-⑳]/g, "").trim(); n = fm[2].trim(); }
      const o = { x }; if (t) o.t = t; if (n) o.n = n;
      ((byBook[bn] ||= {})[c] ||= {})[v] = o;
      count++;
    }
    bar.style.width = "70%"; msg.textContent = `${count.toLocaleString()}절을 저장하는 중…`;
    const label = label0 || ($("#" + pre + "Name")?.value || "").trim() || (target === "my" ? "개역개정" : file.name.replace(/\.[^.]+$/, ""));
    if (target === "my") {
      let hn = 0; for (const bk of Object.values(byBook)) for (const ch of Object.values(bk)) for (const o of Object.values(ch)) if (o.x.includes("하느님")) hn++;
      if (hn > 50 && /개역/.test(label) && !confirm(`이 파일은 ‘하느님’ 표기가 ${hn}절에 있어 개역개정이 아닌 것 같습니다(공동번역 등).\n그래도 '${label}' 자리에 넣을까요?`)) {
        msg.textContent = "취소했습니다. 개역개정 파일을 다시 골라 주세요."; bar.style.width = "0"; return;
      }
      await idb.clear("kor");
      for (const bn of Object.keys(byBook)) await idb.put("kor", +bn, byBook[bn]);
      await idb.put("meta", "kor", { name: file.name, label, count, at: Date.now() });
      korCache.clear(); state.hasKor = true; MYNAME = label; state.ver = "my";
    } else {
      const id = "v" + Date.now().toString(36);
      for (const bn of Object.keys(byBook)) await idb.put("vtext", id + ":" + bn, byBook[bn]);
      UVERS.push({ id, name: label, count, at: Date.now() }); await idb.put("meta", "uvers", UVERS);
      if (!label0) state.ver = "u:" + id; // 여러 개를 한꺼번에 넣을 때는 지금 보던 역본을 그대로 둔다
    }
    store.set("ver", state.ver); verCache.clear(); fillVerSel();
    bar.style.width = "100%"; msg.textContent = `완료: ${label} ${count.toLocaleString()}절을 불러왔습니다.`;
    toast(`${label}을(를) 불러왔습니다`);
    showChapter(state.b, state.c);
  } catch (e) {
    msg.textContent = "불러오지 못했습니다: " + e.message; bar.style.width = "0";
  }
}

// 여러 파일을 한꺼번에: .cdb(주석)·.sdb(원전분해)는 주석으로, 나머지(.bdb 등)는 역본으로
async function importFiles(files) {
  const list = [...files];
  for (const f of list) {
    const ext = (f.name.match(/\.([^.]+)$/) || [, ""])[1].toLowerCase();
    if (ext === "cdb" || ext === "sdb") await importComm(f);
    else await importBdb(f, "new", list.length > 1 ? f.name.replace(/\.[^.]+$/, "") : "");
  }
  if (list.length > 1) toast(`${list.length}개 파일을 모두 불러왔습니다`);
}
async function importComm(file) {
  const msg = $("#cmMsg") || $("#addMsg"), prog = $("#cmProg") || $("#addProg"), bar = prog.querySelector("span");
  const name = file.name.replace(/\.[^.]+$/, "");
  prog.hidden = false; bar.style.width = "5%"; msg.textContent = `${name}: 파일을 여는 중… (큰 파일은 1분쯤 걸립니다)`;
  try {
    if (!window.initSqlJs) throw new Error("SQLite 도구를 불러오지 못했습니다. 인터넷 연결 후 다시 시도해 주세요.");
    const SQL = await initSqlJs({ locateFile: f => "vendor/" + f });
    const db = new SQL.Database(new Uint8Array(await file.arrayBuffer()));
    const tables = db.exec("select name from sqlite_master where type='table'")[0]?.values.map(r => r[0]) || [];
    let found = null;
    for (const t of tables) {
      const cols = db.exec(`pragma table_info("${t}")`)[0]?.values.map(r => String(r[1])) || [];
      const pick = re => cols.find(c => re.test(c));
      const cb = pick(/^(book|bk|book_?num(ber)?)$/i), cc = pick(/^(chapter|ch|chap)$/i), cv = pick(/^(verse|vs|vn)$/i);
      const ct = pick(/^(btext|text|content|comments?|verse_?text)$/i);
      if (cb && cc && cv && ct) { found = { t, cb, cc, cv, ct }; break; }
    }
    if (!found) { db.close(); throw new Error("책·장·절·내용 표를 찾지 못했습니다."); }
    let kind = /\.sdb$/i.test(file.name) ? "sdb" : "cdb";
    if (kind === "sdb") {
      // 원전분해("[단어] (기본 <WH…>") 와 한글 성경에 번호만 붙은 것("태초에<WH7225>")을 구별
      const smp = (db.exec(`select "${found.ct}" from "${found.t}" where "${found.cb}"=1 limit 20`)[0]?.values || []).map(r => String(r[0])).join("\n");
      if (!/\(기본\s*<W/.test(smp) && /<W[HG]\d+>/.test(smp)) kind = "kst";
    }
    const id = "c" + Date.now().toString(36);
    let count = 0;
    for (let bn = 1; bn <= 66; bn++) {
      const r = db.exec(`select "${found.cc}","${found.cv}","${found.ct}" from "${found.t}" where "${found.cb}"=${bn} order by "${found.cc}","${found.cv}"`)[0];
      if (!r) continue;
      const book = {};
      for (const [c, v, raw] of r.values) {
        const x = String(raw ?? "").trim(); if (!x) continue;
        const ch = (book[c] ||= {}); ch[v] = ch[v] ? ch[v] + "<br><br>" + x : x; count++;
      }
      await idb.put("vtext", `c_${id}:${bn}`, book);
      bar.style.width = (5 + bn / 66 * 93).toFixed(0) + "%"; msg.textContent = `${name}: ${BOOKS[bn-1][0]}까지 저장했습니다…`;
    }
    db.close();
    UCOMMS.push({ id, name, kind, count, at: Date.now() }); await idb.put("meta", "ucomms", UCOMMS);
    if (kind === "cdb" && !isUserComm(store.get("comm", ""))) store.set("comm", "u:" + id);
    commCache.clear();
    bar.style.width = "100%"; msg.textContent = `완료: ${name} ${count.toLocaleString()}개 항목을 불러왔습니다.`;
    toast(`${name}을(를) 불러왔습니다`);
  } catch (e) {
    msg.textContent = `${name}을(를) 불러오지 못했습니다: ` + e.message; bar.style.width = "0";
  }
}

async function saveOffline() {
  const msg = $("#offMsg"), prog = $("#offProg"), bar = prog.querySelector("span");
  prog.hidden = false;
  const files = ["data/names.json", "data/nidx.json", "data/gko.json", "data/vlem.json", "data/vcount.json", "data/morph.json", "data/lex/H.json", "data/lex/G.json", "data/conc/H.json", "data/conc/G.json"];
  const pubs = [...new Set([state.ver, state.cmp, "krv"])].filter(v => PUBVERS.some(p => p[0] === v) && v !== "kjv").map(v => "ver/" + v);
  for (let b = 1; b <= 66; b++) for (const dir of ["books", "en", "xref", ...pubs, ...(b <= 39 ? ["lxx"] : [])]) files.push(`data/${dir}/${String(b).padStart(2, "0")}.json`);
  const failed = [];
  let done = 0;
  // 4개씩 나눠 받고, 실패한 것은 한 번 더 시도
  const get = async f => { for (let t = 0; t < 2; t++) { try { const r = await fetch(f, { cache: "no-cache" }); if (r.ok) { await r.arrayBuffer(); return true; } } catch {} } return false; };
  for (let i = 0; i < files.length; i += 4) {
    const part = files.slice(i, i + 4);
    const ok = await Promise.all(part.map(get));
    part.forEach((f, j) => { if (!ok[j]) failed.push(f); });
    done += part.length; bar.style.width = (done / files.length * 100) + "%"; msg.textContent = `${done} / ${files.length}`;
  }
  store.set("offlineAt", failed.length ? 0 : Date.now());
  msg.textContent = failed.length ? `${failed.length}개를 받지 못했습니다: ${failed.map(f => f.replace("data/", "")).join(", ")} — 와이파이를 확인하고 다시 눌러 주세요.` : "모두 저장했습니다. 이제 인터넷 없이 쓸 수 있습니다.";
}


// ---------- 패드(메뉴) ----------
const PADS = {
  home: ["본문", "Basic Pad"], inter: ["인터리니어 패드", "Interlinear Pad"], tts: ["TTS 패드", "TTS Pad"],
  copy: ["필사 패드", "Copy Pad"], plan: ["연간 읽기표", "Reading Plan"], kateta: ["카테타 패드", "Kateta Pad"]
};
const loadLxx = b => getJSON(`data/lxx/${String(b).padStart(2, "0")}.json`);

const APP_VER = "24";
function showMenu() {
  const items = [["home", "⌂", "본문 (홈)"], ["inter", "≡", "인터리니어 패드"], ["tts", "♪", "TTS 패드"], ["copy", "✍", "필사 패드"], ["kateta", "❝", "카테타 패드 (주석)"], ["names", "☺", "인물·지명 사전"], ["cards", "▣", "암송 카드"], ["osearch", "ℵ", "원어로 찾기"],
    ["plan", "▦", "연간 읽기표"], ["harm", "☷", "복음서 대조표"], ["quotes", "❞", "신약의 구약 인용"], ["slog", "📋", "설교·공과 기록"], ["notes", "✎", "묵상 노트"], ["marks", "⚑", "저장 목록 (북마크)"]];
  const h = `<nav class="menu">${items.map(([k, i, n]) => `<button type="button" class="${state.pad === k ? "cur" : ""}" data-pad="${k}"><span class="mi">${i}</span>${n}</button>`).join("")}
    <hr><button type="button" data-act="settings"><span class="mi">⚙</span>설정</button></nav>
    <p class="small">원어: STEPBible.org · 70인역: Swete (First1KGreek) · 관주: OpenBible.info · 영어: KJV · 주석: Free Use Bible API</p>
    <p class="small">앱 버전 ${APP_VER} (원어 번호 성경)</p>`;
  openSheet("원어서재", h, { side: true });
}
function setPad(p) {
  speechSynthesis?.cancel?.();
  state.pad = p; store.set("pad", p);
  $("#padName").textContent = PADS[p] ? PADS[p][1] : "";
  $("#ttsBar").hidden = p !== "tts";
  if (p === "plan") return showPlan();
  drawList();
}


// ---------- 카테타 패드 (영어 주석, Free Use Bible API에서 온라인으로 불러옴) ----------
const COMMS = [
  ["john-gill", "존 길", "Gill"], ["john-calvin", "칼빈", "Calvin"], ["calvin-ko", "칼빈 (한글)", "Calvin-KO"], ["matthew-henry", "매튜 헨리", "Henry"],
  ["adam-clarke", "아담 클라크", "Clarke"], ["jamieson-fausset-brown", "JFB", "JFB"], ["keil-delitzsch", "카일-델리취 (구약)", "K&D"]
];
const USFM = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ");
const commCache = new Map();
const allComms = () => [...UCOMMS.filter(u => u.kind === "cdb").map(u => ["u:" + u.id, u.name]), ...COMMS];
const commName = id => (allComms().find(x => x[0] === id) || ["", id])[1];
const curComm = () => { const s = store.get("comm", null), all = allComms(); return all.some(x => x[0] === s) ? s : all[0][0]; };
const isUserComm = id => String(id).startsWith("u:");
// 원어서재가 직접 한국어로 옮긴 주석 (저장소 data/comm/에 들어 있어 인터넷 없이도 보임)
const KO_COMMS = { "calvin-ko": "칼빈 로마서 주석(John Owen 영역 1849, 퍼블릭 도메인)을 원어서재에서 한국어로 옮김" };
const isKoComm = id => !!KO_COMMS[id];
const isLocalComm = id => isUserComm(id) || isKoComm(id);

// 주석 본문 조각(문자열, {text}, {content:[...]}, 줄바꿈 등)을 글자로 이어 붙인다
function flat(x) {
  if (x == null) return "";
  if (typeof x === "string") return x;
  if (Array.isArray(x)) return x.map(flat).join("");
  if (x.lineBreak || x.type === "line_break") return "\n";
  if (typeof x.text === "string") return x.text;
  if (x.content) return flat(x.content);
  if (x.heading) return flat(x.heading) + "\n";
  return "";
}
// 한 장의 주석을 {절: 글} 로 만든다. 실패하면 오류를 던진다.
async function loadComm(id, b, c) {
  const key = `${id}/${b}/${c}`;
  if (commCache.has(key)) return commCache.get(key);
  const p = (async () => {
    if (isKoComm(id)) {
      const r = await fetch(`data/comm/${id}/${String(b).padStart(2, "0")}/${c}.json`);
      if (!r.ok) return { none: true, notYet: true };
      const j = await r.json();
      return { intro: "", v: j.v || {}, html: true };
    }
    if (isUserComm(id)) {
      const d = await idb.get("vtext", `c_${id.slice(2)}:${b}`);
      return d && d[c] ? { intro: "", v: d[c], html: true } : { none: true };
    }
    const r = await fetch(`https://bible.helloao.org/api/c/${id}/${USFM[b-1]}/${c}.json`);
    if (r.status === 404) return { none: true };
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    const out = { intro: flat(j.chapter && j.chapter.introduction).trim(), v: {} };
    let last = 0;
    for (const item of (j.chapter && j.chapter.content) || []) {
      if (item.type === "verse") { last = +item.number; out.v[last] = (out.v[last] ? out.v[last] + "\n\n" : "") + flat(item.content).trim(); }
      else if (last && item.type !== "heading") out.v[last] += "\n" + flat(item.content || item).trim();
    }
    return out;
  })();
  commCache.set(key, p);
  try { return await p; } catch (e) { commCache.delete(key); throw e; }
}
// 원전분해(.sdb): "[단어] (기본 <WH7225> [기본형] 발음)@문법 # 뜻*" 줄을 표로
const SDBRE = /^\[(.+?)\]\s*\(기본\s*<W([HG])(\d+)>\s*\[(.*?)\]\s*(.*?)\)\s*@(.*?)\s*#\s*(.*?)\*?$/;
async function sdbHTML(b, c, v) {
  let h = "";
  for (const u of UCOMMS.filter(u => u.kind === "sdb")) {
    let raw = ""; try { const d = await idb.get("vtext", `c_${u.id}:${b}`); raw = d && d[c] && d[c][v] || ""; } catch {}
    if (!raw) continue;
    const cls = isOT(b) ? "he" : "gr";
    const rows = String(raw).split(/\r?\n|<br\s*\/?>/i).map(x => x.trim()).filter(Boolean).map(line => {
      const m = line.match(SDBRE);
      if (!m) return `<div class="sdb-row"><span class="sdb-m">${esc(line)}</span></div>`;
      const [, w, L, n, lem, pron, morph, mean] = m, s = L + n.padStart(4, "0");
      return `<div class="sdb-row"><span class="sdb-w ${cls}" ${cls === "he" ? 'dir="rtl"' : ""}>${esc(w)}</span><span class="sdb-mean">${esc(mean === "_" ? "—" : mean)}</span>
        <span class="sdb-sub"><button class="linklike" type="button" data-lex="${esc(s)}">${esc(lem)} ${esc(pron)} · ${esc(s)}</button> · ${esc(morph)}</span></div>`;
    }).join("");
    h += `<details class="sdb" open><summary>${esc(u.name)}</summary>${rows}</details>`;
  }
  return h;
}
// 원어 번호가 붙은 한글 성경(.sdb, 예: "태초에<WH7225>"): 한글 낱말을 누르면 그 원어 사전이 열린다
async function kstHTML(b, c, v) {
  let h = "";
  for (const u of UCOMMS.filter(u => u.kind === "kst")) {
    let raw = ""; try { const d = await idb.get("vtext", `c_${u.id}:${b}`); raw = d && d[c] && d[c][v] || ""; } catch {}
    if (!raw) continue;
    let out = "", last = 0, m; const re = /([^<]*?)<W([HG])(\d+)>/g;
    while ((m = re.exec(raw))) {
      last = re.lastIndex;
      const word = m[1].trim(), n = +m[3];
      if (!word) continue;
      out += n ? `<button class="ks" type="button" data-lex="${m[2]}${String(n).padStart(4, "0")}">${esc(word)}<sup>${m[2]}${n}</sup></button> ` : `${esc(word)} `;
    }
    out += esc(raw.slice(last).replace(/<[^>]+>/g, ""));
    h += `<div class="kst"><p class="kst-h">${esc(u.name)} · 낱말을 누르면 원어 사전</p><p class="kst-t">${out}</p></div>`;
  }
  return h;
}
// 이 절에 해당하는 주석 (주석이 여러 절을 묶어 앞 절에 달려 있으면 그 절을 찾아 올라간다)
function commFor(ch, v) {
  if (ch.v[v]) return { from: v, text: ch.v[v] };
  for (let x = v - 1; x >= 1 && x >= v - (ch.html ? 200 : 6); x--) if (ch.v[x]) return { from: x, text: ch.v[x], shared: true };
  return null;
}
function commChips(sel, scope) {
  const on = store.get("commAutoKo", true);
  return `<div class="chips comm-chips" role="group" aria-label="주석 선택">${allComms().map(([id, ko]) =>
    `<button class="chip" type="button" data-comm="${id}" data-scope="${scope}" aria-pressed="${id === sel}">${esc(ko)}</button>`).join("")}
    ${isLocalComm(sel) ? "" : `<button class="chip tr-chip" type="button" data-act="commAutoKo" aria-pressed="${on}">${on ? "자동 번역 켜짐" : "자동 번역 꺼짐"}</button>`}</div>`;
}
const gtrans = t => `https://translate.google.com/?sl=en&tl=ko&op=translate&text=${encodeURIComponent(t.slice(0, 4500))}`;
// 불러온 주석의 서식: 굵게·기울임·밑줄·줄바꿈·글자색만 살리고 나머지는 글자로 보여 준다
const TAGRE = /<\s*(\/?)\s*(b|strong|i|em|u|br|p|font)\b([^>]*)>/gi;
const FCOL = { navy: "key", darkblue: "key", maroon: "red", red: "red", "#996699": "title", green: "green", gray: "dim", dimgray: "dim", goldenrod: "gold" };
const escT = t => t.replace(/&(?!#?\w+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br>");
function safeHTML(raw) {
  raw = String(raw || ""); let out = "", last = 0, m; TAGRE.lastIndex = 0;
  while ((m = TAGRE.exec(raw))) {
    out += escT(raw.slice(last, m.index)); last = TAGRE.lastIndex;
    const close = m[1], tag = m[2].toLowerCase();
    if (tag === "br") out += "<br>";
    else if (tag === "font") {
      if (close) out += "</span>";
      else { const col = ((m[3].match(/color\s*=\s*["']?([#\w]+)/i) || [])[1] || "").toLowerCase(); out += `<span class="fc-${FCOL[col] || "n"}">`; }
    } else out += `<${close}${{ strong: "b", em: "i" }[tag] || tag}>`;
  }
  return out + escT(raw.slice(last));
}
const plainHTML = t => String(t || "").replace(/<br\s*\/?>|<\/p>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
function commBlock(name, ref, text, shared, html) {
  if (html) {
    const long = text.length > 1500;
    return `<div class="comm ucomm"><p class="comm-src">${esc(name)} · ${esc(ref)}${shared ? " (앞 절부터 이어지는 주석)" : ""}</p>
      <div class="comm-text uhtml${long ? " clip" : ""}">${safeHTML(text)}</div>
      ${long ? `<div class="row"><button class="linklike" type="button" data-act="commmore">전체 보기</button></div>` : ""}</div>`;
  }
  const long = text.length > 700;
  return `<div class="comm" data-en="${esc(text)}"><p class="comm-src">${esc(name)} · ${esc(ref)}${shared ? " (앞 절과 묶인 주석)" : ""}</p>
    <div class="comm-text${long ? " clip" : ""}">${esc(text)}</div>
    <div class="row"><button class="btn plain sm" type="button" data-act="commko">한국어로 보기</button>${long ? `<button class="linklike" type="button" data-act="commmore">전체 보기</button>` : ""}
    <a class="linklike small" href="${gtrans(text)}" target="_blank" rel="noopener">구글 번역에서 열기</a></div></div>`;
}

// ---------- 주석 한국어 번역 ----------
// 1) 크롬에 내장된 번역기(기기 안에서 번역, 일부 PC 크롬)가 있으면 그것을, 2) 없으면 구글 번역 무료 주소를 씁니다.
// 한 번 번역한 글은 이 기기에 저장해 다시 번역하지 않습니다.
const trMem = new Map();
const hashT = t => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return "tr:" + h + ":" + t.length; };
function chunks(t, n = 1400) {
  const out = []; let cur = "";
  for (const para of t.split(/(\n+)/)) {
    if ((cur + para).length > n && cur) { out.push(cur); cur = ""; }
    if (para.length > n) { for (const sen of para.split(/(?<=[.;:?!])\s+/)) { if ((cur + " " + sen).length > n && cur) { out.push(cur); cur = ""; } cur += (cur ? " " : "") + sen; } }
    else cur += para;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
let builtinTr = null;
const within = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
async function trBuiltin(t) {
  if (builtinTr === false || !("Translator" in self)) return null;
  try {
    if (!builtinTr) {
      // 번역 모델이 이미 기기에 있을 때만 씁니다(내려받기를 기다리지 않음)
      const av = await within(Translator.availability({ sourceLanguage: "en", targetLanguage: "ko" }), 3000);
      if (av !== "available") { builtinTr = false; return null; }
      builtinTr = await within(Translator.create({ sourceLanguage: "en", targetLanguage: "ko" }), 5000);
    }
    let out = ""; for (const c of chunks(t)) out += await within(builtinTr.translate(c), 20000);
    return out;
  } catch { builtinTr = false; return null; }
}
async function trGoogle(t) {
  let out = "";
  for (const c of chunks(t)) {
    const r = await within(fetch("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ko&dt=t&q=" + encodeURIComponent(c)), 15000);
    if (!r.ok) throw new Error("번역 서버 응답 " + r.status);
    const j = await r.json();
    out += (j[0] || []).map(x => x[0]).join("");
  }
  return out;
}
async function translateKo(t) {
  const key = hashT(t);
  if (trMem.has(key)) return trMem.get(key);
  try { const saved = await idb.get("meta", key); if (saved) { trMem.set(key, saved); return saved; } } catch {}
  const ko = (await trBuiltin(t)) || (await trGoogle(t));
  trMem.set(key, ko);
  try { await idb.put("meta", key, ko); } catch {}
  return ko;
}
const trBtn = () => `<button class="btn plain sm" type="button" data-act="commko">한국어로 보기</button>`;
async function commToKo(box, btn) {
  const el = box.querySelector(".comm-text, .def"), en = box.dataset.en;
  if (box.dataset.lang === "ko") { el.textContent = en; box.dataset.lang = "en"; if (btn) btn.textContent = "한국어로 보기"; return; }
  if (btn) { btn.disabled = true; btn.textContent = "번역 중…"; }
  try {
    const ko = await translateKo(en);
    el.textContent = ko; box.dataset.lang = "ko";
    if (!box.querySelector(".tr-note")) box.querySelector(".comm-src, .tr-head").insertAdjacentHTML("beforeend", ` <span class="tr-note">· 기계 번역</span>`);
    if (btn) btn.textContent = "영어 원문 보기";
  } catch (e) {
    if (btn) btn.textContent = "한국어로 보기";
    toast("번역하지 못했습니다. 인터넷 연결을 확인하거나 '구글 번역에서 열기'를 눌러 주세요.");
  } finally { if (btn) btn.disabled = false; }
}
// '자동 번역'을 켜 두면 화면에 나온 주석을 차례로 한국어로 바꿉니다
async function autoKo(root) {
  if (!store.get("commAutoKo", true)) return;
  for (const box of (root || document).querySelectorAll("[data-en]:not([data-lang])")) await commToKo(box, box.querySelector('[data-act="commko"]'));
}
// 절 아래 패널
async function commPanelHTML(b, c, v) {
  const id = curComm(), name = commName(id);
  let h = `<h4>카테타 · 주석</h4>${commChips(id, "panel")}`;
  try {
    const ch = await loadComm(id, b, c);
    const hit = !ch.none && commFor(ch, v);
    h += hit ? commBlock(name, `${BOOKS[b-1][1]} ${c}:${hit.from}`, hit.text, hit.shared, ch.html) : `<p class="small">${esc(name)} 주석에는 이 절(또는 이 책)에 대한 내용이 없습니다. 다른 주석을 골라 보세요.</p>`;
  } catch (e) {
    if (isLocalComm(id)) { h += `<p class="small">주석을 읽지 못했습니다: ${esc(e.message || "")}</p>`; return h; }
    h += `<p class="small">주석은 인터넷에서 불러옵니다. 연결을 확인한 뒤 다시 눌러 주세요. 한 번 본 장은 이 휴대폰에 저장되어 인터넷 없이도 보입니다.</p>`;
  }
  return h;
}
// 카테타 패드: 절마다 주석을 이어서 보여준다
async function katetaHTML(b, c, v) {
  const id = curComm(), name = commName(id);
  try {
    const ch = await loadComm(id, b, c);
    if (ch.none) return v === 1 ? `<p class="small">${esc(name)} 주석은 ${ch.notYet ? `${esc(BOOKS[b-1][0])} ${c}장이 아직 번역되지 않았습니다. 지금은 로마서 1장이 있습니다.` : `${esc(BOOKS[b-1][0])}을(를) 다루지 않습니다.`}</p>` : "";
    const intro = v === 1 && ch.intro ? commBlock(name, `${BOOKS[b-1][1]} ${c}장 서론`, ch.intro) : "";
    return intro + (ch.v[v] ? commBlock(name, `${BOOKS[b-1][1]} ${c}:${v}`, ch.v[v], false, ch.html) : "");
  } catch {
    return v === 1 ? `<p class="small">주석을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</p>` : "";
  }
}


// ---------- 맥락 검색 ----------
// 1) 문장에서 핵심어를 뽑고(조사·어미 떼기, 비슷한 말 더하기)
// 2) 핵심어가 들어 있는 구절(씨앗)을 찾은 뒤
// 3) 그 구절들의 원어 단어 가운데 두드러진 것(맥락 개념)을 고르고
// 4) 같은 원어 개념이 쓰인 구절 + 씨앗 구절의 관주까지 모아 점수순으로 보여 준다.
const CTX_STOP = new Set("나 나는 내가 내 저 저는 제가 제 우리 우리는 너 너는 당신 그 그는 이 저것 이것 그것 것 수 때 등 및 또 더 좀 잘 안 못 왜 어떻게 무엇 무슨 누구 누가 어디 언제 어떤 어느 정말 너무 많이 많은 아주 매우 다 모든 하나 요즘 요새 최근 오늘 늘 항상 자꾸 계속 많다 많이 많은데 당했다 당하다 당했 당해 필요 필요하다 필요해 원하다 원해 싶어 같아 된다 됐다 했다 해요 합니다 성경 구절 말씀 찾아 찾아줘 알려 알려줘 관한 관련 대한 대해 대해서 있다 있는 없다 없는 하다 되다 같다 싶다 사람들".split(" "));
const CTX_END = ["하였습니다", "했습니다", "합니다", "입니다", "하는가", "하는지", "하는데", "인가요", "인가", "일까", "할까", "님께", "께서", "님", "께", "하는", "하다", "한다", "스러운", "스럽다", "되는", "된다", "적인", "한", "된", "할", "했다", "하고", "하며", "해요", "해서", "하게", "하지", "하면", "에게서", "에게", "께서", "으로", "에서", "까지", "부터", "처럼", "보다", "이란", "이라", "이다", "였다", "었다", "았다", "스럽", "들이", "들을", "들은", "들의", "들", "을", "를", "이", "가", "은", "는", "의", "에", "와", "과", "도", "로", "만", "요", "다", "고", "며", "게", "지", "니", "냐"];
const CTX_SYN = {
  힘들: ["수고", "곤고", "괴로", "고난", "무거운"], 힘든: ["수고", "곤고", "괴로", "고난"], 지치: ["피곤", "곤비", "쉬"], 피곤: ["곤비", "쉬"],
  걱정: ["염려", "근심"], 불안: ["염려", "두려", "근심"], 두렵: ["두려", "무서"], 두려: ["두려", "무서"], 무섭: ["두려", "무서"],
  외롭: ["외로", "홀로", "버리"], 외로: ["홀로", "버리"], 슬프: ["슬퍼", "애통", "눈물", "울"], 슬픔: ["슬퍼", "애통", "눈물"], 우울: ["낙심", "근심", "슬퍼"],
  화나: ["분노", "노하", "성내"], 화: ["분노", "노하", "성내"], 분노: ["노하", "성내", "진노"], 용서: ["사하", "용서", "사함"],
  돈: ["재물", "돈", "은", "부요"], 부자: ["부요", "부자", "재물"], 가난: ["가난", "궁핍", "빈궁"], 재물: ["재물", "부요"],
  아내: ["아내", "여자"], 남편: ["남편", "지아비"], 부부: ["남편", "아내", "장가", "시집"], 결혼: ["장가", "시집", "혼인"],
  자녀: ["자녀", "자식", "아들"], 아이: ["아이", "자식", "어린"], 자식: ["자녀", "아들"], 부모: ["부모", "아비", "어미", "공경"],
  죽음: ["죽", "사망"], 죽: ["사망"], 병: ["병", "질병", "고치", "낫"], 아프: ["병", "고치", "낫", "고통"], 아픔: ["고통", "상처"],
  감사: ["감사", "찬송"], 기쁨: ["기뻐", "즐거"], 기쁘: ["기뻐", "즐거"], 행복: ["복", "즐거", "기뻐"], 평안: ["평강", "평안", "화평"], 평화: ["평강", "화평"],
  교만: ["교만", "거만", "높이"], 겸손: ["겸손", "낮추"], 믿음: ["믿음", "믿"], 소망: ["소망", "바라"], 희망: ["소망", "바라"],
  사랑: ["사랑", "인애", "긍휼"], 기도: ["기도", "구하", "부르짖"], 유혹: ["시험", "유혹", "꾀"], 정치: ["권세", "다스리", "통치", "권력"],
  직장: ["수고", "일", "품꾼", "삯"], 일: ["수고", "일하", "노동"], 친구: ["친구", "벗", "이웃"], 원수: ["원수", "대적"], 전쟁: ["전쟁", "싸움"],
  창조: ["창조", "지으", "만드"], 위로: ["위로", "안위"], 죄: ["죄", "악", "허물"], 구원: ["구원", "건지", "속량"], 천국: ["천국", "하늘", "영생"],
  가정: ["집", "가족", "아내", "남편", "자녀"], 나라: ["나라", "민족"], 지혜: ["지혜", "명철"], 순종: ["순종", "청종", "지키"], 거짓: ["거짓", "속이"]
};

// 맥락 검색 비슷한 말 사전 (요즘 말 → 개역개정에 실제로 쓰이는 말)
Object.assign(CTX_SYN, {
  // 마음·감정
  스트레스: ["근심", "염려", "괴로", "수고"], 우울: ["낙심", "근심", "슬퍼", "상한 심령"], 우울증: ["낙심", "근심", "슬퍼"], 낙심: ["낙심", "낙담", "소망"],
  절망: ["낙심", "소망", "끊어"], 좌절: ["낙심", "넘어지", "실족"], 불면: ["잠", "눕", "평안히"], 잠: ["잠", "눕", "깨"], 상처: ["상한", "상처", "싸매"],
  분노: ["분노", "노하", "성내", "진노"], 짜증: ["성내", "노하", "다투"], 질투: ["시기", "질투"], 시기: ["시기", "질투"], 미움: ["미워", "원수"], 미워: ["미워"],
  후회: ["뉘우치", "회개", "돌이키"], 죄책감: ["죄", "허물", "사하", "양심"], 수치: ["수치", "부끄러", "욕"], 부끄럽: ["부끄러", "수치"], 자존감: ["존귀", "보배", "형상"],
  열등감: ["작은", "보잘것없", "약한"], 비교: ["시기", "자랑", "높이"], 인정: ["칭찬", "영광", "기뻐하"], 칭찬: ["칭찬", "기리"], 비난: ["비방", "욕하", "정죄"],
  억울: ["억울", "원통", "신원", "공의"], 원망: ["원망", "불평"], 불평: ["원망", "불평"], 감정: ["마음", "심령"], 마음: ["마음", "심령"], 눈물: ["눈물", "울"],
  울: ["울", "애곡", "눈물"], 웃음: ["웃", "기뻐", "즐거"], 행복하: ["복", "즐거", "기뻐"], 만족: ["족", "배부르", "자족"], 감사하: ["감사", "찬송"], 기뻐: ["기뻐", "즐거"],
  평안하: ["평강", "평안", "안식"], 쉼: ["쉬", "안식", "평안"], 휴식: ["쉬", "안식"], 지쳤: ["피곤", "곤비", "쉬"], 번아웃: ["피곤", "곤비", "수고", "쉬"],
  공허: ["헛되", "헛", "바람을 잡"], 허무: ["헛되", "헛"], 의미: ["뜻", "헛되"], 목적: ["뜻", "부르심"], 소명: ["부르심", "부르", "택하"],
  // 관계
  가족: ["집", "가족", "아비", "어미", "자녀"], 부부싸움: ["다투", "남편", "아내", "화목"], 이혼: ["이혼", "버리", "아내", "나누"], 재혼: ["장가", "시집"], 연애: ["사랑", "신부", "신랑"],
  사랑하: ["사랑", "인애"], 친구관계: ["친구", "벗", "이웃"], 왕따: ["버리", "멸시", "외로"], 따돌림: ["버리", "멸시", "외로"], 갈등: ["다투", "분쟁", "화목"],
  싸움: ["다투", "싸우", "분쟁"], 화해: ["화목", "화평", "용서"], 배신: ["배반", "속이", "팔"], 오해: ["말", "판단"], 험담: ["비방", "수군", "말"], 소문: ["소문", "말"],
  이웃: ["이웃", "형제"], 손님: ["나그네", "대접"], 환대: ["대접", "나그네", "영접"], 대접: ["대접", "영접"], 효도: ["공경", "부모", "아비", "어미"], 부모님: ["부모", "아비", "어미", "공경"],
  아들: ["아들", "자식"], 딸: ["딸", "자녀"], 손자: ["자손", "손자"], 노인: ["늙", "노인", "백발"], 늙음: ["늙", "백발", "나이"], 청년: ["청년", "젊은", "소년"], 젊은이: ["청년", "젊은"],
  학생: ["배우", "지혜", "젊은"], 중학생: ["아이", "젊은", "소년"], 어린이: ["어린", "아이"], 아기: ["아기", "젖먹이", "어린"], 임신: ["잉태", "태", "해산"], 출산: ["해산", "낳"],
  // 일·돈·생활
  취업: ["일", "품꾼", "삯", "수고"], 실직: ["일", "궁핍", "가난"], 사업: ["장사", "일", "재물", "형통"], 장사: ["장사", "매매", "이익"], 성공: ["형통", "복", "번성"],
  실패: ["넘어지", "패하", "낙심"], 빚: ["빚", "꾸", "갚"], 대출: ["꾸", "빚", "이자"], 가난하: ["가난", "궁핍", "빈궁"], 부: ["부요", "재물"], 욕심: ["탐", "욕심", "탐욕"],
  탐욕: ["탐", "탐욕"], 나눔: ["나누", "구제", "주"], 기부: ["구제", "연보", "드리"], 헌금: ["예물", "연보", "십일조", "드리"], 십일조: ["십일조"], 세금: ["세", "조공", "가이사"],
  집: ["집", "거처"], 이사: ["떠나", "옮기", "거하"], 음식: ["먹", "떡", "양식"], 배고프: ["주리", "굶", "양식"], 건강: ["강건", "건강", "고치"], 질병: ["병", "질병", "고치", "낫"],
  암: ["병", "고치", "낫", "고통"], 수술: ["병", "고치", "낫"], 장애: ["저는", "맹인", "귀머거리", "고치"], 치유: ["고치", "낫", "치료"], 의사: ["의원", "고치"],
  시험: ["시험", "연단"], 공부: ["배우", "지혜", "깨닫"], 지식: ["지식", "알"], 진로: ["길", "인도", "뜻"], 선택: ["택하", "길"], 결정: ["정하", "뜻", "길"], 미래: ["장래", "내일", "소망"],
  내일: ["내일", "장래"], 계획: ["계획", "경영", "뜻"], 시간: ["때", "날", "세월"], 바쁨: ["수고", "분주", "염려"], 게으름: ["게으", "잠"], 부지런: ["부지런", "근면", "개미"],
  // 사회·나라
  나그네: ["나그네", "객", "이방"], 외국인: ["나그네", "객", "타국"], 이민: ["나그네", "객", "떠나"], 유학: ["나그네", "객", "배우"], 유학생: ["나그네", "객", "타국"], 난민: ["나그네", "도망", "피난"],
  고향: ["고향", "본토", "아비 집"], 정의: ["정의", "공의", "공평"], 공평: ["공평", "공의"], 차별: ["외모", "차별", "공평"], 인종: ["족속", "민족", "열방"], 평등: ["공평", "외모"],
  권력: ["권세", "권력", "다스리"], 지도자: ["지도자", "다스리", "목자", "인도"], 리더: ["목자", "인도", "다스리"], 법: ["율법", "법", "규례"], 재판: ["재판", "판단", "송사"],
  전쟁: ["전쟁", "싸움", "칼"], 폭력: ["강포", "포악", "폭력"], 범죄: ["죄", "악", "도둑"], 거짓말: ["거짓", "속이"], 정직: ["정직", "진실", "참"], 진실: ["진실", "참", "진리"],
  // 신앙
  하나님: ["하나님", "여호와"], 예수님: ["예수", "그리스도"], 성령: ["성령", "영"], 교회: ["교회", "회중"], 예배: ["경배", "예배", "섬기"], 찬양: ["찬양", "찬송", "노래"],
  말씀: ["말씀", "율법"], 성경: ["말씀", "기록", "율법"], 묵상: ["묵상", "읊조리"], 순종하: ["순종", "청종", "지키"], 회개: ["회개", "돌이키", "뉘우치"], 은혜: ["은혜", "은총"],
  복: ["복", "복이 있"], 축복: ["복", "축복"], 저주: ["저주"], 시련: ["시험", "연단", "환난"], 고난: ["고난", "환난", "고통"], 환난: ["환난", "고난"], 핍박: ["핍박", "박해"],
  박해: ["핍박", "박해"], 순교: ["죽", "피", "증인"], 전도: ["전파", "복음", "증인"], 선교: ["전파", "복음", "열방", "보내"], 복음: ["복음", "전파"], 증인: ["증인", "증거"],
  제자: ["제자", "따르"], 섬김: ["섬기", "종"], 봉사: ["섬기", "종", "직분"], 헌신: ["드리", "바치", "헌신"], 기적: ["이적", "기사", "표적"], 표적: ["표적", "이적"],
  천사: ["천사", "사자"], 마귀: ["마귀", "사탄", "귀신"], 귀신: ["귀신", "더러운 영"], 영생: ["영생", "생명"], 부활: ["부활", "살아나"], 재림: ["오심", "강림", "다시 오"],
  심판: ["심판", "재판"], 지옥: ["지옥", "불못", "음부"], 하늘나라: ["천국", "하나님의 나라"], 십자가: ["십자가", "못 박"], 보혈: ["피", "속죄"], 속죄: ["속죄", "속량", "피"],
  성화: ["거룩", "정결"], 거룩: ["거룩", "정결"], 의롭: ["의", "의롭"], 칭의: ["의롭다", "의"], 언약: ["언약", "맹세"], 약속: ["약속", "언약", "맹세"], 인내: ["인내", "참", "기다리"],
  기다림: ["기다리", "바라"], 응답: ["응답", "들으", "대답"], 침묵: ["잠잠", "침묵"], 금식: ["금식"], 감사: ["감사", "찬송"], 비전: ["환상", "꿈", "묵시"], 꿈: ["꿈", "환상"],
  자연: ["하늘", "땅", "바다", "만물"], 동물: ["짐승", "생물"], 환경: ["땅", "만물", "다스리"], 과학: ["지혜", "지식", "창조"], 진화: ["창조", "지으", "만드"], 우주: ["하늘", "별", "궁창"],
  죽음이두렵: ["죽", "두려", "사망"], 장례: ["장사", "무덤", "애곡"], 이별: ["떠나", "작별", "울"], 그리움: ["사모", "그리워", "기억"], 외로움: ["외로", "홀로", "버리"], 고독: ["홀로", "외로"],
  두려움: ["두려", "무서", "놀라"], 불안함: ["염려", "근심", "두려"], 용기: ["담대", "강하고", "두려워하지"], 담대: ["담대", "강하"], 믿음이약: ["믿음", "의심", "적은"], 의심: ["의심", "믿지"]
});

function ctxTokens(q) {
  const out = [];
  for (let w of q.replace(/[^가-힣a-zA-Z0-9\s]/g, " ").split(/\s+/).filter(Boolean)) {
    if (CTX_STOP.has(w)) continue;
    let s = w;
    for (let k = 0; k < 3 && !CTX_SYN[s]; k++) {
      // 남는 말이 두 글자 이상일 때만 떼어 낸다 (힘들다 → 힘들, 사람들 → 사람)
      const e = CTX_END.find(e => s.endsWith(e) && (s.length - e.length >= 2 || (s.length - e.length === 1 && CTX_SYN[s.slice(0, -e.length)])));
      if (!e) break;
      s = s.slice(0, -e.length);
    }
    if (CTX_STOP.has(s) || (!s.length)) continue;
    if (s.length === 1 && !CTX_SYN[s]) continue;
    if (!out.some(t => t.stem === s)) out.push({ word: w, stem: s, syn: CTX_SYN[s] || CTX_SYN[w] || [] });
  }
  return out;
}
const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function ctxSearch(q) {
  q = q.trim(); if (!q) return;

  if (/^\d?\s?[가-힣]+\s*\d+(:\d+)?$/.test(q)) return toast("장절은 빠른 검색에 넣어 주세요");
  const toks = ctxTokens(q);
  if (!toks.length) return toast("핵심어를 찾지 못했습니다. 명사나 진술형 문장으로 써 보세요");
  $("#info").innerHTML = "맥락을 찾는 중…";
  try { const hist = store.get("chist", []).filter(x => x !== q); hist.unshift(q); store.set("chist", hist.slice(0, 20)); } catch {}

  // 모든 절의 한글 본문
  const verses = [];
  for (let b = 1; b <= 66; b++) {
    const k = await loadKoBook(b); if (!k) continue;
    for (const c in k) for (const v in k[c]) verses.push([refKey(b, +c, +v), k[c][v].x]);
  }
  const N = verses.length;
  // 핵심어마다 (원래 말 1.0, 비슷한 말 0.6) 정규식과 희소성
  const terms = [];
  for (const t of toks) {
    terms.push({ tok: t, s: t.stem, w: 1 });
    for (const s of t.syn) if (s !== t.stem) terms.push({ tok: t, s, w: 0.6 });
  }
  for (const t of terms) {
    t.re = new RegExp("(^|[\\s\"'(“‘])" + reEsc(t.s));
    t.df = 0;
  }
  const hitsBy = new Map(), vlen = new Map();
  for (const [key, x] of verses) {
    let row = null;
    for (const t of terms) if (t.re.test(x)) { t.df++; (row ||= []).push(t); }
    if (row) { hitsBy.set(key, row); vlen.set(key, x.length); }
  }
  for (const t of terms) t.idf = Math.log((N + 1) / (t.df + 1));
  const textScore = new Map();
  for (const [key, row] of hitsBy) {
    const per = new Map(); // 핵심어별 가장 높은 값
    for (const t of row) per.set(t.tok, Math.max(per.get(t.tok) || 0, t.w * t.idf));
    let s = 0; for (const v of per.values()) s += v;
    s *= 1 + 0.5 * (per.size - 1); // 여러 핵심어가 함께 있으면 가산
    if (row.some(t => t.w === 1)) s *= 1.15; // 검색한 말이 그대로 나오면 조금 더
    s *= 1 + 0.15 * Math.min(row.length, 4); // 여러 번 나오면 조금 더
    s /= 1 + vlen.get(key) / 160; // 긴 구절은 조금 덜
    textScore.set(key, s);
  }
  if (!textScore.size) { $("#info").textContent = "이 핵심어가 들어 있는 구절을 찾지 못했습니다."; return; }
  const maxT = Math.max(...textScore.values());
  const seeds = [...textScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40);

  // 맥락 개념: 씨앗 구절들에 두드러지게 나오는 원어 단어
  const [vlem, concH, concG, lexH, lexG] = await Promise.all([getJSON("data/vlem.json"), loadConc("H"), loadConc("G"), loadLex("H"), loadLex("G")]);
  const conc = s => (s[0] === "H" ? concH : concG)[s] || [];
  const lemOf = key => { const [b, c, v] = fromKey(key); return (vlem[b] && vlem[b][c] && vlem[b][c][v]) || []; };
  const cw = new Map(), cn = new Map();
  for (const [key, s] of seeds) for (const L of lemOf(key)) { cw.set(L, (cw.get(L) || 0) + s / maxT); cn.set(L, (cn.get(L) || 0) + 1); }
  const concepts = [...cw.entries()].map(([L, w]) => {
    const df = conc(L).length;
    return [L, df >= 3 && df <= 1500 && cn.get(L) >= Math.min(3, Math.ceil(seeds.length / 4)) ? w * Math.log(N / df) : 0];
  }).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxC = concepts.length ? concepts[0][1] : 1;

  // 후보 모으기
  const score = new Map(), why = new Map();
  const add = (key, s, reason) => { score.set(key, (score.get(key) || 0) + s); if (reason) { const r = why.get(key) || new Set(); r.add(reason); why.set(key, r); } };
  for (const [key, s] of textScore) add(key, s / maxT, "단어");
  for (const [L, w] of concepts) {
    const lx = (L[0] === "H" ? lexH : lexG)[L];
    const label = lx ? lx[0] : L;
    for (const key of conc(L)) add(key, 0.55 * (w / maxC), label);
  }
  const top = seeds.slice(0, 15);
  for (let i = 0; i < top.length; i++) {
    const [key, s] = top[i]; const [b, c, v] = fromKey(key);
    let refs = [];
    try { const x = await loadXref(b); refs = (x[c] && x[c][v]) || []; } catch {}
    refs.slice(0, 15).forEach(([tb, tc, tv], r) => add(refKey(tb, tc, tv), 0.5 * (s / maxT) / (1 + r / 4), "관주 " + refStr(b, c, v)));
  }
  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60);

  // 화면
  state.mode = "ctx"; state.pad = state.pad === "plan" ? "home" : state.pad;
  state.list = ranked.map(([k]) => fromKey(k));
  state.terms = [...new Set(terms.filter(t => t.df).map(t => t.s))];
  state.reasons = new Map(ranked.map(([k]) => [k, [...(why.get(k) || [])]]));
  const lab = concepts.slice(0, 4).map(([L]) => { const lx = (L[0] === "H" ? lexH : lexG)[L]; return lx ? `<span class="${L[0] === "H" ? "he" : "gr"}">${esc(lx[0])}</span> ${esc(koOr(GKO[L], lx[3]))}` : esc(L); });
  const seedTxt = verses.find(v => v[0] === ranked[0][0]);
  $("#locText").textContent = "맥락 검색";
  $("#info").innerHTML = `<span class="ctx-box"><b>핵심어</b> ${toks.map(t => esc(t.stem) + (t.syn.length ? `<small> (+${esc(t.syn.slice(0, 3).join(", "))})</small>` : "")).join(" · ")}<br>
    ${lab.length ? `<b>맥락 개념</b> ${lab.join(" · ")}<br>` : ""}<b>대표 구절</b> ${esc(refStr(...fromKey(ranked[0][0])))} “${esc((seedTxt ? seedTxt[1] : "").slice(0, 60))}…”<br>
    <small>${ranked.length}절 · 점수순 · 단어가 없어도 원어 개념과 관주로 이어진 구절을 함께 보여 줍니다</small></span>`;
  await drawList();
  $("#reader").scrollIntoView({ block: "start" });
}
function ctxHelp() {
  const hist = store.get("chist", []);
  openSheet("맥락 검색 쓰는 법", `<dl class="kv help">
    <dt>잘 됨</dt><dd>명사·진술형 문장 — “남편을 사랑한다”, “나는 요즘 힘들다”, “교만”</dd>
    <dt>보통</dt><dd>질문형 — “교만한 사람은 누구인가”</dd>
    <dt>안 됨</dt><dd>장절 — “창 5:6” (빠른 검색을 쓰세요)</dd></dl>
    <p class="hint">핵심어가 들어 있는 구절을 먼저 찾고, 그 구절들에 공통으로 쓰인 히브리어·헬라어 단어(맥락 개념)와 관주를 따라 관련 구절을 더 찾아옵니다. 그래서 검색어가 직접 들어 있지 않은 구절도 나옵니다. 결과의 해석은 읽는 사람의 몫입니다.</p>
    ${hist.length ? `<h3 class="small">최근 맥락 검색</h3><div class="chips">${hist.map(x => `<button class="chip" type="button" data-cq="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : ""}`);
}


// ---------- 본문 연구 한 장 요약 (말씀서재용 마크다운) ----------
const pad2 = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
function refRange(keys) {
  const [b1, c1, v1] = fromKey(keys[0]), [b2, c2, v2] = fromKey(keys[keys.length - 1]);
  if (keys.length === 1) return refStr(b1, c1, v1);
  if (b1 === b2 && c1 === c2) return `${BOOKS[b1-1][1]} ${c1}:${v1}-${v2}`;
  if (b1 === b2) return `${BOOKS[b1-1][1]} ${c1}:${v1}-${c2}:${v2}`;
  return `${refStr(b1, c1, v1)} - ${refStr(b2, c2, v2)}`;
}
async function buildStudy(keys) {
  keys = [...keys].sort((a, b) => a - b).slice(0, 15);
  const [b0] = fromKey(keys[0]);
  const lang = isOT(b0) ? "H" : "G";
  const [lex, morph, conc, vlem] = await Promise.all([loadLex(lang), loadMorph(), loadConc(lang).catch(() => ({})), getJSON("data/vlem.json").catch(() => ({}))]);
  const ref = refRange(keys);
  let md = `---\n본문: ${ref}\n날짜: ${today()}\n도구: 원어서재\n용도: 설교 / 중등부 공과 / 개인 묵상\n태그: [원어연구, 말씀서재]\n---\n\n# ${ref} 원어 연구\n`;
  // 본문
  md += `\n## 1. 본문\n`;
  const origLines = [], counts = new Map(), firstWord = new Map();
  for (const key of keys) {
    const [b, c, v] = fromKey(key);
    const k = await korText(b, c, v);
    let en = ""; try { en = (await loadEn(b))[c][v] || ""; } catch {}
    md += `\n> **${c}:${v}** ${k ? k.x : en}\n`;
    let ws = null; try { ws = (await loadBook(b))[c][v]; } catch {}
    if (ws) {
      origLines.push(`- **${c}:${v}** ${ws.map(w => w[0].replace(/[\\]/g, "")).join(" ")}\n  - ${ws.map(w => korOf(w, b)).join(" ")}`);
      const content = new Set((vlem[b] && vlem[b][c] && vlem[b][c][v]) || []);
      for (const w of ws) if (content.has(w[3])) { counts.set(w[3], (counts.get(w[3]) || 0) + 1); if (!firstWord.has(w[3])) firstWord.set(w[3], { w, b, c, v }); }
    }
  }
  if (origLines.length) md += `\n## 2. 원문과 한글 발음 (${lang === "H" ? "히브리어 WLC" : "헬라어 NA28"})\n\n${origLines.join("\n")}\n`;
  // 핵심 단어: 본문 안에서 반복된 말 → 성경 전체에서 드문 말 순
  // 본문 안 반복 + 성경 전체에서 적당히 쓰이는 말(뜻을 실어 나르는 말)을 앞에, 너무 흔한 말은 뒤로
  const wscore = ([s, n]) => { const df = (conc[s] || []).length || 1; return n * 1.5 - Math.abs(Math.log(df) - Math.log(120)) * 0.6 - (df > 1200 ? 3 : 0); };
  const order = [...firstWord.keys()];
  const words = [...counts.entries()].sort((a, b) => wscore(b) - wscore(a)).filter(([s]) => ((conc[s] || []).length || 1) <= 1200).slice(0, 20)
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  if (words.length) {
    md += `\n## 3. 핵심 단어\n\n| 원어 | 한글 발음 | 뜻 | 사전형 | 문법 | 스트롱 | 성경 전체 |\n|---|---|---|---|---|---|---|\n`;
    for (const [s, n] of words) {
      const { w, b } = firstWord.get(s); const L = lex[s];
      const parse = (kparse(w[4], morph) || w[4]).replace(/ \| /g, " + ");
      md += `| ${w[0].replace(/[\\|]/g, "")} | ${korOf(w, b)} | ${koOr(koWord(w, b), w[2])} | ${L ? L[0] + " (" + (lang === "H" ? KOR.heb(L[1]) : KOR.grk(L[0])) + ")" : ""} | ${parse} | ${s} | ${(conc[s] || []).length}절${n > 1 ? ` · 본문 ${n}회` : ""} |\n`;
    }
    md += `\n> 사전 풀이(영어)\n`;
    for (const [s] of words.slice(0, 5)) { const L = lex[s]; if (L) md += `> - **${L[0]}** ${s}: ${L[4].split("\n")[0].slice(0, 160)}\n`; }
  }
  // 70인역
  if (lang === "H") {
    const lines = [];
    for (const key of keys) {
      const [b, c, v] = fromKey(key);
      try { const lx = (await loadLxx(b))[c][v]; if (lx) lines.push(`- **${c}:${v}** ${lx.map(x => x[0]).join(" ")}\n  - ${lx.map(x => KOR.grk(x[0])).join(" ")}`); } catch {}
    }
    md += `\n## 4. 70인역 연결 (Swete)\n\n${lines.length ? lines.join("\n") : "- 이 본문은 70인역과 연결되지 않았습니다."}\n- 히브리어 → 헬라어 대응: \n- 신약에서 쓰인 곳: \n`;
  }
  // 관주
  const xr = [];
  for (const key of keys) {
    const [b, c, v] = fromKey(key);
    try { for (const r of ((await loadXref(b))[c] || {})[v] || []) if (!keys.includes(refKey(r[0], r[1], r[2]))) xr.push(r); } catch {}
  }
  const seen = new Set(), top = [];
  for (const r of xr) { const k = refKey(r[0], r[1], r[2]); if (seen.has(k)) continue; seen.add(k); top.push(r); if (top.length >= 6) break; }
  md += `\n## ${lang === "H" ? 5 : 4}. 주요 관주\n\n`;
  for (const [b, c, v, ve] of top) {
    const k = await korText(b, c, v);
    md += `- **${BOOKS[b-1][1]} ${c}:${v}${ve ? "-" + ve : ""}** ${k ? k.x : ""}\n`;
  }
  // 주석
  const n0 = lang === "H" ? 6 : 5;
  md += `\n## ${n0}. 주석 점검\n\n`;
  try {
    const id = curComm(), name = commName(id);
    const [b, c, v] = fromKey(keys[0]);
    const ch = await loadComm(id, b, c);
    const hit = !ch.none && commFor(ch, v);
    if (hit) {
      const src = ch.html ? plainHTML(hit.text) : hit.text.replace(/\s+/g, " ");
      const en = src.slice(0, 600) + (src.length > 600 ? "…" : "");
      let ko = ""; if (!ch.html && store.get("commAutoKo", true)) { try { ko = await translateKo(en); } catch {} }
      md += `- **${name}** (${BOOKS[b-1][1]} ${c}:${hit.from}) ${ko ? ko + "\n  - (기계 번역 · 원문) " + en : en}\n`;
    } else md += `- ${name}: 이 본문 주석 없음\n`;
  } catch { md += `- (인터넷 연결 시 주석이 들어갑니다)\n`; }
  md += `- 내 해석과 다른 점: \n`;
  // 노트
  const mine = keys.map(k => state.notes.get(k) && `- **${refStr(...fromKey(k))}** ${state.notes.get(k).text.replace(/\n/g, "\n  ")}`).filter(Boolean);
  if (mine.length) md += `\n## ${n0 + 1}. 내 노트\n\n${mine.join("\n")}\n`;
  md += `\n## ${n0 + (mine.length ? 2 : 1)}. 묵상과 적용\n\n- 한 문장 요약: \n- 성인: \n- 중등부: \n- 유학생(쉬운 한국어): \n`;
  md += `\n---\n원어: STEPBible.org (CC BY 4.0) · 70인역: Swete (CC BY-SA 4.0) · 관주: OpenBible.info · 주석: Free Use Bible API\n`;
  return { md, name: `${ref.replace(/[:\s]/g, (m) => m === ":" ? "_" : " ")} 원어연구.md` };
}
async function showStudy(keys) {
  openSheet("본문 연구 노트", `<p class="small">만드는 중…</p>`, { full: true });
  const { md, name } = await buildStudy(keys);
  state.studyMd = { md, name };
  state.studyKeys = [...keys].sort((a, b) => a - b).slice(0, 15);
  $("#sheetTitle").textContent = name.replace(/\.md$/, "");
  $("#sheetBody").innerHTML = `<div class="actions"><button class="btn" type="button" data-act="studyShare">말씀서재로 보내기 (.md)</button><button class="btn ghost" type="button" data-act="studyCopy">마크다운 복사</button><button class="btn ghost" type="button" data-act="outlineNew">✎ 설교 개요 만들기</button></div>
    <p class="hint">옵시디언 말씀서재 폴더에 저장하거나, 복사해서 새 노트에 붙여넣으세요. 빈 칸(대응어·적용)은 직접 채우시면 됩니다.</p>
    ${slogFormHTML(state.studyKeys)}
    <pre class="md-prev">${esc(md)}</pre>`;
}
async function shareFile(md, name, type = "text/markdown") {
  const file = new File([md], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("다운로드 폴더에 저장했습니다");
}


// ---------- 설교·공과 사용 기록 (본문별로 언제, 어디에 썼는지) ----------
const SLOG_USES = ["설교", "중등부 공과", "성경공부", "개인 묵상", "기타"];
const slogSpan = e => [e.from, e.to];
const slogHits = (lo, hi) => state.slog.filter(e => e.from <= hi && e.to >= lo);
const slogFor = (b, c) => slogHits(refKey(b, c, 0), refKey(b, c, 999));
function slogFormHTML(keys) {
  const lo = keys[0], hi = keys[keys.length - 1], prev = slogHits(lo, hi).sort((a, b) => b.date.localeCompare(a.date));
  const last = store.get("slogUse", "설교");
  return `<div class="card slog-form"><h3>사용 기록 남기기 <span class="small">${esc(refRange(keys))}</span></h3>
    <div class="slog-grid">
      <label class="field"><span class="small">날짜</span><input type="date" id="slogDate" value="${today()}"></label>
      <label class="field"><span class="small">용도</span><select id="slogUse">${SLOG_USES.map(u => `<option${u === last ? " selected" : ""}>${u}</option>`).join("")}</select></label>
    </div>
    <label class="field"><span class="small">제목 · 장소 (선택)</span><input type="text" id="slogMemo" placeholder="예: 주일 오후 · 믿음의 첫걸음" autocomplete="off"></label>
    <div class="actions"><button class="btn" type="button" data-act="slogSave">기록 저장</button></div>
    ${prev.length ? `<p class="small">이 본문은 전에 ${prev.length}번 썼습니다: ${prev.slice(0, 3).map(e => `${esc(e.date)} ${esc(e.use)}${e.memo ? " (" + esc(e.memo) + ")" : ""}`).join(" · ")}${prev.length > 3 ? " …" : ""}</p>` : `<p class="small">이 본문으로 남긴 기록이 아직 없습니다.</p>`}</div>`;
}
async function saveSlog() {
  const keys = state.studyKeys; if (!keys || !keys.length) return;
  const date = $("#slogDate").value || today(), use = $("#slogUse").value, memo = $("#slogMemo").value.trim();
  const e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), from: keys[0], to: keys[keys.length - 1], ref: refRange(keys), date, use, memo, at: Date.now() };
  state.slog.push(e); await idb.put("meta", "slog", state.slog); store.set("slogUse", use);
  toast(`${e.ref} · ${use} 기록을 저장했습니다`);
  const box = $(".slog-form"); if (box) box.outerHTML = slogFormHTML(keys);
  if (state.mode === "chapter") drawList();
}
// 기록 화면: 전체 · 용도별 · 한 장(章)만
async function showSlog(f = {}) {
  OUTLINES_CACHE = (await idb.get("meta", "outlines")) || {};
  let list = state.slog.slice();
  if (f.b) list = f.c ? slogFor(f.b, f.c) : list.filter(e => fromKey(e.from)[0] <= f.b && fromKey(e.to)[0] >= f.b);
  if (f.use) list = list.filter(e => e.use === f.use);
  list.sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  const all = state.slog;
  const byUse = SLOG_USES.map(u => [u, all.filter(e => e.use === u).length]).filter(x => x[1]);
  const byBook = new Map(); for (const e of all) { const b = fromKey(e.from)[0]; byBook.set(b, (byBook.get(b) || 0) + 1); }
  const top = [...byBook.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8), max = top.length ? top[0][1] : 1;
  const ff = o => esc(JSON.stringify(o));
  let h = "";
  const outs = Object.values(OUTLINES_CACHE || {}).sort((a, b) => b.updated - a.updated);
  if (outs.length && !f.b && !f.use) h += `<div class="card"><h3>설교 개요 ${outs.length}개</h3><div class="list">${outs.slice(0, 8).map(o => `<button class="item" type="button" data-outline="${esc(o.id)}"><span class="ref">${esc(o.ref)} <small class="small">${new Date(o.updated).toLocaleDateString("ko-KR")}</small></span><span class="txt">${esc(o.title || "(제목 없음)")}</span></button>`).join("")}</div></div>`;
  if (!all.length) h += `<p class="hint">아직 기록이 없습니다. 절 아래 <b>연구</b>를 눌러 본문 연구 노트를 연 뒤, <b>사용 기록 남기기</b>에서 날짜와 용도를 저장하세요. 같은 본문을 또 설교하려 할 때 언제 썼는지 바로 보입니다.</p>`;
  else {
    h += `<div class="chips"><button class="chip" type="button" data-slogf="" aria-pressed="${!f.use && !f.b}">전체 ${all.length}</button>${byUse.map(([u, n]) => `<button class="chip" type="button" data-slogf="${ff({ use: u })}" aria-pressed="${f.use === u}">${esc(u)} ${n}</button>`).join("")}</div>`;
    if (!f.b && !f.use) h += `<div class="card"><h3>많이 쓴 책</h3><div class="bars">${top.map(([b, n]) => `<button class="bar-row" type="button" data-slogf="${ff({ b })}"><span class="bl">${esc(BOOKS[b-1][1])}</span><span class="bt"><span style="width:${Math.max(6, n / max * 100)}%"></span></span><span class="bn">${n}</span></button>`).join("")}</div></div>`;
    if (f.b) h += `<p class="small">${esc(BOOKS[f.b-1][0])}${f.c ? " " + f.c + "장" : ""}에서 쓴 기록 ${list.length}개 · <button class="linklike" type="button" data-slogf="">전체 보기</button></p>`;
    h += `<div class="list">${list.map(e => { const [b, c, v] = fromKey(e.from); return `<div class="slog-item"><button class="item" type="button" data-go="${b}.${c}.${v}"><span class="ref">${esc(e.ref)} <small class="small">${esc(e.date)} · ${esc(e.use)}</small></span>${e.memo ? `<span class="txt">${esc(e.memo)}</span>` : ""}</button><button class="linklike small" type="button" data-slogdel="${esc(e.id)}">지우기</button></div>`; }).join("")}</div>`;
  }
  openSheet(f.b && f.c ? `사용 기록 · ${BOOKS[f.b-1][1]} ${f.c}장` : "설교·공과 기록", h, { full: true });
}

// ---------- 백업·복원 (노트·북마크·필사·읽기표·설정. 한글 성경 본문은 넣지 않음) ----------
const BK_KEYS = ["cards", "vcards", "ttsLoop", "cmps", "split", "planId", "cardStyle", "cardSize", "cardProg", "deck", "copyDone", "planDone", "qhist", "chist", "comm", "fs", "theme", "gloss", "kor", "allOrig", "allEn", "ttsRate"];
async function makeBackup() {
  const notes = (await idb.all("notes")).map(([k, v]) => [k, v]);
  const prefs = {}; for (const k of BK_KEYS) { const v = store.get(k, undefined); if (v !== undefined) prefs[k] = v; }
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^wb\.plan(Done|Start):/.test(k)) prefs[k.slice(3)] = store.get(k.slice(3)); } } catch {}
  return { app: "원어서재", version: 1, at: new Date().toISOString(), notes, marks: [...state.marks], hls: state.hls, slog: state.slog, outlines: (await idb.get("meta", "outlines")) || {}, prefs };
}
async function exportBackup() {
  const data = await makeBackup();
  const name = `원어서재-백업-${today()}.json`;
  await shareFile(JSON.stringify(data, null, 1), name, "application/json");
  store.set("lastBackup", Date.now());
  const el = $("#bkInfo"); if (el) el.textContent = backupInfo();
}
function backupInfo() {
  const t = store.get("lastBackup", 0);
  return t ? `마지막 백업: ${new Date(t).toLocaleDateString("ko-KR")}` : "아직 백업한 적이 없습니다.";
}
async function importBackup(file) {
  const msg = $("#bkMsg");
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== "원어서재" || !Array.isArray(data.notes)) throw new Error("원어서재 백업 파일이 아닙니다.");
    let added = 0, updated = 0, kept = 0;
    for (const [k, n] of data.notes) {
      const key = +k, cur = state.notes.get(key);
      if (!cur) { await idb.put("notes", key, n); state.notes.set(key, n); added++; }
      else if ((n.updated || 0) > (cur.updated || 0)) { await idb.put("notes", key, n); state.notes.set(key, n); updated++; }
      else kept++;
    }
    for (const m of data.marks || []) state.marks.add(+m);
    await idb.put("meta", "marks", [...state.marks]);
    if (data.hls) { for (const [k, c] of Object.entries(data.hls)) if (!state.hls[k]) state.hls[k] = c; await idb.put("meta", "hls", state.hls); }
    if (data.outlines) { const cur = (await idb.get("meta", "outlines")) || {}; for (const [k, o] of Object.entries(data.outlines)) if (!cur[k] || (o.updated || 0) > (cur[k].updated || 0)) cur[k] = o; await idb.put("meta", "outlines", cur); }
    if (Array.isArray(data.slog)) { const ids = new Set(state.slog.map(e => e.id)); for (const e of data.slog) if (!ids.has(e.id)) state.slog.push(e); await idb.put("meta", "slog", state.slog); }
    const p = data.prefs || {};
    for (const k of ["copyDone", "planDone", ...Object.keys(p).filter(k => k.startsWith("planDone:"))]) if (Array.isArray(p[k])) store.set(k, [...new Set([...store.get(k, []), ...p[k]])]);
    for (const k of Object.keys(p).filter(k => k.startsWith("planStart:"))) if (!store.get(k, "")) store.set(k, p[k]);
    if (Array.isArray(p.vcards)) store.set("vcards", [...new Set([...myVCards(), ...p.vcards.map(Number)])]);
    if (Array.isArray(p.cards)) { const cur = myCards(); for (const c of p.cards) if (!cur.some(x => x.s === c.s)) cur.push(c); store.set("cards", cur); }
    if (p.cardProg) { const cur = cardProg(); for (const [k, v] of Object.entries(p.cardProg)) if (!cur[k] || (v.box || 0) > (cur[k].box || 0)) cur[k] = v; store.set("cardProg", cur); }
    for (const k of ["comm", "fs", "theme", "gloss", "kor", "ttsRate"]) if (p[k] !== undefined && store.get(k, undefined) === undefined) store.set(k, p[k]);
    msg.textContent = `불러왔습니다: 노트 새로 ${added}개, 더 최신으로 바꿈 ${updated}개, 그대로 둠 ${kept}개 · 북마크 ${data.marks ? data.marks.length : 0}개`;
    toast("백업을 불러왔습니다"); markTools();
  } catch (e) { msg.textContent = "불러오지 못했습니다: " + e.message; }
}
const backupCard = () => `<div class="card"><h3>백업 · 복원</h3>
  <p class="hint">노트, 북마크, 형광펜, 설교·공과 기록, 암송 카드, 필사·읽기표 기록, 설정을 파일 하나로 저장합니다. 휴대폰을 바꾸거나 앱 데이터를 지우기 전에 꼭 백업해 두세요. 개역개정 본문은 들어가지 않습니다.</p>
  <p class="small" id="bkInfo">${backupInfo()}</p>
  <div class="actions"><button class="btn" type="button" data-act="backup">백업 파일 만들기</button></div>
  <label class="field"><span class="small">백업 파일에서 불러오기 (지금 있는 노트는 지우지 않고 합칩니다)</span><input type="file" id="bkFile" accept=".json,application/json"></label>
  <p class="small" id="bkMsg"></p></div>`;


// ---------- 인물·지명 사전 (STEPBible TIPNR, CC BY 4.0) ----------
let NAMES = null, NIDX = null, NLEX = null;
async function loadNames() {
  if (!NAMES) [NAMES, NIDX, NLEX] = await Promise.all([getJSON("data/names.json"), getJSON("data/nidx.json"), Promise.all([loadLex("H"), loadLex("G")]).then(([h, g]) => ({ ...h, ...g }))]);
}
const NTYPE = { P: "인물", L: "지명", O: "기타" };
function nameKo(id) {
  const e = NAMES[id]; if (!e) return id.split("@")[0];
  if (e.ko) return e.ko;
  const g = GKO[e.s]; if (g && /[가-힣]/.test(g) && !g.includes("/")) return g;
  const L = NLEX[e.s];
  if (L) return e.s[0] === "H" ? KOR.heb(L[1]) : KOR.grk(L[0]);
  return e.n.replace(/_/g, " ");
}
// 이 절에 나오는 그 이름의 주인공 찾기
function nameAt(strongs, key) {
  for (const s of strongs) {
    const list = NIDX[s]; if (!list) continue;
    const hit = list.find(([, refs]) => refs.includes(key));
    if (hit) return hit[0];
  }
  for (const s of strongs) if (NIDX[s] && NIDX[s].length === 1) return NIDX[s][0][0];
  return null;
}
async function nameCardFor(strongs, key) {
  await loadNames();
  const id = nameAt(strongs, key);
  if (!id) return "";
  const e = NAMES[id];
  return `<div class="card name-card"><h3>${NTYPE[e.t]} 사전</h3>
    <div class="row"><b class="nm">${esc(nameKo(id))}</b><span class="small">${esc(e.n.replace(/_/g, " "))}</span></div>
    <p class="nb">${esc(e.kb || e.b || e.d || "")}</p>
    <div><button class="btn plain" type="button" data-name="${esc(id)}">${NTYPE[e.t]} 자세히 · ${e.r.length}절</button></div></div>`;
}
async function showName(id, push = true) {
  await loadNames();
  const e = NAMES[id]; if (!e) return toast("항목을 찾지 못했습니다");
  const chips = (arr) => (arr || []).map(x => `<button class="chip" type="button" data-name="${esc(x)}">${esc(nameKo(x))}</button>`).join("");
  const fam = [["fa", "부모"], ["sib", "형제자매"], ["sp", "배우자"], ["ch", "자녀"]].filter(([k]) => e[k] && e[k].length);
  const first = e.r[0];
  let h = `<div class="row"><span class="strong">${NTYPE[e.t]}</span><b class="nm big2">${esc(nameKo(id))}</b><span class="small">${esc(e.n.replace(/_/g, " "))}</span></div>`;
  if (e.f && e.f.length) h += `<p class="nm-forms">${e.f.map(f => `<span class="${/[֐-׿]/.test(f) ? "he" : "gr"}">${esc(f)}</span>`).join(" · ")}</p>`;
  if (e.kb) h += `<p class="nb">${esc(e.kb)}</p>`;
  else if (e.b || e.d) h += `<p class="nb">${esc(e.b || e.d)}</p>`;
  if (fam.length || e.tr) {
    h += `<div class="card"><h3>가족 · 관계</h3><dl class="kv">`;
    for (const [k, lab] of fam) h += `<dt>${lab}</dt><dd><div class="chips">${chips(e[k])}</div></dd>`;
    if (e.tr) h += `<dt>지파·민족</dt><dd>${esc(e.tr)}</dd>`;
    h += `</dl></div>`;
  }
  h += `<div class="card"><h3>성경에 나오는 곳 · ${e.r.length}절</h3>
    ${first ? `<p class="small">처음 나오는 곳: <button class="linklike" type="button" data-go="${fromKey(first).join(".")}">${esc(refStr(...fromKey(first)))}</button></p>` : ""}
    <div class="actions"><button class="btn" type="button" data-namerefs="${esc(id)}">모든 구절 보기</button>${e.map ? `<a class="btn ghost" href="${esc(e.map)}" target="_blank" rel="noopener">지도에서 보기</a>` : ""}</div></div>`;
  const en = e.a || e.sh;
  if (en) h += `<div class="card trbox" data-en="${esc(en)}"><h3 class="tr-head">해설</h3><div class="def" id="def">${esc(en)}</div>
    <div class="row">${trBtn()}<button class="linklike" type="button" data-act="moredef">전체 보기</button></div></div>`;
  h += `<p class="small">자료: STEPBible.org TIPNR (CC BY 4.0)</p>`;
  openSheet(`${NTYPE[e.t]} · ${nameKo(id)}`, h, { push, full: true });
}
async function showNameIndex(q = "", t = "") {
  await loadNames();
  const qq = q.trim().toLowerCase();
  let list = Object.keys(NAMES).filter(id => !t || NAMES[id].t === t);
  if (qq) list = list.filter(id => nameKo(id).includes(q.trim()) || NAMES[id].n.toLowerCase().includes(qq));
  list.sort((a, b) => NAMES[b].r.length - NAMES[a].r.length);
  const total = list.length; list = list.slice(0, 120);
  const h = `<form id="nameForm" class="qrow"><input type="search" id="nameQ" value="${esc(q)}" placeholder="이름 찾기: 다윗, 벧엘, Bethel" autocomplete="off" enterkeyhint="search"><button class="qbtn go" type="submit">찾기</button></form>
    <div class="chips"><button class="chip" type="button" data-nt="" aria-pressed="${!t}">전체</button><button class="chip" type="button" data-nt="P" aria-pressed="${t === "P"}">인물</button><button class="chip" type="button" data-nt="L" aria-pressed="${t === "L"}">지명</button></div>
    <p class="small">${total.toLocaleString()}개${total > 120 ? " · 많이 나오는 순으로 120개" : ""}</p>
    <div class="list">${list.map(id => { const e = NAMES[id]; return `<button class="item" type="button" data-name="${esc(id)}"><span class="ref">${esc(nameKo(id))} <small class="small">${esc(e.n.replace(/_/g, " "))} · ${NTYPE[e.t]} · ${e.r.length}절</small></span><span class="txt">${esc(e.kb || e.b || e.d || "")}</span></button>`; }).join("")}</div>`;
  openSheet("인물·지명 사전", h, { full: true });
  state.nameT = t;
}


// ---------- 원어 단어 암송 카드 (간단한 상자식 반복: 모름→1일, 애매→2일, 앎→상자마다 1·3·7·16·35일) ----------
const BOX_DAYS = [0, 1, 3, 7, 16, 35];
const myCards = () => store.get("cards", []);          // [{s, w, ref}]
const myVCards = () => store.get("vcards", []);        // 구절 카드 [refKey] — 진도는 "v"+refKey 로 cardProg에
function addVCard(key) {
  const list = myVCards();
  if (list.includes(key)) return toast("이미 암송 카드에 있습니다");
  list.push(key); store.set("vcards", list);
  toast("구절을 암송 카드에 담았습니다");
}
const cardProg = () => store.get("cardProg", {});      // {s: {box, due}}
function addCard(strong, word, ref) {
  const list = myCards();
  if (list.some(c => c.s === strong)) return toast("이미 카드에 있습니다");
  list.push({ s: strong, w: plainW(word), ref }); store.set("cards", list);
  toast("암송 카드에 담았습니다");
}
async function deckOf(name) {
  if (name === "mine") return myCards().map(c => c.s);
  if (name === "verse") return myVCards().map(k => "v" + k);
  const lang = name === "heb" ? "H" : "G";
  const [lex, conc] = await Promise.all([loadLex(lang), loadConc(lang)]);
  return Object.keys(lex).filter(s => /^[HG]:(V|N-|A)/.test(lex[s][2]) && GKO[s] && /^[HG]\d{4}[A-Z]?$/.test(s))
    .sort((a, b) => (conc[b] || []).length - (conc[a] || []).length).slice(0, 150);
}
const cardState = { deck: "mine", queue: [], i: 0, flipped: false, done: 0 };
async function showCards(deck) {
  cardState.deck = deck || store.get("deck", myCards().length ? "mine" : "heb");
  store.set("deck", cardState.deck);
  const all = await deckOf(cardState.deck);
  const prog = cardProg(), now = Date.now();
  const due = all.filter(s => !prog[s] || prog[s].due <= now);
  const fresh = due.filter(s => !prog[s]), review = due.filter(s => prog[s]);
  cardState.queue = [...review, ...fresh.slice(0, 20)]; // 새 카드는 하루 20장까지
  cardState.i = 0; cardState.flipped = false; cardState.done = 0;
  const learned = all.filter(s => prog[s] && prog[s].box >= 3).length;
  const head = `<div class="chips"><button class="chip" type="button" data-deck="mine" aria-pressed="${cardState.deck === "mine"}">내 카드 ${myCards().length}</button><button class="chip" type="button" data-deck="verse" aria-pressed="${cardState.deck === "verse"}">구절 ${myVCards().length}</button><button class="chip" type="button" data-deck="heb" aria-pressed="${cardState.deck === "heb"}">히브리어 150</button><button class="chip" type="button" data-deck="grk" aria-pressed="${cardState.deck === "grk"}">헬라어 150</button></div>
    <p class="small">오늘 ${cardState.queue.length}장 · 익힌 ${cardState.deck === "verse" ? "구절" : "단어"} ${learned}/${all.length}</p><div id="cardBox"></div>`;
  openSheet("암송 카드", head, { full: true });
  drawCard();
}
async function drawCard() {
  const box = $("#cardBox"); if (!box) return;
  if (cardState.deck === "mine" && !myCards().length) { box.innerHTML = `<p class="hint">아직 담은 카드가 없습니다. 원어 단어를 누른 뒤 <b>카드에 담기</b>를 누르거나, 위에서 히브리어·헬라어 150을 골라 보세요.</p>`; return; }
  if (cardState.deck === "verse" && !myVCards().length) { box.innerHTML = `<p class="hint">아직 담은 구절이 없습니다. 외우고 싶은 절 아래 <b>⚑</b>를 누른 뒤 <b>암송 카드에 담기</b>를 누르세요.</p>`; return; }
  const s = cardState.queue[cardState.i];
  if (s && s[0] === "v") return drawVerseCard(box, s);
  if (!s) { box.innerHTML = `<div class="flash done"><p class="nm">오늘 분량을 마쳤습니다</p><p class="small">${cardState.done}장 복습 · 다음 카드는 정해진 날에 다시 나옵니다.</p></div>`; return; }
  const lang = s[0];
  const [lex, conc] = await Promise.all([loadLex(lang), loadConc(lang).catch(() => ({}))]);
  const L = lex[s] || [s, "", "", "", ""];
  const pron = lang === "H" ? KOR.heb(L[1]) : KOR.grk(L[0]);
  const mine = myCards().find(c => c.s === s);
  const ex = (conc[s] || [])[0];
  const pos = (L[2] || "").includes("V") ? "동사" : (L[2] || "").includes("A") ? "형용사" : "명사";
  box.innerHTML = `<button class="flash" type="button" data-act="flip" aria-label="카드 뒤집기">
      <span class="small">${cardState.i + 1} / ${cardState.queue.length}</span>
      <span class="fw ${lang === "H" ? "he" : "gr"}">${esc(L[0])}</span>
      ${cardState.flipped ? `<span class="fk">${esc(pron)}</span>
        <span class="fm">${esc(GKO[s] || L[3])}</span>
        <span class="small">${pos} · ${esc(s)} · 성경 ${(conc[s] || []).length}절</span>
        ${mine && mine.ref ? `<span class="small">담은 곳: ${esc(mine.ref)} ${esc(mine.w || "")}</span>` : ex ? `<span class="small">예: ${esc(refStr(...fromKey(ex)))}</span>` : ""}`
      : `<span class="small">눌러서 뜻 보기</span>`}
    </button>
    ${cardState.flipped ? `<div class="grade"><button class="btn plain" type="button" data-grade="0">모름</button><button class="btn plain" type="button" data-grade="1">애매</button><button class="btn" type="button" data-grade="2">앎</button></div>
      <div class="row"><button class="linklike" type="button" data-lex="${esc(s)}">사전 보기</button>${cardState.deck === "mine" ? `<button class="linklike" type="button" data-uncard="${esc(s)}">카드에서 빼기</button>` : `<button class="linklike" type="button" data-addcard="${esc(s)}">내 카드에 담기</button>`}</div>` : ""}`;
}
// 구절 카드: 앞면 = 장절과 첫 두 어절, 뒷면 = 본문 전체
async function drawVerseCard(box, s) {
  const key = +s.slice(1), [b, c, v] = fromKey(key);
  const k = await korText(b, c, v);
  let text = k ? k.x : ""; if (!text) { try { text = (await loadEn(b))[c][v] || ""; } catch {} }
  const hint = text.split(/\s+/).slice(0, 2).join(" ");
  box.innerHTML = `<button class="flash" type="button" data-act="flip" aria-label="카드 뒤집기">
      <span class="small">${cardState.i + 1} / ${cardState.queue.length}</span>
      <span class="fw vref-big">${esc(refStr(b, c, v))}</span>
      ${cardState.flipped ? `<span class="fv">${esc(text)}</span>` : `<span class="fhint">${esc(hint)} …</span><span class="small">입으로 외워 본 뒤 눌러서 확인</span>`}
    </button>
    ${cardState.flipped ? `<div class="grade"><button class="btn plain" type="button" data-grade="0">모름</button><button class="btn plain" type="button" data-grade="1">애매</button><button class="btn" type="button" data-grade="2">앎</button></div>
      <div class="row"><button class="linklike" type="button" data-go="${b}.${c}.${v}">본문 보기</button><button class="linklike" type="button" data-unvcard="${key}">카드에서 빼기</button></div>` : ""}`;
}
function gradeCard(g) {
  const s = cardState.queue[cardState.i]; if (!s) return;
  const prog = cardProg(); const p = prog[s] || { box: 0 };
  p.box = g === 0 ? 1 : g === 1 ? Math.max(1, p.box) : Math.min(5, p.box + 1);
  p.due = Date.now() + (g === 0 ? 0.5 : g === 1 ? 1 : BOX_DAYS[p.box]) * 86400000 - 3600000;
  prog[s] = p; store.set("cardProg", prog);
  if (g === 0) cardState.queue.push(s); // 모르는 카드는 오늘 한 번 더
  cardState.i++; cardState.flipped = false; cardState.done++;
  drawCard();
}


// ---------- 원어로 찾기: 스트롱 번호 · 히브리어/헬라어 · 한글 발음 · 한국어/영어 뜻 ----------
let OIDX = null;
const stripMarks = t => String(t || "").normalize("NFD").replace(/[֑-ׇ̀-ͯ]/g, "").replace(/ς/g, "σ").toLowerCase().trim();
async function oIndex() {
  if (OIDX) return OIDX;
  const [lh, lg, ch, cg] = await Promise.all([loadLex("H"), loadLex("G"), loadConc("H").catch(() => ({})), loadConc("G").catch(() => ({}))]);
  OIDX = [];
  for (const [lex, conc, lang] of [[lh, ch, "H"], [lg, cg, "G"]]) {
    for (const [s, L] of Object.entries(lex)) {
      if (!/^[HG]\d{4}[A-Z]?$/.test(s) || /^H9\d{3}/.test(s)) continue;
      const pron = lang === "H" ? KOR.heb(L[1]) : KOR.grk(L[0]);
      OIDX.push({ s, L, lang, n: (conc[s] || []).length, lem: stripMarks(L[0]), pron: pron.replace(/\s/g, ""), ko: GKO[s] || "", en: (L[3] || "").toLowerCase() });
    }
  }
  return OIDX;
}
async function oSearch(q) {
  q = q.trim(); if (!q) return [];
  const idx = await oIndex();
  const sq = stripMarks(q), kq = q.replace(/\s/g, "");
  let kind, hit;
  if (/^[HGhg]\s*\d+/.test(q)) {
    kind = "스트롱 번호";
    const m = q.toUpperCase().replace(/\s/g, "").match(/^([HG])(\d+)([A-Z]?)$/);
    const pre = m ? m[1] + m[2].padStart(4, "0") + (m[3] || "") : q.toUpperCase();
    hit = idx.filter(e => e.s.startsWith(pre));
  } else if (/[֐-׿Ͱ-Ͽἀ-῿]/.test(q)) {
    kind = "원어";
    hit = idx.filter(e => e.lem.includes(sq)).map(e => ({ ...e, sc: e.lem === sq ? 2 : e.lem.startsWith(sq) ? 1 : 0 }));
  } else if (/[가-힣]/.test(q)) {
    kind = "한글 발음·뜻";
    hit = idx.filter(e => e.pron.includes(kq) || e.ko.includes(q)).map(e => ({ ...e, sc: (e.pron === kq ? 3 : 0) + (e.ko.split("/").includes(q) ? 3 : 0) + (e.pron.startsWith(kq) ? 1 : 0) + (e.ko.includes(q) ? 1 : 0) }));
  } else {
    kind = "영어 뜻";
    const lq = q.toLowerCase();
    hit = idx.filter(e => e.en.includes(lq)).map(e => ({ ...e, sc: e.en === lq || e.en.split(/[:/]/).map(x => x.trim()).includes(lq) ? 2 : 0 }));
  }
  hit.sort((a, b) => ((b.sc || 0) - (a.sc || 0)) || (b.n - a.n));
  return { kind, list: hit.slice(0, 80), total: hit.length };
}
async function showOSearch(q = "") {
  const h = `<form id="oForm" class="qrow"><input type="search" id="oQ" value="${esc(q)}" placeholder="H2617 · חסד · ἀγάπη · 헤세드 · 인애 · mercy" autocomplete="off" enterkeyhint="search"><button class="qbtn go" type="submit">찾기</button></form>
    <p class="hint">스트롱 번호, 히브리어·헬라어(모음 부호 없이도 됨), 한글 발음, 한국어 뜻, 영어 뜻으로 찾습니다.</p><div class="list" id="oRes"></div>`;
  openSheet("원어로 찾기", h, { full: true });
  if (q) runOSearch(q); else setTimeout(() => $("#oQ")?.focus(), 50);
}
async function runOSearch(q) {
  const out = $("#oRes"); if (!out) return;
  out.innerHTML = `<p class="small">찾는 중…</p>`;
  const r = await oSearch(q);
  if (!r.list || !r.list.length) { out.innerHTML = `<p class="hint">찾지 못했습니다. 다른 표기로 써 보세요.</p>`; return; }
  out.innerHTML = `<p class="small">${esc(r.kind)} 검색 · ${r.total}개${r.total > 80 ? " · 많이 쓰인 순 80개" : ""}</p>` + r.list.map(e =>
    `<button class="item" type="button" data-lex="${esc(e.s)}"><span class="ref"><span class="${e.lang === "H" ? "he" : "gr"} olem">${esc(e.L[0])}</span> ${esc(KOR && (e.lang === "H" ? KOR.heb(e.L[1]) : KOR.grk(e.L[0])))} <small class="small">${esc(e.s)} · ${e.n}절</small></span><span class="txt">${esc(e.ko || e.L[3])}${e.ko ? ` <small class="small">${esc(e.L[3])}</small>` : ""}</span></button>`).join("");
}

// ---------- 한국어 약식 분해 (예: 동사-칼-완-3남단, 명사.여단여) ----------
const SHORT = [
  [/^칼/, "칼"], [/^니팔/, "닢"], [/^피엘/, "피"], [/^푸알/, "푸"], [/^히필/, "힢"], [/^호팔/, "홒"], [/^히트파엘/, "힡"],
  [/^와우 연속 미완료/, "와미"], [/^와우 연속 완료/, "와완"], [/^미완료/, "미완"], [/^완료/, "완"], [/^과거완료/, "과완"],
  [/^제2 부정과거|^부정과거/, "부과"], [/^현재/, "현"], [/^미래|^제2 미래/, "미"], [/^제2 완료/, "완"],
  [/^명령/, "명"], [/^부정사/, "부정사"], [/^수동 분사/, "수분"], [/^분사/, "분"], [/^직설법/, "직"], [/^가정법/, "가"], [/^희구법/, "희"],
  [/^능동/, "능"], [/^중간 또는 수동/, "중수"], [/^중간/, "중"], [/^수동/, "수"],
  [/^(\d)인칭/, "$1"], [/^남성/, "남"], [/^여성/, "여"], [/^중성/, "중"], [/^남·여/, "공"],
  [/^단수/, "단"], [/^복수/, "복"], [/^쌍수/, "쌍"], [/^연계형/, "연"],
  [/^주격/, "주"], [/^속격/, "속"], [/^여격/, "여"], [/^대격/, "대"], [/^호격/, "호"]
];
const POS_SHORT = { "접속사": "접속", "정관사": "관", "전치사": "전치사", "인칭 대명사": "인대", "접미 대명사": "접미", "목적격 표지(에트)": "목표", "부정 불변사": "부정", "관계 대명사": "관대", "지시 대명사": "지대" };
function kparse(code, morph) {
  if (!code) return "";
  return code.split("/").map(c => {
    const rows = morph[c]; if (!rows) return "";
    let pos = "";
    const bits = [];      // 어간·형태·시제 등은 따로, 인칭·성·수·격은 붙여 쓴다
    let pgn = "";
    for (const [k, v] of rows) {
      if (k === "품사") { pos = POS_SHORT[v] || v; continue; }
      if (k === "형태" && /보통|고유|칭호|한정|정관사/.test(v)) continue;
      if (k === "상태" && v.startsWith("절대")) continue;
      if (k === "고유명사" || k === "원어" || k === "참고") continue;
      const hit = SHORT.find(([re]) => re.test(v)); if (!hit) continue;
      const sv = v.replace(hit[0], hit[1]).replace(/[\s(].*$/, "");
      if (/^(인칭|성|수|격|상태)$/.test(k)) pgn += sv; else bits.push(sv);
    }
    const greek = !/^[HA]/.test(c);
    if (greek) return pos + (bits.join("") + pgn ? "." + bits.join("") + pgn : "");
    const tail = [...bits, pgn].filter(Boolean).join("-");
    return pos + (tail ? "-" + tail : "");
  }).filter(Boolean).join(" | ");
}

// ---------- 인터리니어 ----------
async function interHTML(b, c, v) {
  const lang = isOT(b) ? "he" : "gr";
  const [morph, lexG] = await Promise.all([loadMorph(), loadLex("G")]);
  let h = "";
  let ws = null;
  try { const o = await loadBook(b); ws = o[c] && o[c][v]; } catch {}
  if (ws && ws.length) {
    h += `<div class="ilin ${lang}" ${lang === "he" ? 'dir="rtl"' : ""}>`;
    for (const w of ws) {
      const i = state.words.push({ w, b, c, v }) - 1;
      h += `<button class="ib${w[6] === 2 ? " var" : ""}" type="button" data-w="${i}"><span class="ig">${esc(koOr(koWord(w, b), w[2]))}</span><span class="iw">${esc(w[0])}</span><span class="it">${esc(w[1])}</span><span class="ikp">${esc(korOf(w, b))}</span><span class="im">${esc(w[4])}</span><span class="ik">${esc(kparse(w[4], morph))}</span></button>`;
    }
    h += `</div>`;
  } else h += `<p class="small">원문이 연결되지 않은 절입니다.</p>`;
  if (lang === "he") {
    let lx = null;
    try { const L = await loadLxx(b); lx = L[c] && L[c][v]; } catch {}
    if (lx && lx.length) {
      h += `<p class="lxx-h">70인역 (Swete)</p><div class="ilin lx">`;
      for (const x of lx) {
        const i = state.words.push({ lxx: x, b, c, v }) - 1;
        const L = x[1] ? lexG[x[1]] : null;
        h += `<button class="ib" type="button" data-w="${i}"><span class="ig">${esc(x[1] ? koOr(GKO[x[1]], L ? L[3] : "") : "")}</span><span class="iw">${esc(x[0])}</span><span class="it">${esc(L ? L[0] : "")}</span><span class="ikp">${esc(KOR.grk(x[0]))}</span><span class="im">${esc(x[2] || "")}</span><span class="ik">${esc(kparse(x[2], morph))}</span></button>`;
      }
      h += `</div>`;
    }
  }
  return h;
}

// 70인역 단어 상세
async function showLxxWord(i) {
  const { lxx, b, c, v } = state.words[i];
  const [surf, strong, mcode] = lxx;
  const [lexG, morph, concG] = await Promise.all([loadLex("G"), loadMorph(), loadConc("G").catch(() => ({}))]);
  let h = `<div class="big gr">${esc(surf)}</div><dl class="kv"><dt>한글 발음</dt><dd class="kor">${esc(KOR.grk(surf))}</dd><dt>본문</dt><dd>${esc(refStr(b, c, v))} (70인역)</dd></dl>`;
  if (!strong) {
    h += `<p class="hint">신약에 같은 형태가 없어 분해를 붙이지 못한 단어입니다.</p>`;
  } else {
    h += mcode ? `<p class="tip small"><b>추정</b> 신약에 같은 형태로 나오는 단어의 분해를 붙였습니다. 70인역 문맥에서는 다를 수 있습니다.</p>`
      : `<p class="tip small"><b>추정</b> 어간으로 사전 표제어만 연결했습니다. 문법 분해는 없습니다.</p>`;
    const rows = morph[mcode];
    if (rows) h += `<div class="card"><h3>문법 정보 <span class="small">${esc(mcode)}</span></h3><dl class="kv">${rows.map(([k, val]) => `<dt>${esc(k)}</dt><dd>${esc(val)}</dd>`).join("")}</dl></div>`;
    h += lexCard(lexG, strong, "G", concG);
    h += `<div class="actions"><button class="btn" type="button" data-conc="${esc(strong)}">신약 용례 ${(concG[strong] || []).length}곳 보기</button></div>`;
  }
  openSheet(`${refStr(b, c, v)} · ${plainW(surf)}`, h);
}

// ---------- TTS 패드 ----------
let ttsPaused = false;
function ttsPlay() {
  if (ttsPaused && speechSynthesis.paused) { speechSynthesis.resume(); ttsPaused = false; return; }
  const first = document.querySelector(".verse.hl")?.dataset.k;
  const keys = state.list.map(r => refKey(...r));
  speakKeys(first ? keys.filter(k => k >= +first) : keys);
}

// ---------- 필사 패드 ----------
function copyDone() { return new Set(store.get("copyDone", [])); }
function copyHTML(key, text) {
  const done = copyDone().has(key);
  return `<div class="copybox${done ? " ok" : ""}"><div class="ghost">${esc(text)}</div>
    <textarea class="copyin" data-k="${key}" rows="2" placeholder="여기에 따라 쓰세요" spellcheck="false">${done ? esc(text) : ""}</textarea>
    <p class="small copymsg">${done ? "필사 완료" : ""}</p></div>`;
}
function checkCopy(ta) {
  const key = +ta.dataset.k;
  const art = ta.closest(".verse"); const target = art.querySelector(".ghost").textContent;
  const typed = ta.value;
  const norm = s => s.replace(/\s+/g, " ").trim();
  let ok = 0; while (ok < typed.length && typed[ok] === target[ok]) ok++;
  const msg = art.querySelector(".copymsg");
  if (norm(typed) === norm(target)) {
    const d = copyDone(); d.add(key); store.set("copyDone", [...d]);
    art.querySelector(".copybox").classList.add("ok"); msg.textContent = "필사 완료";
  } else if (ok < typed.length) msg.textContent = `${ok + 1}번째 글자부터 본문과 다릅니다`;
  else msg.textContent = `${Math.round(typed.length / Math.max(1, target.length) * 100)}%`;
}

// ---------- 연간 읽기표 ----------
function dayLabel(chs) {
  const [b1, c1] = chs[0], [b2, c2] = chs[chs.length - 1];
  return b1 === b2 ? `${BOOKS[b1-1][1]} ${c1}${c2 !== c1 ? "-" + c2 : ""}` : `${BOOKS[b1-1][1]} ${c1} - ${BOOKS[b2-1][1]} ${c2}`;
}
function todayIndex() {
  const now = new Date(); const start = new Date(now.getFullYear(), 0, 1);
  return Math.min(364, Math.floor((now - start) / 86400000));
}
// 읽기표 종류: 흐름(책 묶음)마다 같은 날수로 절 수에 맞춰 나눈다
const PLANS = [
  { id: "year", name: "성경 1년", note: "1월 1일 시작 · 하루 약 85절", streams: [[1, 66]], days: 365, fixed: true },
  { id: "otnt", name: "구약·신약 함께 1년", note: "매일 구약과 신약을 한 분량씩", streams: [[1, 39], [40, 66]], days: 365 },
  { id: "bible2", name: "성경 2년", note: "하루 약 43절, 천천히", streams: [[1, 66]], days: 730 },
  { id: "nt90", name: "신약 90일", note: "하루 약 88절", streams: [[40, 66]], days: 90 },
  { id: "gos30", name: "사복음서 30일", note: "마태·마가·누가·요한", streams: [[40, 43]], days: 30 },
  { id: "pspr", name: "시편·잠언 한 달", note: "매일 잠언 1장과 시편 약 5편", streams: [[20, 20], [19, 19]], days: 31 }
];
const PLAN_CACHE = new Map();
const curPlanId = () => { const id = store.get("planId", "year"); return PLANS.some(p => p.id === id) ? id : "year"; };
const planOf = id => PLANS.find(p => p.id === id);
const planDoneKey = id => id === "year" ? "planDone" : "planDone:" + id;
function chunkChs(chs, n) {
  if (chs.length === n) return chs.map(ch => [ch]); // 잠언 31장 → 하루 1장
  if (chs.length < n) {
    // 장이 날보다 적으면(예: 신약 260장을 365일에) 장 가운데 지점이 걸리는 날에 배정해 빈 날을 고르게 섞음
    const total = chs.reduce((a, x) => a + x[2], 0), days = Array.from({ length: n }, () => []); let acc = 0;
    for (const ch of chs) { days[Math.min(n - 1, Math.floor((acc + ch[2] / 2) / total * n))].push(ch); acc += ch[2]; }
    return days;
  }
  const total = chs.reduce((a, x) => a + x[2], 0), days = []; let acc = 0, cur = [];
  for (const ch of chs) {
    cur.push(ch); acc += ch[2];
    if (acc >= total * (days.length + 1) / n && days.length < n - 1) { days.push(cur); cur = []; }
  }
  if (cur.length) days.push(cur);
  while (days.length < n) days.push([]);
  return days;
}
async function buildPlan(id = "year") {
  if (PLAN_CACHE.has(id)) return PLAN_CACHE.get(id);
  const vc = await getJSON("data/vcount.json"), p = planOf(id);
  const streams = p.streams.map(([b1, b2]) => { const chs = []; for (let b = b1; b <= b2; b++) vc[b-1].forEach((n, ci) => chs.push([b, ci + 1, n])); return chunkChs(chs, p.days); });
  // 하루 = 흐름별 조각들 [[b,c,n]...] 의 배열
  const days = Array.from({ length: p.days }, (_, i) => streams.map(s => s[i]).filter(x => x.length));
  PLAN_CACHE.set(id, days);
  return days;
}
const dayParts = parts => parts.map(dayLabel).join(" · ");
const planStart = id => { if (id === "year") return new Date(new Date().getFullYear(), 0, 1); let s = store.get("planStart:" + id, ""); if (!s) { s = today(); store.set("planStart:" + id, s); } const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
function planIndex(id) { if (id === "year") return todayIndex(); const t = new Date(); t.setHours(0, 0, 0, 0); return Math.floor((t - planStart(id)) / 86400000); }
async function showPlan() {
  const id = curPlanId(), p = planOf(id);
  const days = await buildPlan(id);
  const done = new Set(store.get(planDoneKey(id), []));
  const ti = planIndex(id), start = planStart(id);
  const reader = $("#reader");
  $("#locText").textContent = "읽기표";
  $("#info").innerHTML = `${esc(p.name)} · ${done.size}/${p.days}일 읽음 · ${ti < 0 ? "아직 시작 전" : ti >= p.days ? "기간이 끝났습니다" : `오늘은 <b>${ti + 1}일째</b>`}`;
  let h = `<div class="chips plan-chips">${PLANS.map(x => `<button class="chip" type="button" data-plan="${x.id}" aria-pressed="${x.id === id}">${esc(x.name)}</button>`).join("")}</div>`;
  if (!p.fixed) h += `<div class="plan-start"><label class="small" for="planStart">시작일</label><input type="date" id="planStart" value="${store.get("planStart:" + id, today())}"><button class="btn plain" type="button" data-act="planStartSave">바꾸기</button></div>`;
  h += `<div class="headband"><span>${esc(p.note)}</span><span>${Math.round(done.size / p.days * 100)}%</span></div><div class="plan">`;
  days.forEach((parts, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    h += `<div class="pday${i === ti ? " today" : ""}${done.has(i) ? " done" : ""}" id="pd${i}">
      <button class="pchk" type="button" data-pchk="${i}" aria-pressed="${done.has(i)}" aria-label="${i + 1}일째 읽음 표시">${done.has(i) ? "✓" : ""}</button>
      <span class="pdate">${d.getMonth() + 1}/${d.getDate()}</span>
      <button class="pread" type="button" data-pday="${i}">${esc(dayParts(parts))}</button></div>`;
  });
  reader.innerHTML = h + `</div>`;
  document.getElementById("pd" + Math.min(Math.max(ti, 0), p.days - 1))?.scrollIntoView({ block: "center" });
}
async function openPlanDay(i) {
  const id = curPlanId(), days = await buildPlan(id);
  const list = [];
  for (const part of days[i]) for (const [b, c] of part) list.push(...await versesOf(b, c));
  state.pad = "home"; store.set("pad", "home"); $("#padName").textContent = PADS.home[1];
  await showList(list, `${planOf(id).name} ${i + 1}일째 · ${dayParts(days[i])}`);
}

// ---------- 복음서 병행 본문 (A. T. Robertson, A Harmony of the Gospels, 1922 · 퍼블릭 도메인) ----------
let HARM = null, HIDX = null;
const GOSPEL_ORDER = [40, 41, 42, 43, 44, 46];
async function loadHarmony() {
  if (HARM) return HARM;
  const [h, vc] = await Promise.all([getJSON("data/harmony.json"), getJSON("data/vcount.json")]);
  const idx = new Map();
  h.forEach((sec, i) => {
    sec.gb = [...new Set(sec.r.map(r => r[0]).filter(b => b <= 43))];
    for (const [b, c1, v1, c2, v2] of sec.r) {
      if (b > 43) continue;
      for (let c = c1; c <= c2; c++) for (let v = c === c1 ? v1 : 1; v <= (c === c2 ? v2 : vc[b-1][c-1]); v++) {
        const k = refKey(b, c, v); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(i);
      }
    }
  });
  HIDX = idx; HARM = h;
  return h;
}
// 이 절이 든 사건 중 두 복음서 이상에 나오는 것
const parSecs = key => (HIDX && HIDX.get(key) || []).filter(i => HARM[i].gb.length > 1);
const refLabel = ([b, c1, v1, c2, v2]) => c1 === c2 ? (v1 === v2 ? `${c1}:${v1}` : `${c1}:${v1}-${v2}`) : `${c1}:${v1}-${c2}:${v2}`;
async function showParallel(i, focus, push) {
  await loadHarmony();
  const sec = HARM[i]; if (!sec) return;
  const byBook = new Map();
  for (const r of sec.r) { if (!byBook.has(r[0])) byBook.set(r[0], []); byBook.get(r[0]).push(r); }
  const cols = GOSPEL_ORDER.filter(b => byBook.has(b));
  let h = `<p class="small">${sec.gb.length}개 복음서${cols.some(b => b > 43) ? " + 서신·사도행전" : ""} · 지금 역본: ${esc(verName(state.ver, true))} · 절 번호를 누르면 그 자리로 갑니다</p><div class="par-cols" style="--n:${cols.length}">`;
  for (const b of cols) {
    const refs = byBook.get(b);
    h += `<section class="par-col"><h3>${esc(BOOKS[b-1][0])} <span class="small">${refs.map(refLabel).join(", ")}</span></h3>`;
    for (const r of refs) {
      const [, c1, v1, c2, v2] = r;
      for (let c = c1; c <= c2; c++) {
        const n = c === c2 ? v2 : await verseCount(b, c);
        for (let v = c === c1 ? v1 : 1; v <= n; v++) {
          const k = refKey(b, c, v); const kt = await korText(b, c, v);
          let x = kt ? kt.x : ""; if (!x) { try { x = (await loadEn(b))[c][v] || ""; } catch {} }
          h += `<p class="par-v${k === focus ? " focus" : ""}"><button class="linklike par-n" type="button" data-go="${b}.${c}.${v}">${c}:${v}</button> ${esc(x)}</p>`;
        }
      }
    }
    h += `</section>`;
  }
  h += `</div><nav class="chap-nav par-nav">${i > 0 ? `<button type="button" data-par="${i - 1}">‹ ${esc(HARM[i-1].t)}</button>` : "<span></span>"}<button type="button" data-pad="harm">목록</button>${i < HARM.length - 1 ? `<button type="button" data-par="${i + 1}">${esc(HARM[i+1].t)} ›</button>` : "<span></span>"}</nav>
    <p class="small">대조표: A. T. Robertson, <i>A Harmony of the Gospels</i> (1922, 퍼블릭 도메인) · 사건 제목은 한국어로 옮김</p>`;
  openSheet(`§${sec.n} ${sec.t}`, h, { full: true });
  setTimeout(() => $("#sheetBody .par-v.focus")?.scrollIntoView({ block: "center" }), 50);
}
async function showHarmonyIndex() {
  await loadHarmony();
  const ab = { 40: "마", 41: "막", 42: "눅", 43: "요" };
  const h = `<p class="hint">예수님의 생애를 사건 순서대로 185개로 나눈 대조표입니다. 두 복음서 이상에 나오는 사건(${HARM.filter(x => x.gb.length > 1).length}개)은 절 아래 <b>병행</b> 버튼으로도 열 수 있습니다.</p>
    <div class="list">${HARM.map((x, i) => `<button class="item" type="button" data-par="${i}"><span class="ref">§${esc(x.n)} ${esc(x.t)} <span class="gbs">${x.gb.map(b => `<i>${ab[b]}</i>`).join("")}</span></span><span class="txt small">${GOSPEL_ORDER.filter(b => x.r.some(r => r[0] === b)).map(b => `${BOOKS[b-1][1]} ${x.r.filter(r => r[0] === b).map(refLabel).join(", ")}`).join(" · ")}</span></button>`).join("")}</div>
    <p class="small">대조표: A. T. Robertson, <i>A Harmony of the Gospels</i> (1922, 퍼블릭 도메인)</p>`;
  openSheet("복음서 대조표", h, { full: true });
}

// ---------- 대조 역본 여러 개 ----------
function showCmpPicker() {
  const list = verList();
  const h = `<p class="hint">절 오른쪽 대조 버튼이나 EN 버튼을 누르면 고른 역본이 모두 나옵니다. <b>단 나누기</b>를 켜면 본문 옆에 나란히 보입니다. 4개까지 고를 수 있습니다.</p>
    <div class="chips">${list.map(([id, n]) => `<button class="chip" type="button" data-cmpt="${esc(id)}" aria-pressed="${state.cmps.includes(id)}">${state.cmps.includes(id) ? (state.cmps.indexOf(id) + 1) + ". " : ""}${esc(n)}</button>`).join("")}</div>`;
  openSheet("대조 역본 고르기", h);
}

// ---------- 말씀카드 이미지 ----------
const CARD_STYLES = {
  navy: { name: "밤하늘", bg: ["#1d2a3a", "#2c3e55"], ink: "#f4efe6", acc: "#e2a15a" },
  cream: { name: "크림", bg: ["#f7f0e3", "#efe4cf"], ink: "#2b2622", acc: "#9a4f12" },
  sage: { name: "세이지", bg: ["#e1e9dd", "#c9d8c3"], ink: "#22332a", acc: "#4f6f52" },
  dawn: { name: "새벽", bg: ["#fbd3a6", "#f39a8f"], ink: "#3a2016", acc: "#7a2e1e" }
};
const CARD_SIZES = { sq: [1080, 1080, "정사각"], tall: [1080, 1350, "세로 4:5"], story: [1080, 1920, "스토리 9:16"] };
const cardImg = { key: 0, text: "", ref: "", style: "navy", size: "sq" };
async function showCardMaker(key) {
  const [b, c, v] = fromKey(key);
  const k = await korText(b, c, v);
  let text = k ? k.x : ""; if (!text) { try { text = (await loadEn(b))[c][v] || ""; } catch {} }
  Object.assign(cardImg, { key, text, ref: `${BOOKS[b-1][0]} ${c}:${v}`, style: store.get("cardStyle", "navy"), size: store.get("cardSize", "sq") });
  const h = `<canvas id="cardCanvas" class="card-canvas"></canvas>
    <div class="chips">${Object.entries(CARD_STYLES).map(([id, s]) => `<button class="chip" type="button" data-cstyle="${id}" aria-pressed="${id === cardImg.style}">${s.name}</button>`).join("")}</div>
    <div class="chips">${Object.entries(CARD_SIZES).map(([id, s]) => `<button class="chip" type="button" data-csize="${id}" aria-pressed="${id === cardImg.size}">${s[2]}</button>`).join("")}</div>
    <label class="field"><span class="small">카드 문구 (고쳐 쓸 수 있습니다)</span><textarea id="cardText" rows="3">${esc(text)}</textarea></label>
    <div class="actions"><button class="btn" type="button" data-act="cardSave">이미지 저장 · 공유</button></div>`;
  openSheet(`말씀카드 · ${refStr(b, c, v)}`, h, { push: true });
  renderCardImg();
}
function wrapLines(ctx, text, maxW) {
  const words = text.split(/\s+/).filter(Boolean), lines = []; let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (ctx.measureText(t).width <= maxW) { line = t; continue; }
    if (line) lines.push(line);
    if (ctx.measureText(w).width <= maxW) { line = w; continue; }
    let part = ""; for (const ch of w) { if (ctx.measureText(part + ch).width > maxW) { lines.push(part); part = ch; } else part += ch; } line = part;
  }
  if (line) lines.push(line);
  return lines;
}
async function renderCardImg() {
  const cv = $("#cardCanvas"); if (!cv) return;
  const ta = $("#cardText"); if (ta) cardImg.text = ta.value;
  document.querySelectorAll("[data-cstyle]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.cstyle === cardImg.style)));
  document.querySelectorAll("[data-csize]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.csize === cardImg.size)));
  const [W, H] = CARD_SIZES[cardImg.size], st = CARD_STYLES[cardImg.style];
  cv.width = W; cv.height = H;
  try { await document.fonts.ready; } catch {}
  const ctx = cv.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, st.bg[0]); g.addColorStop(1, st.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const fam = getComputedStyle(document.documentElement).getPropertyValue("--f-ko").trim() || "sans-serif";
  const pad = 110, maxW = W - pad * 2, maxH = H - 420;
  let size = 64, lines;
  for (; size >= 30; size -= 2) { ctx.font = `600 ${size}px ${fam}`; lines = wrapLines(ctx, cardImg.text, maxW); if (lines.length * size * 1.6 <= maxH) break; }
  const lh = size * 1.6, blockH = lines.length * lh, top = (H - blockH) / 2 - 40;
  // 여는 따옴표
  ctx.fillStyle = st.acc; ctx.globalAlpha = .35; ctx.font = `700 220px Georgia, serif`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.fillText("\u201C", pad - 30, top + 40); ctx.globalAlpha = 1;
  ctx.fillStyle = st.ink; ctx.font = `600 ${size}px ${fam}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
  lines.forEach((l, i) => ctx.fillText(l, W / 2, top + i * lh));
  ctx.fillStyle = st.acc; ctx.fillRect(W / 2 - 40, top + blockH + 46, 80, 4);
  ctx.font = `700 ${Math.round(size * .72)}px ${fam}`; ctx.fillText(cardImg.ref, W / 2, top + blockH + 78);
}
function saveCardImg() {
  const cv = $("#cardCanvas"); if (!cv) return;
  cv.toBlob(b => b && shareFile(b, `말씀카드 ${cardImg.ref.replace(/:/g, "_")}.png`, "image/png"), "image/png");
}

// ---------- 신약의 구약 인용 (Bible Quotation Database, Luke Plant · 퍼블릭 도메인) ----------
let QUOTES = null, QNT = null, QOT = null;
async function loadQuotes() {
  if (QUOTES) return QUOTES;
  const q = await getJSON("data/quotes.json"), vc = await getJSON("data/vcount.json");
  const nt = new Map(), ot = new Map();
  const add = (m, [b, c1, v1, c2, v2], i) => { for (let c = c1; c <= c2; c++) for (let v = c === c1 ? v1 : 1; v <= (c === c2 ? v2 : vc[b-1][c-1]); v++) { const k = refKey(b, c, v); if (!m.has(k)) m.set(k, []); m.get(k).push(i); } };
  q.forEach(([a, o], i) => { add(nt, a, i); add(ot, o, i); });
  QNT = nt; QOT = ot; QUOTES = q;
  return q;
}
const quotesAt = key => { if (!QUOTES) return []; const b = fromKey(key)[0]; return (b >= 40 ? QNT : QOT).get(key) || []; };
const rangeKeys = async ([b, c1, v1, c2, v2], max = 8) => { const out = []; for (let c = c1; c <= c2 && out.length < max; c++) { const n = c === c2 ? v2 : await verseCount(b, c); for (let v = c === c1 ? v1 : 1; v <= n && out.length < max; v++) out.push([b, c, v]); } return out; };
const rangeStr = r => `${BOOKS[r[0]-1][1]} ${refLabel(r)}`;
const FUNC = /^(T-|CONJ|PREP|PRT|P-|COND|ADV-?I?$|INJ|D-)/;
const sNorm = s => String(s || "").slice(0, 5);
// 낱말 하나: 헬라어 / 한글 발음 / 뜻 (같은 낱말은 밑줄)
const qWord = (gr, pron, ko, same) => `<span class="qw${same ? " q-same" : ""}"><span class="qg">${esc(gr)}</span><span class="qp">${esc(pron)}</span><span class="qk">${esc(String(ko || "").split("/")[0])}</span></span>`;
async function showQuotes(key, pairs) {
  await loadQuotes();
  pairs = pairs || quotesAt(key);
  const [kb] = key ? fromKey(key) : [0];
  let h = `<p class="small">${key ? (kb >= 40 ? "이 절이 인용·암시하는 구약 본문" : "이 절을 인용·암시하는 신약 본문") + ` ${pairs.length}곳 · ` : ""}<b class="q-d">직접 인용</b>은 본문을 그대로 옮긴 것, <b class="q-a">암시</b>는 표현이나 생각을 끌어온 것입니다.</p>`;
  for (const i of pairs.slice(0, 12)) {
    const [nt, ot, direct] = QUOTES[i];
    const ntK = await rangeKeys(nt), otK = await rangeKeys(ot);
    const txt = async ks => (await Promise.all(ks.map(async ([b, c, v]) => { const k = await korText(b, c, v); return `<sup>${c}:${v}</sup>${esc(k ? k.x : "")}`; }))).join(" ");
    // 헬라어 비교: 신약 원문 ↔ 70인역, 같은 낱말(내용어)에 표시
    const ntW = [], lxW = [];
    for (const [b, c, v] of ntK) { try { ntW.push(...((await loadBook(b))[c][v] || [])); } catch {} }
    for (const [b, c, v] of otK) { try { lxW.push(...((await loadLxx(b))[c] || {})[v] || []); } catch {} }
    const lxS = new Set(lxW.filter(x => !FUNC.test(x[2] || "")).map(x => sNorm(x[1])));
    const ntS = new Set(ntW.filter(w => !FUNC.test(w[4] || "")).map(w => sNorm(w[3])));
    const ntContent = ntW.filter(w => !FUNC.test(w[4] || ""));
    const same = ntContent.filter(w => lxS.has(sNorm(w[3]))).length;
    const pct = ntContent.length && lxW.length ? Math.round(same / ntContent.length * 100) : null;
    h += `<div class="card quote-card"><div class="row"><span class="${direct ? "q-d" : "q-a"}">${direct ? "직접 인용" : "암시"}</span>${pct !== null ? `<span class="small">70인역과 같은 낱말 ${pct}%</span>` : ""}</div>
      <div class="q-grid">
        <div><h4><button class="linklike" type="button" data-go="${nt[0]}.${nt[1]}.${nt[2]}">${esc(rangeStr(nt))}</button> 신약</h4><p class="q-t">${await txt(ntK)}</p></div>
        <div><h4><button class="linklike" type="button" data-go="${ot[0]}.${ot[1]}.${ot[2]}">${esc(rangeStr(ot))}</button> 구약</h4><p class="q-t">${await txt(otK)}</p></div>
      </div>
      ${ntW.length || lxW.length ? `<details class="q-gr"><summary>헬라어로 비교 (신약 원문 ↔ 70인역) · 낱말마다 발음·뜻 · 같은 낱말은 밑줄</summary>
        <p class="q-lab">신약 원문</p><div class="q-words" lang="grc">${ntW.map(w => qWord(plainW(w[0]).replace(/¶/g, ""), KOR.grk(w[0]), koOr(koWord(w, ntK[0][0]), w[2]), !FUNC.test(w[4] || "") && lxS.has(sNorm(w[3])))).join("") || "—"}</div>
        <p class="q-lab">70인역</p><div class="q-words" lang="grc">${lxW.map(x => qWord(x[0], KOR.grk(x[0]), GKO[x[1]] || GKO[sNorm(x[1])] || "", !FUNC.test(x[2] || "") && ntS.has(sNorm(x[1])))).join("") || "연결된 70인역 본문 없음"}</div>
        <p class="small">같은 낱말이 많으면 신약 기자가 70인역을 따라 인용했을 가능성이 크고, 적으면 히브리어 본문을 직접 옮겼거나 자유롭게 인용했을 수 있습니다. (긴 본문은 앞 8절까지만 비교)</p></details>` : ""}
    </div>`;
  }
  if (pairs.length > 12) h += `<p class="small">처음 12곳만 보여 줍니다.</p>`;
  h += `<p class="small">인용 목록: Bible Quotation Database (Luke Plant, 퍼블릭 도메인; bible-researcher.com, kalvesmaki.com 자료 정리)</p>`;
  openSheet(key ? `${refStr(...fromKey(key))} · 인용` : "구약 인용", h, { full: true, push: !key });
}
async function showQuoteIndex(f = "1") {
  await loadQuotes();
  const list = QUOTES.map((q, i) => [q, i]).filter(([q]) => f !== "1" || q[2]);
  const h = `<div class="chips"><button class="chip" type="button" data-qf="1" aria-pressed="${f === "1"}">직접 인용 ${QUOTES.filter(q => q[2]).length}</button><button class="chip" type="button" data-qf="all" aria-pressed="${f !== "1"}">암시 포함 전체 ${QUOTES.length}</button></div>
    <p class="hint">신약 순서입니다. 구약 본문을 열면 그 절의 <b>신약↗</b> 버튼으로 어디에서 인용됐는지도 볼 수 있습니다.</p>
    <div class="list">${list.map(([[nt, ot, d], i]) => `<button class="item" type="button" data-qpair="${i}"><span class="ref">${esc(rangeStr(nt))} <small class="small">← ${esc(rangeStr(ot))}</small></span><span class="txt small">${d ? "직접 인용" : "암시"}</span></button>`).join("")}</div>`;
  openSheet("신약의 구약 인용", h, { full: true });
}

// ---------- 설교 개요 작성기 ----------
let curOutline = "", lastOutlineField = null, OUTLINES_CACHE = null, outlineTimer = null;
const getOutline = async id => ((await idb.get("meta", "outlines")) || {})[id] || null;
// 본문 핵심 원어 (연구 노트와 같은 기준)
async function keyWordsOf(keys, max = 6) {
  const [b0] = fromKey(keys[0]), lang = isOT(b0) ? "H" : "G";
  const [lex, conc, vlem] = await Promise.all([loadLex(lang), loadConc(lang).catch(() => ({})), getJSON("data/vlem.json").catch(() => ({}))]);
  const counts = new Map(), first = new Map();
  for (const key of keys) {
    const [b, c, v] = fromKey(key);
    let ws = null; try { ws = (await loadBook(b))[c][v]; } catch {}
    const content = new Set((vlem[b] && vlem[b][c] && vlem[b][c][v]) || []);
    for (const w of ws || []) if (content.has(w[3])) { counts.set(w[3], (counts.get(w[3]) || 0) + 1); if (!first.has(w[3])) first.set(w[3], { w, b }); }
  }
  const score = ([s, n]) => { const df = (conc[s] || []).length || 1; return n * 1.5 - Math.abs(Math.log(df) - Math.log(120)) * 0.6 - (df > 1200 ? 3 : 0); };
  return [...counts.entries()].filter(([s]) => ((conc[s] || []).length || 1) <= 1200).sort((a, b) => score(b) - score(a)).slice(0, max)
    .map(([s, n]) => { const { w, b } = first.get(s); return { surf: plainW(w[0]).replace(/[,.;:··;׃־]+$/g, ""), pron: korOf(w, b), ko: koOr(koWord(w, b), w[2]), s, n }; });
}
// 본문을 대지 수만큼 나눈 절 구간
function splitPoints(keys, n = 3) {
  if (keys.length < 2) return [keys];
  n = Math.min(n, keys.length);
  return Array.from({ length: n }, (_, i) => keys.slice(Math.floor(i * keys.length / n), Math.floor((i + 1) * keys.length / n)));
}
async function showOutline(keys, id) {
  let o;
  if (id) o = await getOutline(id);
  else {
    keys = [...keys].sort((a, b) => a - b);
    id = `${keys[0]}-${keys[keys.length - 1]}`;
    o = await getOutline(id);
    if (!o) o = { id, from: keys[0], to: keys[keys.length - 1], ref: refRange(keys), title: "", big: "", intro: "", points: splitPoints(keys).map(g => ({ h: "", refs: refRange(g), body: "" })), adult: "", youth: "", intl: "", close: "", updated: Date.now() };
  }
  if (!o) return toast("개요를 찾지 못했습니다");
  curOutline = o.id; lastOutlineField = null;
  const ks = []; { let [b, c, v] = fromKey(o.from); const [b2, c2, v2] = fromKey(o.to); for (let i = 0; i < 40; i++) { ks.push(refKey(b, c, v)); if (b === b2 && c === c2 && v === v2) break; v++; if (v > await verseCount(b, c)) { v = 1; c++; if (c > BOOKS[b-1][2]) { c = 1; b++; } } } }
  // 참고 자료: 핵심 원어 · 관주 · 병행 · 구약 인용
  const words = await keyWordsOf(ks).catch(() => []);
  const refs = [];
  for (const key of ks) { const [b, c, v] = fromKey(key); try { for (const r of ((await loadXref(b))[c] || {})[v] || []) { const k = refKey(r[0], r[1], r[2]); if (!ks.includes(k) && !refs.some(x => refKey(x[0], x[1], x[2]) === k)) refs.push(r); if (refs.length >= 8) break; } } catch {} if (refs.length >= 8) break; }
  await loadQuotes().catch(() => {}); if (ks.some(k => fromKey(k)[0] >= 40 && fromKey(k)[0] <= 43)) await loadHarmony().catch(() => {});
  const qs = [...new Set(ks.flatMap(quotesAt))].slice(0, 4), ps = [...new Set(ks.flatMap(parSecs))].slice(0, 3);
  const ref = (label, text) => `<button class="chip ol-ref" type="button" data-olref="${esc(label + (text ? " " + text : ""))}">${esc(label)}</button>`;
  let refH = "";
  if (words.length) refH += `<p class="small">핵심 원어 (누르면 지금 쓰는 칸에 넣기)</p><div class="chips">${words.map(w => ref(`${w.surf} (${w.pron}) ${w.ko}`, "")).join("")}</div>`;
  if (refs.length) { refH += `<p class="small">관주</p><div class="chips">`; for (const [b, c, v] of refs) { const k = await korText(b, c, v); refH += ref(refStr(b, c, v), k ? k.x : ""); } refH += `</div>`; }
  if (qs.length) refH += `<p class="small">구약 인용</p><div class="chips">${qs.map(i => { const [nt, ot] = QUOTES[i]; return ref(`${rangeStr(ot)} → ${rangeStr(nt)}`, ""); }).join("")}</div>`;
  if (ps.length) refH += `<p class="small">복음서 병행</p><div class="chips">${ps.map(i => ref(`§${HARM[i].n} ${HARM[i].t}: ${HARM[i].r.filter(r => r[0] <= 43).map(rangeStr).join(" · ")}`, "")).join("")}</div>`;
  const ta = (id, label, val, ph, rows = 3) => `<label class="field"><span class="small">${label}</span><textarea id="${id}" rows="${rows}" placeholder="${esc(ph)}">${esc(val)}</textarea></label>`;
  const h = `<div class="outline-form">
    <label class="field"><span class="small">설교 제목</span><input type="text" id="oTitle" value="${esc(o.title)}" placeholder="예: 세상을 이처럼 사랑하사" autocomplete="off"></label>
    ${ta("oBig", "중심 메시지 (한 문장)", o.big, "이 본문이 오늘 우리에게 말하는 한 가지", 2)}
    ${ta("oIntro", "서론", o.intro, "관심 끌기 · 본문 배경 · 문제 제기")}
    ${o.points.map((p, i) => `<div class="card ol-pt"><h3>${i + 1}대지 <span class="small">${esc(p.refs)}</span></h3>
      <input type="text" class="ol-h" data-pi="${i}" value="${esc(p.h)}" placeholder="대지 문장 (예: 하나님은 먼저 사랑하신다)" autocomplete="off">
      <textarea class="ol-b" data-pi="${i}" rows="4" placeholder="설명 · 원어 · 관주 · 예화">${esc(p.body)}</textarea></div>`).join("")}
    <div class="card"><h3>적용</h3>${ta("oAdult", "성인", o.adult, "", 2)}${ta("oYouth", "중등부", o.youth, "학교·친구·가정에서", 2)}${ta("oIntl", "유학생 (쉬운 한국어)", o.intl, "짧고 쉬운 문장으로", 2)}</div>
    ${ta("oClose", "결론과 기도", o.close, "")}
  </div>
  <details class="card ol-refs" open><summary><b>참고 자료</b> · 누르면 마지막으로 쓰던 칸에 들어갑니다</summary>${refH || `<p class="small">참고 자료가 없습니다.</p>`}</details>
  <div class="actions"><button class="btn" type="button" data-act="outlineShare">말씀서재로 보내기 (.md)</button><button class="btn ghost" type="button" data-act="outlineCopy">마크다운 복사</button><button class="btn ghost" type="button" data-act="outlineLog">📋 오늘 설교로 기록</button><button class="btn plain" type="button" data-act="outlineDel">지우기</button></div>
  <p class="small">쓰는 대로 이 휴대폰에 저장됩니다. 백업 파일에도 들어갑니다.</p>`;
  if (!(await getOutline(o.id))) { const all = (await idb.get("meta", "outlines")) || {}; all[o.id] = o; await idb.put("meta", "outlines", all); }
  openSheet(`설교 개요 · ${o.ref}`, h, { full: true, push: true });
}
function outlineChanged() {
  clearTimeout(outlineTimer);
  outlineTimer = setTimeout(async () => {
    const all = (await idb.get("meta", "outlines")) || {}, o = all[curOutline]; if (!o) return;
    const val = id => ($("#" + id) || {}).value ?? "";
    Object.assign(o, { title: val("oTitle"), big: val("oBig"), intro: val("oIntro"), adult: val("oAdult"), youth: val("oYouth"), intl: val("oIntl"), close: val("oClose"), updated: Date.now() });
    document.querySelectorAll(".ol-h").forEach(x => o.points[+x.dataset.pi].h = x.value);
    document.querySelectorAll(".ol-b").forEach(x => o.points[+x.dataset.pi].body = x.value);
    all[curOutline] = o; await idb.put("meta", "outlines", all);
  }, 400);
}
function outlineMd(o) {
  const q = t => t ? t.trim() + "\n" : "\n";
  let md = `---\n본문: ${o.ref}\n날짜: ${today()}\n도구: 원어서재\n용도: 설교\n제목: ${o.title || ""}\n태그: [설교, 말씀서재]\n---\n\n# ${o.title || o.ref + " 설교"}\n\n> 본문: ${o.ref}\n\n`;
  md += `## 중심 메시지\n\n${q(o.big)}\n## 서론\n\n${q(o.intro)}\n`;
  o.points.forEach((p, i) => { md += `## ${i + 1}. ${p.h || "(대지)"} (${p.refs})\n\n${q(p.body)}\n`; });
  md += `## 적용\n\n- 성인: ${o.adult.trim()}\n- 중등부: ${o.youth.trim()}\n- 유학생: ${o.intl.trim()}\n\n## 결론과 기도\n\n${q(o.close)}`;
  return md;
}

// ---------- 시트 ----------
let sheetStack = [];
function openSheet(title, html, opts = {}) {
  if (opts.push && !$("#sheet").hidden) sheetStack.push([$("#sheetTitle").textContent, $("#sheetBody").innerHTML, $("#sheet").className]);
  else sheetStack = [];
  $("#sheetTitle").textContent = title;
  $("#sheetBody").innerHTML = html;
  $("#sheet").className = "sheet" + (opts.full ? " full" : "") + (opts.side ? " side" : "");
  if ($("#sheet").hidden) { try { history.pushState({ sheet: 1 }, ""); } catch {} }
  $("#sheet").hidden = false; $("#scrim").hidden = false;
  $("#sheetBody").scrollTop = 0;
  $("#sheetClose").textContent = sheetStack.length ? "←" : "✕";
  if ($("#sheetBody").querySelector("[data-en]")) setTimeout(() => autoKo($("#sheetBody")), 0);
}
function closeSheet() {
  if (sheetStack.length) {
    const [t, h, cls] = sheetStack.pop();
    $("#sheetTitle").textContent = t; $("#sheetBody").innerHTML = h; $("#sheet").className = cls;
    $("#sheetClose").textContent = sheetStack.length ? "←" : "✕";
    $("#sheetBody").querySelectorAll('[data-act="commko"][disabled]').forEach(x => { x.disabled = false; x.textContent = "한국어로 보기"; });
    setTimeout(() => autoKo($("#sheetBody")), 0);
    return;
  }
  if (history.state && history.state.sheet) { history.back(); return; }
  hideSheet();
}
function hideSheet() {
  $("#sheet").hidden = true; $("#scrim").hidden = true;
  document.querySelectorAll(".w.sel").forEach(e => e.classList.remove("sel"));
}

// ---------- 이벤트 ----------
document.addEventListener("click", async e => {
  const t = e.target.closest("button, [data-act]");
  if (!t) return;
  const d = t.dataset;
  if (d.tool) {
    const key = +d.k, art = t.closest(".verse");
    if (d.tool === "note") return showNote(key);
    if (d.tool === "mark") return showMarkSheet(key);
    if (d.tool === "tts") return speakKeys(state.list.map(r => refKey(...r)).filter(k => k >= key));
    if (d.tool === "study") return showStudy([key]);
    if (d.tool === "par") return showParallel(parSecs(key)[0], key);
    if (d.tool === "quote") return showQuotes(key);
    if (d.tool === "copy") {
      const [b, c, v] = fromKey(key); const k = await korText(b, c, v);
      let txt = k ? k.x : ""; if (!txt) { try { txt = (await loadEn(b))[c][v]; } catch {} }
      try { await navigator.clipboard.writeText(`${txt} (${refStr(b, c, v)})`); toast("복사했습니다"); } catch { toast("복사가 막혀 있습니다"); }
      return;
    }
    return togglePanel(art, d.tool, key);
  }
  if (d.w !== undefined) return showWord(+d.w);
  if (d.delver) {
    if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "한 번 더 누르면 지웁니다"; return; }
    for (let b = 1; b <= 66; b++) await idb.del("vtext", d.delver + ":" + b);
    UVERS = UVERS.filter(u => u.id !== d.delver); await idb.put("meta", "uvers", UVERS);
    verCache.clear(); fillVerSel(); toast("역본을 지웠습니다"); sheetStack = []; hideSheet(); return showChapter(state.b, state.c);
  }
  if (d.delcomm) {
    if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "한 번 더 누르면 지웁니다"; return; }
    for (let b = 1; b <= 66; b++) await idb.del("vtext", `c_${d.delcomm}:${b}`);
    UCOMMS = UCOMMS.filter(u => u.id !== d.delcomm); await idb.put("meta", "ucomms", UCOMMS);
    commCache.clear(); toast("지웠습니다"); sheetStack = []; hideSheet(); return showChapter(state.b, state.c);
  }
  if (d.hl !== undefined) { const [k, col] = d.hl.split(":"); await setHl(+k, col); return showMarkSheet(+k); }
  if (d.markt) { await toggleMark(+d.markt); return showMarkSheet(+d.markt); }
  if (d.vcard) { addVCard(+d.vcard); return showMarkSheet(+d.vcard); }
  if (d.unvcard) { store.set("vcards", myVCards().filter(k => k !== +d.unvcard)); toast("카드에서 뺐습니다"); cardState.i++; cardState.flipped = false; return drawCard(); }
  if (d.showhl) { sheetStack = []; hideSheet(); const list = Object.keys(state.hls).map(Number).filter(k => d.showhl === "all" || state.hls[k] === d.showhl).sort((a, b) => a - b).map(fromKey); return showList(list, d.showhl === "all" ? "형광펜" : `형광펜 · ${hlName(d.showhl)}`); }
  if (d.slogdel) {
    if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "한 번 더"; return; }
    state.slog = state.slog.filter(x => x.id !== d.slogdel); await idb.put("meta", "slog", state.slog); toast("기록을 지웠습니다");
    const box = t.closest(".slog-item"); if (box) box.remove(); return drawList();
  }
  if (d.slogf !== undefined) return showSlog(d.slogf ? JSON.parse(d.slogf) : {});
  if (d.par !== undefined) return showParallel(+d.par, 0, true);
  if (d.qpair !== undefined) return showQuotes(0, [+d.qpair]);
  if (d.qf !== undefined) return showQuoteIndex(d.qf);
  if (d.olref) { const ta = lastOutlineField || $("#oBig"); if (ta) { ta.value = (ta.value ? ta.value.replace(/\s+$/, "") + "\n" : "") + d.olref; ta.dispatchEvent(new Event("input", { bubbles: true })); toast("넣었습니다"); } return; }
  if (d.outline) return showOutline(null, d.outline);
  if (d.imgcard) return showCardMaker(+d.imgcard);
  if (d.cstyle) { cardImg.style = d.cstyle; store.set("cardStyle", d.cstyle); return renderCardImg(); }
  if (d.csize) { cardImg.size = d.csize; store.set("cardSize", d.csize); return renderCardImg(); }
  if (d.cmpt) {
    const id = d.cmpt, on = state.cmps.includes(id);
    if (on && state.cmps.length > 1) state.cmps = state.cmps.filter(x => x !== id);
    else if (!on) { if (state.cmps.length >= 4) return toast("대조 역본은 4개까지 고를 수 있습니다"); state.cmps.push(id); }
    state.cmp = state.cmps[0]; store.set("cmp", state.cmp); store.set("cmps", state.cmps); fillVerSel();
    return showCmpPicker();
  }
  if (d.plan) { store.set("planId", d.plan); return showPlan(); }
  if (d.deck) return showCards(d.deck);
  if (d.grade !== undefined) return gradeCard(+d.grade);
  if (d.addcard) { addCard(d.addcard, d.cw || "", d.cref || ""); return; }
  if (d.uncard) { store.set("cards", myCards().filter(c => c.s !== d.uncard)); toast("카드에서 뺐습니다"); cardState.i++; cardState.flipped = false; return drawCard(); }
  if (d.name) return showName(d.name, !$("#sheet").hidden);
  if (d.namerefs) { const e = NAMES[d.namerefs]; sheetStack = []; hideSheet(); state.pad = state.pad === "plan" ? "home" : state.pad; return showList(e.r.map(fromKey), `${nameKo(d.namerefs)} (${e.r.length}절)`); }
  if (d.nt !== undefined) return showNameIndex($("#nameQ")?.value || "", d.nt);
  if (d.cq) { sheetStack = []; hideSheet(); $("#ctxq").value = d.cq; return ctxSearch(d.cq); }
  if (d.comm) {
    store.set("comm", d.comm);
    if (d.scope === "panel") { const art = t.closest(".verse"); const box = t.closest(".panel"); box.remove(); return togglePanel(art, "comm", +art.dataset.k, true); }
    return drawList();
  }
  if (d.pad) {
    sheetStack = []; hideSheet();
    if (d.pad === "notes") return showNotes("notes");
    if (d.pad === "marks") return showNotes("marks");
    if (d.pad === "names") return showNameIndex();
    if (d.pad === "cards") return showCards();
    if (d.pad === "slog") return showSlog();
    if (d.pad === "harm") return showHarmonyIndex();
    if (d.pad === "quotes") return showQuoteIndex("1");
    if (d.pad === "osearch") return showOSearch();
    return setPad(d.pad);
  }
  if (d.pchk !== undefined) {
    const i = +d.pchk, dk = planDoneKey(curPlanId()), done = new Set(store.get(dk, []));
    done.has(i) ? done.delete(i) : done.add(i); store.set(dk, [...done]);
    return showPlan();
  }
  if (d.pday !== undefined) return openPlanDay(+d.pday);
  if (d.lex) return showLex(d.lex);
  if (d.conc) return showConc(d.conc);
  if (d.go) { const [b, c, v] = d.go.split(".").map(Number); return go(b, c, v); }
  if (d.q) { sheetStack = []; hideSheet(); $("#quick").value = d.q; return quickSearch(d.q); }
  if (d.pickb) return showPicker(+d.pickb);
  if (d.pickc) { const [b, c] = d.pickc.split(".").map(Number); return go(b, c); }
  if (d.ntab) return showNotes(d.ntab);
  if (d.cf) {
    concState.filter = d.cf;
    document.querySelectorAll("[data-cf]").forEach(x => x.setAttribute("aria-pressed", String(x === t)));
    return drawConc(true);
  }
  if (d.savenote) return saveNote(+d.savenote);
  if (d.delnote) return delNote(+d.delnote);
  if (d.addword !== undefined) {
    const { w, b, c, v } = state.words[+d.addword];
    const lang = isOT(b) ? "H" : "G";
    const [lex, morph] = await Promise.all([loadLex(lang), loadMorph()]);
    const L = lex[w[3]];
    const mtxt = (w[4] || "").split("/").map(code => (morph[code] || []).map(r => r[1]).join(" ")).filter(Boolean).join(" + ");
    return showNote(refKey(b, c, v), `- ${w[0]} (${w[1]}) · ${L ? L[0] + " " : ""}${w[3]} · ${koOr(koWord(w, b), L ? L[3] : w[2])}${mtxt ? " · " + mtxt : ""}`);
  }
  switch (d.act || t.id) {
    case "prev": return step(-1);
    case "next": return step(1);
    case "loc": return showPicker();
    case "btnTop": window.scrollTo({ top: 0 }); return $("#quick").focus();
    case "btnNotes": return showNotes();
    case "btnTheme": state.theme = state.theme === "dark" ? "light" : "dark"; store.set("theme", state.theme); document.documentElement.dataset.theme = state.theme; return;
    case "btnSettings": return showMenu();
    case "settings": sheetStack = []; return showSettings();
    case "ttsPlay": return ttsPlay();
    case "ttsPause": if (speechSynthesis.speaking) { speechSynthesis.pause(); ttsPaused = true; } return;
    case "ttsStop": return ttsStopAll();
    case "ttsLoop": { const on = !store.get("ttsLoop", false); store.set("ttsLoop", on); t.setAttribute("aria-pressed", String(on)); toast(on ? "반복 켜짐: 고른 구간을 끝까지 읽으면 처음부터 다시 읽습니다" : "반복 꺼짐"); return; }
    case "sheetClose": return closeSheet();
    case "quickHelp": return showHelp();
    case "ctxHelp": return ctxHelp();
    case "rangeGo": return rangeSearch();
    case "resetBtn": speechSynthesis?.cancel?.(); $("#kw").value = ""; $("#quick").value = ""; return showChapter(state.b, state.c);
    case "fsDown": case "fsUp": state.fs = Math.min(30, Math.max(14, state.fs + (t.id === "fsUp" ? 1 : -1))); store.set("fs", state.fs); return applyFs();
    case "allOrig": case "allEn": case "glossBtn": case "korBtn": {
      const k = { allOrig: "allOrig", allEn: "allEn", glossBtn: "gloss", korBtn: "kor" }[t.id];
      state[k] = !state[k]; store.set(k, state[k]); t.setAttribute("aria-pressed", String(state[k]));
      return drawList();
    }
    case "showmarks": { sheetStack = []; hideSheet(); const list = [...state.marks].sort((a, b) => a - b).map(fromKey); return showList(list, "북마크"); }
    case "moredef": { const el = $("#def"); if (el) { el.classList.toggle("open"); t.textContent = el.classList.contains("open") ? "접기" : "전체 보기"; } return; }
    case "concmore": return drawConc(false);
    case "hideKorNotice": store.set("hideKorNotice", true); return drawList();
    case "flip": cardState.flipped = !cardState.flipped; return drawCard();
    case "backup": return exportBackup();
    case "studyList": return showStudy(state.list.map(r => refKey(...r)));
    case "slogSave": return saveSlog();
    case "outlineNew": return showOutline(state.studyKeys);
    case "outlineShare": { const o = await getOutline(curOutline); if (o) shareFile(outlineMd(o), `${o.ref.replace(/[:\s]/g, m => m === ":" ? "_" : " ")} 설교개요.md`); return; }
    case "outlineCopy": { const o = await getOutline(curOutline); try { await navigator.clipboard.writeText(outlineMd(o)); toast("복사했습니다. 옵시디언에 붙여넣으세요."); } catch { toast("복사가 막혀 있습니다"); } return; }
    case "outlineLog": { const o = await getOutline(curOutline); if (!o) return; const e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), from: o.from, to: o.to, ref: o.ref, date: today(), use: "설교", memo: o.title || "", at: Date.now() }; state.slog.push(e); await idb.put("meta", "slog", state.slog); toast("오늘 설교로 기록했습니다"); return drawList(); }
    case "outlineDel": { if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "한 번 더 누르면 지웁니다"; return; } const all = (await idb.get("meta", "outlines")) || {}; delete all[curOutline]; await idb.put("meta", "outlines", all); toast("개요를 지웠습니다"); sheetStack = []; return closeSheet(); }
    case "cmpMore": return showCmpPicker();
    case "splitBtn": state.split = !state.split; store.set("split", state.split); t.setAttribute("aria-pressed", String(state.split)); if (state.split && state.cmps.length === 1) toast("대조 역본을 단으로 나란히 보여 줍니다. ＋로 역본을 더 고를 수 있습니다"); return drawList();
    case "cardSave": return saveCardImg();
    case "planStartSave": { const v = $("#planStart").value; if (v) { store.set("planStart:" + curPlanId(), v); toast("시작일을 바꿨습니다"); } return showPlan(); }
    case "slogChap": return showSlog({ b: state.b, c: state.c });
    case "studyShare": return state.studyMd && shareFile(state.studyMd.md, state.studyMd.name);
    case "studyCopy": try { await navigator.clipboard.writeText(state.studyMd.md); toast("복사했습니다. 옵시디언에 붙여넣으세요."); } catch { toast("복사가 막혀 있습니다. 보내기를 써 주세요."); } return;
    case "commko": return commToKo(t.closest("[data-en]"), t);
    case "commAutoKo": { const on = !store.get("commAutoKo", true); store.set("commAutoKo", on); t.setAttribute("aria-pressed", String(on)); t.textContent = on ? "자동 번역 켜짐" : "자동 번역 꺼짐"; if (on) autoKo(); return; }
    case "commmore": { const el = t.closest(".comm").querySelector(".comm-text"); el.classList.toggle("clip"); t.textContent = el.classList.contains("clip") ? "전체 보기" : "접기"; return; }
    case "export": return exportNotes();
    case "copymd": return copyMarkdown();
    case "offline": return saveOffline();
    case "delkor": {
      if (t.dataset.confirm !== "1") { t.dataset.confirm = "1"; t.textContent = "한 번 더 누르면 지웁니다"; return; }
      await idb.clear("kor"); await idb.del("meta", "kor"); korCache.clear(); verCache.clear(); state.hasKor = false; fillVerSel();
      toast("한글 본문을 지웠습니다"); sheetStack = []; closeSheet(); return showChapter(state.b, state.c);
    }
  }
});
$("#scrim").addEventListener("click", () => { sheetStack = []; closeSheet(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#sheet").hidden) closeSheet(); });
$("#quickForm").addEventListener("submit", e => { e.preventDefault(); $("#quick").blur(); quickSearch($("#quick").value); });
document.addEventListener("submit", e => { if (e.target.id === "oForm") { e.preventDefault(); $("#oQ").blur(); runOSearch($("#oQ").value); return; } if (e.target.id === "nameForm") { e.preventDefault(); showNameIndex($("#nameQ").value, state.nameT || ""); } });
$("#ctxForm").addEventListener("submit", e => { e.preventDefault(); $("#ctxq").blur(); ctxSearch($("#ctxq").value); });
$("#kw").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); rangeSearch(); } });
document.addEventListener("change", e => {
  const id = e.target.id;
  if (id === "bdbFile" && e.target.files[0]) return importBdb(e.target.files[0], "my");
  if (id === "addFile" && e.target.files.length) return importFiles(e.target.files);
  if (id === "commFile" && e.target.files.length) return importFiles(e.target.files);
  if (id === "verSel" || id === "cmpSel") {
    state[id === "verSel" ? "ver" : "cmp"] = e.target.value; store.set(id === "verSel" ? "ver" : "cmp", e.target.value);
    if (id === "cmpSel") { state.cmps = [e.target.value, ...state.cmps.slice(1).filter(x => x !== e.target.value)]; store.set("cmps", state.cmps); fillVerSel(); }
    $("#allEn").textContent = verName(state.cmp, true);
    return state.mode === "chapter" ? showChapter(state.b, state.c) : drawList();
  }
  if (id === "bkFile" && e.target.files[0]) return importBackup(e.target.files[0]);
  // 책을 바꾸면 장·절은 비움(책 전체), 장을 바꾸면 절은 비움(장 전체)
  if (id === "b1" || id === "c1") return fillCV($("#b1"), $("#c1"), $("#v1"), id === "b1" ? 0 : +$("#c1").value, 0);
  if (id === "b2" || id === "c2") return fillCV($("#b2"), $("#c2"), $("#v2"), id === "b2" ? 0 : +$("#c2").value, 0);
  if (id === "ttsRate" || id === "ttsRate2") { store.set("ttsRate", +e.target.value); if ($("#ttsRate2")) $("#ttsRate2").value = e.target.value; }
});
document.addEventListener("input", e => {
  if (e.target.classList.contains("copyin")) return checkCopy(e.target);
  if (e.target.id === "cardText") return renderCardImg();
  if (e.target.closest && e.target.closest(".outline-form")) return outlineChanged();
  if (e.target.id === "fs") { state.fs = +e.target.value; store.set("fs", state.fs); applyFs(); $("#fsv").textContent = state.fs + "px"; }
});
document.addEventListener("focusin", e => { if (e.target.closest && e.target.closest(".outline-form") && e.target.matches("textarea")) lastOutlineField = e.target; });
window.addEventListener("popstate", () => { if (!$("#sheet").hidden) { sheetStack = []; hideSheet(); } });
function applyFs() { document.documentElement.style.setProperty("--fs", state.fs + "px"); }

// ---------- 시작 ----------
(async function start() {
  document.documentElement.dataset.theme = state.theme;
  const m = location.hash.match(/^#(\d+)-(\d+)$/);
  if (m && +m[1] >= 1 && +m[1] <= 66) { state.b = +m[1]; state.c = +m[2]; }
  if (state.c > BOOKS[state.b-1][2]) state.c = 1;
  applyFs();
  try { GKO = await getJSON("data/gko.json"); } catch {}
  $("#allOrig").setAttribute("aria-pressed", String(state.allOrig));
  $("#allEn").setAttribute("aria-pressed", String(state.allEn));
  $("#glossBtn").setAttribute("aria-pressed", String(state.gloss));
  $("#korBtn").setAttribute("aria-pressed", String(state.kor));
  try {
    const km = await idb.get("meta", "kor"); state.hasKor = !!km; if (km && km.label) MYNAME = km.label;
    UVERS = (await idb.get("meta", "uvers")) || [];
    UCOMMS = (await idb.get("meta", "ucomms")) || [];
    await loadNotes();
  } catch (e) { console.warn(e); }
  if (!state.ver) state.ver = state.hasKor ? "my" : "krv";
  fillVerSel();
  $("#padName").textContent = (PADS[state.pad] || PADS.home)[1];
  $("#ttsBar").hidden = state.pad !== "tts";
  $("#ttsRate2").value = String(store.get("ttsRate", 1));
  $("#ttsLoop").setAttribute("aria-pressed", String(store.get("ttsLoop", false)));
  $("#splitBtn").setAttribute("aria-pressed", String(state.split));
  await showChapter(state.b, state.c);
  window.scrollTo(0, 0);
  if ("serviceWorker" in navigator) {
    // 새 버전이 올라오면 한 번 자동으로 다시 불러와 바로 반영
    const hadCtrl = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadCtrl && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(r => {
      r.update().catch(() => {});
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") r.update().catch(() => {}); });
    }).catch(() => {});
  }
})();
