/* ============================================================
   三星堆博物馆 · 数字导览  运行时
   - 1920×1080 舞台等比缩放
   - hash 路由 + 转场
   - 热点交互 / 页面族导航
   - 特殊交互：360° 旋转、结构部件放大、讲解、答题、视点切换
   ============================================================ */
(function () {
  'use strict';

  const W = 1920, H = 1080;
  const PAGES = window.PAGES || [];
  const HOT = window.HOT || {};
  const HOT_HEADER = window.HOT_HEADER || [];
  const RELIC_DETAIL = window.RELIC_DETAIL || {};

  /* ---------------- 语言 ---------------- */
  const EN_PAGE = window.EN_PAGE || {};
  const EN_TIPS = window.EN_TIPS || {};
  const EN_RELIC = window.EN_RELIC || {};
  const EN_SITE = window.EN_SITE || {};
  const EN_QUIZ = window.EN_QUIZ || {};
  const EN_PART = window.EN_PART || {};

  let LANG = 'zh';
  try { if (localStorage.getItem('sd-lang') === 'en') LANG = 'en'; } catch (e) { }
  // 便于分享/调试：index.html?lang=en 直接进英文
  const qLang = new URLSearchParams(location.search).get('lang');
  if (qLang === 'en' || qLang === 'zh') LANG = qLang;

  /** 语言分支：T('中文','English') */
  const T = (zh, en) => (LANG === 'en' ? en : zh);
  /** 热区提示翻译（含动态前缀） */
  function TIP(s) {
    if (!s || LANG !== 'en') return s;
    if (EN_TIPS[s]) return EN_TIPS[s];
    if (s.startsWith('选项 ')) return 'Option ' + s.slice(3);
    if (s.startsWith('视点 ')) return 'Viewpoint ' + s.slice(3);
    if (s.startsWith('第 ')) return s.replace('题', '').replace('第', 'Question ');
    return s;
  }
  const PAGE_NAME = (m) => (LANG === 'en' ? EN_PAGE[m.s] || m.n : m.n);
  const RELIC_NAME = (n) => (LANG === 'en' ? EN_RELIC[n] || n : n);
  const SITE_NAME = (n) => (LANG === 'en' ? EN_SITE[n] || n : n);

  const IMG = (s) => (LANG === 'en' ? `assets/pages/en/${s}.jpg` : `assets/pages/${s}.jpg`);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const slugOf = (s) => { const p = PAGES.find((x) => x.s === s); return p ? p.i : 0; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------------- 顺序序列 ---------------- */
  const SEQ = {
    cast: ['p01', 'p27', 'p30', 'p28', 'p29'],
    civ: ['p34', 'p31', 'p02', 'p32', 'p33'],
    hall: ['p22', 'p04', 'p18', 'p19', 'p20'],
    map: ['p05', 'p23', 'p24', 'p25'],
    arch: ['p15', 'p16', 'p17'],
    day: ['p42', 'p40', 'p09', 'p43', 'p41'],
    quiz: ['p37', 'p07', 'p38', 'p35', 'p36'],
    relic: ['p45', 'p49', 'p46', 'p47', 'p48'],
    detail: ['p50', 'p51', 'p52', 'p53']
  };
  // 序列内的“上一/下一”
  function stepIn(seq, cur, dir) {
    const i = seq.indexOf(cur);
    if (i < 0) return null;
    return seq[(i + dir + seq.length) % seq.length];
  }

  /* ---------------- 结构部件（p28 结构与连接） ---------------- */
  const PART_SETS = {
    p28: {
      frame: { x: 433, y: 131, w: 950, h: 817 },
      hint: '点击结构部件 · 放大查看',
      parts: [
        { x: 205, y: 248, w: 455, h: 324, label: '器身（主体）', desc: '器身整体一次铸造成型，是整器的承重与视觉主体。' },
        { x: 815, y: 92, w: 90, h: 293, label: '分铸柱部件', desc: '柱状构件先单独分铸，再与器身铸接，便于控制壁厚与纹饰。' },
        { x: 708, y: 332, w: 237, h: 260, label: '套接部件', desc: '以套接方式与主体连接，接缝处可见清晰的套合结构。' },
        { x: 5, y: 272, w: 128, h: 220, label: '铸接接口', desc: '分铸件与主体结合处形成的铸接接口，是判断铸造工艺的关键证据。' }
      ]
    }
  };

  /* ---------------- 答题数据 ---------------- */
  const QUIZ_ANS = { p37: 'D', p07: 'C', p38: 'A', p35: 'A', p36: 'B' };
  const QUIZ_DATA = {
    p37: [['A', '2005年'], ['B', '1936年'], ['C', '1986年'], ['D', '1929年']],
    p07: [['A', '铁制兵器'], ['B', '瓷质茶具'], ['C', '青铜面具'], ['D', '玻璃灯具']],
    p38: [['A', '象牙'], ['B', '玉璋'], ['C', '陶罐'], ['D', '石斧']],
    p35: [['A', '金沙遗址'], ['B', '广汉三星堆'], ['C', '十二桥遗址'], ['D', '宝墩遗址']],
    p36: [['A', '青铜神树'], ['B', '金冠带'], ['C', '青铜面具'], ['D', '青铜尊']]
  };
  const QUIZ_POS = [
    { x: 552, y: 519, w: 406, h: 113 }, { x: 993, y: 519, w: 406, h: 113 },
    { x: 552, y: 653, w: 406, h: 113 }, { x: 993, y: 653, w: 406, h: 113 }
  ];

  /* ============================================================
     状态
     ============================================================ */
  let cur = null;          // 当前 slug
  let curEl = null;
  const cache = {};        // slug -> element
  const loaded = {};       // slug -> true
  const state = {};        // 每页交互状态
  const stateOf = (s) => (state[s] = state[s] || {});
  let spinRAF = null, narrTimer = null, booted = false;

  /* ============================================================
     舞台缩放
     ============================================================ */
  function fit() {
    const vw = innerWidth, vh = innerHeight;
    const s = Math.min(vw / W, vh / H);
    $('#stage').style.transform = `translate(-50%,-50%) scale(${s})`;
    $('#stage').style.position = 'absolute';
    $('#stage').style.left = '50%';
    $('#stage').style.top = '50%';
  }
  addEventListener('resize', fit);

  /* ============================================================
     页面构建
     ============================================================ */
  function buildPage(slug) {
    if (cache[slug]) return cache[slug];
    const meta = PAGES.find((p) => p.s === slug);
    if (!meta) return null;

    const el = document.createElement('div');
    el.className = 'page';
    el.dataset.slug = slug;

    const img = new Image();
    img.src = IMG(slug);
    img.alt = PAGE_NAME(meta);
    img.onload = () => { el.dataset.ready = '1'; if (!booted) bootProgress(); };
    el.appendChild(img);

    // ---- 热点 ----
    const hdr = (window.NO_HEADER || []).includes(slug) ? [] :
      HOT_HEADER.filter((h) => h.act !== 'back' || slug !== 'p26');
    const list = (HOT[slug] || []).concat(hdr);
    list.forEach((h) => {
      if (h.x + h.w < 0 || h.y + h.h < 0) return;
      if (h.x > W || h.y > H) return;
      const b = document.createElement('button');
      b.className = 'hot';
      b.style.cssText = `left:${h.x}px;top:${h.y}px;width:${h.w}px;height:${h.h}px`;
      if (h.tip) { b.dataset.tip = TIP(h.tip); b.setAttribute('aria-label', TIP(h.tip)); }
      b.addEventListener('click', (e) => { e.stopPropagation(); onHot(slug, h, el, e); });
      b.addEventListener('mouseenter', (e) => showTip(el, b, TIP(h.tip)));
      b.addEventListener('mouseleave', hideTip);
      el.appendChild(b);
    });

    // ---- 页面专属装饰层 ----
    decorate(slug, el);

    cache[slug] = el;
    $('#pages').appendChild(el);
    return el;
  }

  /* ============================================================
     页面专属装饰（转台、部件层等）
     ============================================================ */
  function decorate(slug, el) {
    // 360° 转台
    const rd = RELIC_DETAIL[slug];
    if (rd && rd.model) {
      const wrap = document.createElement('div');
      wrap.className = 'spin-wrap';
      wrap.style.cssText = `left:${rd.model.x}px;top:${rd.model.y}px;width:${rd.model.w}px;height:${rd.model.h}px`;
      wrap.innerHTML = `
        <img class="spin-model" src="assets/models/${slug}.png" alt="文物三维视点" draggable="false">
        <div class="spin-beam"></div>
        <div class="spin-floor"></div>
        <div class="spin-ring"></div>
        <div class="spin-dot"></div>
        <div class="spin-deg">${T('点击下方按钮开始旋转', 'Tap a button below to rotate')}</div>`;
      el.appendChild(wrap);

      // 视点选中环
      const ring = document.createElement('div');
      ring.className = 'thumb-ring';
      ring.style.cssText = `left:${rd.thumbs[0]}px;top:${rd.ty}px;width:${rd.tw}px;height:${rd.th}px`;
      el.appendChild(ring);
    }

    // 结构部件层
    const ps = PART_SETS[slug];
    if (ps) {
      const frame = document.createElement('div');
      frame.className = 'part-frame';
      frame.style.cssText = `position:absolute;left:${ps.frame.x}px;top:${ps.frame.y}px;width:${ps.frame.w}px;height:${ps.frame.h}px;overflow:hidden;z-index:22;border-radius:2px`;

      const dim = document.createElement('div');
      dim.className = 'part-dim';
      frame.appendChild(dim);

      ps.parts.forEach((p, i) => {
        const d = document.createElement('div');
        d.className = 'part';
        d.dataset.i = i;
        d.style.cssText = `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;
          background-image:url(${IMG(slug)});background-size:${W}px ${H}px;
          background-position:${-(ps.frame.x + p.x)}px ${-(ps.frame.y + p.y)}px`;
        d.addEventListener('click', (e) => { e.stopPropagation(); togglePart(slug, el, i); });
        frame.appendChild(d);
      });
      frame.addEventListener('click', () => resetParts(slug, el));
      el.appendChild(frame);

      // 底部提示条
      const hint = document.createElement('div');
      hint.className = 'part-hint';
      hint.textContent = LANG === 'en' ? EN_PART[slug].hint : ps.hint;
      hint.style.top = (ps.frame.y + 16) + 'px';
      hint.style.bottom = 'auto';
      el.appendChild(hint);
    }

    // 讲解条
    if (['p09', 'p42', 'p40', 'p43', 'p41', 'p01', 'p27', 'p28', 'p29', 'p30'].includes(slug)) {
      const n = document.createElement('div');
      n.className = 'narr';
      n.innerHTML = `
        <div class="wave">${Array.from({ length: 14 }, (_, i) => `<i style="animation-delay:${(i * 0.09).toFixed(2)}s"></i>`).join('')}</div>
        <div class="meta"><b>${T('语音讲解', 'Audio guide')}</b><span>${T('正在播放 · 第 1 段', 'Playing · Part 1')}</span></div>
        <div class="pbar"><i></i></div>
        <button class="narr-stop" title="${T('停止','Stop')}">
          <svg viewBox="0 0 24 24" width="12" height="12"><rect x="6" y="6" width="12" height="12" fill="currentColor"/></svg>
        </button>`;
      el.appendChild(n);
      n.querySelector('.narr-stop').addEventListener('click', (e) => { e.stopPropagation(); stopNarrate(slug, el); });
    }

    // 答题：用真实 DOM 控件替换原图里的四个选项
    if (QUIZ_ANS[slug]) {
      const box = document.createElement('div');
      box.className = 'quiz-box';
      const opts = (LANG === 'en' && EN_QUIZ[slug]) ? EN_QUIZ[slug] : QUIZ_DATA[slug] || [];
      opts.forEach(([k, t], i) => {
        const pos = QUIZ_POS[i];
        const b = document.createElement('button');
        b.className = 'quiz-opt';
        b.dataset.k = k;
        b.style.cssText = `left:${pos.x}px;top:${pos.y}px;width:${pos.w}px;height:${pos.h}px`;
        b.innerHTML = `<b>${k}</b><span>${t}</span>`;
        b.addEventListener('click', (e) => { e.stopPropagation(); pickOption(slug, el, k); });
        b.addEventListener('mouseenter', (e) => showTip(el, b, TIP(`选项 ${k}`)));
        b.addEventListener('mouseleave', hideTip);
        box.appendChild(b);
      });
      el.appendChild(box);
      const v = document.createElement('div');
      v.className = 'verdict';
      v.innerHTML = `<div class="ico">✦</div><div class="txt"><div class="t"></div><div class="d"></div></div><div class="k">${T('点击任意处关闭', 'Tap anywhere to close')}</div>`;
      el.appendChild(v);
      v.addEventListener('click', () => v.classList.remove('on'));
    }

    // 文物探索卡片选中环
    if (SEQ.relic.includes(slug)) {
      const r = document.createElement('div');
      r.className = 'card-ring';
      el.appendChild(r);
    }

    // 文物探索分页页码
    if ((window.REL_PAGER || []).includes(slug)) {
      const i = window.REL_PAGER.indexOf(slug);
      const b = document.createElement('div');
      b.className = 'pager-badge';
      b.innerHTML = `<b>${String(i + 1).padStart(2, '0')}</b><span>/</span><em>0${window.REL_PAGER.length}</em>`;
      el.appendChild(b);
    }

    // 文明地图缩放层
    const MAP_BOX = { p05: { x: 524, y: 152, w: 892, h: 776 } };
    if (['p05', 'p23', 'p24', 'p25'].includes(slug)) {
      const bx = MAP_BOX[slug] || { x: 411, y: 120, w: 995, h: 842 };
      const f = document.createElement('div');
      f.className = 'map-frame';
      f.style.cssText = `left:${bx.x}px;top:${bx.y}px;width:${bx.w}px;height:${bx.h}px`;
      const l = document.createElement('div');
      l.className = 'map-layer';
      l.style.cssText = `background-image:url(${IMG(slug)});background-size:${W}px ${H}px;background-position:${-bx.x}px ${-bx.y}px`;
      f.appendChild(l);
      el.appendChild(f);
      const v = document.createElement('div');
      v.className = 'map-zoomv';
      v.textContent = '100%';
      v.style.left = (bx.x + bx.w) + 'px';
      v.style.top = (bx.y + 4) + 'px';
      el.appendChild(v);
    }
  }

  /* ============================================================
     交互动作分发
     ============================================================ */
  function onHot(slug, h, el, e) {
    ripple(el, e, h);
    if (h.to) return go(h.to);
    const act = h.act || '';
    if (!act || act === 'noop') return;
    const [name, arg] = act.split(':');

    switch (name) {
      case 'back': {
        const h = window.__hist || [];
        if (h.length > 1) { h.pop(); go(h[h.length - 1], { silent: true }); }
        else go('p26');
        break;
      }
      case 'lang': setLang(LANG === 'en' ? 'zh' : 'en'); break;
      case 'langPick': setLang(arg === 'en' ? 'en' : 'zh'); break;
      case 'toggle': toggleSwitch(el, arg); break;

      /* --- 铸造工艺 --- */
      case 'castPrev': go(stepIn(SEQ.cast, slug, -1)); break;
      case 'castNext': go(stepIn(SEQ.cast, slug, 1)); break;
      case 'structure': go('p28'); break;
      case 'demo': playDemo(slug, el); break;
      case 'demoPause': toast(T('演示已暂停','Demo paused')); break;
      case 'demoReset': resetParts(slug, el); toast(T('视图已复位','View reset')); break;

      /* --- 文明族 --- */
      case 'civPrev': go(stepIn(SEQ.civ, slug, -1)); break;
      case 'civNext': go(stepIn(SEQ.civ, slug, 1)); break;

      /* --- 地图 --- */
      case 'mapPan': toast(T('点击地图上的标记，查看地点信息','Tap a marker to see site info')); break;
      case 'mapCurrent': toast(SITE_NAME(arg) + T(' · 当前所在遗址',' · current site')); break;
      case 'mapPin': mapPin(el, arg); break;
      case 'mapDetail': toast(T('已展开地点详情','Site details opened')); break;
      case 'zoom': mapZoom(el, arg); break;

      /* --- 考古 --- */
      case 'archPrev': go(stepIn(SEQ.arch, slug, -1)); break;
      case 'archNext': go(stepIn(SEQ.arch, slug, 1)); break;

      /* --- 一天 --- */
      case 'narrate': startNarrate(slug, el); break;
      case 'narratePause': stopNarrate(slug, el); break;
      case 'sceneReset': resetParts(slug, el); toast(T('场景已复位','Scene reset')); break;
      case 'dayPrev': go(stepIn(SEQ.day, slug, -1)); break;
      case 'dayNext': go(stepIn(SEQ.day, slug, 1)); break;

      /* --- 答题 --- */
      case 'pick': pickOption(slug, el, arg); break;
      case 'confirm': confirmAnswer(slug, el); break;
      case 'quizNext': {
        const st = stateOf(slug);
        if (!st.picked) return toast(T('请先选择一个答案','Please pick an answer first'));
        go(stepIn(SEQ.quiz, slug, 1));
        break;
      }
      case 'restartQuiz': go('p37'); break;
      case 'restartAll': clearAll(); go('p26'); break;

      /* --- 文物探索 --- */
      case 'relic': selectRelic(slug, el, +arg); break;
      case 'relicPrev': cycleRelic(slug, el, -1); break;
      case 'relicNext': cycleRelic(slug, el, 1); break;
      case 'relicDetail': relicDetail(slug, el); break;
      case 'pagePrev': pageStep(slug, el, -1); break;
      case 'pageNext': pageStep(slug, el, 1); break;

      /* --- 文物详情 --- */
      case 'spin': toggleSpin(slug, el); break;
      case 'thumb': pickThumb(slug, el, +arg); break;
      case 'relicStep': go(stepIn(SEQ.detail, slug, +arg)); break;

      /* --- 其他 --- */
      case 'toast': toast(arg); break;
      case 'carousel': toast(T('左右切换浏览五大板块','Switch to browse the five sections')); break;
      case 'rate': rate(el, +arg); break;
      case 'submitFeedback': toast(T('感谢反馈 · 已记录','Thanks · feedback saved')); setTimeout(() => go('p39'), 900); break;
      case 'treePrev': case 'treeNext': skipNode(el, name === 'treeNext' ? 1 : -1); break;
      case 'treeAll': toast(T('已切换至神树全貌视图','Switched to full-tree view')); break;
      case 'treeNode': {
        const st = stateOf(slug);
        st.tn = +arg;
        toast((LANG === 'en'
          ? ['Overview', 'Tree structure', 'Bird figures', 'Tree details', 'Related relics']
          : ['整体观察', '树形结构', '鸟形构件', '神树细节', '相关文物'])[+arg] + T(' · 已聚焦', ' · focused'));
        break;
      }

      default: toast(T('该功能为原型演示','Prototype demo'));
    }
  }

  /* ============================================================
     360° 自动旋转
     ============================================================ */
  function toggleSpin(slug, el) {
    const wrap = $('.spin-wrap', el);
    if (!wrap) return;
    const st = stateOf(slug);
    const model = $('.spin-model', wrap);
    const floor = $('.spin-floor', wrap);
    const degEl = $('.spin-deg', wrap);
    const dot = $('.spin-dot', wrap);

    if (st.spinning) {
      st.spinning = false;
      cancelAnimationFrame(spinRAF);
      wrap.classList.remove('live');
      // 平滑归位
      model.style.transition = 'transform .9s cubic-bezier(.3,.9,.3,1),filter .9s ease';
      model.style.transform = 'scaleX(1) skewY(0deg)';
      model.style.filter = 'none';
      floor.style.transition = 'transform .9s,opacity .9s';
      floor.style.transform = 'scaleX(1)';
      floor.style.opacity = '.9';
      toast(T('已停止旋转','Rotation stopped'));
      return;
    }

    st.spinning = true;
    st.spinDeg = st._seed || 0;
    st._seed = 0;
    wrap.classList.add('live');
    model.style.transition = 'none';
    floor.style.transition = 'none';
    toast(T('360° 自动旋转 · 转动中','360° auto-rotate · spinning'));

    let last = performance.now();
    const SPEED = 44; // 度/秒
    const tick = (now) => {
      const dt = Math.min(64, now - last); last = now;
      st.spinDeg += (SPEED * dt) / 1000;
      const rad = (st.spinDeg * Math.PI) / 180;
      const c = Math.cos(rad), s = Math.sin(rad);
      const ac = Math.abs(c);
      // 正交投影压缩 + 轻微透视倾斜
      const sx = 0.30 + 0.70 * ac;
      const skew = s * 1.8;
      const front = c >= 0;
      model.style.transform = `scaleX(${sx.toFixed(4)}) skewY(${skew.toFixed(2)}deg)`;
      model.style.filter = `brightness(${(0.58 + 0.42 * ac).toFixed(3)}) saturate(${(0.72 + 0.28 * ac).toFixed(3)}) contrast(${(1 + 0.1 * (1 - ac)).toFixed(3)})`;
      floor.style.transform = `scaleX(${(0.42 + 0.58 * ac).toFixed(3)})`;
      floor.style.opacity = (0.28 + 0.62 * ac).toFixed(3);
      if (dot) dot.style.transform = `rotate(${(st.spinDeg).toFixed(1)}deg) translateY(-21px)`;
      if (degEl) degEl.textContent = `${front ? T('正面', 'Front') : T('背面', 'Back')} · ${Math.round(st.spinDeg % 360).toString().padStart(3, '0')}°`;
      if (st.spinning) spinRAF = requestAnimationFrame(tick);
    };
    spinRAF = requestAnimationFrame(tick);
  }

  function pickThumb(slug, el, i) {
    const rd = RELIC_DETAIL[slug];
    if (!rd) return;
    const st = stateOf(slug);
    if (st.thumb === i) return;
    st.thumb = i;
    const ring = $('.thumb-ring', el);
    if (ring) {
      ring.style.left = rd.thumbs[i] + 'px';
      ring.classList.add('on');
    }
    // 换视点：让模型转 1/4 圈
    const wrap = $('.spin-wrap', el);
    const model = $('.spin-model', wrap);
    const degEl = $('.spin-deg', wrap);
    model.style.transition = 'transform .85s cubic-bezier(.3,.9,.3,1),filter .85s ease';
    wrap.classList.add('live');
    model.style.transform = 'scaleX(.42) skewY(-4deg)';
    model.style.filter = 'brightness(.72) saturate(.8)';
    setTimeout(() => {
      model.style.transform = 'scaleX(1) skewY(0deg)';
      model.style.filter = 'none';
      if (degEl) degEl.textContent = T(`视点 ${i + 1} / 4`, `Viewpoint ${i + 1} / 4`);
    }, 430);
    toast(T(`切换至视点 ${i + 1}`, `Viewpoint ${i + 1}`));
  }

  /* ============================================================
     结构部件放大
     ============================================================ */
  function togglePart(slug, el, i) {
    const st = stateOf(slug);
    const ps = PART_SETS[slug];
    if (!ps) return;
    if (st.zoom === i) return resetParts(slug, el);

    st.zoom = i;
    const frame = $('.part-frame', el);
    const parts = $$('.part', el);
    frame.classList.add('dimming');
    parts.forEach((p, j) => {
      const on = j === i;
      p.classList.toggle('zoom', on);
      p.classList.toggle('dim', !on);
      if (on) {
        // 靠边的部件朝外侧扩展，避免被画框裁切
        const pp = ps.parts[j];
        const cxr = (pp.x + pp.w / 2) / ps.frame.w;
        const cyr = (pp.y + pp.h / 2) / ps.frame.h;
        const ox = cxr < 0.28 ? 12 : cxr > 0.72 ? 88 : 50;
        const oy = cyr < 0.24 ? 10 : cyr > 0.76 ? 90 : 50;
        p.style.transformOrigin = `${ox}% ${oy}%`;
      }
    });
    const hint = $('.part-hint', el);
    const en = LANG === 'en' ? EN_PART[slug] : null;
    if (hint) hint.textContent = en ? en.parts[i].label : ps.parts[i].label;
    toast(en ? en.parts[i].desc : ps.parts[i].desc);
  }

  function resetParts(slug, el) {
    const st = stateOf(slug);
    const ps = PART_SETS[slug];
    st.zoom = null;
    const frame = $('.part-frame', el);
    if (frame) frame.classList.remove('dimming');
    $$('.part', el).forEach((p) => { p.classList.remove('zoom', 'dim'); p.style.transformOrigin = '50% 50%'; });
    const hint = $('.part-hint', el);
    if (hint && ps) hint.textContent = LANG === 'en' ? EN_PART[slug].hint : ps.hint;
  }

  /* ============================================================
     语音讲解
     ============================================================ */
  function startNarrate(slug, el) {
    const n = $('.narr', el);
    if (!n) return;
    n.classList.add('on');
    const bar = $('.pbar i', n);
    const st = stateOf(slug);
    clearInterval(narrTimer);
    st.narr = 0;
    bar.style.transition = 'none';
    bar.style.width = '0%';
    requestAnimationFrame(() => {
      bar.style.transition = 'width 24s linear';
      bar.style.width = '100%';
    });
    toast(T('语音讲解开始播放','Audio guide started'));
    narrTimer = setTimeout(() => { n.classList.remove('on'); toast(T('讲解播放完毕','Narration finished')); }, 24000);
  }
  function stopNarrate(slug, el) {
    const n = $('.narr', el);
    if (n) n.classList.remove('on');
    clearTimeout(narrTimer);
    const bar = n && $('.pbar i', n);
    if (bar) { bar.style.transition = 'width .3s'; bar.style.width = '0%'; }
    toast(T('讲解已暂停','Narration paused'));
  }
  function playDemo(slug, el) {
    if (PART_SETS[slug]) {
      // 依次放大四个部件
      let i = 0;
      const ps = PART_SETS[slug];
      const run = () => {
        togglePart(slug, el, i);
        i++;
        if (i < ps.parts.length) setTimeout(run, 2100);
        else setTimeout(() => resetParts(slug, el), 2400);
      };
      run();
      toast(T('工艺演示 · 逐部件解析','Casting demo · part by part'));
      return;
    }
    toast(T('工艺演示播放中…','Casting demo playing…'));
  }

  /* ============================================================
     答题
     ============================================================ */
  function pickOption(slug, el, k) {
    const st = stateOf(slug);
    if (st.answered) return toast(T('本题已作答，点击「下一题」继续','Already answered — tap Next question'));
    st.picked = k;
    $$('.quiz-opt', el).forEach((d) => d.classList.toggle('sel', d.dataset.k === k));
  }

  function confirmAnswer(slug, el) {
    const st = stateOf(slug);
    if (!st.picked) return toast(T('请先选择一个答案','Please pick an answer first'));
    if (st.answered) return toast(T('本题已作答','Already answered'));
    const right = QUIZ_ANS[slug] || 'A';
    const ok = st.picked === right;
    st.answered = true;
    st.correct = ok;
    $$('.quiz-opt', el).forEach((d) => {
      d.classList.remove('sel');
      if (d.dataset.k === right) d.classList.add('right');
      else if (d.dataset.k === st.picked) d.classList.add('wrong');
      d.classList.add('locked');
    });
    const v = $('.verdict', el);
    if (v) {
      $('.ico', v).textContent = ok ? '\u2726' : '\u2727';
      $('.t', v).textContent = ok ? T('回答正确', 'Correct') : T('答案不太对', 'Not quite');
      $('.d', v).textContent = ok
        ? T(`正确答案 ${right} · 已解锁 1 条知识`, `Answer ${right} · 1 fact unlocked`)
        : T(`正确答案为 ${right} · 再想想看`, `The answer is ${right} · try again`);
      v.classList.add('on');
    }
  }

  /* ============================================================
     文物探索
     ============================================================ */
  const CARD_POS = [
    { x: 388, y: 240, w: 320, h: 360 }, { x: 730, y: 240, w: 319, h: 360 }, { x: 1071, y: 240, w: 321, h: 360 },
    { x: 388, y: 636, w: 320, h: 334 }, { x: 730, y: 636, w: 319, h: 334 }, { x: 1071, y: 636, w: 321, h: 334 }
  ];
  function frameCard(el, i) {
    const r = $('.card-ring', el);
    if (!r) return;
    const p = CARD_POS[i];
    Object.assign(r.style, { left: p.x + 'px', top: p.y + 'px', width: p.w + 'px', height: p.h + 'px' });
    r.classList.add('on');
  }
  function selectRelic(slug, el, i) {
    const cards = (window.REL_CARDS || {})[slug] || [];
    const c = cards[i];
    if (!c) return;
    const st = stateOf(slug);
    st.card = i;
    frameCard(el, i);
    if (c.to) {
      toast(T('正在打开：','Opening: ') + RELIC_NAME(c.n));
      setTimeout(() => go(c.to), 260);
    } else {
      toast(RELIC_NAME(c.n) + T(' · 该文物详情页尚未设计', ' · detail page not designed yet'));
    }
  }
  function cycleRelic(slug, el, dir) {
    const cards = (window.REL_CARDS || {})[slug] || [];
    if (!cards.length) return;
    const st = stateOf(slug);
    const i = ((st.card == null ? 0 : st.card) + dir + cards.length) % cards.length;
    st.card = i;
    frameCard(el, i);
    toast(RELIC_NAME(cards[i].n));
  }
  function relicDetail(slug, el) {
    const cards = (window.REL_CARDS || {})[slug] || [];
    const st = stateOf(slug);
    const i = st.card == null ? 0 : st.card;
    const c = cards[i];
    if (!c) return;
    if (c.to) go(c.to);
    else toast(RELIC_NAME(c.n) + T(' · 该文物详情页尚未设计', ' · detail page not designed yet'));
  }
  function pageStep(slug, el, dir) {
    const seq = window.REL_PAGER || [];
    const i = seq.indexOf(slug);
    if (i < 0) return;
    go(seq[(i + dir + seq.length) % seq.length]);
  }

  /* ============================================================
     文明地图 · 缩放与定位
     ============================================================ */
  function mapZoom(el, mode) {
    const st = stateOf(el.dataset.slug);
    let z = st.mz == null ? 1 : st.mz;
    if (mode === 'in') z = Math.min(2.8, +(z + 0.3).toFixed(2));
    else if (mode === 'out') z = Math.max(1, +(z - 0.3).toFixed(2));
    else if (mode === 'locate') z = 1.6;
    else z = 1;
    st.mz = z;
    const layer = $('.map-layer', el);
    if (layer) layer.style.transform = `scale(${z})`;
    const badge = $('.map-zoomv', el);
    if (badge) badge.textContent = Math.round(z * 100) + '%';
    if (mode === 'locate') toast(T('已定位：三星堆遗址','Located: Sanxingdui Site'));
    else if (mode === 'reset') toast(T('视图已复位','View reset'));
  }
  function mapPin(el, name) {
    const old = el.querySelector('.map-ping');
    if (old) old.remove();
    toast(T('查看：','View: ') + SITE_NAME(name));
  }

  /* ============================================================
     其他
     ============================================================ */
  function rate(el, n) {
    const marks = $$('.hot', el);
    const base = 340, w = 220, gap = 20;
    const i = 5 - n;
    marks.forEach((m) => m.classList.remove('on'));
    const target = marks.find((m) => {
      const x = parseFloat(m.style.left);
      return Math.abs(x - (base + i * 240)) < 4;
    });
    if (target) target.classList.add('on');
    toast(T(`评分：${['一星', '二星', '三星', '四星', '五星'][n - 1]} · 感谢反馈`,
      `Rating: ${n} / 5 · thanks for the feedback`));
  }
  function skipNode(el, dir) {
    const st = stateOf(el.dataset.slug);
    st.node = (st.node || 0) + dir;
    toast(T(`已切换至第 ${Math.abs(st.node) + 1} 个节点`, `Node ${Math.abs(st.node) + 1}`));
  }
  function clearAll() {
    Object.keys(state).forEach((k) => delete state[k]);
  }

  /* ============================================================
     特效
     ============================================================ */
  function ripple(el, e, h) {
    const r = document.createElement('div');
    r.className = 'ripple';
    const sz = Math.max(120, Math.min(360, (h.w || 200) * 1.6));
    r.style.cssText = `left:${h.x + h.w / 2}px;top:${h.y + h.h / 2}px;width:${sz}px;height:${sz}px`;
    $('#fx').appendChild(r);
    setTimeout(() => r.remove(), 780);
  }
  function showTip(el, b, txt) {
    if (!txt) return;
    let tip = $('#tip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; $('#stage').appendChild(tip); }
    tip.textContent = txt;
    const x = parseFloat(b.style.left), y = parseFloat(b.style.top), w = parseFloat(b.style.width);
    tip.style.left = clamp(x + w / 2, 90, W - 90) + 'px';
    tip.style.top = (y - 8) + 'px';
    tip.style.transform = 'translate(-50%,-100%)';
    tip.classList.add('on');
  }
  function hideTip() { const t = $('#tip'); if (t) t.classList.remove('on'); }

  let toastT = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2200);
  }

  /* ============================================================
     路由
     ============================================================ */
  function go(slug, opts = {}) {
    if (!slug || slug === cur) return;
    const el = buildPage(slug);
    if (!el) return;

    stopEffects();
    const prev = curEl;
    cur = slug;
    curEl = el;

    if (prev && prev !== el) {
      prev.classList.remove('on');
      prev.classList.add('leave');
      setTimeout(() => prev.classList.remove('leave'), 640);
    }
    el.classList.add('on');

    // 内部历史栈（file:// 下同样可用）
    window.__hist = window.__hist || [];
    if (!opts.silent && window.__hist[window.__hist.length - 1] !== slug) window.__hist.push(slug);
    // 坐标记忆（file:// 下 pushState 受限，降级为 hash）
    if (!opts.silent) {
      const h = '#/' + slug;
      if (location.hash !== h) {
        try { history.pushState({ slug }, '', h); }
        catch (err) { location.hash = '/' + slug; }
      }
    }

    // HUD
    const i = slugOf(slug);
    $('#hud-no').innerHTML = `<b>${String(i).padStart(2, '0')}</b><span>/ 54</span>`;
    $('#line i').style.width = (i / 54 * 100) + '%';
    const meta = PAGES[i - 1];
    const tag = $('#page-tag');
    tag.querySelector('b').textContent = LANG === 'en' ? PAGE_NAME(meta) : meta.n.replace(/\s*\d+\s*$/, '');
    tag.querySelector('i').textContent = `PAGE ${String(i).padStart(2, '0')} / 54`;
    tag.classList.add('on');
    clearTimeout(tag._t);
    tag._t = setTimeout(() => tag.classList.remove('on'), 2600);

    // 切换光晕
    const w = document.createElement('div');
    w.className = 'wipe';
    $('#fx').appendChild(w);
    setTimeout(() => w.remove(), 800);

    // 预加载
    preload(slug);
    // 重置该页交互视觉
    hideTip();
  }

  function stopEffects() {
    cancelAnimationFrame(spinRAF);
    clearTimeout(narrTimer);
  }

  function preload(slug) {
    const i = slugOf(slug);
    [i, i + 1, i - 1, i + 2].forEach((n) => {
      const p = PAGES[n - 1];
      if (p && !loaded[p.s]) {
        loaded[p.s] = true;
        const im = new Image(); im.src = IMG(p.s);
      }
    });
  }

  /* ============================================================
     启动
     ============================================================ */
  let bootStarted = false;
  function bootProgress() {
    if (bootStarted) return;
    bootStarted = true;
    if (/[?&]debug/.test(location.search)) document.body.classList.add('debug');
    if (/[?&]snap/.test(location.search)) document.body.classList.add('snap');
    if (/[?&]noboot/.test(location.search)) { finishBoot(); return; }
    let done = 0;
    // 只统计前 6 页的首屏加载
    const first = PAGES.slice(0, 6);
    first.forEach((p) => {
      const im = new Image();
      im.onload = im.onerror = () => {
        done++;
        const pct = Math.round((done / first.length) * 100);
        $('.boot-bar i').style.width = pct + '%';
        $('.boot-pct').textContent = pct + '%';
        if (done === first.length) setTimeout(finishBoot, 260);
      };
      im.src = IMG(p.s);
    });
  }

  function finishBoot() {
    if (booted) return;
    booted = true;
    const b = $('#boot');
    b.classList.add('done');
    setTimeout(() => { b.style.display = 'none'; }, 900);
    const slug = (location.hash || '').replace('#/', '') || 'p26';
    go(slug, { silent: true });
    setTimeout(() => {
      $('#hint-keys') && $('#hint-keys').classList.add('on');
    }, 800);
    // 调试：?auto=spin|part:0|thumb:2|narr|pick:B&confirm
    const auto = new URLSearchParams(location.search).get('auto');
    if (auto) setTimeout(() => runAuto(auto), 1000);
  }

  function runAuto(a) {
    const el = curEl; if (!el) return;
    a.split(',').forEach((one) => {
      const [k, v] = one.split(':');
      if (k === 'spin') { stateOf(cur)._seed = v ? +v : 0; toggleSpin(cur, el); }
      if (k === 'part') togglePart(cur, el, +(v || 0));
      if (k === 'thumb') pickThumb(cur, el, +(v || 0));
      if (k === 'narr') startNarrate(cur, el);
      if (k === 'pick') pickOption(cur, el, v || 'A');
      if (k === 'confirm') confirmAnswer(cur, el);
      if (k === 'toggle') toggleSwitch(el, v);
      if (k === 'index') openIndex();
      if (k === 'page') pageStep(cur, el, +v);
      if (k === 'relic') selectRelic(cur, el, +(v || 0));
      if (k === 'lang') setLang(v || 'en');
      if (k === 'zoom') toast(T('交互演示','Demo'));
    });
  }

  /* ============================================================
     语言切换
     ============================================================ */
  function applyChromeLang() {
    document.documentElement.lang = LANG === 'en' ? 'en' : 'zh-CN';
    document.title = T('三星堆博物馆 · 数字导览', 'Sanxingdui Museum · Digital Guide');

    const bt = $('.boot-title'), bs = $('.boot-sub');
    if (bt) bt.textContent = T('三星堆博物馆', 'Sanxingdui Museum');
    if (bs) bs.textContent = T('SANXINGDUI MUSEUM · 数字导览', 'SANXINGDUI MUSEUM · DIGITAL GUIDE');

    const head = $('#index-panel .ix-head');
    if (head) {
      head.querySelector('b').textContent = T('页面总览', 'All Screens');
      head.querySelector('span').textContent = T('共 54 屏 · 点击直达', '54 screens · tap to open');
    }
    const titles = {
      '#btn-index': T('页面总览 (M)', 'All screens (M)'),
      '#btn-prev': T('上一页 (←)', 'Previous (←)'),
      '#btn-next': T('下一页 (→)', 'Next (→)'),
      '#btn-full': T('全屏 (F)', 'Fullscreen (F)'),
      '#ix-close': T('关闭', 'Close')
    };
    Object.keys(titles).forEach((k) => { const e = $(k); if (e) e.title = titles[k]; });

    $$('.ix-item').forEach((d) => {
      const p = PAGES.find((x) => x.s === d.dataset.slug);
      if (!p) return;
      d.querySelector('span').textContent = PAGE_NAME(p);
      const im = d.querySelector('img');
      if (im) { im.removeAttribute('src'); im.dataset.src = IMG(p.s); }
    });
  }

  /** 切换语言：清空已构建页面，用另一套图片与文案重建 */
  function setLang(l) {
    if (l === LANG) return toast(T('当前已是简体中文', 'Already in English'));
    LANG = l;
    try { localStorage.setItem('sd-lang', l); } catch (e) { }
    document.body.classList.toggle('en', l === 'en');

    Object.keys(cache).forEach((s) => {
      const el = cache[s];
      if (el && el.parentNode) el.parentNode.removeChild(el);
      delete cache[s];
    });
    Object.keys(loaded).forEach((s) => delete loaded[s]);

    const keep = cur;
    cur = null;
    curEl = null;
    applyChromeLang();
    go(keep || 'p26', { silent: true });
    toast(l === 'en' ? 'Switched to English' : '已切换为简体中文');
  }

  /* ---------------- HUD / 键盘 ---------------- */
  function initUI() {
    $('#btn-prev').onclick = () => {
      const i = slugOf(cur);
      if (i > 1) go(PAGES[i - 2].s);
    };
    $('#btn-next').onclick = () => {
      const i = slugOf(cur);
      if (i < 54) go(PAGES[i].s);
    };
    $('#btn-full').onclick = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    };
    $('#btn-index').onclick = openIndex;
    $('#ix-close').onclick = () => $('#index-panel').classList.remove('on');

    // 总览
    const grid = $('#ix-grid');
    PAGES.forEach((p) => {
      const d = document.createElement('div');
      d.className = 'ix-item';
      d.dataset.slug = p.s;
      d.innerHTML = `<em>${String(p.i).padStart(2, '0')}</em><img data-src="${IMG(p.s)}" alt=""><span>${PAGE_NAME(p)}</span>`;
      d.onclick = () => { go(p.s); $('#index-panel').classList.remove('on'); };
      grid.appendChild(d);
    });

    addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if ($('#index-panel').classList.contains('on')) return $('#index-panel').classList.remove('on');
        const h = window.__hist || [];
        if (h.length > 1) { h.pop(); return go(h[h.length - 1], { silent: true }); }
        return go('p26');
      }
      if (e.key === 'ArrowLeft') $('#btn-prev').click();
      if (e.key === 'ArrowRight') $('#btn-next').click();
      if (e.key === 'f' || e.key === 'F') $('#btn-full').click();
      if (e.key === 'm' || e.key === 'M') {
        $('#index-panel').classList.contains('on') ? $('#index-panel').classList.remove('on') : openIndex();
      }
      if (e.key === 'd' || e.key === 'D') document.body.classList.toggle('debug');
    });

    addEventListener('popstate', () => {
      const slug = (location.hash || '').replace('#/', '');
      if (slug && slug !== cur) go(slug, { silent: true });
    });

    // 鼠标移动才显示 HUD，静止后自动隐去（避免遮挡页面内容）
    let idleT = null;
    const hud = $('#hud');
    addEventListener('mousemove', () => {
      hud.classList.add('show');
      clearTimeout(idleT);
      idleT = setTimeout(() => { if (!hud.matches(':hover')) hud.classList.remove('show'); }, 2200);
    });
    hud.addEventListener('mouseenter', () => { clearTimeout(idleT); hud.classList.add('show'); });
    hud.addEventListener('mouseleave', () => {
      clearTimeout(idleT);
      idleT = setTimeout(() => hud.classList.remove('show'), 900);
    });
  }

  function openIndex() {
    $$('.ix-item').forEach((d) => {
      d.classList.toggle('on', d.dataset.slug === cur);
      const im = d.querySelector('img');
      if (im && !im.src && im.dataset.src) im.src = im.dataset.src;
    });
    $('#index-panel').classList.add('on');
  }

  /* ============================================================
     Debug：热区可视化
     ============================================================ */
  const dbgStyle = document.createElement('style');
  dbgStyle.textContent = `
    body.debug .hot{background:rgba(255,80,80,.18)!important;outline:1px solid rgba(255,120,120,.65)}
    body.debug .hot::before{content:attr(data-tip);position:absolute;left:0;top:0;font-size:11px;color:#fff;background:rgba(0,0,0,.7);padding:1px 4px;white-space:nowrap}
    body.debug .part{outline:1px dashed #4fd}
  `;
  document.head.appendChild(dbgStyle);

  /* ---------------- init ---------------- */
  document.body.classList.toggle('en', LANG === 'en');
  applyChromeLang();
  fit();
  initUI();
  bootProgress();

  const initSlug = (location.hash || '').replace('#/', '');
  if (initSlug && PAGES.some((p) => p.s === initSlug)) {
    // 直接进入指定页（跳过首屏等待）
  }

  window.__nav = go;
  window.__dbg = { state, buildPage, cache };
})();
