/* NextGen Sales — interactions
   Motion follows the brand book: quiet (fade + rise 8px), amber arrives
   (slide 16px), blue pulses (live call), aqua locks (booking only).
   Review helpers: ?open=services|work|resources|about pins a mega-menu open.
                   ?story=end shows the hero story's final frame, ?story=<0..11> any frame.
                   ?how=<0..1> pins the how-it-works scene at that progress. */
(() => {
  document.documentElement.classList.toggle('has-gsap', !!window.gsap);
  // show the page first, then set it up: on a slow phone this script takes about a second
  if (document.hidden) start(); else requestAnimationFrame(() => setTimeout(start));

  function start() {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(location.search);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };

  const G = window.gsap, FLIP = window.Flip;
  const still = reduced || !G;
  if (G) {
    if (FLIP) G.registerPlugin(FLIP);
  }
  const DESK = '(min-width: 1024px)';
  // Read native scroll coordinates only while a scene is visible.
  function scrub(trigger, progress, fn) {
    let frame = 0;
    function draw() {
      frame = 0;
      fn(clamp(progress(trigger.getBoundingClientRect())));
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(draw); }
    const io = new IntersectionObserver(([e]) => {
      window[e.isIntersecting ? 'addEventListener' : 'removeEventListener']('scroll',schedule,{passive:true});
      schedule();
    });
    io.observe(trigger);
    addEventListener('resize',schedule);
    draw();
    return () => {
      io.disconnect();
      removeEventListener('scroll',schedule);
      removeEventListener('resize',schedule);
      cancelAnimationFrame(frame);
    };
  }
  // a loop on GSAP's ticker that only runs while asked to
  function ticker(fn) {
    let on = false;
    const step = time => fn(time * 1000);
    return want => { if (want === on) return; on = want; if (G) G.ticker[want ? 'add' : 'remove'](step); };
  }

  /* ---------------- tool logos: files in assets/logos ---------------- */
  const PNG_LOGOS = ['clay', 'cognism', 'instantly', 'aircall', 'smartlead', 'orum'];
  const logoSrc = n => `assets/logos/${n}.${PNG_LOGOS.includes(n) ? 'png' : 'svg'}`;

  /* ---------------- toast ---------------- */
  const toastEl = $('#toast');
  let toastT;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('on'), 4000);
  }

  /* ---------------- theme: light / dark ---------------- */
  (function theme() {
    const groups = $$('[data-theme-toggle]');
    const os = () => (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    function apply(mode) {
      document.documentElement.setAttribute('data-theme', mode);
      document.documentElement.setAttribute('data-mode', mode); // drives section tones and the .hl highlight
      groups.forEach(g => $$('button', g).forEach(b => b.setAttribute('aria-checked', String(b.dataset.set === mode))));
    }
    const saved = store.get('ng-theme');
    apply(saved === 'light' || saved === 'dark' ? saved : os());
    groups.forEach(g => $$('button', g).forEach(b => b.addEventListener('click', () => {
      store.set('ng-theme', b.dataset.set);
      const run = () => apply(b.dataset.set);
      if (document.startViewTransition && !reduced) document.startViewTransition(run); else run();
    })));
    // until the visitor picks one, keep following the OS if it changes
    matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { const t = store.get('ng-theme'); if (t !== 'light' && t !== 'dark') apply(os()); });
  })();

  /* ---------------- next free slot (Irish / UK time) ---------------- */
  (function nextSlot() {
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Dublin', weekday: 'short', hour: '2-digit', hour12: false });
    const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const d = days.indexOf(parts.weekday), h = parseInt(parts.hour, 10);
    let label;
    if (d < 5 && h < 15) label = `Today ${String(Math.max(10, h + 2)).padStart(2, '0')}:30`;
    else { let n = (d + 1) % 7; while (n > 4) n = (n + 1) % 7; label = `${n === (d + 1) % 7 ? 'Tomorrow' : days[n]} 10:30`; }
    $$('[data-next-slot]').forEach(el => (el.textContent = label));
  })();

  if ($('#header')) { // the ad landing pages have no menus
  /* ---------------- promo ---------------- */
  const promo = $('#promo');
  // two announcements take turns, month by month
  if (new Date().getMonth() % 2 === 0) {
    $('.badge', promo).textContent = 'Free';
    $('.promo-l', promo).textContent = '30-minute pipeline teardown, Thursdays, Irish/UK time.';
    $('.promo-go', promo).textContent = 'Book a slot';
    $('a', promo).setAttribute('href', '#book');
  }
  // a dismissal lasts 14 days
  if (Date.now() - (+store.get('ng-promo') || 0) < 12096e5) promo.hidden = true;
  $('[data-dismiss="promo"]').addEventListener('click', () => { promo.hidden = true; store.set('ng-promo', String(Date.now())); });

  /* =================================================================
     MEGA-MENU: one surface that morphs between panels
     ================================================================= */
  const header = $('#header');
  const nav = $('.nav');
  const mega = $('#mega');
  const scrim = $('#scrim');
  const triggers = $$('.nav-trigger[data-menu]'); // Pricing is a plain link
  const order = triggers.map(t => t.dataset.menu);
  const panels = Object.fromEntries($$('.mega-panel').map(p => [p.dataset.panel, p]));
  const pinned = order.includes(params.get('open'));
  let current = null, openT, closeT, leaveT;

  Object.values(panels).forEach(p => {
    p.querySelectorAll('.mp-tier, .mp-layer, .mp-item, .mp-feature, .mp-foot').forEach((el, i) => { el.classList.add('stg'); el.style.setProperty('--i', i); });
  });
  $$('.mp-feature').forEach(f => f.addEventListener('pointermove', e => {
    const r = f.getBoundingClientRect();
    f.style.setProperty('--sx', (e.clientX - r.left) + 'px');
    f.style.setProperty('--sy', (e.clientY - r.top) + 'px');
  }));

  function place(key) {
    const t = triggers[order.indexOf(key)], p = panels[key];
    const nr = nav.getBoundingClientRect(), tr = t.getBoundingClientRect();
    const w = p.offsetWidth, h = p.offsetHeight;
    const center = tr.left - nr.left + tr.width / 2;
    let x = clamp(center - w / 2, 16, nr.width - w - 16);
    if (w > nr.width - 32) x = (nr.width - w) / 2;
    mega.style.setProperty('--mw', w + 'px');
    mega.style.setProperty('--mh', h + 'px');
    mega.style.setProperty('--mx', x + 'px');
  }
  function open(key) {
    clearTimeout(closeT); clearTimeout(openT);
    if (key === current) return;
    const next = panels[key];
    if (current !== null && mega.classList.contains('is-open')) {
      const dir = Math.sign(order.indexOf(key) - order.indexOf(current));
      const prev = panels[current];
      mega.classList.add('is-morphing');
      prev.style.setProperty('--dir', dir);
      prev.classList.remove('is-active'); prev.classList.add('is-leaving');
      clearTimeout(leaveT); leaveT = setTimeout(() => prev.classList.remove('is-leaving'), 400);
      next.classList.remove('is-leaving');
      next.style.transition = 'none'; next.style.setProperty('--dir', dir); void next.offsetWidth; next.style.transition = '';
    } else {
      mega.classList.remove('is-morphing');
      Object.values(panels).forEach(p => { p.classList.remove('is-active', 'is-leaving'); p.style.setProperty('--dir', 0); });
      mega.style.transition = 'none'; place(key); void mega.offsetWidth; mega.style.transition = '';
    }
    place(key);
    next.classList.add('is-active');
    mega.classList.add('is-open'); header.classList.add('has-open'); scrim.classList.add('is-on');
    triggers.forEach(t => t.setAttribute('aria-expanded', String(t.dataset.menu === key)));
    current = key;
  }
  function close({ focus = false } = {}) {
    if (pinned) return;
    clearTimeout(openT); clearTimeout(closeT);
    if (current === null) return;
    const t = triggers[order.indexOf(current)];
    mega.classList.remove('is-open', 'is-morphing'); header.classList.remove('has-open'); scrim.classList.remove('is-on');
    triggers.forEach(tr => tr.setAttribute('aria-expanded', 'false'));
    current = null;
    if (focus) t.focus();
  }
  const scheduleClose = () => { clearTimeout(closeT); closeT = setTimeout(close, 220); };
  triggers.forEach(t => {
    const key = t.dataset.menu;
    t.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(closeT);
      if (current !== null) open(key);
      else { clearTimeout(openT); openT = setTimeout(() => open(key), 90); }
    });
    t.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { clearTimeout(openT); scheduleClose(); } });
    t.addEventListener('click', () => (current === key ? close() : open(key)));
    t.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); open(key); requestAnimationFrame(() => panels[key].querySelector('a')?.focus()); } });
  });
  mega.addEventListener('pointerenter', () => clearTimeout(closeT));
  mega.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') scheduleClose(); });
  scrim.addEventListener('click', () => close());
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && current) close({ focus: true }); });
  nav.addEventListener('focusout', e => { if (current && !nav.contains(e.relatedTarget)) close(); });
  mega.addEventListener('click', e => { if (e.target.closest('a')) close(); });
  addEventListener('resize', () => { if (current) place(current); });
  if (pinned) (document.fonts?.ready || Promise.resolve()).then(() => open(params.get('open')));

  /* ---------------- squeeze the header into a pill once the page scrolls ---------------- */
  (function squeeze() {
    const wide = matchMedia('(min-width: 1024px)');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const logo = $('.logo', nav), list = $('.nav-list', nav), actions = $('.nav-actions', nav);
    const movers = () => [logo, list, ...[...actions.children].filter(k => !k.classList.contains('nav-slot'))];
    const hs = () => getComputedStyle(header), v = n => parseFloat(hs().getPropertyValue(n)) || 0;
    // Width the pill needs: logo + links + visible CTAs, two equal gaps, and the pill's own padding.
    function fit() {
      const aGap = parseFloat(getComputedStyle(actions).columnGap) || 0;
      const kids = [...actions.children].filter(k => !k.classList.contains('nav-slot') && getComputedStyle(k).display !== 'none');
      const aW = kids.reduce((w, k) => w + k.offsetWidth, 0) + aGap * Math.max(0, kids.length - 1);
      const w = v('--sq-logo') + list.scrollWidth + aW + v('--sq-gap') * 2 + v('--sq-pl') + v('--sq-pr'); // the pill shows only the logo mark
      nav.style.setProperty('--nav-fit', Math.ceil(w) + 'px');
    }
    // Pill edges follow the nav's laid-out box (nav itself never carries a transform).
    function pill() {
      const h = header.getBoundingClientRect(), n = nav.getBoundingClientRect();
      header.style.setProperty('--pill-l', (n.left - h.left) + 'px');
      header.style.setProperty('--pill-r', (h.right - n.right) + 'px');
    }
    let on = null;
    function set(next) {
      if (next === on) return;
      const first = on !== null && !still.matches;
      const els = movers();
      const before = first ? els.map(e => e.getBoundingClientRect().left) : null;   // includes any in-flight transform
      els.forEach(e => { e.style.transition = 'none'; e.style.transform = ''; });
      on = next;
      if (on) fit();
      header.classList.toggle('is-squeezed', on);
      if (on) pill();
      if (current) place(current);
      if (!first) return;
      els.forEach((e, i) => { const dx = before[i] - e.getBoundingClientRect().left; if (Math.abs(dx) > .5) e.style.transform = `translateX(${dx}px)`; });
      void nav.offsetWidth;
      els.forEach(e => { e.style.transition = 'transform var(--dur-lock) var(--ease-out)'; e.style.transform = ''; });
    }
    // Hysteresis so a scroll hovering near the top can't flicker between states.
    const update = () => set(wide.matches && (on ? scrollY > 0 : scrollY > 8));
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', () => { if (on) { fit(); pill(); } });
    wide.addEventListener('change', () => { on = null; header.classList.remove('is-squeezed'); update(); });
    (document.fonts?.ready || Promise.resolve()).then(() => { if (on) { fit(); pill(); } });
    update();
  })();

  /* ---------------- mark the section the current page belongs to ---------------- */
  (function current() {
    const file = location.pathname.split('/').pop() || 'index.html';
    const group = /^service/.test(file) ? 'services' : /^case/.test(file) ? 'results'
      : /^(tools?|sdr-cost|claude-code|playbook|blog|post|resources|newsletter|uk-ireland)/.test(file) ? 'resources'
      : /^(about|team|careers|contact)/.test(file) ? 'company' : null;
    if (group && order.includes(group)) triggers[order.indexOf(group)].classList.add('is-here');
    if (/^pricing/.test(file)) $('a.nav-trigger').classList.add('is-here');
    $$('.foot-col a, .msheet-body a').forEach(a => { if (a.getAttribute('href') === file) a.setAttribute('aria-current', 'page'); });
  })();

  /* ---------------- mobile sheet ---------------- */
  const sheet = $('#msheet');
  const burger = $('.nav .burger');
  function setSheet(on) {
    sheet.classList.toggle('is-open', on);
    sheet.setAttribute('aria-hidden', String(!on));
    burger.setAttribute('aria-expanded', String(on));
    document.body.classList.toggle('is-locked', on);
    if (on) setTimeout(() => sheet.querySelector('.macc button')?.focus(), 50); else burger.focus();
  }
  burger.addEventListener('click', () => setSheet(true));
  $$('[data-close-sheet]', sheet).forEach(b => b.addEventListener('click', () => setSheet(false)));
  $$('.msheet-body a', sheet).forEach(a => a.addEventListener('click', () => setSheet(false)));
  $$('.macc > button', sheet).forEach(b => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-expanded') !== 'true';
    $$('.macc > button', sheet).forEach(o => o.setAttribute('aria-expanded', 'false'));
    b.setAttribute('aria-expanded', String(on));
  }));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.classList.contains('is-open')) setSheet(false); });
  matchMedia('(min-width: 1024px)').addEventListener('change', e => { if (e.matches && sheet.classList.contains('is-open')) setSheet(false); });
  }

  /* Illustrative workflows. The HTML holds the completed state. One clock per
     panel drives entrances, text and counters, including pause and replay. */
  const mobileFlow = matchMedia('(max-width: 767px)');
  function onceVisible(el, run, threshold = 0.3) {
    if (still) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < threshold) return;
      io.disconnect();
      run();
    }, { threshold });
    io.observe(el);
  }
  function controls(root) {
    const strip = document.createElement('div');
    strip.className = 'flow-controls';
    strip.innerHTML = '<div><i></i></div><button type="button">Pause</button><button type="button">Play it again</button>';
    root.append(strip);
    return strip;
  }
  function observePlayback(el, update) {
    let visible = false;
    const sync = () => update(visible && !document.hidden);
    new IntersectionObserver(([e]) => {
      visible = e.intersectionRatio >= .25;
      sync();
    }, { threshold: [0, .25] }).observe(el);
    document.addEventListener('visibilitychange', sync);
  }
  function buildFloor(root) {
    const log = $('.flow-log', root), seed = log.innerHTML;
    const totals = $$('.flow-totals strong', root);
    const notice = $('.flow-notice', root);
    const names = $$('.flow-row > span', log).map(s => s.textContent.split(' · '));
    function colour(row, status) {
      row.dataset.outcome = status.trim().split(' ')[0];
    }
    $$('.flow-row', log).forEach(r => colour(r, $('b', r).textContent));
    const base = totals.map(n => +n.textContent.replace(/,/g, ''));
    const say = (n, v) => (n.textContent = v.toLocaleString('en-IE'));
    let sum;
    let index, connects, next, begin, result, booked, resolved, noticeAt, won;
    function reset() {
      log.innerHTML = seed;
      $$('.flow-row', log).forEach(r => colour(r, $('b', r).textContent));
      sum = [...base];
      totals.forEach((n,i) => say(n, sum[i]));
      index = connects = next = 0;
      noticeAt = null;
    }
    function render(t) {
      if (t >= next) {
        begin = t;
        next = t + 1.8 + Math.random() * .8;
        const row = log.lastElementChild;
        log.prepend(row);
        const rep = names[(index + 1) % 3][0];
        $('span', row).textContent = rep + ' · ' + names[(index + 3) % names.length][1];
        result = ['Connected','Voicemail','Connected','No answer','Connected','Connected'][index++ % 6];
        booked = resolved = false;
        say(totals[0], ++sum[0]);
        if (noticeAt == null) notice.style.opacity = 0;
      }
      const age = t - begin, row = log.firstElementChild;
      const drop = -100 * (1 - easeOut(clamp(age/.32)));
      for (const r of log.children) r.style.transform = drop ? 'translateY(' + drop + '%)' : '';
      const live = result === 'Connected';
      if (age >= .55 && !resolved && live) {
        resolved = true;
        say(totals[1], ++sum[1]);
        connects++;
      }
      if (live && age > 1.4 && connects % 4 === 0 && !booked) {
        booked = true;
        noticeAt = t;
        won = row;
        say(totals[2], ++sum[2]);
        $('span', notice).textContent = 'Meeting booked by ' + $('span', row).textContent.split(' · ')[0];
      }
      const status = age < .55 ? 'Dialling' : booked ? 'Meeting booked' : result;
      colour(row, status);
      $('b', row).firstChild.nodeValue = status + ' ';
      $('time', row).textContent = age < .55 ? '…' : live ? formatCall(252 * clamp((age-.55)/.85)) : '00:23';
      if (noticeAt != null) {
        const p = easeOut(clamp((t-noticeAt)/.24))*clamp((noticeAt+4-t)/.25);
        notice.style.opacity = p;
        notice.style.transform = 'translateX(' + 24*(1-p) + 'px)';
        const q = clamp((t-noticeAt)/.9);
        won.style.setProperty('--flash', 1-q);
        totals[2].style.transform = 'scale(' + (1+.22*Math.sin(Math.PI*clamp(q*2))) + ')';
      }
    }
    return { render, reset };
  }
  function formatCall(value) {
    const s = Math.floor(value);
    return [Math.floor(s/60), s%60].map(v => String(v).padStart(2,'0')).join(':');
  }
  const examples = [
    ['Harbour Pay','is hiring 3 SDRs','Ireland','Mae','find fintechs hiring SDRs in IE/UK','212 job posts'],
    ['Northlight Analytics','raised €12M Series A','UK','Eli','find UK companies raising Series A','212 funding alerts'],
    ['Kestrel Logistics','appointed a new CRO','UK','Sam','find new revenue leaders in the UK','212 role changes']
  ];
  $$('[data-flow]').forEach(root => {
    const kind = root.dataset.flow, home = kind === 'home', trip = kind === 'triptych';
    const floor = kind === 'floor' && buildFloor(root);
    const prompt = $('[data-type]', root);
    let command = prompt?.textContent;
    const bars = $('.flow-wave', root);
    if (bars) bars.innerHTML = Array.from({length:52}, (_,i) =>
      `<i style="height:${15 + 82*Math.abs(Math.sin(i*.53)*Math.cos(i*.21))}%"></i>`).join('');
    if (kind === 'claude') {
      const pre = document.createElement('pre'), copy = document.createElement('button');
      pre.className = 'flow-alt';
      pre.textContent = $$('.flow-term > div',root).map(d => d.textContent).join('\n');
      copy.className = 'flow-copy';
      copy.textContent = 'Copy session';
      root.append(pre, copy);
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(pre.textContent); copy.textContent = '✓ Copied'; }
        catch { pre.classList.remove('flow-alt'); copy.textContent = 'Select text below'; return; }
        setTimeout(() => copy.textContent = 'Copy session', 1500);
      };
    }
    const panels = trip ? [...root.children] : [];
    if (trip) {
      panels.forEach(p => { p.classList.remove('rv'); p.classList.add('in'); p.setAttribute('aria-hidden','true'); });
      $$('.line',root).slice(1).forEach((l,i) => l.dataset.at = 1.8+i*.24);
      panels[1].dataset.at = 3;
      $$('tbody tr',root).forEach((r,i) => r.dataset.at = 3.3+i*.06);
      panels[2].dataset.at = 5.5;
      $$('.slack-msg',root).forEach((r,i) => r.dataset.at = 5.8+i*.45);
    }
    if (still || (home && params.get('story') === 'end')) return;

    const strip = controls(root), [pause,replay] = $$('button',strip), progress = $('i',strip);
    const clock = $('[data-clock]',root), status = $('[data-status]',root);
    const meter = $('[data-meter]',root), counter = $('[data-count]',root);
    const cursor = $('.ad-action svg', root);
    const paths = $$('.flow-nodes path',root);
    const transfers = $$('.flow-content .flow-row i',root);
    const spins = $$('.st',root), slides = $$('.flow-slides i',root);
    const checks = $$('[data-check]',root).map(el => [el,el.textContent]);
    const entries = floor ? [] : $$('[data-at]',root).map(el => {
      const card = el.classList.contains('flow-card');
      return { el, at:+el.dataset.at, card, side:el.classList.contains('flow-alert'),
        panel: panels.includes(el), touch: el.matches('.flow-nodes b') && el.parentElement };
    });
    const cards = entries.filter(e => e.card);
    const body = $('.flow-body',root);
    const bookedAt = home ? 7.6 : 8.7;
    const add = (parent, cls, tag = 'i') => {
      const el = document.createElement(tag);
      el.className = cls;
      parent.append(el);
      return el;
    };
    const ring = home && add($('.flow-agent',root),'flow-ring');
    const burst = clock && add(clock.closest('.flow-card'),'flow-burst');

    // Parts that travel between cards. Measured when first needed, and again
    // after a resize or a new example.
    const chips = kind === 'outbound' ? checks.filter(([,v]) => v === 'Verified').map(([el]) => {
      const row = el.closest('.flow-row'), chip = add(body,'flow-chip');
      chip.textContent = $('span',row).textContent;
      return { row, chip };
    }) : [];
    const nodes = $$('.flow-nodes .flow-row',root);
    let wire, wireDot, wireLen = 0, measured = false;
    if (home) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('class','flow-wire');
      svg.innerHTML = '<path/><path pathLength="1"/><circle r="5"/>';
      body.append(svg);
      [,wire,wireDot] = svg.children;
    }
    function measure() {
      measured = true;
      const o = body.getBoundingClientRect();
      const at = el => { const r = el.getBoundingClientRect(); return { l:r.left-o.left, r:r.right-o.left, t:r.top-o.top, b:r.bottom-o.top, m:r.top-o.top+r.height/2 }; };
      if (home) {
        const a = at($('.flow-reply',root)), b = at($('.flow-call',root)), x = (a.r+b.l)/2;
        // out, up the gutter, in: right angles with rounded corners
        const r = Math.min(14, (b.l-a.r)/2, Math.abs(a.m-b.m)/2), up = b.m < a.m ? -r : r;
        const d = `M${a.r} ${a.m}H${x-r}Q${x} ${a.m} ${x} ${a.m+up}V${b.m-up}Q${x} ${b.m} ${x+r} ${b.m}H${b.l}`;
        wire.previousElementSibling.setAttribute('d',d);
        wire.setAttribute('d',d);
        wireLen = wire.getTotalLength();
      }
      chips.forEach(c => { const a = at(c.row), b = at($('.flow-win',root)); c.from = [a.l,a.t+6]; c.to = [b.l+16,b.t+10]; });
    }
    addEventListener('resize', () => { measured = false; });
    let paused = false, visible = false, ready = false, cycle = 0;
    // the hero's progress bar is also its chapter list
    const marks = home && [['Signal',0],['Enrich',2.6],['Reply',4],['Call',5.4],['Booked',7.6]];
    if (marks) {
      const rail = add(strip,'flow-steps','div');
      strip.prepend(rail);
      marks.forEach(mark => {
        const btn = add(rail,'','button');
        btn.type = 'button';
        btn.setAttribute('aria-label','Play from ' + mark[0].toLowerCase());
        btn.innerHTML = '<i></i>' + mark[0];
        btn.onclick = () => { animation.time(mark[1]+.01); paint(); setPause(false); };
        mark.push(btn.firstChild, btn);
      });
    }
    const state = { t: 0 };
    const duration = home ? 11 : kind === 'paid' ? 11 : kind === 'claude' ? 13 : trip ? 9 : 10;
    const tabs = [];
    let current = -1;
    function selectPanel(i) {
      if (current === i) return;
      current = i;
      panels.forEach((el,k) => {
        el.classList.toggle('flow-current',k===i);
        tabs[k].setAttribute('aria-pressed',String(k===i));
      });
    }
    if (trip) {
      const nav = document.createElement('div');
      panels[0].classList.add('flow-current');
      nav.className = 'flow-tabs';
      root.prepend(nav);
      ['Terminal','Table','Slack'].forEach((label,i) => {
        const btn = document.createElement('button');
        btn.textContent = label;
        nav.append(btn);
        tabs.push(btn);
        btn.onclick = () => { setPause(true); animation.time([2.9,5.4,8][i]); };
      });
    }
    function example() {
      measured = false;
      const [account,signal,city,person,query,source] = examples[cycle%3];
      command = query;
      $('[data-signal]',root).textContent = account+' '+signal;
      $('[data-place]',root).textContent = city+' · 2 days ago';
      $('[data-person]',root).textContent = person+' · Head of Sales';
      $('[data-account]',root).textContent = account;
      $('[data-src]',root).textContent = '✓ '+source;
    }
    function paint() {
      const small = mobileFlow.matches;
      // Skip desktop-only beats on small screens.
      let t = state.t;
      if (small && home && t < 5.4) t = 1.6 + t * 3.8/5.4;
      if (small && kind === 'outbound') t = 3.3 + t*.67;
      progress.style.transform = 'scaleX('+ t/duration +')';
      if (floor) { floor.render(animation.totalTime()); return; }
      if (trip) selectPanel(t < 3 ? 0 : t < 5.5 ? 1 : 2);
      if (prompt) {
        const str = command.slice(0, Math.floor(t/.028));
        if (prompt.textContent !== str) prompt.textContent = str;
      }
      spins.forEach(s => s.classList.toggle('spin', t < +s.parentElement.dataset.at + .36));
      // the carousel is swiped twice while the reactions come in
      slides.forEach(s => s.style.transform = 'translateX(calc(' + -(easeInOut(clamp((t-1)/.5)) + easeInOut(clamp((t-2.1)/.5))) + ' * (69.5% + 10px)))');
      const latest = cards.findLast(c => c.at <= t);
      for (const {el,at,card,side,panel,touch} of entries) {
        const x = easeOut(clamp((t-at)/.4));
        if (card) {
          el.classList.toggle('pending', t<at);
          el.classList.toggle('now', el === latest?.el);
        }
        if (panel) {
          el.style.opacity = .4+.6*x;
          el.style.setProperty('--drawn', x);
          continue;
        }
        if (touch) touch.classList.toggle('lit', t>=at);
        el.style.opacity = at === 0 ? 1 : card ? .65+.35*x : x;
        el.style.transform = x === 1 || !at || t<at ? 'none' : side ? 'translateX('+28*(1-x)+'px)' : 'translateY('+16*(1-x)+'px)';
      }
      if (clock) {
        const p = home ? clamp((t-6)/1.6) : clamp((t-5)/2.8);
        clock.textContent = formatCall(252*p);
        status.textContent = t >= bookedAt ? 'Meeting booked' : t >= (home ? 6 : 7.8) ? 'Connected' : 'Dialling…';
        status.dataset.state = status.textContent.split(/[ …]/)[0];
        const won = clamp((t-bookedAt)/.8);
        status.style.transform = 'scale('+(1+.14*Math.sin(Math.PI*clamp(won*2)))+')';
        burst.style.opacity = won > 0 ? 1-won : 0;
        burst.style.transform = 'scale('+(1+.05*easeOut(won))+','+(1+.12*easeOut(won))+')';
        // flat while it rings; the played part lights up as they talk
        if (bars) [...bars.children].forEach((bar,i) => {
          const head = p*bars.children.length - i, talking = p>0 && p<1;
          const size = !p ? .08 : !talking ? 1 : head < 0 ? .3 : .7+.3*Math.sin(i*1.7+t*9);
          bar.style.transform = 'scaleY('+size+')';
          bar.style.opacity = p && head >= 0 ? 1 : .35;
        });
      }
      if (ring) {
        const dialling = t >= 5.4 && t < 6, q = (t-5.4)/.6;
        ring.style.opacity = dialling ? 1-q : 0;
        ring.style.transform = 'scale('+(1+.55*clamp(q))+')';
      }
      if (!measured && (home && !small && t > 4.6 || chips.length && t > 5.2)) measure();
      if (wireLen && !small) {
        // the hand-off: the reply leaves the machine and reaches a person
        const q = clamp((t-4.75)/.65), e = easeInOut(q), pt = wire.getPointAtLength(e*wireLen);
        wire.style.strokeDashoffset = 1-e;
        wire.parentElement.style.opacity = clamp((t-4.6)/.15);
        wireDot.style.transform = 'translate('+pt.x+'px,'+pt.y+'px)';
        wireDot.style.opacity = q > 0 && q < 1 ? 1 : 0;
      }
      if (measured) chips.forEach(({chip,from,to},i) => {
        const q = clamp((t-5.5-i*.3)/.6), e = easeInOut(q);
        chip.style.transform = 'translate('+(from[0]+(to[0]-from[0])*e)+'px,'+(from[1]+(to[1]-from[1])*e)+'px)';
        chip.style.opacity = clamp(q/.15)*clamp((1-q)/.15);
      });
      if (nodes.length && getComputedStyle(nodes[0]).position === 'absolute') {
        // the account opens out into its buying group
        const from = [[70,60],[-70,60],[-70,-60],[70,-60],[0,-60]];
        nodes.forEach((n,i) => {
          const k = 1-easeOut(clamp((t-n.dataset.at)/.5));
          n.style.transform = k ? `translate(${from[i][0]*k}px,${from[i][1]*k}px) scale(${1-.08*k})` : 'none';
        });
      }
      if (marks) marks.forEach(([,at,bar,btn],i) => {
        const end = marks[i+1]?.[1] ?? duration;
        bar.style.transform = 'scaleX('+clamp((t-at)/(end-at))+')';
        btn.classList.toggle('current', t >= at && t < end);
      });
      if (meter) {
        meter.textContent = t<2 ? 'Cold' : t<6 ? 'Engaged' : 'Sales-ready';
        $('.flow-meter i',root).style.transform = 'scaleX('+clamp(t/6)+')';
      }
      if (counter) {
        const post = kind === 'content';
        counter.textContent = Math.round((post?128:34)*easeOut(clamp(post?t/3:(t-6)/.9)))+(post?' reactions':' contacts added');
      }
      if (cursor) {
        const p = 1-easeOut(clamp((t-.3)/.8));
        cursor.style.transform = 'translate('+95*p+'px,'+28*p+'px)';
        cursor.style.opacity = clamp((1.65-t)/.25);
        cursor.parentElement.style.transform = 'scale('+(1-.06*clamp(1-Math.abs(t-1.1)/.15))+')';
      }
      paths.forEach((path,i) => path.style.strokeDashoffset = 1-clamp((t-.5-i*.1)/.4));
      transfers.forEach((face,i) => {
        const p = 1-easeOut(clamp((t-3.2-i*.35)/.55));
        face.style.transform = 'translate('+76*i*p+'px,'+(-96-i*42)*p+'px)';
      });
      checks.forEach(([el,value],i) => {
        const label = t < 4.2+i*.24 ? 'Checking' : value;
        if (el.textContent !== label) el.textContent = el.dataset.state = label;
        if (value==='Verified') el.parentElement.style.transform = 'translateY('+(-6*Math.sin(Math.PI*clamp((t-5.4)/.75)))+'px)';
      });
      if (body) body.style.opacity = clamp((duration-t)/.35);
    }
    const animation = G.to(state, {t:duration, duration, paused:true, repeat:-1, ease:'none',
      onUpdate:paint, onRepeat:() => { if (home) { cycle++; example(); } } });
    function sync() {
      animation.paused(!ready || paused || !visible);
      root.classList.toggle('flow-running',!animation.paused());
    }
    function setPause(value) {
      paused = value;
      pause.textContent = value ? 'Resume' : 'Pause';
      sync();
    }
    pause.onclick = () => setPause(!paused);
    replay.onclick = () => {
      if (floor) floor.reset();
      animation.totalTime(0,true);
      paint();
      setPause(false);
    };
    function speed() { animation.timeScale(home && mobileFlow.matches ? 11/8 : 1); }
    speed();
    mobileFlow.addEventListener('change',speed);
    if (floor) { floor.reset(); progress.parentElement.style.visibility = 'hidden'; }
    if (trip) selectPanel(0);
    if (home && params.has('story')) {
      animation.time(clamp(+params.get('story')||0,0,10.99));
      paint();
      setPause(true);
    }
    observePlayback(root, on => { visible = on; sync(); });
    const start = () => setTimeout(() => { ready = true; sync(); },600);
    if (document.readyState === 'complete') start();
    else addEventListener('load',start,{once:true});
  });

  /* Marquees keep a single accessible set of links. */
  function pauseControl(el, label, onChange) {
    const btn = document.createElement('button');
    btn.className = 'motion-pause';
    btn.type = 'button';
    el.after(btn);
    let visible = false, paused = false;
    function update() {
      btn.textContent = (paused ? 'Resume ' : 'Pause ') + label;
      onChange(visible && !paused);
    }
    btn.onclick = () => { paused = !paused; update(); };
    observePlayback(el, on => { visible = on; update(); });
  }
  if (!still) $$('.hero-logos .logo-grid').forEach(grid => {
    const track = document.createElement('div');
    track.className = 'logo-track';
    track.append(...grid.children);
    const clone = track.cloneNode(true);
    clone.inert = true;
    clone.setAttribute('aria-hidden','true');
    grid.append(track,clone);
    grid.classList.add('logo-belt');
    pauseControl(grid,'logos',on => grid.classList.toggle('moving',on));

    grid.addEventListener('focusin', () => grid.classList.add('at-start'));
    grid.addEventListener('focusout', () => grid.classList.remove('at-start'));
  });

  $$('main .metric:not([data-calc-val]), main .metric-s').forEach(el => {
    const original = el.textContent.trim();
    if (!/^[€£]?[\d,]+(–\d+)?[a-z+% ]*$/i.test(original)) return;
    onceVisible(el, () => {
      const n = { p:0 };
      el.setAttribute('aria-label',original);
      G.to(n,{p:1,duration:.9,ease:'power3.out',onUpdate:() => {
        el.textContent = original.replace(/[\d,]+/g,s => Math.round(Number(s.replaceAll(',',''))*n.p).toLocaleString('en-IE'));
      },onComplete:() => el.textContent = original});
    });
  });

  $$('.compare-set').forEach(el => onceVisible(el, () => {
    G.timeline().from(el.children,{opacity:0,y:16,duration:.56,stagger:.12,ease:'power3.out'})
      .fromTo($$('.cw b',el),{'--mark':0},{'--mark':1,duration:.24,stagger:.03,ease:'power3.out',clearProps:'--mark'},.4)
      .from($('rect',el),{strokeDashoffset:1,duration:.6},'-.3')
      .from($('.promise',el),{opacity:0,y:-12,rotation:0,duration:.38,ease:'back.out(1.5)'},'-.15');
  }));
  // hiring graph: plays once on view, by time rather than scroll, so it always finishes
  $$('.ramp').forEach(el => {
    if (still) return;
    const line = $('.ramp-line', el), pts = $$('.pt', el), bars = $$('rect', el), cards = $$('article', el);
    const at = pts.map((_, i) => .1 + i * .2); // where each point sits across the chart
    el.classList.add('is-armed');
    const run = { x: .1 };
    onceVisible($('.ramp-plot', el), () => G.to(run, {
      x: .9, duration: 2.6, ease: 'sine.inOut',
      onStart: () => step(0),
      onUpdate() {
        line.style.clipPath = `inset(-10% ${(1 - run.x) * 100}% -10% 0)`;
        at.forEach((x, i) => { if (run.x >= x - .004) step(i); });
      },
      onComplete: () => { el.classList.remove('is-armed'); line.style.clipPath = ''; },
    }), .45);
    function step(i) {
      pts[i].classList.add('on'); cards[i].classList.add('on');
      if (bars[i - 2]) bars[i - 2].classList.add('on');
    }
  });
  $$('.phases,.setup').forEach(el => {
    if (still) return;
    const parts = $$(':scope > article, :scope > .phase',el);
    $$('.auth b',el).forEach((b,i) => b.style.setProperty('--i',i));
    const path = $('polyline',el);
    scrub(el,r => (innerHeight*.8-r.top)/(r.height+innerHeight*.25),p => {
      el.style.setProperty('--complete',p);
      if (path) path.style.strokeDashoffset = 1-p;
      parts.forEach((item,i) => {
        const q = easeOut(clamp(p*parts.length-i));
        item.style.setProperty('--q',q);
        item.style.opacity = .35+.65*q;
        item.style.transform = el.matches('.setup') ? 'translateX('+32*(1-q)+'px)' : 'translateY('+12*(1-q)+'px)';
      });
    });
  });
  $$('.days-run .tline').forEach(el => {
    if (still) return;
    const items = $$('.tline-item', el);
    el.classList.add('live');
    scrub(el, r => (innerHeight * .85 - r.top) / (innerHeight * .4 + r.height * .5), p => {
      el.style.setProperty('--complete', p);
      items.forEach((it, i) => it.classList.toggle('on', p >= i / items.length + .02));
    });
  });
  $$('.supervision').forEach(el => {
    const wave = $('.flow-wave',el);
    wave.innerHTML = Array.from({length:48},(_,i) => '<i style="height:'+(18+80*Math.abs(Math.sin(i*.63)*Math.cos(i*.16)))+'%"></i>').join('');
    onceVisible(el,() => {
      G.from($('tbody',el).querySelectorAll('i'),{scaleX:0,duration:.9,stagger:.06,ease:'power3.out'});
      $$('tbody td',el).forEach(td => {
        const node = td.lastChild, full = node.nodeValue, n = { p: 0 };
        G.to(n,{p:1,duration:.9,ease:'power3.out',onUpdate:() => (node.nodeValue = full.replace(/\d+/,v => Math.round(v*n.p))),onComplete:() => (node.nodeValue = full)});
      });
      G.from($('tbody tr',el),{backgroundColor:'transparent',delay:.9,duration:.4,clearProps:'backgroundColor'});
      G.from(wave.children,{scaleY:.2,duration:.32,stagger:.05,repeat:1,yoyo:true});
      G.from($('.review-note',el),{opacity:0,y:10,delay:.9,duration:.4});
    });
  });
  $$('.ad-loop').forEach(el => {
    const nodes = $$('button',el), caption = $('output',el), dot = $('circle:last-child',el);
    function show(i) {
      const angle = i * Math.PI*2/nodes.length;
      dot.setAttribute('cx',150+117*Math.sin(angle));
      dot.setAttribute('cy',150-117*Math.cos(angle));
      const active = nodes[Math.round(i)%nodes.length];
      nodes.forEach(n => n.classList.toggle('current',n===active));
      caption.textContent = active.dataset.tip;
    }
    const phase = {i:0};
    let running = false;
    const tween = !still && G.to(phase,{i:nodes.length,paused:true,duration:6,ease:'none',repeat:-1,onUpdate:()=>show(phase.i)});
    show(0);
    const sync = () => { if (tween) tween.paused(!running || el.matches(':focus-within') || !!$('button:hover',el)); };
    if (tween) pauseControl(el,'loop',on => { running = on; sync(); });
    nodes.forEach((node,i) => {
      for (const event of ['pointerenter','focus','click']) node.addEventListener(event,() => {
        if (tween) tween.pause().progress(i/nodes.length);
        show(i);
      });
      node.onpointerleave = sync;
      node.onblur = () => requestAnimationFrame(sync);
    });
  });
  $$('.play-path').forEach(el => {
    const links = $$('a',el);
    links.forEach((a,i) => a.style.setProperty('--i',i));
    if (!still) { el.classList.add('armed'); onceVisible(el,() => el.classList.replace('armed','drawn')); }
    links.forEach(link => {
      const heading = document.getElementById(link.hash.slice(1));
      for (const evt of ['focus','pointerenter','blur','pointerleave']) link.addEventListener(evt,() =>
        heading.classList.toggle('play-highlight',link.matches(':hover,:focus')));
    });
  });
  const phone = $('.missed-call');
  if (phone) onceVisible(phone,()=>G.timeline()
    .fromTo($('svg',phone),{rotation:-12},{rotation:12,duration:.12,repeat:5,yoyo:true})
    .to($('svg',phone),{rotation:0,duration:.18})
    .from($('span',phone),{opacity:0,y:8,duration:.32}));

  /* ---------------- booking forms: check the email, then open the calendar ---------------- */
  const BOOKING_URL = 'https://calendly.com/luke-nextgenoutreach/30min';
  const freeMail = /@(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|aol|proton(mail)?|gmx)\./i;
  $$('[data-book-form]').forEach(form => {
    const input = form.querySelector('input');
    const btn = form.querySelector('button');
    const lbl = btn.querySelector('.lbl');
    const err = form.parentElement.querySelector('.form-err');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const v = input.value.trim();
      err.textContent = '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { err.textContent = 'Enter your work email to see open times.'; input.focus(); return; }
      if (freeMail.test(v)) { err.textContent = 'Use your work email so we can see your company.'; input.focus(); return; }
      // the calendar opens in a new tab; nothing is booked until a time is picked there
      const rest = lbl.textContent;
      window.open(BOOKING_URL, '_blank', 'noopener');
      btn.classList.add('is-booked','is-opening'); lbl.textContent = 'Opening calendar';
      setTimeout(() => { btn.classList.remove('is-opening'); lbl.textContent = 'Calendar opened'; }, reduced ? 0 : 900);
      toast('Got it. Pick a time in the calendar and you’ll talk to an operator, not a salesperson.');
      setTimeout(() => { btn.classList.remove('is-booked'); lbl.textContent = rest; }, 3200);
    });
  });

  /* ---------------- filter chips over a grid of cards ---------------- */
  $$('[data-filtered]').forEach(grid => {
    const chips = $$('[data-filter]', grid.parentElement);
    chips.forEach(b => b.addEventListener('click', () => {
      chips.forEach(c => c.setAttribute('aria-pressed', String(c === b)));
      [...grid.children].forEach(c => (c.hidden = !!b.dataset.filter && !c.dataset.tags.split('|').includes(b.dataset.filter)));
    }));
  });

  /* ---------------- full SDR cost calculator (sdr-cost-calculator.html) ---------------- */
  (function fullCalc() {
    const root = $('[data-fcalc]');
    if (!root) return;
    const field = k => $(`[data-fc="${k}"]`, root);
    const v = k => clamp(+field(k).value || 0, 0, +field(k).max || Infinity);
    // figures carried over from the short calculator
    const sent = ['n', 'cur', 'base', 'comm', 'on', 'rec', 'tools', 'mgr', 'mt', 'att'].filter(k => params.get(k));
    sent.forEach(k => {
      const x = params.get(k), f = field(k);
      if (k === 'cur') { if (x === '€' || x === '£') f.value = x; } else if (+x >= 0) f.value = Math.min(+x, +f.max);
    });
    if (sent.length) $('[data-fc-from]', root).hidden = false;
    const out = (k, t) => ($(`[data-fo="${k}"]`, root).textContent = t);
    let text = '', shown = 0, count;
    const parts = $('[data-fo-parts]', root), names = ['Base salary', 'Commission', 'Employer costs', 'Recruitment', 'Tools', 'Management', 'Attrition'];
    parts.innerHTML = '<div class="cost-bar" aria-hidden="true">' + '<i></i>'.repeat(7) + '</div><div class="cost-extra" aria-hidden="true"></div><div class="cost-key">' + names.map(n => `<span>${n} <b></b></span>`).join('') + '</div>';
    const segs = $$('.cost-bar i', parts), keys = $$('.cost-key span', parts);
    keys.forEach((k, i) => k.style.setProperty('--k', getComputedStyle(segs[i]).backgroundColor));
    function render() {
      const cur = $('[data-fc="cur"]', root).value, money = x => (isFinite(x) ? cur + Math.round(x).toLocaleString('en-IE') : 'n/a');
      const n = v('n'), ramp = Math.min(12, v('ramp')), leavers = n * v('att') / 100, hire = v('base') * v('rec') / 100;
      const salary = n * v('base');
      const total = salary + n * v('comm') + n * (v('base') + v('comm')) * v('on') / 100 + (n + leavers) * hire + n * v('tools') + v('mgr') * v('mt') / 100;
      const months = Math.max(0, n * (12 - ramp) - leavers * ramp), held = months * v('meet') * v('held') / 100;
      const hidden = total ? 1 - salary / total : 0;
      $('[data-fc-n]', root).textContent = n;
      const cost = [salary, n * v('comm'), n * (v('base') + v('comm')) * v('on') / 100, n * hire, n * v('tools'), v('mgr') * v('mt') / 100, leavers * hire];
      let sum = 0;
      segs.forEach((el, i) => { const w = total ? cost[i] / total : 0; el.style.transform = `translateX(${sum * 100}%) scaleX(${w})`; sum += w; $('b', keys[i]).textContent = money(cost[i]); });
      $('.cost-extra', parts).style.transform = `translateX(${(1 - hidden) * 100}%) scaleX(${hidden})`;
      const tick = { x: shown };
      count?.kill(); shown = total;
      if (still || !tick.x) out('total', money(total));
      else count = G.to(tick, { x: total, duration: .9, ease: 'power3.out', onUpdate: () => { out('total', money(tick.x)); } });
      out('month', money(total / months)); out('ramp', ramp + (ramp === 1 ? ' month' : ' months')); out('meeting', money(total / held));
      out('share', `${Math.round(hidden * 100)}% of the total isn’t base salary`);
      const range = $('[data-fc="n"]', root);
      range.style.setProperty('--p', (n - 1) / 19 * 100 + '%');
      text = `My in-house estimate: ${n} ${n === 1 ? 'SDR' : 'SDRs'}, ${money(total)} in year one, ${money(total / months)} per productive SDR month, ${money(total / held)} per held meeting.`;
    }
    root.addEventListener('input', render);
    // a number outside its range goes back to the limit when you leave the field
    root.addEventListener('change', e => { if (e.target.type === 'number') e.target.value = v(e.target.dataset.fc); });
    $('form', root).addEventListener('submit', e => e.preventDefault());
    const quote = $('#quote [data-mail-form]');
    if (quote) quote.mailExtra = () => text;
    render();
  })();

  /* ---------------- message forms: no backend, so they write the email and the visitor sends it ---------------- */
  $$('[data-mail-form]').forEach(form => {
    const err = form.parentElement.querySelector('.form-err');
    form.addEventListener('submit', e => {
      e.preventDefault();
      err.textContent = '';
      [...form.elements].forEach(f => f.removeAttribute('aria-invalid'));
      const bad = [...form.elements].find(f => f.willValidate && !f.checkValidity());
      if (bad) { err.textContent = bad.type === 'email' ? 'Enter your work email.' : 'Fill in the highlighted field first.'; bad.setAttribute('aria-invalid', 'true'); bad.focus(); return; }
      const lines = [...new FormData(form)].filter(([, v]) => String(v).trim()).filter(([, v]) => !(v instanceof File) || v.name).map(([k, v]) => `${k}: ${v instanceof File ? `${v.name} (attached)` : v}`);
      const files = [...form.querySelectorAll('[type="file"]')].some(f => f.files.length);
      const extra = form.mailExtra ? '\n\n' + form.mailExtra() : '';
      location.href = 'mailto:luke@nextgenoutreach.io?subject=' + encodeURIComponent(form.dataset.subject) + '&body=' + encodeURIComponent(lines.join('\n') + extra);
      toast(files ? 'Your email is ready. Attach your files to it, then press send.' : 'Your email app has the message ready. Press send there.');
    });
  });

  /* ---------------- copy buttons on scripts ---------------- */
  $$('[data-copy]').forEach(btn => btn.addEventListener('click', async () => {
    const src = btn.previousElementSibling, label = btn.dataset.label ||= btn.textContent;
    const text = src.matches('ol') ? [...src.children].map((li, i) => `${i + 1}. ${li.textContent.trim()}`).join('\n') : src.textContent.trim();
    try { await navigator.clipboard.writeText(text); btn.textContent = '✓ Copied'; } catch (e) { btn.textContent = 'Select the text to copy it'; }
    setTimeout(() => (btn.textContent = label), 1500);
  }));

  /* ---------------- quiet reveals ---------------- */
  const rvIO = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rvIO.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  $$('.rv').forEach(el => rvIO.observe(el));

  /* ---------------- problem dial (desktop scroll) ---------------- */
  (function dial() {
    const wrap = $('[data-dial]');
    if (!wrap || still) return;
    const rows = $$('.pa-row', wrap);
    const nOut = $('[data-dial-n]', wrap), dot = $('[data-dial-dot]', wrap);
    const stats = $('.pa-stats', wrap), tiles = $$('.metric-tile', stats);
    const smooth = x => x * x * (3 - 2 * x);
    // rows: the active one is solid, the next one peeks in at 45%, the one after that at 12%
    const fade = a => a <= 1 ? 1 - a * 0.55 : Math.max(0, 0.45 - (a - 1) * 0.33);
    function apply(p) {
      const raw = p * (rows.length - 1), base = Math.floor(raw), frac = raw - base;
      const eased = Math.min(rows.length - 1, base + smooth(clamp((frac - 0.3) / 0.4)));
      const active = Math.round(eased);
      rows.forEach((row, i) => {
        const o = i - eased, a = Math.abs(o);
        row.style.transform = `translateY(calc(-50% + ${(o * 170).toFixed(2)}px)) rotateX(${(o * -32).toFixed(2)}deg) scale(${(1 - Math.min(a, 1.5) * 0.06).toFixed(4)})`;
        row.style.opacity = fade(a).toFixed(3);
        row.classList.toggle('is-on', i === active);
      });
      const n = String(active + 1).padStart(2, '0');
      if (nOut.textContent !== n) nOut.textContent = n;
      dot.style.transform = `translateY(${((eased / (rows.length - 1)) * 133).toFixed(1)}px)`;
    }
    // metrics: once the third row has landed they rise into place one after another
    function reveal(q) {
      tiles.forEach((t, i) => {
        const k = smooth(clamp(q * 1.5 - i * 0.25));
        t.style.opacity = k.toFixed(3);
        t.style.transform = `translateY(${((1 - k) * 40).toFixed(1)}px)`;
      });
      stats.classList.toggle('is-on', q > 0.5);
    }
    // one scroll timeline: hold row 1, play the rows, then bring the metrics in, then hold
    const play = p => { apply(clamp((p - 0.05) / 0.65)); reveal(clamp((p - 0.74) / 0.18)); };
    window.__ngDial = p => { if (matchMedia(DESK).matches) play(clamp(p)); }; // design-export hook
    // phones never enter here, so nothing can move the stacked rows
    G.matchMedia().add(DESK, () => {
      wrap.classList.add('dial-on');
      rows.forEach(r => r.classList.add('in'));
      play(0);
      // play exactly while the stage is pinned: from when it sticks until the spacer runs out
      const stage = $('.pa-sticky', wrap), pinTop = () => parseFloat(getComputedStyle(stage).top) || 0;
      // On tall screens the centred stage has spare room under the metrics; hand that to CSS
      // so the comparison below keeps its usual distance once the stage lets go.
      const host = wrap.parentElement; // the comparison is a sibling, so the value lives on the shared parent
      const slack = () => host.style.setProperty('--pa-slack', Math.max(0, Math.round(stage.getBoundingClientRect().bottom - stats.getBoundingClientRect().bottom - parseFloat(getComputedStyle(stage).paddingBottom))) + 'px');
      slack(); addEventListener('resize',slack);
      const stop = scrub(wrap, r => (pinTop()-r.top)/Math.max(1,r.height-stage.offsetHeight), play);
      return () => {
        stop(); removeEventListener('resize',slack); host.style.removeProperty('--pa-slack'); wrap.classList.remove('dial-on');
        rows.forEach(r => { r.style.transform = ''; r.style.opacity = ''; r.classList.remove('is-on'); }); dot.style.transform = '';
        tiles.forEach(t => { t.style.transform = ''; t.style.opacity = ''; }); stats.classList.remove('is-on');
      };
    });
  })();

  /* =================================================================
     HOW IT WORKS. A beam scans the market and matches light up white; they
     fly into the signal list; each signal travels a wire to a call; calls
     travel to the booked card, which locks in aqua. White (.hl) marks what
     is happening now. Plays once on entry, then on demand.
     ================================================================= */
  (function funnel() {
    const root = $('[data-funnel]');
    if (!root) return;
    const section = root.closest('section');
    const stage = $('.fn-stage', root), zones = $$('.fn-zone', root);
    const cloud = $('[data-cloud]', root), beam = $('[data-beam]', root);
    const sigs = $$('[data-sig]', root), calls = $$('[data-call]', root);
    const booked = $('[data-booked]', root), big = $('[data-big]', root), mtgs = $$('[data-mtg]', root);
    const counts = $$('[data-c]', root), countBoxes = $$('.fn-count', root), steps = $$('[data-step]', root);
    const wiresSvg = $('[data-fn-wires]', root), flyLayer = $('[data-fly-layer]', root);
    const replayBtn = $('[data-fn-replay]', root);
    const outcomes = [['booked', 'Booked'], ['voicemail', 'Voicemail'], ['booked', 'Booked'], ['connected', 'Connected']];
    const seg = (p, a, b) => clamp((p - a) / (b - a));
    // where each phase starts: scan, fly to signals, calls, meetings, done
    const PH = [0, 0.26, 0.44, 0.74, 0.95];

    // seeded layout so the market looks the same every visit
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const N = 54, survivors = [6, 17, 29, 38, 47];
    const tiles = Array.from({ length: N }, (_, i) => {
      const el = document.createElement('i');
      el.className = 'fn-tile';
      cloud.appendChild(el);
      const col = i % 6, row = (i / 6) | 0;
      return { el, fx: (col + 0.15 + rnd() * 0.7) / 6.2, fy: (row + 0.15 + rnd() * 0.6) / 9, x: 0, y: 0, sv: survivors.indexOf(i) };
    });
    const flyers = survivors.map(() => { const el = document.createElement('i'); el.className = 'fn-fly'; flyLayer.appendChild(el); return { el, a: [0, 0], b: [0, 0] }; });
    countBoxes.forEach(b => { const f = document.createElement('i'); f.className = 'fill'; b.appendChild(f); });
    const fills = countBoxes.map(b => $('.fill', b));
    // wires: signal → call, then call → booked card
    const mk = tag => wiresSvg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', tag));
    const wires = [...calls.map((_, i) => ({ from: 'sig', i })), ...calls.map((_, i) => ({ from: 'call', i }))].map(w => ({ ...w, path: mk('path'), dot: mk('circle'), len: 0 }));
    wires.forEach(w => w.dot.setAttribute('r', 4));

    let W = 0, H = 0;
    function measure() {
      W = cloud.clientWidth; H = cloud.clientHeight;
      const sr = stage.getBoundingClientRect(), cr = cloud.getBoundingClientRect();
      const rel = el => { const r = el.getBoundingClientRect(); return { l: r.left - sr.left, r: r.right - sr.left, t: r.top - sr.top, h: r.height, m: r.top - sr.top + r.height / 2 }; };
      tiles.forEach(t => {
        t.x = t.fx * (W - 38) + 4; t.y = t.fy * (H - 20) + 4;
        t.el.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px)`;
        if (t.sv < 0) return;
        const f = flyers[t.sv], s = rel(sigs[t.sv]);
        f.a = [cr.left - sr.left + t.x, cr.top - sr.top + t.y];
        f.b = [s.l + 12, s.m - 8];
      });
      const bk = rel(booked);
      wires.forEach(w => {
        const a = rel(w.from === 'sig' ? sigs[w.i] : calls[w.i]);
        const x0 = a.r, y0 = a.m;
        const c = w.from === 'sig' ? rel(calls[w.i]) : null;
        const x1 = c ? c.l : bk.l, y1 = c ? c.m : bk.t + bk.h * (0.2 + 0.2 * w.i);
        const mx = (x0 + x1) / 2;
        w.path.setAttribute('d', `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}`);
        w.len = w.path.getTotalLength();
      });
    }

    function render(p) {
      let k = 0;
      while (k < 3 && p >= PH[k + 1]) k++;
      const done = p >= PH[4];

      // 0 · the beam crosses the market: misses dim behind it, matches light up
      const s = seg(p, 0.03, 0.24), bx = s * (W + 130);
      beam.style.transform = `translateX(${bx.toFixed(1)}px)`;
      beam.style.opacity = s > 0 && s < 1 ? 1 : 0;
      tiles.forEach(t => {
        const passed = s > 0 && bx > t.x + 30;
        const f = t.sv < 0 ? 0 : seg(p, 0.25 + t.sv * 0.026, 0.35 + t.sv * 0.026);
        t.el.classList.toggle('miss', passed && t.sv < 0);
        t.el.classList.toggle('lit', passed && t.sv >= 0 && f === 0);
        t.el.classList.toggle('sent', f > 0);
      });

      // 1 · matches fly into the signal list
      flyers.forEach((f, i) => {
        const q = seg(p, 0.25 + i * 0.026, 0.35 + i * 0.026), e = easeInOut(q);
        const x = f.a[0] + (f.b[0] - f.a[0]) * e, y = f.a[1] + (f.b[1] - f.a[1]) * e - Math.sin(q * Math.PI) * 14;
        f.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        f.el.style.opacity = q > 0 && q < 1 ? (q > 0.86 ? (1 - q) / 0.14 : 1).toFixed(2) : 0;
        const on = q > 0.88;
        sigs[i].classList.toggle('on', on);
        // white while it is the news, quiet again once the call has picked it up
        sigs[i].classList.toggle('hl', on && p < (i < calls.length ? 0.5 + i * 0.035 : 0.52));
      });

      // 2 and 3 · packets travel the wires
      wires.forEach(w => {
        const [a, b] = w.from === 'sig' ? [0.44 + w.i * 0.035, 0.5 + w.i * 0.035] : [0.73 + w.i * 0.024, 0.78 + w.i * 0.024];
        const q = seg(p, a, b), run = q > 0 && q < 1;
        w.path.classList.toggle('on', q > 0);
        w.path.classList.toggle('run', run);
        w.dot.style.opacity = run ? 1 : 0;
        if (run && w.len) { const pt = w.path.getPointAtLength(easeInOut(q) * w.len); w.dot.setAttribute('cx', pt.x); w.dot.setAttribute('cy', pt.y); }
      });
      calls.forEach((c, i) => {
        const b = $('[data-badge]', c);
        c.classList.toggle('on', p > 0.495 + i * 0.035);
        let kind = 'neutral', text = 'Dialling', live = false;
        if (p > 0.53 + i * 0.035) { kind = 'connected'; text = 'Connected'; live = true; }
        if (p > 0.68 + i * 0.02 && i < 3) { [kind, text] = outcomes[i]; live = false; }
        if (b.textContent !== text) { b.className = 'badge ' + kind; b.textContent = text; }
        c.classList.toggle('is-live', live);
        c.classList.toggle('hl', p > 0.495 + i * 0.035 && p < 0.76 + i * 0.02);
      });

      const bOn = p > 0.77;
      booked.classList.toggle('on', bOn); booked.classList.toggle('hl', bOn);
      booked.classList.toggle('is-locked', p > 0.93);
      let n = 0;
      mtgs.forEach((m, i) => { const on = p > 0.79 + i * 0.03; m.classList.toggle('on', on); if (on) n++; });
      if (big.textContent !== String(n)) big.textContent = String(n);

      const vals = [Math.round(2400 * seg(p,0,.24)), Math.round(380 * seg(p, 0.25, 0.43)), Math.round(112 * seg(p, 0.46, 0.73)), n];
      counts.forEach((c, i) => { const v = vals[i].toLocaleString('en-GB'); if (c.textContent !== v) c.textContent = v; });
      fills.forEach((f, i) => (f.style.transform = `scaleX(${seg(p, PH[i], PH[i + 1]).toFixed(4)})`));
      countBoxes.forEach((b, i) => { b.classList.toggle('on', i <= k); b.classList.toggle('is-now', i === k && p > 0 && !done); });
      zones.forEach((z, i) => { z.classList.toggle('is-now', i === k); z.classList.toggle('is-done', i < k); });
      steps.forEach((st, i) => st.classList.toggle('on', i === k));
    }

    window.__ngFunnel = p => { measure(); render(clamp(p)); }; // design-export hook: render any frame
    const pinnedP = params.has('how') ? clamp(parseFloat(params.get('how')) || 0) : null;
    measure();
    section.classList.add('fn-live');
    if (still || pinnedP !== null) {
      replayBtn.hidden = true;
      const draw = () => { measure(); render(pinnedP ?? 1); };
      draw(); addEventListener('resize', draw); (document.fonts?.ready || Promise.resolve()).then(draw);
      return;
    }

    const playhead = { p:0 };
    const run = G.to(playhead,{p:1,duration:7,ease:'none',paused:true,onUpdate:()=>render(playhead.p)});
    let started = false, visible = false;
    const play = () => { started = true; run.restart().paused(!visible); };
    observePlayback(stage, on => { visible = on; if (started) run.paused(!on); });
    onceVisible(stage,play,.4);
    replayBtn.onclick = play;
    const refresh = () => { measure(); render(playhead.p); };
    addEventListener('resize',refresh);
    document.fonts?.ready.then(refresh);
    refresh();
  })();

  /* ---------------- hub: your tools in, pipeline out ----------------
     Inputs slide in, their wires wipe toward the engine, the engine locks,
     then outputs follow. Packets travel with a short comet tail; each
     wire carries a soft gradient that brightens toward the engine. */
  (function hub() {
    const host = $('[data-hub]');
    if (!host) return;
    const ins = [['HubSpot', 'crm', 'mute', 'hubspot'], ['Salesforce', 'crm', 'mute', 'salesforce'], ['LinkedIn', 'intent', 'sig', 'linkedin'], ['Clay', 'enrichment', 'sig', 'clay']];
    const outs = [['Call queue', 'sdr floor', 'live', '#i-headset'], ['Sequences', 'email · linkedin', 'mute', '#i-mail'], ['Your calendar', 'meetings', 'ok', '#i-cal'], ['Slack', '#wins', 'ok', 'slack']]; // '#' = line icon, else a logo file
    const TAIL = 5;
    let packets = [], coreHit = null;
    const stop = (o, a) => `<stop offset="${o}" stop-color="var(--aqua)" stop-opacity="${a}"/>`;
    const lin = (id, x1, y1, x2, y2, a, b) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stop(0, a)}${stop(1, b)}</linearGradient>`;
    const edge = `<radialGradient id="hubHalo">${stop(0, 0.9)}${stop(0.45, 0.5)}${stop(1, 0)}</radialGradient>` + `<linearGradient id="hubEdge" x1="0" y1="0" x2="1" y2="1">${stop(0, 0.9)}${stop(0.5, 0.15)}${stop(1, 0.9)}</linearGradient>`;

    function build() {
      const v = matchMedia('(max-width: 767px)').matches;
      // a node is a white logo tile plus label: tile left on desktop, above the label on phones
      const mark = (x, y, size, ic) => ic[0] === '#'
        ? `<use class="ic" href="${ic}" x="${x}" y="${y}" width="${size}" height="${size}"/>`
        : `<image href="${logoSrc(ic)}" x="${x}" y="${y}" width="${size}" height="${size}"/>`;
      const node = (x, y, w, h, [t, s, kind, ic], cls, d) =>
        `<g class="node ${cls}" style="--d:${d}ms"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/>` + (v
          ? `<rect class="tile" x="${x + w / 2 - 15}" y="${y + 9}" width="30" height="30" rx="8"/>${mark(x + w / 2 - 9, y + 15, 18, ic)}<text x="${x + w / 2}" y="${y + h - 10}" text-anchor="middle" font-family="Geist" font-weight="500">${t}</text>`
          : `<rect class="tile" x="${x + 11}" y="${y + (h - 40) / 2}" width="40" height="40" rx="10"/>${mark(x + 19, y + (h - 24) / 2, 24, ic)}<text x="${x + 64}" y="${y + h / 2 - 3}" font-family="Geist" font-weight="500">${t}</text><text class="sub" x="${x + 64}" y="${y + h / 2 + 15}" font-family="Geist Mono" font-weight="500">${s}</text>`)
        + `<rect class="hit ${kind}" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/></g>`;
      const core = (x, y, w, h) =>
        `<g class="core" style="--d:760ms"><ellipse class="core-halo" cx="${x + w / 2}" cy="${y + h / 2}" rx="${w * 0.72}" ry="${h * 0.95}" fill="url(#hubHalo)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/><rect class="core-glow" x="${x}" y="${y}" width="${w}" height="${h}" rx="12" stroke="url(#hubEdge)"/><rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/><text x="${x + w / 2}" y="${y + h / 2 - 3}" text-anchor="middle" font-family="Geist" font-weight="600">NextGen engine</text><text class="sub" x="${x + w / 2}" y="${y + h / 2 + 15}" text-anchor="middle" font-family="Geist Mono" font-weight="500">signals → sdrs → crm</text></g>`;
      let W, H, wires = [], nodes = '', grads;
      if (!v) {
        W = 1120; H = 352;
        const nw = 212, nh = 64, hx = 430, hw = 260, hh = 124, hy = (H - hh) / 2, cy = H / 2;
        ins.forEach((n, i) => { const y = 12 + i * 88; nodes += node(0, y, nw, nh, n, 'in-node', i * 60); wires.push({ side: 'in', d: `M${nw},${y + nh / 2} C${(nw + hx) / 2},${y + nh / 2} ${(nw + hx) / 2},${cy + (i - 1.5) * 20} ${hx},${cy + (i - 1.5) * 20}`, c: ins[i][2] }); });
        outs.forEach((n, i) => { const y = 12 + i * 88, x = W - nw; nodes += node(x, y, nw, nh, n, 'out-node', 1120 + i * 60); wires.push({ side: 'out', d: `M${hx + hw},${cy + (i - 1.5) * 20} C${(hx + hw + x) / 2},${cy + (i - 1.5) * 20} ${(hx + hw + x) / 2},${y + nh / 2} ${x},${y + nh / 2}`, c: outs[i][2] }); });
        nodes += core(hx, hy, hw, hh);
        grads = lin('hubIn', nw, 0, hx, 0, 0, 0.9) + lin('hubOut', hx + hw, 0, W - nw, 0, 0.9, 0) + edge;
      } else {
        W = 358; H = 560;
        const nw = 82, nh = 70, hx = 49, hw = 260, hh = 96, hy = (H - hh) / 2, cx = W / 2;
        const short = { 'Your calendar': 'Calendar', 'Call queue': 'Calls', 'Sequences': 'Email' };
        ins.forEach((n, i) => { const x = i * 92; nodes += node(x, 0, nw, nh, n, 'in-node', i * 60); wires.push({ side: 'in', d: `M${x + nw / 2},${nh} C${x + nw / 2},${(nh + hy) / 2} ${cx + (i - 1.5) * 24},${(nh + hy) / 2} ${cx + (i - 1.5) * 24},${hy}`, c: ins[i][2] }); });
        outs.forEach((n, i) => { const x = i * 92, y = H - nh; nodes += node(x, y, nw, nh, [short[n[0]] || n[0], ...n.slice(1)], 'out-node', 1120 + i * 60); wires.push({ side: 'out', d: `M${cx + (i - 1.5) * 24},${hy + hh} C${cx + (i - 1.5) * 24},${(hy + hh + y) / 2} ${x + nw / 2},${(hy + hh + y) / 2} ${x + nw / 2},${y}`, c: outs[i][2] }); });
        nodes += core(hx, hy, hw, hh);
        grads = lin('hubIn', 0, nh, 0, hy, 0, 0.9) + lin('hubOut', 0, hy + hh, 0, H - nh, 0.9, 0) + edge;
      }
      const group = side => wires.map((w, i) => w.side !== side ? '' :
        `<path class="wire" id="hw${i}" d="${w.d}"/><path class="flow" d="${w.d}" stroke="url(#${side === 'in' ? 'hubIn' : 'hubOut'})"/>`).join('');
      const dots = wires.map((w, i) => Array.from({ length: TAIL }, (_, k) =>
        `<circle class="${k ? 'trail' : 'pkt'} ${w.c}" r="${(3.5 - k * 0.5).toFixed(1)}" data-w="${i}" opacity="0"/>`).join('')).join('');
      host.innerHTML = `<svg class="hub-svg${v ? ' is-v' : ''}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${grads}</defs>` +
        `<g class="wires-in" style="--d:240ms">${group('in')}</g><g class="wires-out" style="--d:1000ms">${group('out')}</g>` +
        nodes + dots + `</svg>`;
      const svg = $('svg', host);
      const hits = $$('.node .hit', svg); // same order as the wires: four in, four out
      coreHit = $('.core .hit', svg);
      packets = wires.map((w, i) => {
        const path = $('#hw' + i, svg);
        const len = path.getTotalLength(), pts = Array.from({ length: 161 }, (_, k) => path.getPointAtLength(len * k / 160));
        return { path, side: w.side, hit: hits[i], len, pts, dots: $$(`circle[data-w="${i}"]`, svg), off: (i % 4) * 0.25 + (i >= 4 ? 0.12 : 0), speed: 2600 + (i % 3) * 400 };
      });
      if (still) packets.forEach(p => { const pt = p.path.getPointAtLength(p.len * 0.6), c = p.dots[0]; c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); c.setAttribute('opacity', 1); });
    }
    function loop(now) {
      // a node flashes as its packet leaves or lands; the engine flashes on each arrival
      let coreOn = 0;
      packets.forEach(p => {
        const kk = ((now / p.speed + p.off) % 1 + 1) % 1, near = clamp(1 - (kk > 0.5 ? 1 - kk : kk) / 0.14);
        p.hit.style.opacity = near.toFixed(2);
        if (p.side === 'in' && kk > 0.8) coreOn = Math.max(coreOn, clamp((kk - 0.86) / 0.14));
      });
      coreHit.style.opacity = (coreOn * 0.9).toFixed(2);
      packets.forEach(p => p.dots.forEach((c, k) => {
        const kk = (((now - k * 34) / p.speed + p.off) % 1 + 1) % 1;
        const u = easeInOut(kk) * 160, n = Math.min(159, u | 0), m = u - n, A = p.pts[n], B = p.pts[n + 1];
        const pt = { x: A.x + (B.x - A.x) * m, y: A.y + (B.y - A.y) * m };
        const fade = kk < 0.08 ? kk / 0.08 : kk > 0.92 ? (1 - kk) / 0.08 : 1;
        c.setAttribute('cx', pt.x.toFixed(1)); c.setAttribute('cy', pt.y.toFixed(1));
        c.setAttribute('opacity', (fade * (1 - k / TAIL) * (k ? 0.7 : 1)).toFixed(2));
      }));
    }
    build();
    matchMedia('(max-width: 767px)').addEventListener('change', build);
    if (still) { host.classList.add('in'); return; }
    new IntersectionObserver(([e], o) => { if (e.isIntersecting) { host.classList.add('in'); o.disconnect(); } }, { threshold: 0.3 }).observe(host);
    let offset = 0, start = 0;
    const run = ticker(now => { if (!start) start = now; loop(offset + now-start); });
    pauseControl(host,'connections',on => {
      if (!on && start) { offset += G.ticker.time*1000-start; start = 0; }
      run(on);
    });
  })();

  /* ---------------- light fields: hero beams + closing beams ----------------
     Canvas light in signal aqua, read from --fx-ray / --fx-ray-hi so they
     follow the theme. Static backgrounds leave the foreground workflow in focus. */
  (function fields() {
    const cvs = $$('canvas[data-fx]');
    if (!cvs.length) return;
    const DPR = Math.min(devicePixelRatio || 1, 1.5);
    const TAU = Math.PI * 2;
    const hexA = (hex, a) => {
      const h = hex.trim().replace('#', ''), f = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
      const n = parseInt(f, 16);
      return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
    };

    const fields = cvs.map(canvas => {
      const ctx = canvas.getContext('2d');
      const kind = canvas.dataset.fx;
      const f = { canvas, ctx, kind, w: 0, h: 0, col: {}, mask: null, on: false };

      f.colours = () => {
        const cs = getComputedStyle(canvas);
        f.col = { ray: cs.getPropertyValue('--fx-ray') || '#19e3c1', hi: cs.getPropertyValue('--fx-ray-hi') || '#7df0dc', k: parseFloat(cs.getPropertyValue('--fx-strength')) || 1,
                  light: parseFloat(cs.getPropertyValue('--fx-light')) === 1 }; // the hero is locked dark, so read the canvas's own tokens
      };
      f.size = () => {
        const r = canvas.getBoundingClientRect();
        f.w = Math.max(1, Math.round(r.width)); f.h = Math.max(1, Math.round(r.height));
        const dpr = kind === 'globe' ? (devicePixelRatio >= 1.5 ? 2 : 1) : DPR; // whole pixels keep the globe's 3px squares crisp
        canvas.width = Math.round(f.w * dpr); canvas.height = Math.round(f.h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (kind === 'globe') sizeGlobe(f, r);
        if (kind === 'converge') {
          // aim at the closing form; keep the copy above it calm
          const form = canvas.closest('.closing-panel').querySelector('.capture'), fr = form.getBoundingClientRect();
          f.vx = fr.left - r.left + fr.width / 2; f.vy = fr.top - r.top + fr.height / 2; f.hw = fr.width / 2;
          const m = document.createElement('canvas'); m.width = canvas.width; m.height = canvas.height;
          const mc = m.getContext('2d'); mc.setTransform(DPR, 0, 0, DPR, 0, 0);
          const g = mc.createLinearGradient(0, f.vy - 150, 0, f.vy + 30);
          g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          mc.fillStyle = g; mc.fillRect(0, 0, f.w, f.vy + 30);
          mc.save(); mc.translate(f.vx, f.vy + 20); mc.scale(Math.min(f.w * 0.42, 400) / 120, 1);
          const e = mc.createRadialGradient(0, 0, 40, 0, 0, 120);
          e.addColorStop(0, 'rgba(0,0,0,.9)'); e.addColorStop(1, 'rgba(0,0,0,0)');
          mc.fillStyle = e; mc.fillRect(-120, -120, 240, 240); mc.restore();
          f.mask = m;
        }
        if (kind === 'beams') {
          // mask = the headline area, cut out after drawing so the copy stays calm
          const m = document.createElement('canvas'); m.width = canvas.width; m.height = canvas.height;
          const mc = m.getContext('2d'); mc.setTransform(DPR, 0, 0, DPR, 0, 0);
          f.aim = f.w >= 1024 && parseFloat(canvas.dataset.vx) || 0.5; // subpage heroes aim right, so the copy sits left
          const side = f.aim !== 0.5;
          const cx = side ? f.w * 0.27 : f.w / 2, rx = side ? f.w * 0.36 : Math.min(f.w * 0.3, 520), ry = side ? f.h * 0.72 : f.h * 0.42;
          mc.save(); mc.translate(cx, f.h * (side ? 0.5 : 0.33)); mc.scale(rx / ry, 1);
          const g = mc.createRadialGradient(0, 0, 0, 0, 0, ry);
          g.addColorStop(0, 'rgba(0,0,0,.92)'); g.addColorStop(0.45, 'rgba(0,0,0,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          mc.fillStyle = g; mc.fillRect(-ry, -ry, ry * 2, ry * 2); mc.restore();
          f.mask = m;
        }
      };
      f.draw = t => {
        const { w, h, col } = f;
        ctx.clearRect(0, 0, w, h);
        ctx.globalCompositeOperation = col.light ? 'source-over' : 'lighter';
        if (kind === 'globe') drawGlobe(f, t); else if (kind === 'beams') drawBeams(f, t); else drawConverge(f, t);
        ctx.globalCompositeOperation = 'source-over';
      };
      return f;
    });

    /* Converging beams: light streaks in from both sides toward a vanishing
       point behind the call to action, over layered diamonds that drift
       outward like a tunnel. Beams draw in once on load (~1.6s), then
       pulses keep travelling inward. */
    const rand = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    function drawBeams(f, t) {
      const { ctx, w, h, col } = f;
      const small = w < 768;
      const vx = w * (f.aim || 0.5), vy = h * (f.aim !== 0.5 ? 0.5 : small ? 0.6 : 0.57);
      const k = col.k;

      // side blooms where the beams are brightest
      [-1, 1].forEach(s => {
        const bx = s < 0 ? w * 0.04 : w * 0.96, by = vy - h * 0.06;
        ctx.save(); ctx.translate(bx, by); ctx.scale(1, 0.55);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.32);
        g.addColorStop(0, hexA(col.ray, 0.34 * k)); g.addColorStop(1, hexA(col.ray, 0));
        ctx.fillStyle = g; ctx.fillRect(-w * 0.32, -w * 0.32, w * 0.64, w * 0.64); ctx.restore();
      });

      // layered diamonds around the vanishing point, drifting outward
      const D = 6;
      for (let i = 0; i < D; i++) {
        const p = still ? (i + 0.5) / D : ((i + t * 0.07) % D) / D;  // 0 → 1 as it grows
        const r = (0.08 + p * 0.95) * Math.max(w * 0.5, h * 0.9);
        const a = Math.sin(p * Math.PI) * 0.16 * k;
        ctx.save(); ctx.translate(vx, vy); ctx.scale(1.25, 0.72); ctx.rotate(Math.PI / 4);
        const g = ctx.createLinearGradient(-r, 0, r, 0);
        g.addColorStop(0, hexA(col.ray, a * 0.55)); g.addColorStop(0.5, hexA(col.ray, 0)); g.addColorStop(1, hexA(col.ray, a * 0.55));
        ctx.fillStyle = g; ctx.fillRect(-r / Math.SQRT2, -r / Math.SQRT2, r * Math.SQRT2, r * Math.SQRT2);
        ctx.strokeStyle = hexA(col.hi, a * 0.6); ctx.lineWidth = 1;
        ctx.strokeRect(-r / Math.SQRT2, -r / Math.SQRT2, r * Math.SQRT2, r * Math.SQRT2);
        ctx.restore();
      }

      // the beams
      const N = small ? 14 : 26;
      ctx.lineCap = 'round';
      for (let s = -1; s <= 1; s += 2) {
        for (let i = 0; i < N; i++) {
          const j = i + (s > 0 ? 100 : 0);
          const ex = s < 0 ? -20 : w + 20;
          const ey = vy + (i / (N - 1) - 0.5) * h * 1.25 + (rand(j, 1) - 0.5) * h * 0.08;
          const stop = 0.5 + rand(j, 2) * 0.32;                 // beams fade before the centre
          const ix = ex + (vx - ex) * stop, iy = ey + (vy - ey) * stop;
          const weight = Math.exp(-Math.pow((ey - vy) / (h * 0.42), 2));
          const hero = rand(j, 3) > 0.78;                        // a few bright, thick beams
          const intro = still ? 1 : easeOut(clamp((t - 0.15 - rand(j, 4) * 0.6) / 1.1));
          if (intro <= 0) continue;
          const tx = ex + (ix - ex) * intro, ty = ey + (iy - ey) * intro;
          const base = (0.12 + 0.6 * weight) * (hero ? 1.5 : 1) * k;
          const g = ctx.createLinearGradient(ex, ey, ix, iy);
          g.addColorStop(0, hexA(col.ray, 0)); g.addColorStop(0.18, hexA(col.hi, clamp(base))); g.addColorStop(1, hexA(col.ray, 0));
          ctx.strokeStyle = g;
          if (hero) { ctx.globalAlpha = 0.25; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke(); }
          ctx.globalAlpha = 1; ctx.lineWidth = hero ? 2.2 : 1;
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke();
          // a pulse of light travelling inward along the beam
          if (intro >= 1 && weight > 0.15) {
            const sp = 0.16 + rand(j, 5) * 0.14;
            const q = still ? 0.45 : (t * sp + rand(j, 6)) % 1;
            const q0 = Math.max(0, q - 0.14);
            const ax = ex + (ix - ex) * q0, ay = ey + (iy - ey) * q0, bx = ex + (ix - ex) * q, by = ey + (iy - ey) * q;
            const pg = ctx.createLinearGradient(ax, ay, bx, by);
            const pa = clamp(Math.sin(q * Math.PI) * weight * 0.9 * k);
            pg.addColorStop(0, hexA(col.hi, 0)); pg.addColorStop(1, hexA(col.hi, pa));
            ctx.strokeStyle = pg; ctx.lineWidth = hero ? 3 : 1.6;
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
      // keep the headline area calm
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(f.mask, 0, 0, w, h);
    }

    /* Closing: the hero's beams again, now rising from the floor of the panel
       and converging on the form. Pulses run inward; each one that lands adds
       to a soft ring of light around the button row. */
    function drawConverge(f, t) {
      const { ctx, w, h, col, vx, vy } = f, k = col.k, small = w < 768;
      // floor bloom
      ctx.save(); ctx.translate(vx, h); ctx.scale(1, 0.34);
      const fb = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.55);
      fb.addColorStop(0, hexA(col.ray, 0.42 * k)); fb.addColorStop(1, hexA(col.ray, 0));
      ctx.fillStyle = fb; ctx.fillRect(-w * 0.55, -w * 0.55, w * 1.1, w * 1.1); ctx.restore();

      const N = small ? 26 : 58, R = Math.hypot(w / 2, h - vy) * 1.08;
      let landed = 0;
      ctx.lineCap = 'round';
      for (let i = 0; i < N; i++) {
        const j = i + 400;
        const th = Math.PI * (0.035 + 0.93 * ((i + 0.5 + (rand(j, 1) - 0.5) * 0.9) / N)); // fan across the floor, left to right
        const dx = Math.cos(th), dy = Math.sin(th);
        // start where the ray leaves the panel, so the light always comes from the edge
        const out = Math.min(R, dx ? (w / 2 + 12) / Math.abs(dx) : R, dy ? (h - vy + 12) / dy : R);
        const ex = vx + dx * out, ey = vy + dy * out;
        const reach = 0.46 + rand(j, 2) * 0.34;
        const ix = ex + (vx - ex) * reach, iy = ey + (vy - ey) * reach;
        const hot = rand(j, 3) > 0.8, weight = 0.42 + 0.58 * Math.abs(dx);
        const intro = still ? 1 : easeOut(clamp((t - rand(j, 4) * 0.6) / 1.1));
        if (intro <= 0) continue;
        const base = clamp((hot ? 0.85 : 0.4) * weight * k);
        const g = ctx.createLinearGradient(ex, ey, ix, iy);
        g.addColorStop(0, hexA(col.hi, base)); g.addColorStop(0.35, hexA(col.ray, base * 0.55)); g.addColorStop(1, hexA(col.ray, 0));
        const tx = ex + (ix - ex) * intro, ty = ey + (iy - ey) * intro;
        ctx.strokeStyle = g;
        if (hot) { ctx.globalAlpha = 0.22; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke(); ctx.globalAlpha = 1; }
        ctx.lineWidth = hot ? 2.2 : 1;
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke();
        if (intro < 1) continue;
        const q = still ? 0.45 : (t * (0.12 + rand(j, 5) * 0.12) + rand(j, 6)) % 1, q0 = Math.max(0, q - 0.16);
        const ax = ex + (ix - ex) * q0, ay = ey + (iy - ey) * q0, bx = ex + (ix - ex) * q, by = ey + (iy - ey) * q;
        const pg = ctx.createLinearGradient(ax, ay, bx, by), pa = clamp(Math.sin(q * Math.PI) * weight * k);
        pg.addColorStop(0, hexA(col.hi, 0)); pg.addColorStop(1, hexA(col.hi, pa));
        ctx.strokeStyle = pg; ctx.lineWidth = hot ? 3 : 1.7;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        if (hot && q > 0.82) landed += (1 - q) / 0.18 * 0.5;
      }
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(f.mask, 0, 0, w, h);
      ctx.globalCompositeOperation = col.light ? 'source-over' : 'lighter';
      // ring of light around the form
      ctx.save(); ctx.translate(vx, vy); ctx.scale(1, 0.3);
      const rr = f.hw * 1.35, rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rr), ra = (0.14 + Math.min(0.16, landed * 0.06)) * k;
      rg.addColorStop(0, hexA(col.ray, ra)); rg.addColorStop(1, hexA(col.ray, 0));
      ctx.fillStyle = rg; ctx.fillRect(-rr, -rr, rr * 2, rr * 2); ctx.restore();
    }

    /* Hero globe: a dot-matrix Earth (3x3px pixels on a 6px grid) turning on its axis,
       hanging as a bowl under the form (flat edge on top, lower half showing, last rows fading),
       with full-circle pond ripples rolling out from the form across the whole hero, fading in
       and out; they stay clear of the copy. Size comes from --globe-r
       on the hero, which also sets the room above the numbers.
       Land: Natural Earth 110m (public domain), packed as a 240x120 equirectangular bitmap. */
    const LAND_W = 240, LAND_H = 120;
    const LAND = (() => {
      const b = atob('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//AAf/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////////gAAD/AAcAAAAfgAAAAAAAAAAAAAAAEO3/9/////+AAAf4AAAAAAAH8AAAAAAAAAAAAAADAAc/wf////+AAAHAAAAAAAAAeAAAAAAAAAAAAAAM/3v/AAf///+AAAAAAAAPwAA//8AAfAAAAAAAAAAfIBv/gAD///+AAAAAAAA4AAH//wAACAAAAAAAAAA//z+/4AB///8AAAAAAABwDh/////wHgAAAwAGAAAd/4+//gB///4AAAADgADwP////////+AABAB//8/8/+/P/4B///4AAAA/8AADn//////////9+wH//////8/vH8A///AAAAD//5n//v////////////D/////////B/g//wAQAAH///////////////////P////////8P/Af8AP4AAf7+P///////////////Ah////////vB+Af4AHgAB//////////////////+AD///////8CvMAPwAAAAH/P/////////////////AH///////4APwADwAAAAH/P//////////////z/gAA/QH////4APzAAAAAAAH/D//////////////jgAAAPAA////+AP/gAAAAAOA+P////////////8APgAAA4AAP////wH/gAAAAAOB+P////////////wAPgAABAAAP////+f/8AAAAA3B5/////////////gAfAAAAAAAX/////f/+AAAAB3n///////////////AOAAAAAAAB///////+AAAAAnv///////////////AIAAAAAAAD///////2AAAAAO///////////////9AAAAAAAAAA//////+ngAAAAH////////////////AAAAAAAAAAf/////+PgAAAAD///////////////7AAAAAAAAAAf//////wAAAAAB///3/x/////////yAAAAAAAAAAf/////6AAAAAAB/7/iPj/////////jgAAAAAAAAAf/////gAAAAAA/wc/gHx////////+HAAAAAAAAAAf/////gAAAAAA/xvf//4////////4EAAAAAAAAAAf////+AAAAAAA/Bjd//5///////3wGAAAAAAAAAAP////8AAAAAAA/AOM//4///////hwEAAAAAAAAAAP////8AAAAAAA+fkM//////////84cAAAAAAAAAAH////8AAAAAAAP/wCC/////////wz8AAAAAAAAAAD////wAAAAAAAf/gAB/////////4HgAAAAAAAAAAA////gAAAAAAA//8eB/////////4MAAAAAAAAAAAA////AAAAAAAB//////////////4AAAAAAAAAAAAAX/5jAAAAAAAB//////////////8AAAAAAAAAAAAAf/wBgAAAAAAH//////7///////4AAAAAAAAAAAAAF/gB4AAAAAAP////+/8f//////wAAAAAAAAAAAAAG/gAIAAAAAAP/////f+wP/////oAAAAAAAAAAAAACfgDgAAAAAAf/////P/8H/////IAAAAAAAAAAAAAAfgQ4AAAAAA//////v/8D//f/4AAAAAAAAACAAAAAfxwOgAAAAAf/////v/4A/8P+QAAAAAAAAACAAAAAP/wL0AAAAAf/////n/wA/4P+wIAAAAAAAAAAAAAAD/gAAAAAAAf/////z/gA/gH/AMAAAAAAAAAAAAAAAX8AAAAAAAf/////7+AAfAF/gMAAAAAAAAAAAAAAAD+AAAAAAA///////4AAfAB/gMAAAAAAAAAAAAAAAAeAAAAAAAf//////gAAPAB/gKAAAAAAAAAAAAAAAAMD4AAAAAf/////+cAAOAAvgHAAAAAAAAAAAAAAAAGX/wAAAAP//////8AAHABiAXAAAAAAAAAAAAAAAAD//4AAAAH//////8AAFgBgADgAAAAAAAAAAAAAAAAP/8AAAAD//////4AABgAwBDgAAAAAAAAAAAAAAAAP//gAAAB/H////4AAAACYDgAAAAAAAAAAAAAAAAAP//wAAAAAA////wAAAADYHgAAAAAAAAAAAAAAAAAf//4AAAAAA////gAAAAB4PgAAAAAAAAAAAAAAAAA///4AAAAAA////AAAAAA4/uQAAAAAAAAAAAAAAAA///+AAAAAA///+AAAAAAcf8GAAAAAAAAAAAAAAAA////gAAAAA///8AAAAAAcfcDcAAAAAAAAAAAAAAA////+AAAAAf//4AAAAAAOCcr/hAAAAAAAAAAAAAA/////gAAAAP//wAAAAAAGAcAf3AAAAAAAAAAAAAA/////gAAAAP//wAAAAAAD4ABP4YAAAAAAAAAAAAAf////gAAAAP//wAAAAAAAe8gPYAAAAAAAAAAAAAAf////AAAAAP//4AAAAAAAALAAMDAAAAAAAAAAAAAP////AAAAAH//4AAAAAAAAACAAAAAAAAAAAAAAAAH///+AAAAAP//4IAAAAAAAAHjAAAAAAAAAAAAAAAH///8AAAAAP//4MAAAAAAAAvjgAAAAAAAAAAAAAAD///8AAAAAP//48AAAAAAAD/jgAEAAAAAAAAAAAAA///8AAAAAP//x4AAAAAAAH/7wAADAAAAAAAAAAAAf//8AAAAAP//B4AAAAAAAH//wAAAAAAAAAAAAAAAf//4AAAAAP/+B4AAAAAAA///4AQAAAAAAAAAAAAAf//4AAAAAH//BwAAAAAAD///8AIAAAAAAAAAAAAAf//wAAAAAH//BwAAAAAAD///+AAAAAAAAAAAAAAAf/+AAAAAAD/+BwAAAAAAD////AAAAAAAAAAAAAAAf/8AAAAAAD/8AAAAAAAAH////AAAAAAAAAAAAAAA//8AAAAAAD/8AAAAAAAAD////gAAAAAAAAAAAAAA//4AAAAAAB/4AAAAAAAAD////gAAAAAAAAAAAAAA//wAAAAAAB/4AAAAAAAAB////AAAAAAAAAAAAAAA//gAAAAAAA/wAAAAAAAAB/z//AAAAAAAAAAAAAAA//gAAAAAAA/AAAAAAAAAD+A/+AAAAAAAAAAAAAAB/8AAAAAAAAAAAAAAAAAAAgAf+AAQAAAAAAAAAAAB/8AAAAAAAAAAAAAAAAAAAAAH8AAIAAAAAAAAAAAB/8AAAAAAAAAAAAAAAAAAAAAD4AAOAAAAAAAAAAAB/gAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAD/AAAAAAAAAAAAAAAAAAAAAAA4AA8AAAAAAAAAAAD/AAAAAAAAAAAAAAAAAAAAAAAYAAwAAAAAAAAAAAD+AAAAAAAAAAAAAAAAAAAAAAAAADgAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAHAAAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH8AAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAH4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHAAAAAAAAAAAAP4AACAf/n//gAAAAAAAAAAAAAAAGAAAAAAAAAAAD//8B///////8AAAAAAAAAAAAAAA/AAAAAAAAHwP///8f////////+AAAAAAAAAAAAAD/gAAAABf///////8///////////AAAAAAAAAHwgB/wAAAAP////////////////////AAAAAB//4H////gAAAAf///////////////////8AAAAD////////8AAAAH////////////////////wAAAP////////+AAAAH/////////////////////gAAB3////////4AAHg//////////////////////4AAAAD///////+Bw/gD////////////////////+AAAAD//////////gf///////////////////////gAAAB///////////////////////////////////+A/+AD////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////'), out = new Uint8Array(LAND_W * LAND_H);
      for (let i = 0; i < out.length; i++) out[i] = (b.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
      return out;
    })();
    const PX = 3, PITCH = 6;                       // pixel size and grid step, CSS px
    const TILT = 77 * Math.PI / 180;               // north pole tipped well toward the viewer, so the bowl shows the northern mid-latitudes
    const LON0 = -18, SWAY = 14, SWAY_T = 40;      // centred on the North Atlantic, swaying +-14 degrees over 40s on its axis,
                                                   // so the USA, UK, Europe and the Middle East all stay in view
    const RIP_EVERY = 2.4, RIP_LIFE = 7.2;         // a new ripple every 2.4s, each lives 7.2s
    const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
    const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    // copy the rings and globe keep clear of, looked up inside whichever block holds the canvas (hero or closing panel)
    const COPY = '.hero-pill, h1, h2, .eyebrow, .lead, .capture, .capture-m, .form-meta > *, .proof-row > div, .hero-logos .logo-grid, .hero-logos .logo-caption';

    function sizeGlobe(f, r) {
      const { w, h } = f;
      const root = f.canvas.closest('.hero, .closing-panel') || f.canvas.parentElement;
      const inHero = root.classList.contains('hero');
      // hero: --globe-r is clamp(160px, 21vw, 340px) (custom properties come back unresolved, so it's mirrored here);
      // closing panel: sized to the panel so the bowl fits the space under its form
      const R = Math.round(inHero ? clamp(innerWidth * 0.21, 160, 340) : clamp(w * 0.27, 130, 260));
      const cx = Math.round(w / 2 / PITCH) * PITCH;
      // a bowl: the globe's centre sits on the line just under the form's meta row, its lower half hangs below
      const box = sel => { const e = root.querySelector(sel); const b = e && e.getBoundingClientRect(); return b && b.height ? b : null; };
      const meta = box('.form-meta'), form = box('.capture') || box('.capture-m');
      const cut = Math.round(((meta ? meta.bottom - r.top : h * 0.5) + 8) / PITCH) * PITCH;   // the flat top edge
      const cy = Math.round((cut - R * 0.2) / PITCH) * PITCH;   // centre a little above it, so a bit more than half the globe shows
      // ripples ring out from the form
      const ry = Math.round((form ? form.top - r.top + form.height / 2 : cy - 60) / PITCH) * PITCH;
      // the copy's boxes: the globe dims there and the ripples fade out well before them
      const copy = [...root.querySelectorAll(COPY)].map(e => {
        const b = e.getBoundingClientRect();
        return [b.left - r.left, b.top - r.top, b.right - r.left, b.bottom - r.top];
      }).filter(q => q[2] > q[0] && q[3] > q[1]);
      const gap = (x, y) => { let d = Infinity; for (const q of copy) d = Math.min(d, Math.hypot(Math.max(q[0] - x, 0, x - q[2]), Math.max(q[1] - y, 0, y - q[3]))); return d; };
      const cells = [];
      const ct = Math.cos(TILT), st = Math.sin(TILT);
      for (let y = Math.max(0, cut); y <= Math.min(cy + R, h); y += PITCH) {  // everything below the flat edge
        for (let x = cx - R; x <= cx + R; x += PITCH) {
          const sx = (x - cx) / R, sy = -(y - cy) / R, d2 = sx * sx + sy * sy;
          if (d2 > 1) continue;
          const sz = Math.sqrt(1 - d2);
          const by = sy * ct + sz * st, bz = -sy * st + sz * ct;   // undo the tilt
          const lat = Math.asin(clamp(by, -1, 1)), lon = Math.atan2(sx, bz);
          const row = Math.min(LAND_H - 1, Math.floor((Math.PI / 2 - lat) / Math.PI * LAND_H));
          const col = (lon + Math.PI) / TAU * LAND_W;
          const rim = smooth(0.78, 1, Math.sqrt(d2));                // limb glow
          const fadeOut = 1 - smooth(cy + R * 0.6, cy + R * 0.9, y);           // the bowl's last rows melt away
          const shade = (0.32 + 0.68 * sz) * (0.6 + 0.4 * smooth(0, 16, gap(x, y)));  // light dimming only: the UK sits just under the meta line
          if (fadeOut < 0.01) continue;
          cells.push(x - 1, y - 1, row * LAND_W, col, shade, rim, hash(x, y), fadeOut);
        }
      }
      f.globe = { cx, cy, R, ry, cells: new Float32Array(cells), maxR: Math.hypot(Math.max(cx, w - cx), Math.max(ry, h - ry)), gap };
    }

    function drawGlobe(f, t) {
      const { ctx, col, w, h } = f, g = f.globe;
      if (!g) return;
      const k = col.k, rgb = hexA(col.ray, 1).slice(5, -3), hi = hexA(col.hi, 1).slice(5, -3);
      const sec = t;                                                  // the shared clock runs ~1 unit per second
      // ---- ripples: quarter arcs either side, crest + fading trailers, swinging down and out ----
      const seen = new Set();
      const pond = (r, a) => {                                        // one full ring, centred on the form
        if (a < 0.012 || r < 4) return;
        const step = PITCH / r;
        for (let ang = 0; ang < TAU; ang += step) {
          const x = Math.round((g.cx + Math.cos(ang) * r) / PITCH) * PITCH, y = Math.round((g.ry + Math.sin(ang) * r) / PITCH) * PITCH;
          if (x < 0 || x > w || y < 0 || y > h) continue;
          const key = x * 8192 + y;
          if (seen.has(key)) continue;
          seen.add(key);
          const al = a * smooth(24, 96, g.gap(x, y));                 // the copy stays clear
          if (al < 0.01) continue;
          ctx.fillStyle = `rgba(${rgb},${al.toFixed(3)})`;
          ctx.fillRect(x - 1, y - 1, PX, PX);
        }
      };
      const n0 = Math.floor((sec - RIP_LIFE) / RIP_EVERY), n1 = Math.floor(sec / RIP_EVERY);
      for (let n = n0; n <= n1; n++) {
        const age = sec - n * RIP_EVERY;
        if (age < 0 || age > RIP_LIFE) continue;
        const p = age / RIP_LIFE, ease = 1 - Math.pow(1 - p, 2.2);   // fast out of the splash, slowing as it spreads
        const r = 24 + (g.maxR - 24) * ease;                          // from the form out past every corner of the hero
        const fade = smooth(0, 0.22, p) * (1 - smooth(0.55, 1, p)) * 0.9 * k;   // fades in, then out
        pond(r, fade);
        pond(r - PITCH, fade * 0.6);
        pond(r - PITCH * 3, fade * 0.28);
      }
      // ---- globe ----
      const lon0 = LON0 + SWAY * Math.sin(sec * TAU / SWAY_T);
      const turn = -lon0 / 360 * LAND_W, c = g.cells;
      for (let i = 0; i < c.length; i += 8) {
        let mc = Math.floor(c[i + 3] - turn) % LAND_W; if (mc < 0) mc += LAND_W;
        const land = LAND[c[i + 2] + mc];
        const s = c[i + 4], rim = c[i + 5], j = c[i + 6];
        let a;
        if (land) a = (0.39 + 0.31 * j) * s + rim * 0.26;            // countries 30% brighter than before
        else a = (0.06 + 0.04 * j) * s + rim * 0.16;          // sea stays faint so the countries read as shapes
        a *= k * c[i + 7];                                           // whole dot fades, base and rim included
        if (a < 0.015) continue;
        ctx.fillStyle = land && s > 0.85 && j > 0.82 ? `rgba(${hi},${Math.min(1, a).toFixed(3)})` : `rgba(${rgb},${Math.min(1, a).toFixed(3)})`;
        ctx.fillRect(c[i], c[i + 1], PX, PX);
      }
    }

    fields.forEach(f => { f.colours(); f.size(); f.draw(2); });
    requestAnimationFrame(() => fields.forEach(f => f.canvas.classList.add('is-on')));

    let ro;
    const redrawAll = () => fields.forEach(f => { f.colours(); f.size(); f.draw(2); });
    if ('ResizeObserver' in window) { ro = new ResizeObserver(redrawAll); fields.forEach(f => ro.observe(f.canvas)); } // the observer also re-aims the closing beams when the form moves
    new MutationObserver(() => fields.forEach(f => { f.colours(); f.draw(2); })).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-theme'] });
    (document.fonts?.ready || Promise.resolve()).then(redrawAll);
  })();

  /* ---------------- staggered groups: children reveal 60ms apart (max 8) ---------------- */
  $$('[data-stagger]').forEach(g => [...g.children].forEach((c, i) => {
    c.classList.add('rv'); c.style.setProperty('--d', Math.min(i, 7) * 60 + 'ms'); rvIO.observe(c);
  }));

  /* ---------------- layer tabs ---------------- */
  (function layers() {
    const tabs = $$('.layer-tab'), ind = $('.layer-ind');
    if (!tabs.length) return;
    const moveInd = t => { ind.style.transform = `translateX(${t.offsetLeft}px)`; ind.style.width = t.offsetWidth + 'px'; }; // equal tab widths, so only the transform animates
    // beside the tabs the stack only repeats them, so it stays out of the tab order; in the services hero it stands alone
    const hero = $('[data-pkg]'), note = hero && $('.pkg-note', hero);
    const pkg = document.createElement('div');
    pkg.className = 'pkg';
    if (!hero) pkg.setAttribute('aria-hidden', 'true');
    const slabs = tabs.map((t, i) => {
      const s = document.createElement('button');
      s.type = 'button'; if (!hero) s.tabIndex = -1; s.className = 'pkg-slab'; s.style.setProperty('--i', i);
      s.innerHTML = `<span><i>${$('.n', t).textContent}</i><b>${$('b', t).textContent}</b><small>${$('small', t).textContent}</small></span>`;
      s.addEventListener('click', () => select(t));
      pkg.append(s);
      return s;
    });
    if (hero) note.before(pkg); else $('.layers').prepend(pkg);
    let swap;
    function describe(t) {
      const pane = $('#' + t.getAttribute('aria-controls')), from = $('.link', pane), to = $('.link', note);
      const write = () => { $('p', note).textContent = $('.h3', pane).textContent; to.textContent = from.textContent; to.href = from.href; note.classList.remove('swap'); };
      clearTimeout(swap);
      if (still || to.href === from.href) return write();
      note.classList.add('swap');
      swap = setTimeout(write, 120);
    }
    function select(t, focus, initial = false) {
      tabs.forEach(o => { const on = o === t; o.setAttribute('aria-selected', String(on)); o.tabIndex = on ? 0 : -1; $('#' + o.getAttribute('aria-controls')).classList.toggle('is-active', on); });
      moveInd(t);
      // the chosen layer lifts 8px and carries the ones resting on it
      const at = tabs.indexOf(t);
      if (!pkg.matches('.armed,.building')) slabs.forEach((s, i) => { s.classList.toggle('on', i === at); s.classList.toggle('up', i >= at); });
      if (hero) { slabs.forEach((s, i) => s.setAttribute('aria-pressed', String(i === at))); describe(t); }
      if (focus) t.focus();
      if (!initial && matchMedia('(max-width: 1023px)').matches) t.parentElement.scrollTo({ left: t.offsetLeft - (t.parentElement.clientWidth - t.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' });
    }
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', e => {
        if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) return;
        e.preventDefault();
        const d = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        select(tabs[(i + d + tabs.length) % tabs.length], true);
      });
    });
    const initial = tabs[+$('.layers').dataset.layer || 0];
    tabs.slice(0, tabs.indexOf(initial)).forEach((t, i) => { t.classList.add('dep'); slabs[i].classList.add('dep'); });
    if (!still) {
      pkg.classList.add('armed');
      onceVisible(pkg, () => {
        pkg.classList.replace('armed', 'building');
        setTimeout(() => { pkg.classList.remove('building'); select(tabs.find(t => t.getAttribute('aria-selected') === 'true'), false, true); }, 1080);
      }, .5);
    }
    select(initial,false,true);
    if (mobileFlow.matches) initial.parentElement.scrollLeft = initial.offsetLeft;
    (document.fonts?.ready || Promise.resolve()).then(() => moveInd(tabs.find(t => t.getAttribute('aria-selected')==='true')));
    addEventListener('resize', () => moveInd(tabs.find(t => t.getAttribute('aria-selected') === 'true')));
  })();

  /* ---------------- SDR cost calculator ---------------- */
  (function calc() {
    const presets = {
      dub: { cur: '€', base: 50000, onCost: 0.112, label: 'Dublin' },
      lon: { cur: '£', base: 40000, onCost: 0.138, label: 'London' },
      uk:  { cur: '£', base: 31000, onCost: 0.138, label: 'the rest of the UK' },
    };
    let market = 'dub', shown = 0, raf;
    const range = $('#sdr-n'), nOut = $('[data-sdr-n]'), val = $('[data-calc-val]'), sub = $('[data-calc-sub]');
    const segBtns = $$('.seg button'), segInd = $('.seg-ind'), baseIn = $('[data-sdr-base]'), cta = $('.calc-cta');
    if (!range) return;
    const breakdown = document.createElement('div');
    breakdown.className = 'cost-breakdown';
    const labels = ['Base salary','Variable pay','Employer costs','Recruitment','Tools','Management'];
    breakdown.innerHTML = '<div class="cost-bar" aria-hidden="true">'+ '<i></i>'.repeat(labels.length) + '</div><div class="cost-extra"></div><div class="cost-key"></div>';
    val.after(breakdown);
    function cost() {
      const p = { ...presets[market], base: clamp(+baseIn.value || 0, 0, 1e6) }, n = +range.value;
      const perSdr = p.base * 1.2 * (1 + p.onCost) + 6000;
      const recruit = p.base * 0.15 * n;
      const lead = (n / 6) * p.base * 1.7 * (1 + p.onCost);
      return { total: perSdr * n + recruit + lead, per: perSdr, p,
        parts:[p.base*n,p.base*.2*n,p.base*1.2*p.onCost*n,recruit,6000*n,lead] };
    }
    function render() {
      const { total, per, p, parts } = cost();
      const max = Math.max(250000,Math.ceil(total/250000)*250000);
      let sum = 0;
      $$('.cost-bar i',breakdown).forEach((el,i) => {
        el.style.transform = 'translateX('+sum/max*100+'%) scaleX('+parts[i]/max+')';
        sum += parts[i];
      });
      $('.cost-extra',breakdown).style.transform = 'translateX('+parts[0]/max*100+'%) scaleX('+(total-parts[0])/max+')';
      $('.cost-key',breakdown).innerHTML = labels.map((label,i) =>
        '<span>'+label+' <b>'+p.cur+Math.round(parts[i]).toLocaleString('en-IE')+'</b></span>').join('') +
        '<strong>'+Math.round(total ? 100*(1-parts[0]/total) : 0)+'% beyond base salary</strong>';
      nOut.textContent = range.value;
      range.style.setProperty('--p', ((range.value - 1) / 9) * 100 + '%');
      // the same sum, line by line, in the full calculator
      cta.href = 'sdr-cost-calculator.html?' + new URLSearchParams({ n: range.value, cur: p.cur, base: p.base, comm: p.base * 0.2, on: +(p.onCost * 100).toFixed(1), rec: 15,
        tools: 6000, mgr: +(p.base * 1.7 * (1 + p.onCost)).toFixed(2), mt: +(range.value / 6 * 100).toFixed(4), att: 0 });
      sub.textContent = `About ${p.cur}${Math.round(per / 1000)}k per SDR in ${p.label}, plus a share of a team lead and 6–9 months to ramp.`;
      const from = shown, to = total, t0 = performance.now(), dur = (reduced || !shown) ? 0 : 900;
      cancelAnimationFrame(raf);
      const step = now => {
        const k = dur ? clamp((now - t0) / dur) : 1;
        shown = from + (to - from) * easeOut(k);
        val.textContent = p.cur + Math.round(shown).toLocaleString('en-GB');
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    segBtns.forEach((b, i) => b.addEventListener('click', () => {
      market = b.dataset.market; baseIn.value = presets[market].base;
      segBtns.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      segInd.style.transform = `translateX(${i * 100}%)`;
      render();
    }));
    range.addEventListener('input', render);
    baseIn.addEventListener('input', render);
    render();
  })();

  /* ---------------- tool cards ---------------- */
  (function tools() {
    const grid = $('[data-tool-grid]');
    if (!grid) return;
    const list = [ // [name, group, category, what it is, score, pick, logo, page]
      ["Apollo", "data", "Data & list building", "Large B2B contact database with sequencing and a dialler built in", "4.5", 1, "assets/logos/tools/apollo.png", "tool-apollo.html"],
      ["Common Room", "signals", "Buying signals & intent", "Signals across community, product, web and social, unified per account", "4", 0, "assets/logos/tools/common-room.png", "tool-common-room.html"],
      ["Instantly", "send", "Cold email sending & deliverability", "Cold email at scale with unlimited inboxes, warm-up and a unified inbox", "4.5", 1, "assets/logos/instantly.png", "tool-instantly.html"],
      ["Aircall", "call", "Dialling & calling", "Cloud phone system with power dialler and native HubSpot/Salesforce logging", "4.5", 1, "assets/logos/aircall.png", "tool-aircall.html"],
      ["HubSpot", "crm", "CRM", "CRM with sales, marketing and service hubs", "5", 1, "assets/logos/hubspot.svg", "tool-hubspot.html"],
      ["Claude Code", "ai", "Workflow automation & AI agents", "Anthropic’s agentic coding tool in the terminal (and IDE/web)", "5", 1, "assets/logos/claude-code.svg", "tool-claude-code.html"],
      ["LinkedIn Campaign Manager", "ads", "LinkedIn ads & paid media", "LinkedIn’s ad platform: thought-leader, document, video and lead gen ads", "5", 1, "assets/logos/linkedin.svg", "tool-linkedin-campaign-manager.html"],
      ["RB2B", "signals", "Website visitor identification", "Person-level visitor ID (US traffic only)", "4", 0, "assets/logos/tools/rb2b.png", "tool-rb2b.html"],
      ["Findymail", "data", "Email & mobile finders, enrichment & waterfall", "Email finder with built-in verification", "4.5", 1, "assets/logos/tools/findymail.png", "tool-findymail.html"],
    ];
    grid.innerHTML = list.map(([n, c, cat, d, score, pick, src, page]) => `
      <article class="tool-card" data-c="${c}">
        <div class="top"><span class="logo-tile"><img class="lg" src="${src}" alt="" width="28" height="28" loading="lazy"></span><div><b><a href="${page}">${n}</a></b><span class="cat">${cat}</span></div></div>
        <p>${d}</p>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="score" aria-label="Score ${score} out of 5">${score}<i>/5</i></span>${pick ? '<span class="pick">NextGen pick</span>' : ''}</div>
      </article>`).join('');
    const btns = $$('.cat-chips button');
    btns.forEach(b => b.addEventListener('click', () => {
      btns.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      $$('.tool-card', grid).forEach(t => t.classList.toggle('dim', b.dataset.cat !== 'all' && t.dataset.c !== b.dataset.cat));
    }));
  })();

  /* ---------------- tool directory page: category filter and search ---------------- */
  (function directory() {
    const grid = $('[data-directory]');
    if (!grid) return;
    const cards = $$('.tool-card', grid), chips = $$('[data-dir-cat]'), input = $('[data-dir-search]'), out = $('[data-dir-count]');
    const pickCat = $('[data-dir-k]'), intros = $$('[data-cat-intro]');
    let cat = 'all', k = '';
    function apply() {
      const q = input.value.trim().toLowerCase();
      let n = 0;
      cards.forEach(c => { const on = (cat === 'all' || c.dataset.c === cat) && (!k || c.dataset.k === k) && (!q || c.textContent.toLowerCase().includes(q)); c.hidden = !on; if (on) n++; });
      intros.forEach(el => (el.hidden = el.dataset.catIntro !== k));
      out.textContent = `${n} ${n === 1 ? 'tool' : 'tools'}`;
    }
    const show = b => {
      cat = b.dataset.dirCat; chips.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      const near = !still && FLIP ? cards.filter(c => c.offsetParent && c.getBoundingClientRect().top < innerHeight * 1.5) : [];
      const state = near.length ? FLIP.getState(cards) : null;
      apply();
      if (state) FLIP.from(state, { duration: 0.28, ease: 'power3.out', simple: true, onEnter: els => G.fromTo(els, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.24, ease: 'power3.out', clearProps: 'opacity,transform' }) });
    };
    chips.forEach(b => b.addEventListener('click', () => { k = pickCat.value = ''; show(b); }));
    pickCat.addEventListener('change', () => { k = pickCat.value; show(chips[0]); });
    input.addEventListener('input', apply);
    // links such as tools.html#clay open that review
    const openLinked = () => {
      const linked = location.hash.length > 1 && cards.find(c => c.id === location.hash.slice(1));
      if (linked) { $('details', linked).open = true; linked.tabIndex = -1; linked.focus({ preventScroll: true }); }
    };
    openLinked();
    addEventListener('hashchange', openLinked);
    const palette = document.createElement('dialog');
    palette.className = 'tool-palette';
    palette.setAttribute('aria-label','Find a tool');
    palette.innerHTML = '<form method="dialog"><input type="search" aria-label="Search all tools" placeholder="Search 153 tools"><button>Close</button></form><div></div>';
    document.body.append(palette);
    const search = $('input',palette), results = $('div',palette);
    function populate() {
      results.replaceChildren();
      cards.filter(c => c.textContent.toLowerCase().includes(search.value.trim().toLowerCase())).forEach(card => {
        const item = document.createElement('button');
        const name = $('b',card).textContent;
        item.textContent = name+' · '+$('.cat',card).textContent;
        item.onclick = () => {
          palette.close();
          input.value = name;
          chips[0].click();
          card.tabIndex = -1;
          card.focus({preventScroll:true});
          card.scrollIntoView({block:'center',behavior:reduced?'instant':'smooth'});
        };
        results.append(item);
      });
      if (!results.children.length) results.textContent = 'No tools found';
    }
    function openPalette() {
      search.value = input.value;
      populate();
      palette.showModal();
      search.focus();
      search.select();
    }
    search.oninput = populate;
    palette.onkeydown = e => {
      const items = [...results.children];
      if (!items.length) return;
      if (e.key === 'Enter' && e.target === search) { e.preventDefault(); items[0].click(); }
      if (!['ArrowUp','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const i = items.indexOf(e.target);
      items[(i+(e.key==='ArrowDown'?1:i<0?0:-1)+items.length)%items.length].focus();
    };
    const launch = $('.dir-search .kbd');
    launch.setAttribute('role','button');
    launch.setAttribute('aria-label','Open tool search');
    launch.tabIndex = 0;
    launch.onclick = e => { e.preventDefault(); openPalette(); };
    launch.onkeydown = e => { if (['Enter',' '].includes(e.key)) launch.click(); };
    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='k') {
        e.preventDefault();
        if (palette.open) palette.close(); else openPalette();
      }
    });
  })();

  /* ---------------- headings that reveal word by word ---------------- */
  (function split() {
    const heads = $$('.split');
    heads.forEach(h => {
      let i = 0;
      const walk = node => {
        [...node.childNodes].forEach(n => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach(part => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
              const w = document.createElement('span'); w.className = 'w';
              const inner = document.createElement('span'); inner.textContent = part; inner.style.setProperty('--i', i++);
              w.appendChild(inner); frag.appendChild(w);
            });
            n.replaceWith(frag);
          } else if (n.nodeType === 1) walk(n);
        });
      };
      h.setAttribute('aria-label', h.textContent.trim());
      walk(h);
    });
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
    heads.forEach(h => io.observe(h));
  })();

  /* ---------------- client results: logo tabs rotate the case studies ---------------- */
  (function cases() {
    const root = $('[data-cases]');
    if (!root) return;
    const tabs = $$('.case-tab', root), panels = $$('.case-panel', root), pauseBtn = $('[data-pause]', root);
    document.addEventListener('visibilitychange', () => { t0 = performance.now(); });
    const DUR = 8000;
    let idx = 0, t0 = 0, elapsed = 0, raf = 0, paused = reduced, hover = false, visible = false;
    $$('.bars i', root).forEach((b, i) => b.style.setProperty('--n', i));
    function show(i, focus) {
      idx = (i + tabs.length) % tabs.length; elapsed = 0; t0 = performance.now();
      tabs.forEach((t, k) => { const on = k === idx; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; t.style.setProperty('--p', 0); });
      panels.forEach((p, k) => p.classList.toggle('is-active', k === idx));
      if (focus) tabs[idx].focus();
    }
    function tick(now) {
      const running = !paused && !hover && visible && !document.hidden;
      if (running) elapsed += now - t0;
      t0 = now;
      tabs[idx].style.setProperty('--p', clamp(elapsed / DUR).toFixed(4));
      if (elapsed >= DUR) show(idx + 1);
      raf = visible ? requestAnimationFrame(tick) : 0;
    }
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(i));
      t.addEventListener('keydown', e => { if (e.key === 'ArrowRight') show(idx + 1, true); if (e.key === 'ArrowLeft') show(idx - 1, true); });
    });
    root.addEventListener('pointerenter', () => (hover = true));
    root.addEventListener('pointerleave', () => (hover = false));
    root.addEventListener('focusin', () => (hover = true));
    root.addEventListener('focusout', e => { if (!root.contains(e.relatedTarget)) hover = false; });
    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.setAttribute('aria-label', paused ? 'Play the case study rotation' : 'Pause the case study rotation');
      $('use', pauseBtn).setAttribute('href', paused ? '#i-play' : '#i-pause');
    });
    if (reduced) { pauseBtn.hidden = true; }
    show(0);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) { t0 = performance.now(); raf = requestAnimationFrame(tick); }
    }, { threshold: 0.3 }).observe(root);
  })();

  /* ---------------- call recording (prototype player) ---------------- */
  (function recording() {
    $$('[data-rec]').forEach(rec => {
      const wave = $('[data-wave]', rec), btn = $('.rec-play', rec), tOut = $('[data-rec-t]', rec);
      const N = 64, TOTAL = 401;
      let s = 3; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
      wave.innerHTML = Array.from({ length: N }, (_, i) => `<i style="--h:${(18 + 80 * Math.abs(Math.sin(i * 0.45) * (0.4 + r() * 0.6))).toFixed(0)}%"></i>`).join('');
      const bars = [...wave.children];
      let playing = false, raf = 0, pos = 0, last = 0;
      const fmt = x => `${String((x / 60) | 0).padStart(2, '0')}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
      function paint() { const k = pos / TOTAL; bars.forEach((b, i) => b.classList.toggle('on', i / N < k)); tOut.textContent = fmt(pos); }
      function loop(now) { if (!playing) return; pos = Math.min(TOTAL, pos + (now - last) / 1000 * 12); last = now; paint(); if (pos >= TOTAL) { playing = false; setIcon(); return; } raf = requestAnimationFrame(loop); }
      const setIcon = () => { $('use', btn).setAttribute('href', playing ? '#i-pause' : '#i-play'); btn.setAttribute('aria-label', playing ? 'Pause the sample waveform' : 'Play the sample waveform'); };
      btn.addEventListener('click', () => { playing = !playing; if (pos >= TOTAL) pos = 0; last = performance.now(); setIcon(); if (playing) raf = requestAnimationFrame(loop); else toast('Sample waveform. Real recordings are shared on a call, with consent'); });
      observePlayback(rec,on => {
        if (!on && playing) { playing = false; cancelAnimationFrame(raf); setIcon(); }
      });
      paint();
    });
  })();

  /* ---------------- call player: a silent preview until a call has data-audio="file.mp3" ---------------- */
  $$('[data-talk]').forEach(root => {
    const tabs = $$('.talk-list button', root), lines = $$('.talk-lines button', root), bars = $('.talk-bars', root);
    const play = $('[data-talk-play]', root), out = $('[data-talk-t]', root);
    let call = tabs[0], pos = 0, last = 0, on = false, audio = null;
    const len = () => audio?.duration || +call.dataset.len;
    function paint() {
      const k = pos / len();
      [...bars.children].forEach((b, i, all) => b.classList.toggle('on', i / all.length < k));
      lines.forEach((l, i) => l.classList.toggle('on', k >= l.dataset.to && (i === lines.length - 1 || k < lines[i + 1].dataset.to)));
      out.textContent = formatCall(pos);
    }
    const run = ticker(now => {
      pos = audio ? audio.currentTime : pos + (now - last) / 1000; last = now;
      if (pos >= len()) { pos = 0; set(false); }
      paint();
    });
    function set(want) {
      on = want; last = G ? G.ticker.time * 1000 : 0; run(on);
      if (audio) { if (on) audio.play(); else audio.pause(); }
      $('use', play).setAttribute('href', on ? '#i-pause' : '#i-play');
      play.setAttribute('aria-label', (on ? 'Pause' : 'Play') + (audio ? ' the recording' : ' a silent preview'));
    }
    const seek = k => { pos = k * len(); if (audio) audio.currentTime = pos; paint(); };
    function pick(t) {
      set(false); call = t; pos = 0;
      audio = t.dataset.audio ? Object.assign(new Audio(t.dataset.audio), { preload: 'none' }) : null;
      tabs.forEach(o => o.setAttribute('aria-pressed', String(o === t)));
      const s = tabs.indexOf(t) + 1;
      bars.innerHTML = Array.from({ length: 72 }, (_, i) => `<i style="--h:${(14 + 82 * Math.abs(Math.sin(i * .41 * s) * Math.cos(i * .17 + s))).toFixed(0)}%"></i>`).join('');
      lines.forEach(l => ($('time', l).textContent = formatCall(l.dataset.to * len())));
      set(false); paint();
    }
    tabs.forEach(t => t.addEventListener('click', () => pick(t)));
    lines.forEach(l => l.addEventListener('click', () => seek(+l.dataset.to)));
    bars.addEventListener('click', e => { const r = bars.getBoundingClientRect(); seek(clamp((e.clientX - r.left) / r.width)); });
    play.addEventListener('click', () => set(!on));
    observePlayback(root, seen => { if (!seen && on) set(false); });
    pick(tabs[0]);
  });

  /* ---------------- tool scores: the ring draws to its value, a pick shines once ---------------- */
  (function scores() {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      e.target.classList.remove('armed');
      if (e.target.matches('.pick') && !still) e.target.classList.add('shine');
    }), { threshold: .6 });
    $$('.tool-card .score').forEach(el => {
      el.style.setProperty('--s', parseFloat(el.textContent) / 5);
      el.insertAdjacentHTML('beforeend', '<svg class="ring" viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="21"/><circle cx="23" cy="23" r="21" pathLength="1"/></svg>');
      if (!still) { el.classList.add('armed'); io.observe(el); }
    });
    $$('.tool-card .pick').forEach(el => io.observe(el));
  })();

  /* ---------------- client quotes marquee ---------------- */
  (function marquee() {
    if (still) return;
    $$('[data-marquee] .marquee-row').forEach((row, i) => {
      [...row.children].forEach(c => { const d = c.cloneNode(true); d.setAttribute('aria-hidden', 'true'); row.appendChild(d); });
      row.style.setProperty('--mq', (64 + i * 10) + 's');
    });
    const mq = $('[data-marquee]');
    if (mq && !reduced) {
      pauseControl(mq,'quotes',on => mq.classList.toggle('is-running',on));
      if (G && matchMedia('(hover: hover) and (pointer: fine)').matches) {
        const speed = { v: 1 };
        const to = v => G.to(speed, { v, duration: 0.6, ease: 'power3.out', overwrite: true, onUpdate: () => $$('.marquee-row', mq).forEach(r => r.getAnimations().forEach(a => (a.playbackRate = speed.v))) });
        mq.addEventListener('pointerenter', () => to(0));
        mq.addEventListener('pointerleave', () => to(1));
      }
    }
  })();

  /* ---------------- ambient CSS loops run only while their block is on screen ---------------- */
  (function idleLoops() {
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-idle', !e.isIntersecting)));
    $$('.hero-pill, .fn-stage, .hub-frame, .term-win, .floor').forEach(el => io.observe(el));
  })();

  /* ---------------- footer wordmark: rises once; the glint pauses off screen and resumes where it was ---------------- */
  (function footMark() {
    const m = $('[data-foot-mark]');
    if (!m) return;
    new IntersectionObserver(([e]) => { if (e.isIntersecting) m.classList.add('in'); m.classList.toggle('is-running', e.isIntersecting && !reduced); }, { threshold: 0.15 }).observe(m);
  })();

  /* ---------------- FAQ: one open at a time ---------------- */
  $$('[data-faq] .faq-q').forEach((q, _, all) => q.addEventListener('click', () => {
    const on = q.getAttribute('aria-expanded') !== 'true';
    all.forEach(o => o.setAttribute('aria-expanded', 'false'));
    q.setAttribute('aria-expanded', String(on));
  }));
  }
})();
