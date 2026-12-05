// HB UX core — shared helpers for the Premium shell overlay.
// The overlay reads the same public package the renderer reads; it never writes data.
(() => {
  const cache = {};
  const decode = b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  };
  // Synchronous read keeps every enhancement a pure function of the current DOM + package.
  function loadCase(id) {
    if (!/^case\d{3,}(?:-v\d+)?$/.test(id || '')) return null;
    if (cache[id] !== undefined) return cache[id];
    const key = id + '/public-dashboard.v1.json';
    let text = null;
    try {
      if (location.protocol === 'file:') {
        // Offline catalog arrives asynchronously; do not cache a miss before it is ready.
        if (!window.hbFileCatalog) return null;
        const enc = window.hbFileCatalog[key];
        if (typeof enc === 'string') text = decode(enc);
      } else {
        const x = new XMLHttpRequest();
        x.open('GET', new URL('./' + key, document.baseURI).href, false);
        x.send();
        if (x.status === 200) text = x.responseText;
      }
      cache[id] = text ? JSON.parse(text) : null;
    } catch (e) { cache[id] = null; }
    return cache[id];
  }

  // Short bibliographic handle: organisation acronym + year when the title names one,
  // otherwise the first words of the title. Full title always stays available.
  const ORGS = [
    [/\biwCLL\b/i, 'iwCLL'], [/American Society of Hematology/i, 'ASH'], [/International Myeloma Working Group/i, 'IMWG'],
    [/European Hematology Association/i, 'EHA'], [/European Society for Medical Oncology|\bESMO\b/, 'ESMO'],
    [/\bNCCN\b|National Comprehensive Cancer Network/, 'NCCN'], [/\(PDQ®?\)|\bPDQ\b/, 'NCI PDQ'],
    [/Society of Skeletal Radiology/i, 'SSR'], [/\bISUOG\b/, 'ISUOG'], [/\bWFNS\b/, 'WFNS'],
    [/European Expert Panel/i, 'European Expert Panel'], [/AO Spine/i, 'AO Spine'],
    [/World Health Organization|\bWHO\b/, 'WHO'], [/International Consensus Classification|\bICC\b/, 'ICC'],
  ];
  function shortCitation(title, year) {
    const t = String(title || '');
    for (const [re, name] of ORGS) if (re.test(t)) return name + (year ? ' ' + year : '');
    const w = t.split(/\s+/).filter(Boolean);
    const head = w.length > 6 ? w.slice(0, 6).join(' ') + '…' : t;
    return head + (year ? ', ' + year : '');
  }

  const tlListeners = new Set();
  let tlMode = new URLSearchParams(location.search).get('sub') === 'trends' ? 'trends' : 'timesets';
  function getTimelineMode() { return tlMode; }
  function setTimelineMode(mode) {
    if (!['timesets', 'trends', 'journey'].includes(mode)) return;
    tlMode = mode;
    const on = new URLSearchParams(location.search).get('view') === 'timeline';
    document.documentElement.classList.toggle('hbts-on', on && tlMode === 'timesets');
    document.documentElement.classList.toggle('hbtr-on', on && tlMode === 'trends');
    document.documentElement.classList.toggle('hbj-on', on && tlMode === 'journey');
    tlListeners.forEach(fn => { try { fn(mode); } catch (e) { console.warn('[hb-ux]', e); } });
  }
  function onTimelineMode(fn) { tlListeners.add(fn); return () => tlListeners.delete(fn); }
  function timelineSwitchHTML(active) {
    return `<div class="hbj-switch" role="group" aria-label="Подання перебігу">
      <button type="button" data-tl-mode="timesets" aria-pressed="${active === 'timesets'}">TimeSets</button>
      <button type="button" data-tl-mode="trends" aria-pressed="${active === 'trends'}">Динаміка</button>
      <button type="button" data-tl-mode="journey" aria-pressed="${active === 'journey'}">Хронологія</button>
    </div>`;
  }

  function setPaneActive(el, active) {
    if (!el) return;
    el.dataset.activePane = active ? 'true' : 'false';
    el.setAttribute('aria-hidden', active ? 'false' : 'true');
    el.toggleAttribute('inert', !active);
    el.querySelectorAll('.hbj-switch').forEach(sw => {
      sw.dataset.activeSwitch = active ? 'true' : 'false';
    });
  }

  window.HBUX = {
    loadCase,
    shortCitation,
    getTimelineMode,
    setTimelineMode,
    onTimelineMode,
    timelineSwitchHTML,
    setPaneActive,
    caseId: () => {
      const q = (new URLSearchParams(location.search).get('case') || '').trim().toLowerCase();
      if (/^case\d{3,}(?:-v\d+)?$/.test(q)) return q;
      const h = (document.querySelector('.hb-case-strip h1, .hb-case-strip h2')?.textContent || '').trim().toLowerCase();
      if (/^case\d{3,}(?:-v\d+)?$/.test(h)) return h;
      const sel = (document.querySelector('.hb-case-selector input')?.value || '').trim().toLowerCase();
      if (/^case\d{3,}(?:-v\d+)?$/.test(sel)) return sel;
      return '';
    },
    view: () => new URLSearchParams(location.search).get('view'),
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    plural: (n, one, few, many) => { const m = n % 10, h = n % 100; return n + ' ' + (m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 12 || h > 14) ? few : many); },
    // setTimeout, not requestAnimationFrame: rAF pauses in background tabs.
    observe(fn, opts) {
      let queued = false;
      const run = () => { queued = false; try { fn(); } catch (e) { console.warn('[hb-ux]', e); } };
      new MutationObserver(() => { if (!queued) { queued = true; setTimeout(run, 16); } })
        .observe(document.documentElement, Object.assign({ subtree: true, childList: true }, opts || {}));
      run();
      return () => { if (!queued) { queued = true; setTimeout(run, 16); } };
    },
  };
})();
// HB UX FIX: a11y — readiness chip is not an emergency; role="alert" made screen readers
// interrupt on every load. Downgrade to a polite status. Survives React re-renders.
(() => {
  const fix = () => document.querySelectorAll('.hb-readiness[role="alert"]')
    .forEach(el => { el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); });
  new MutationObserver(fix).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['role'] });
  fix();
})();
// HB UX FIX: evidence block tidy-up (text nodes only, re-applied after React renders)
(() => {
  const tidy = () => {
    document.querySelectorAll('.hb-arg__source').forEach(b => {
      const t = (b.textContent || '').trim();
      if (t === 'Джерело' && b.dataset.generic !== 'true') b.dataset.generic = 'true';
    });
    document.querySelectorAll('.hb-arg__text strong').forEach(s => {
      for (const n of s.childNodes) if (n.nodeType === 3 && /:\s*-\s+/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/:\s*-\s+/, ': ');
    });
    document.querySelectorAll('.hb-item-evidence__support, .hb-item-evidence__refute, .hb-item-neutral').forEach(sec => {
      const h = sec.querySelector(':scope > .hb-item-heading'); if (!h) return;
      const n = String(sec.querySelectorAll('.hb-arg').length);
      if (sec.dataset.empty !== 'true' && h.dataset.count !== n) h.dataset.count = n;
    });
  };
  new MutationObserver(tidy).observe(document.documentElement, { subtree: true, childList: true });
  tidy();
})();
// HB UX FIX: "Хронологія" — vertical case journey (CASE028-style) on the timeline view
(() => {
  const KIND = {
    laboratory_panel:   { label: 'Аналізи',      cls: 'lab' },
    imaging_study:      { label: 'Інструментальні', cls: 'img' },
    pathology_procedure:{ label: 'Морфологія',   cls: 'path' },
    consultation:       { label: 'Консультації', cls: 'cons' },
  };
  const kindOf = k => KIND[k] || { label: 'Інше', cls: 'other' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dmy = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '';
  const dm = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) : '';
  const plural = (n, one, few, many) => { const m10 = n % 10, m100 = n % 100; return n + ' ' + (m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many); };
    let filter = 'all';

  const params = () => new URLSearchParams(location.search);
  const caseId = () => window.HBUX.caseId();
  const isTimeline = () => params().get('view') === 'timeline';
  const mode = () => window.HBUX.getTimelineMode();

  const load = id => { const d = window.HBUX.loadCase(id); return d ? d.clinical_history || null : null; };


  function model(h) {
    const findings = {};
    for (const f of h.findings || []) (findings[f.event_id] ||= []).push(f);
    return (h.events || []).map(e => {
      const adm = (e.administrative_dates || []).map(a => a.date).filter(Boolean).sort()[0] || null;
      const fs = findings[e.id] || [];
      let snippet = '';
      const f = fs.find(x => x.finding_type_label === 'клінічний опис') || fs[0];
      if (f && f.text) {
        snippet = f.text;
        const lit = (e.literal || '').trim();
        if (lit && snippet.startsWith(lit)) snippet = snippet.slice(lit.length).replace(/^[\s:.–—-]+/, '');
        if (snippet.length > 190) snippet = snippet.slice(0, 186).replace(/\s+\S*$/, '') + '…';
      }
      return {
        id: e.id, title: e.literal, kind: e.event_kind,
        date: e.date || null, docDate: e.date ? null : adm,
        sortDate: e.date || adm || '9999-99-99',
        obs: e.observation_count || 0, finds: e.finding_count || fs.length, snippet,
      };
    }).sort((a, b) => a.sortDate.localeCompare(b.sortDate) || a.title.localeCompare(b.title, 'uk'));
  }

  function cardHTML(ev) {
    const k = kindOf(ev.kind);
    const meta = [ev.obs ? plural(ev.obs, 'показник', 'показники', 'показників') : '', ev.finds ? plural(ev.finds, 'опис', 'описи', 'описів') : ''].filter(Boolean).join(' · ');
    return `<article class="hbj-card hbj-${k.cls}" data-kind="${esc(ev.kind)}">
      <div class="hbj-card__main">
        <span class="hbj-tag">${esc(k.label)}</span>
        <h4>${esc(ev.title)}</h4>
        ${ev.snippet ? `<p>${esc(ev.snippet)}</p>` : ''}
        ${meta ? `<small>${esc(meta)}</small>` : ''}
      </div>
      <button type="button" class="hbj-open" data-event="${esc(ev.id)}" data-date="${esc(ev.date || '')}">Запис і джерело<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    </article>`;
  }

  function render(root, h) {
    const all = model(h);
    const counts = {};
    for (const e of all) counts[e.kind] = (counts[e.kind] || 0) + 1;
    const list = all.filter(e => filter === 'all' || e.kind === filter);
    const dated = list.filter(e => e.date || e.docDate);
    const undated = list.filter(e => !e.date && !e.docDate);
    const exact = all.filter(e => e.date).map(e => e.date).sort();
    const period = exact.length ? `${dmy(exact[0])} — ${dmy(exact.at(-1))}` : '';

    // group: year -> date -> events
    const years = new Map();
    for (const e of dated) {
      const y = e.sortDate.slice(0, 4);
      if (!years.has(y)) years.set(y, new Map());
      const key = (e.date ? 'x' : 'd') + e.sortDate;
      const g = years.get(y);
      if (!g.has(key)) g.set(key, []);
      g.get(key).push(e);
    }

    const chips = [['all', 'Усі', all.length], ...Object.keys(KIND).filter(k => counts[k]).map(k => [k, KIND[k].label, counts[k]])]
      .map(([k, l, n]) => `<button type="button" class="hbj-chip${filter === k ? ' is-on' : ''}" data-filter="${k}" aria-pressed="${filter === k}">${esc(l)}<b>${n}</b></button>`).join('');

    let body = '';
    for (const [y, groups] of years) {
      body += `<section class="hbj-year"><h3>${y}</h3><ol>`;
      for (const [key, evs] of groups) {
        const isDoc = key[0] === 'd';
        const d = evs[0].sortDate;
        body += `<li class="hbj-row${isDoc ? ' is-doc' : ''}">
          <div class="hbj-when"><time datetime="${d}">${dm(d)}</time>${isDoc ? '<small>дата документа</small>' : ''}<i class="hbj-node" aria-hidden="true"></i></div>
          <div class="hbj-stack">${evs.map(cardHTML).join('')}</div></li>`;
      }
      body += `</ol></section>`;
    }
    if (undated.length) body += `<section class="hbj-year hbj-undated"><h3>Без дати</h3><ol><li class="hbj-row is-doc"><div class="hbj-when"><time>—</time><i class="hbj-node" aria-hidden="true"></i></div><div class="hbj-stack">${undated.map(cardHTML).join('')}</div></li></ol></section>`;
    if (!list.length) body = '<p class="hbj-empty">Записів цього типу немає.</p>';

    root.innerHTML = `<header class="hbj-head">
        <div><h2>Хронологія</h2><p>${esc(period)}${period ? ' · ' : ''}${plural(all.length, 'запис', 'записи', 'записів')}</p></div>
        ${window.HBUX.timelineSwitchHTML('journey')}
      </header>
      <div class="hbj-filters" role="group" aria-label="Тип запису">${chips}</div>
      <div class="hbj-body">${body}</div>
      <p class="hbj-note">Суцільна точка — дата дослідження. Порожня — відомо лише дату документа (видачі чи реєстрації).</p>`;
  }

  function calendarSwitch() {}

  function openRecord(id) {
    if (window.HBTimeSets) { window.HBTimeSets.openRecord(id); return; }
  }

  function sync() {
    const ws = document.querySelector('.hb-time-workspace');
    let root = document.getElementById('hb-journey');
    const on = isTimeline() && ws;
    if (!on) { if (root) root.remove(); document.documentElement.classList.remove('hbj-on'); return; }
    const h = load(caseId());
    if (!h || !(h.events || []).length) {
      if (root) root.remove();
      document.documentElement.classList.remove('hbj-on');
      if (mode() === 'journey') window.HBUX.setTimelineMode('timesets');
      return;
    }
    if (!root) {
      root = document.createElement('section');
      root.id = 'hb-journey'; root.className = 'hbj';
      root.addEventListener('click', ev => {
        const t = ev.target.closest('button'); if (!t) return;
        if (t.dataset.tlMode) { window.HBUX.setTimelineMode(t.dataset.tlMode); }
        else if (t.dataset.filter) { filter = t.dataset.filter; root.dataset.case = ''; sync(); }
        else if (t.dataset.event) openRecord(t.dataset.event);
      });
    }
    if (root.nextElementSibling !== ws) ws.parentNode.insertBefore(root, ws);
    if (root.dataset.caseId !== caseId()) { filter = 'all'; root.dataset.caseId = caseId(); }
    const sig = caseId() + '|' + filter;
    if (root.dataset.case !== sig) { render(root, h); root.dataset.case = sig; }
    const isJ = mode() === 'journey';
    document.documentElement.classList.toggle('hbj-on', isJ);
    window.HBUX?.setPaneActive?.(root, isJ);
  }

  window.HBUX.onTimelineMode(sync);

  let queued = false;
  const schedule = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; sync(); }, 16); };
  new MutationObserver(schedule).observe(document.documentElement, { subtree: true, childList: true });
  for (const fn of ['pushState', 'replaceState']) { const o = history[fn]; history[fn] = function () { const r = o.apply(this, arguments); schedule(); return r; }; }
  addEventListener('popstate', schedule);
  schedule();
})();
// HB UX FIX: TimeSets — інтерактивна проєкція графа пацієнта (і сумісна проєкція фактів) + висувна панель запису
(() => {
  const MON = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const parseISO = s => {
    if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
    const [y, m, d] = s.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const fmtFull = d => {
    if (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) return 'Без дати';
    const [y, m, day] = d.slice(0, 10).split('-').map(Number);
    return `${day} ${MON[m - 1]} ${y}`;
  };
  const fmtShort = (d, includeYear) => {
    if (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) return '';
    const [y, m, day] = d.slice(0, 10).split('-').map(Number);
    return includeYear ? `${day} ${MON[m - 1]} '${String(y).slice(2)}` : `${day} ${MON[m - 1]}`;
  };
  const plural = (n, one, few, many) => {
    const m10 = n % 10, m100 = n % 100;
    return n + ' ' + (m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many);
  };

  const SETS = [
    { id: 'laboratory_panel',    label: 'Аналізи',         sub: 'кров, сеча й маркери',     color: '#d8efe4', stroke: '#95cab2', tint: '#edf8f2', ink: '#145a40', accent: '#1d7d59' },
    { id: 'imaging_study',       label: 'Інструментальні', sub: 'КТ, МРТ, DXA, ЕНМГ',       color: '#f6dce2', stroke: '#dfa3b2', tint: '#fcf0f3', ink: '#852840', accent: '#b83c5c' },
    { id: 'pathology_procedure', label: 'Морфологія',      sub: 'біопсія й фенотипування',  color: '#e5dbf7', stroke: '#b39ad9', tint: '#f3eefb', ink: '#523185', accent: '#754cc0' },
    { id: 'consultation',        label: 'Консультації',    sub: 'огляди, перебіг, терапія', color: '#f8e5cc', stroke: '#deb887', tint: '#fdf4e7', ink: '#784b0a', accent: '#a86910' },
    { id: 'other',               label: 'Інше',            sub: 'клінічні записи',          color: '#e8e7ef', stroke: '#c1bfd0', tint: '#f5f4f9', ink: '#464152', accent: '#6d667f' },
  ];
  const SET_MAP = Object.fromEntries(SETS.map(s => [s.id, s]));
  const setOf = k => SET_MAP[k] || SET_MAP.other;

  const LEGACY_CAT_TO_SET = {
    laboratory: 'laboratory_panel',
    imaging: 'imaging_study',
    pathology_procedure: 'pathology_procedure',
    consultation: 'consultation',
    examination: 'consultation',
    symptoms_course: 'consultation',
    treatment: 'consultation',
    other: 'other',
  };

  const REL_LABEL = {
    supports: 'підтримує',
    contradicts: 'спростовує',
    neutral: 'нейтрально',
  };

  const state = {
    scaleMode: 'adaptive',
    setFilter: null,
    selectedId: null,
    hoveredId: null,
    caseKey: '',
    model: null,
  };

  const params = () => new URLSearchParams(location.search);
  const currentCase = () => (window.HBUX?.caseId ? window.HBUX.caseId() : (params().get('case') || '').toLowerCase());
  const isTimeline = () => params().get('view') === 'timeline';

  function buildRelationMaps(pkg) {
    const hypMap = new Map((pkg?.projection?.candidate?.hypotheses || []).map(x => [x.id, x]));
    const factToHyps = {};
    const objToHyps = {};
    const normRel = d => (d === 'support' || d === 'supports') ? 'supports' : ((d === 'refute' || d === 'contradicts') ? 'contradicts' : 'neutral');
    const pushLink = (map, key, hid, rel) => {
      if (!key || !hid) return;
      const list = (map[key] ||= []);
      if (!list.some(x => x.id === hid && x.rel === rel)) list.push({ id: hid, rel });
    };
    for (const rel of pkg?.projection?.candidate?.relations || []) {
      const hid = rel.hypothesis_id;
      const dir = normRel(rel.direction);
      const sr = rel.source_ref || {};
      if (sr.object_id) pushLink(objToHyps, sr.object_id, hid, dir);
      if (rel.source_id) pushLink(factToHyps, rel.source_id, hid, dir);
      for (const fid of sr.source_fact_ids || []) pushLink(factToHyps, fid, hid, dir);
    }
    return { hypMap, factToHyps, objToHyps };
  }

  function finalizeModel(events, hasHistory) {
    events.sort((a, b) => {
      if (a.ts && b.ts) return a.ts - b.ts || a.title.localeCompare(b.title, 'uk');
      if (a.ts) return -1;
      if (b.ts) return 1;
      return a.title.localeCompare(b.title, 'uk');
    });
    const dated = events.filter(e => e.ts !== null);
    const undated = events.filter(e => e.ts === null);
    const byId = Object.fromEntries(events.map(e => [e.id, e]));

    const uniqueTs = [...new Set(dated.map(e => e.ts))].sort((a, b) => a - b);
    const minTs = uniqueTs[0] ?? 0;
    const maxTs = uniqueTs[uniqueTs.length - 1] ?? 0;
    const span = Math.max(1, maxTs - minTs);
    let gap = null;
    for (let i = 0; i < uniqueTs.length - 1; i++) {
      const d = uniqueTs[i + 1] - uniqueTs[i];
      if (d > span * 0.38 && d > 120 * 86400000) {
        if (!gap || d > gap.dur) gap = { start: uniqueTs[i], end: uniqueTs[i + 1], dur: d };
      }
    }
    const multiYear = Boolean(minTs && maxTs && new Date(minTs).getUTCFullYear() !== new Date(maxTs).getUTCFullYear());
    return { events, dated, undated, byId, minTs, maxTs, span, gap, multiYear, hasHistory };
  }

  // Primary projection from Patient Graph (clinical_history)
  function buildFromPatientGraph(pkg, relMaps) {
    const h = pkg?.clinical_history;
    if (!h || !(h.events || []).length) return null;
    const { hypMap, factToHyps, objToHyps } = relMaps;

    const obsByEv = {};
    for (const o of h.observations || []) (obsByEv[o.event_id] ||= []).push(o);
    const findsByEv = {};
    for (const f of h.findings || []) (findsByEv[f.event_id] ||= []).push(f);

    const events = (h.events || []).map(e => {
      const admDates = (e.administrative_dates || []).map(a => a.date).filter(Boolean).sort();
      const exactDate = e.date && /^\d{4}-\d{2}-\d{2}/.test(e.date) ? e.date.slice(0, 10) : null;
      const docDate = !exactDate && admDates[0] && /^\d{4}-\d{2}-\d{2}/.test(admDates[0]) ? admDates[0].slice(0, 10) : null;
      const effDate = exactDate || docDate;
      const obs = obsByEv[e.id] || [];
      const finds = findsByEv[e.id] || [];
      const outOfRange = obs.filter(o => o.status === 'high' || o.status === 'low' || o.status === 'above' || o.status === 'below').length;
      const pages = [...new Set([...obs.map(o => o.page), ...finds.map(f => f.page), ...(e.pages || [])].filter(Boolean))].sort((a, b) => Number(a) - Number(b));

      const linkedMap = new Map();
      const addHyp = lk => {
        const hy = hypMap.get(lk.id);
        if (hy) linkedMap.set(lk.id + '|' + lk.rel, { id: hy.id, label: hy.short_label || hy.label, rel: lk.rel });
      };
      for (const oid of [e.id, ...obs.map(o => o.id), ...finds.map(f => f.id)]) {
        for (const lk of objToHyps[oid] || []) addHyp(lk);
      }
      for (const fid of [...(e.source_fact_ids || []), ...obs.flatMap(o => o.source_fact_ids || []), ...finds.flatMap(f => f.source_fact_ids || [])]) {
        for (const lk of factToHyps[fid] || []) addHyp(lk);
      }

      return {
        id: e.id,
        title: e.literal || 'Клінічний запис',
        kind: SET_MAP[e.event_kind] ? e.event_kind : 'other',
        date: exactDate,
        docDate,
        effDate,
        ts: effDate ? parseISO(effDate) : null,
        glyph: exactDate ? 'point' : (docDate ? 'doc' : 'undated'),
        obs,
        finds,
        outOfRange,
        pages,
        hyps: [...linkedMap.values()],
      };
    });

    return finalizeModel(events, true);
  }

  // Compatibility projection for legacy cases without clinical_history (groups projection.facts by date + set)
  function buildFromLegacyFacts(pkg, relMaps) {
    const facts = (pkg?.projection?.facts || []).filter(f => f.category !== 'demographics' && f.kind !== 'demographic');
    if (!facts.length) return null;
    const { hypMap, factToHyps } = relMaps;

    const groups = new Map();
    for (const f of facts) {
      const kind = LEGACY_CAT_TO_SET[f.category] || LEGACY_CAT_TO_SET[f.kind] || 'other';
      const rawDate = f.effective_at && /^\d{4}-\d{2}-\d{2}/.test(String(f.effective_at)) ? String(f.effective_at).slice(0, 10) : null;
      const gKey = (rawDate || 'undated') + '|' + kind;
      if (!groups.has(gKey)) groups.set(gKey, { key: gKey, kind, date: rawDate, facts: [] });
      groups.get(gKey).facts.push(f);
    }

    const events = [];
    for (const g of groups.values()) {
      const obs = [];
      const finds = [];
      const linkedMap = new Map();
      let outOfRange = 0;

      for (const f of g.facts) {
        for (const lk of factToHyps[f.id] || []) {
          const hy = hypMap.get(lk.id);
          if (hy) linkedMap.set(lk.id + '|' + lk.rel, { id: hy.id, label: hy.short_label || hy.label, rel: lk.rel });
        }
        const valObj = f.value || {};
        const isNum = valObj.type === 'number' || typeof valObj.number === 'number';
        if (isNum) {
          const num = valObj.number;
          const rr = f.reference_range || null;
          let status = 'normal';
          if (rr && typeof num === 'number') {
            if (typeof rr.high === 'number' && num > rr.high) status = 'high';
            else if (typeof rr.low === 'number' && num < rr.low) status = 'low';
          }
          if (status === 'high' || status === 'low') outOfRange++;
          const refText = rr?.text || (rr && (rr.low != null || rr.high != null) ? `${rr.low ?? ''}–${rr.high ?? ''}${rr.unit ? ' ' + rr.unit : ''}` : '—');
          obs.push({
            id: f.id,
            analyte: f.label || f.canonical_analyte || 'Показник',
            value_number: num,
            comparator: f.comparator || '',
            unit: f.unit || '',
            status,
            reference: { text: refText },
          });
        } else if (valObj.text) {
          finds.push({ id: f.id, text: valObj.text });
        }
      }

      const cleanLegacyTitle = raw => String(raw || '')
        .split(/[\n:]/)[0]
        .replace(/\s+(?:від|за)\s+\d{1,2}\.\d{1,2}\.\d{2,4}(?:\s*(?:р\.|року))?.*$/iu, '')
        .replace(/\s*\(\d{1,2}\.\d{1,2}\.\d{2,4}\).*$/u, '')
        .split(/\.\s+/)[0]
        .trim();
      const st = setOf(g.kind);
      let title = st.label;
      if (finds.length === 1 && !obs.length) {
        const firstLine = cleanLegacyTitle(finds[0].text);
        if (firstLine && firstLine.length >= 4 && firstLine.length <= 64) title = firstLine;
      } else if (obs.length && !finds.length) {
        title = obs.length === 1 ? obs[0].analyte : `${st.label} (${plural(obs.length, 'показник', 'показники', 'показників')})`;
      } else if (finds.length > 1) {
        const firstHead = cleanLegacyTitle(finds[0].text);
        title = (firstHead && firstHead.length >= 4 && firstHead.length <= 44) ? firstHead : `${st.label} (${plural(finds.length, 'запис', 'записи', 'записів')})`;
      }

      events.push({
        id: 'legacy-' + g.key,
        title,
        kind: g.kind,
        date: g.date,
        docDate: null,
        effDate: g.date,
        ts: g.date ? parseISO(g.date) : null,
        glyph: g.date ? 'point' : 'undated',
        obs,
        finds,
        outOfRange,
        pages: [],
        hyps: [...linkedMap.values()],
      });
    }

    return finalizeModel(events, false);
  }

  function buildCaseModel(pkg) {
    if (!pkg) return null;
    const relMaps = buildRelationMaps(pkg);
    return buildFromPatientGraph(pkg, relMaps) || buildFromLegacyFacts(pkg, relMaps);
  }

  // Smooth closed TimeSets ribbon path (Nguyen et al. 2015 + HematoBoard v2.0)
  function buildSmoothRibbon(rawRows) {
    if (!rawRows.length) return '';
    const rows = rawRows.map(r => ({ ...r }));
    const n = rows.length;
    const MERGE_DX = 42;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n - 1; i++) {
        if (Math.abs(rows[i].left - rows[i + 1].left) < MERGE_DX) {
          const m = Math.min(rows[i].left, rows[i + 1].left);
          rows[i].left = rows[i + 1].left = m;
        }
        if (Math.abs(rows[i].right - rows[i + 1].right) < MERGE_DX) {
          const m = Math.max(rows[i].right, rows[i + 1].right);
          rows[i].right = rows[i + 1].right = m;
        }
      }
    }
    for (let i = 1; i < n - 1; i++) {
      const bridgeR = Math.min(rows[i - 1].right, rows[i + 1].right);
      if (rows[i].right < bridgeR) rows[i].right = bridgeR;
      const bridgeL = Math.max(rows[i - 1].left, rows[i + 1].left);
      if (rows[i].left > bridgeL) rows[i].left = bridgeL;
    }

    const rTop = Math.min(16, (rows[0].yBot - rows[0].yTop) / 2 - 1);
    const rBot = Math.min(16, (rows[n - 1].yBot - rows[n - 1].yTop) / 2 - 1);
    const p = [];
    p.push(`M ${(rows[0].left + rTop).toFixed(1)} ${rows[0].yTop.toFixed(1)}`);
    p.push(`L ${(rows[0].right - rTop).toFixed(1)} ${rows[0].yTop.toFixed(1)}`);
    p.push(`Q ${rows[0].right.toFixed(1)} ${rows[0].yTop.toFixed(1)} ${rows[0].right.toFixed(1)} ${(rows[0].yTop + rTop).toFixed(1)}`);

    for (let i = 0; i < n - 1; i++) {
      const x1 = rows[i].right, x2 = rows[i + 1].right, yM = rows[i].yBot, dx = x2 - x1;
      if (Math.abs(dx) < 0.5) {
        p.push(`L ${x1.toFixed(1)} ${yM.toFixed(1)}`);
      } else {
        const s = Math.sign(dx);
        const rY = Math.min(15, (rows[i].yBot - rows[i].yTop) / 2 - 1, (rows[i + 1].yBot - rows[i + 1].yTop) / 2 - 1);
        const rX = Math.min(20, Math.abs(dx) / 2);
        p.push(`L ${x1.toFixed(1)} ${(yM - rY).toFixed(1)}`);
        p.push(`Q ${x1.toFixed(1)} ${yM.toFixed(1)} ${(x1 + s * rX).toFixed(1)} ${yM.toFixed(1)}`);
        p.push(`L ${(x2 - s * rX).toFixed(1)} ${yM.toFixed(1)}`);
        p.push(`Q ${x2.toFixed(1)} ${yM.toFixed(1)} ${x2.toFixed(1)} ${(yM + rY).toFixed(1)}`);
      }
    }

    p.push(`L ${rows[n - 1].right.toFixed(1)} ${(rows[n - 1].yBot - rBot).toFixed(1)}`);
    p.push(`Q ${rows[n - 1].right.toFixed(1)} ${rows[n - 1].yBot.toFixed(1)} ${(rows[n - 1].right - rBot).toFixed(1)} ${rows[n - 1].yBot.toFixed(1)}`);
    p.push(`L ${(rows[n - 1].left + rBot).toFixed(1)} ${rows[n - 1].yBot.toFixed(1)}`);
    p.push(`Q ${rows[n - 1].left.toFixed(1)} ${rows[n - 1].yBot.toFixed(1)} ${rows[n - 1].left.toFixed(1)} ${(rows[n - 1].yBot - rBot).toFixed(1)}`);

    for (let i = n - 1; i > 0; i--) {
      const x1 = rows[i].left, x2 = rows[i - 1].left, yM = rows[i].yTop, dx = x2 - x1;
      if (Math.abs(dx) < 0.5) {
        p.push(`L ${x1.toFixed(1)} ${yM.toFixed(1)}`);
      } else {
        const s = Math.sign(dx);
        const rY = Math.min(15, (rows[i].yBot - rows[i].yTop) / 2 - 1, (rows[i - 1].yBot - rows[i - 1].yTop) / 2 - 1);
        const rX = Math.min(20, Math.abs(dx) / 2);
        p.push(`L ${x1.toFixed(1)} ${(yM + rY).toFixed(1)}`);
        p.push(`Q ${x1.toFixed(1)} ${yM.toFixed(1)} ${(x1 + s * rX).toFixed(1)} ${yM.toFixed(1)}`);
        p.push(`L ${(x2 - s * rX).toFixed(1)} ${yM.toFixed(1)}`);
        p.push(`Q ${x2.toFixed(1)} ${yM.toFixed(1)} ${x2.toFixed(1)} ${(yM - rY).toFixed(1)}`);
      }
    }

    p.push(`L ${rows[0].left.toFixed(1)} ${(rows[0].yTop + rTop).toFixed(1)}`);
    p.push(`Q ${rows[0].left.toFixed(1)} ${rows[0].yTop.toFixed(1)} ${(rows[0].left + rTop).toFixed(1)} ${rows[0].yTop.toFixed(1)} Z`);
    return p.join(' ');
  }

  let _ctx = null;
  function measurePx(txt, weight, size) {
    try {
      if (!_ctx) _ctx = document.createElement('canvas').getContext('2d');
      _ctx.font = `${weight} ${size}px Manrope, -apple-system, BlinkMacSystemFont, sans-serif`;
      return _ctx.measureText(String(txt || '')).width;
    } catch {
      return String(txt || '').length * size * 0.58;
    }
  }

  function truncateLabel(txt, maxPx) {
    if (measurePx(txt, 650, 12.5) <= maxPx) return txt;
    let s = txt;
    while (s.length > 8 && measurePx(s + '…', 650, 12.5) > maxPx) s = s.slice(0, -1);
    return s.replace(/[\s,;:–—-]+$/, '') + '…';
  }

  function buildTimeMapper(m, X0, X1) {
    const W = X1 - X0;
    const pad = Math.max(7 * 86400000, m.span * 0.04);
    const tMin = m.minTs - pad;
    const tMax = m.maxTs + pad;
    const useAdaptive = state.scaleMode === 'adaptive' && m.gap;

    if (!useAdaptive) {
      return {
        toX: ts => X0 + ((ts - tMin) / Math.max(1, tMax - tMin)) * W,
        breakBand: null,
        tMin,
        tMax,
      };
    }

    const gStart = m.gap.start;
    const gEnd = m.gap.end;
    const preSpan = Math.max(14 * 86400000, gStart - m.minTs);
    const postSpan = Math.max(14 * 86400000, m.maxTs - gEnd);
    const preMin = m.minTs - preSpan * 0.14;
    const preMax = gStart + preSpan * 0.14;
    const postMin = gEnd - postSpan * 0.08;
    const postMax = m.maxTs + postSpan * 0.08;

    const xGapL = X0 + W * 0.21;
    const xGapR = X0 + W * 0.29;
    const toX = ts => {
      if (ts <= gStart) {
        const f = Math.max(0, Math.min(1, (ts - preMin) / Math.max(1, preMax - preMin)));
        return X0 + f * (xGapL - X0 - 8);
      }
      if (ts >= gEnd) {
        const f = Math.max(0, Math.min(1, (ts - postMin) / Math.max(1, postMax - postMin)));
        return xGapR + 8 + f * (X1 - (xGapR + 8));
      }
      const f = (ts - gStart) / Math.max(1, gEnd - gStart);
      return xGapL + f * (xGapR - xGapL);
    };
    const y1 = new Date(gStart).getUTCFullYear();
    const y2 = new Date(gEnd).getUTCFullYear();
    const gapLabel = y2 - y1 >= 2 ? `≈ ${y1 + 1}–${y2 - 1}` : '≈ перерва';
    return { toX, breakBand: { xL: xGapL, xR: xGapR, label: gapLabel }, tMin, tMax };
  }

  function buildAxisTicks(m, mapper, X0, X1) {
    const ticks = [];
    const seenX = [];
    const addTick = (ts, label) => {
      const x = mapper.toX(ts);
      if (x < X0 + 10 || x > X1 - 10) return;
      if (mapper.breakBand && x > mapper.breakBand.xL - 18 && x < mapper.breakBand.xR + 18) return;
      if (seenX.some(px => Math.abs(px - x) < 74)) return;
      seenX.push(x);
      ticks.push({ x, ts, label });
    };

    const d0 = new Date(m.minTs);
    const d1 = new Date(m.maxTs);
    let y = d0.getUTCFullYear(), mo = d0.getUTCMonth();
    const endY = d1.getUTCFullYear(), endMo = d1.getUTCMonth();
    let guard = 0;
    while ((y < endY || (y === endY && mo <= endMo + 1)) && guard++ < 180) {
      const ts = Date.UTC(y, mo, 1);
      if (ts >= m.minTs - 35 * 86400000 && ts <= m.maxTs + 35 * 86400000) {
        addTick(ts, `${MON[mo]} ${y}`);
      }
      mo++;
      if (mo > 11) { mo = 0; y++; }
    }
    return ticks;
  }

  function ensureDrawer() {
    let dlg = document.getElementById('hbts-drawer');
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.id = 'hbts-drawer';
    dlg.className = 'hbts-drawer';
    dlg.setAttribute('closedby', 'any');
    dlg.setAttribute('aria-labelledby', 'hbts-drawer-title');
    dlg.addEventListener('click', ev => {
      if (ev.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) {
        dlg.close();
      }
    });
    document.body.appendChild(dlg);
    return dlg;
  }

  function openEventDrawer(evId) {
    const m = state.model;
    if (!m) return;
    const ev = m.byId[evId];
    if (!ev) return;
    state.selectedId = ev.id;
    updateMapHighlight();

    const dlg = ensureDrawer();
    const st = setOf(ev.kind);
    const idx = m.events.findIndex(x => x.id === ev.id);
    const prev = idx > 0 ? m.events[idx - 1] : null;
    const next = idx >= 0 && idx < m.events.length - 1 ? m.events[idx + 1] : null;

    const dateLabel = ev.date
      ? `${fmtFull(ev.date)} · Дата дослідження`
      : ev.docDate
        ? `${fmtFull(ev.docDate)} · Дата документа`
        : 'Запис без точної дати';
    const pagesLabel = ev.pages.length ? `стор. ${ev.pages.join(', ')}` : '';

    const hypsHTML = ev.hyps.length
      ? `<section class="hbts-drawer__section">
          <h3>Пов’язані гіпотези (${ev.hyps.length})</h3>
          <div class="hbts-drawer__hyps">${ev.hyps.map(h =>
            `<button type="button" class="hbts-drawer__hyp" data-jump-hyp="${esc(h.id)}"><span>${esc(h.label)}</span><em data-rel="${esc(h.rel)}">${esc(REL_LABEL[h.rel] || h.rel)}</em></button>`
          ).join('')}</div>
        </section>`
      : '';

    const obsHTML = ev.obs.length
      ? `<section class="hbts-drawer__section">
          <h3>Показники (${ev.obs.length}${ev.outOfRange ? ` · ${ev.outOfRange} поза референсом` : ''})</h3>
          <table class="hbts-drawer__obs-table">
            <thead><tr><th>Показник</th><th>Значення</th><th>Референс</th></tr></thead>
            <tbody>${ev.obs.map(o => {
              const flag = (o.status === 'high' || o.status === 'above') ? 'high' : (o.status === 'low' || o.status === 'below') ? 'low' : '';
              const flagLabel = flag === 'high' ? 'вище' : (flag === 'low' ? 'нижче' : '');
              const val = o.value_number != null ? `${o.comparator || ''}${o.value_number}${o.unit ? ' ' + o.unit : ''}` : (o.value_text || '—');
              const ref = o.reference?.text || '—';
              return `<tr>
                <td>${esc(o.analyte || o.label || '—')}</td>
                <td class="hbts-drawer__val" data-flag="${flag}">${esc(val)}${flagLabel ? `<span class="hbts-drawer__flag">${flagLabel}</span>` : ''}</td>
                <td>${esc(ref)}</td>
              </tr>`;
            }).join('')}</tbody>
          </table>
        </section>`
      : '';

    const findsHTML = ev.finds.length
      ? `<section class="hbts-drawer__section">
          <h3>Клінічні описи (${ev.finds.length})</h3>
          <ul class="hbts-drawer__findings">${ev.finds.map(f => `<li>${esc(f.text)}</li>`).join('')}</ul>
        </section>`
      : '';

    const emptyHTML = !ev.obs.length && !ev.finds.length
      ? `<p style="color:#5f5a66;font-size:.88rem;margin:0">Для цього запису немає структурованих показників чи описів.</p>`
      : '';

    dlg.innerHTML = `
      <header class="hbts-drawer__head">
        <div style="min-width:0">
          <div class="hbts-drawer__meta">
            <span class="hbts-drawer__badge" style="--ts-tint:${st.tint};--ts-ink:${st.ink};--ts-stroke:${st.stroke}">${esc(st.label)}</span>
            <span class="hbts-drawer__date">${esc(dateLabel)}</span>
            ${pagesLabel ? `<span class="hbts-drawer__pages">· ${esc(pagesLabel)}</span>` : ''}
          </div>
          <h2 id="hbts-drawer-title" class="hbts-drawer__title">${esc(ev.title)}</h2>
        </div>
        <button type="button" class="hbts-drawer__close" aria-label="Закрити панель">&times;</button>
      </header>
      <div class="hbts-drawer__body">
        ${hypsHTML}
        ${obsHTML}
        ${findsHTML}
        ${emptyHTML}
      </div>
      <footer class="hbts-drawer__nav">
        <button type="button" data-step="${prev ? esc(prev.id) : ''}" ${prev ? '' : 'disabled'}>← Попередній</button>
        <span style="font-size:.78rem;color:#5f5a66;font-variant-numeric:tabular-nums">${idx + 1} / ${m.events.length}</span>
        <button type="button" data-step="${next ? esc(next.id) : ''}" ${next ? '' : 'disabled'}>Наступний →</button>
      </footer>`;

    dlg.querySelector('.hbts-drawer__close')?.addEventListener('click', () => dlg.close());
    dlg.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.step) openEventDrawer(b.dataset.step);
    }));
    dlg.querySelectorAll('[data-jump-hyp]').forEach(b => b.addEventListener('click', () => {
      dlg.close();
      const u = new URL(location.href);
      u.searchParams.set('view', 'overview');
      u.searchParams.set('hypothesis', b.dataset.jumpHyp);
      location.href = u.href;
    }));

    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }

  let layoutCache = null;

  function updateGuide(evId) {
    const g = document.getElementById('hbts-guide');
    if (!g || !layoutCache) return;
    const item = layoutCache.itemsById[evId];
    if (!item) { g.innerHTML = ''; return; }
    const x = item.xMarker;
    const y0 = item.cy + 14;
    const y1 = layoutCache.axisY;
    const label = fmtFull(item.ev.effDate);
    const pw = Math.max(78, measurePx(label, 700, 11) + 18);
    const px = Math.max(layoutCache.X0, Math.min(layoutCache.X1 - pw, x - pw / 2));
    g.innerHTML = `
      <line x1="${x.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${item.st.accent}" stroke-width="1.4" stroke-dasharray="3 3" stroke-opacity="0.55"/>
      <rect x="${px.toFixed(1)}" y="${(y1 + 5).toFixed(1)}" width="${pw.toFixed(1)}" height="22" rx="11" fill="${item.st.accent}"/>
      <text x="${(px + pw / 2).toFixed(1)}" y="${(y1 + 19.5).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700">${esc(label)}</text>`;
  }

  function updateMapHighlight() {
    const root = document.getElementById('hb-timesets');
    if (!root) return;
    root.querySelectorAll('.hbts-ev').forEach(el => {
      const id = el.dataset.evId;
      const kind = el.dataset.kind;
      el.classList.toggle('is-selected', id === state.selectedId);
      el.classList.toggle('is-dim', Boolean(state.setFilter && kind !== state.setFilter));
    });
    root.querySelectorAll('.hbts-ribbon').forEach(el => {
      el.classList.toggle('is-dim', Boolean(state.setFilter && el.dataset.kind !== state.setFilter));
    });
    root.querySelectorAll('.hbts-set-pill').forEach(el => {
      const k = el.dataset.setFilter;
      el.setAttribute('aria-pressed', state.setFilter === k ? 'true' : 'false');
      el.classList.toggle('is-dim', Boolean(state.setFilter && state.setFilter !== k));
    });
    root.querySelectorAll('.hbts-undated-chip').forEach(el => {
      el.classList.toggle('is-selected', el.dataset.evId === state.selectedId);
    });
    updateGuide(state.hoveredId || state.selectedId);
  }

  function renderTimeSets(root, m) {
    const SVG_W = 1220;
    const GUTTER_W = 172;
    const X0 = GUTTER_W + 20;
    const X1 = SVG_W - 24;
    const ROW_H = 44;
    const PILL_H = 34;
    const TOP_PAD = 18;
    const AXIS_H = 40;

    const activeSets = SETS.filter(s => m.dated.some(e => e.kind === s.id));
    let svgBlock = '';

    if (m.dated.length) {
      const mapper = buildTimeMapper(m, X0, X1);
      let cursorY = TOP_PAD;
      const ribbons = [];
      const items = [];

      for (let sIdx = 0; sIdx < activeSets.length; sIdx++) {
        const st = activeSets[sIdx];
        if (sIdx > 0) cursorY += 12;
        const evs = m.dated.filter(e => e.kind === st.id);
        const packed = [];
        const layerItems = [];

        for (const ev of evs) {
          const xMarker = mapper.toX(ev.ts);
          const dateTxt = fmtShort(ev.effDate, m.multiYear);
          const maxTitlePx = 228;
          const titleTxt = truncateLabel(ev.title, maxTitlePx);
          const dateW = measurePx(dateTxt, 700, 11);
          const titleW = measurePx(titleTxt, 650, 12.5);
          const extraDotW = ev.outOfRange ? 14 : 0;
          const totalTextW = dateW + 8 + titleW + extraDotW;

          let flipped = false;
          let textX, boxL, boxR;
          if (xMarker + 12 + totalTextW + 14 <= X1) {
            textX = xMarker + 12;
            boxL = xMarker - 13;
            boxR = textX + totalTextW + 14;
          } else {
            flipped = true;
            textX = Math.max(X0 + 18, xMarker - 12 - totalTextW);
            boxL = textX - (ev.outOfRange ? 18 : 12);
            boxR = xMarker + 13;
          }
          if (boxL < X0 - 6) {
            const sh = X0 - 6 - boxL;
            boxL += sh; boxR += sh; textX += sh;
          }
          if (boxR > X1 + 6) {
            const sh = boxR - (X1 + 6);
            boxL = Math.max(X0 - 6, boxL - sh);
            boxR -= sh;
            textX = Math.max(boxL + 12, textX - sh);
          }

          let rowIdx = 0;
          while (packed[rowIdx] && packed[rowIdx].some(b => !(boxR + 12 <= b.left || boxL >= b.right + 12))) rowIdx++;
          (packed[rowIdx] ||= []).push({ left: boxL, right: boxR });

          layerItems.push({ ev, st, xMarker, dateTxt, titleTxt, dateW, titleW, flipped, textX, boxL, boxR, rowIdx });
        }

        const rowCount = Math.max(1, packed.length);
        const yTop = cursorY;
        const rowsMeta = [];
        for (let r = 0; r < rowCount; r++) {
          const rTop = cursorY, rBot = cursorY + ROW_H;
          const rowEvs = layerItems.filter(it => it.rowIdx === r);
          const minL = rowEvs.length ? Math.min(...rowEvs.map(it => it.boxL)) - 8 : X0;
          const maxR = rowEvs.length ? Math.max(...rowEvs.map(it => it.boxR)) + 8 : X1;
          rowsMeta.push({ yTop: rTop, yBot: rBot, left: Math.max(X0 - 10, minL), right: Math.min(X1 + 10, maxR) });
          for (const it of rowEvs) {
            it.cy = rTop + ROW_H / 2;
            it.pillY = it.cy - PILL_H / 2;
            it.pillH = PILL_H;
            items.push(it);
          }
          cursorY = rBot;
        }
        ribbons.push({ st, count: evs.length, yTop, yBot: cursorY, path: buildSmoothRibbon(rowsMeta) });
      }

      const axisY = cursorY + 18;
      const svgH = axisY + AXIS_H;
      const ticks = buildAxisTicks(m, mapper, X0, X1);
      const itemsById = Object.fromEntries(items.map(it => [it.ev.id, it]));
      layoutCache = { X0, X1, axisY, itemsById };

      const gridSVG = ticks.map(t => `
        <line x1="${t.x.toFixed(1)}" y1="${TOP_PAD - 6}" x2="${t.x.toFixed(1)}" y2="${axisY}" stroke="#e7e3f0" stroke-width="1"/>
        <text x="${t.x.toFixed(1)}" y="${axisY + 20}" text-anchor="middle" fill="#6b6476" font-size="11.5" font-weight="600">${esc(t.label)}</text>`).join('');

      const breakSVG = mapper.breakBand ? (() => {
        const { xL, xR, label } = mapper.breakBand;
        const xm = (xL + xR) / 2;
        return `<g aria-hidden="true">
          <rect x="${xL.toFixed(1)}" y="${TOP_PAD - 6}" width="${(xR - xL).toFixed(1)}" height="${axisY - TOP_PAD + 6}" fill="#f3eff9" fill-opacity="0.72"/>
          <line x1="${xL.toFixed(1)}" y1="${TOP_PAD - 6}" x2="${xL.toFixed(1)}" y2="${axisY}" stroke="#c9bfd9" stroke-dasharray="4 4"/>
          <line x1="${xR.toFixed(1)}" y1="${TOP_PAD - 6}" x2="${xR.toFixed(1)}" y2="${axisY}" stroke="#c9bfd9" stroke-dasharray="4 4"/>
          <text x="${xm.toFixed(1)}" y="${axisY + 20}" text-anchor="middle" fill="#7c6f93" font-size="11" font-weight="700">${esc(label)}</text>
        </g>`;
      })() : '';

      const ribbonsSVG = ribbons.map(r => {
        const cy = (r.yTop + r.yBot) / 2;
        return `
          <g class="hbts-ribbon" data-kind="${r.st.id}">
            <path d="${r.path}" fill="${r.st.color}" fill-opacity="0.76" stroke="${r.st.stroke}" stroke-width="1.2"/>
            <g class="hbts-gutter-label" data-set-filter="${r.st.id}">
              <circle cx="18" cy="${(cy - 6).toFixed(1)}" r="4.5" fill="${r.st.accent}"/>
              <text x="30" y="${(cy - 2).toFixed(1)}" fill="${r.st.ink}" font-size="12.5" font-weight="750">${esc(r.st.label)} <tspan fill="#6c6578" font-weight="600">${r.count}</tspan></text>
              <text x="30" y="${(cy + 13).toFixed(1)}" fill="#777084" font-size="10.5" font-weight="500">${esc(r.st.sub)}</text>
            </g>
          </g>`;
      }).join('');

      const eventsSVG = items.map(it => {
        const { ev, st, xMarker, cy, pillY, pillH, boxL, boxR, textX, dateTxt, titleTxt, dateW, flipped } = it;
        const pillW = Math.max(40, boxR - boxL);
        const glyphSVG = ev.glyph === 'doc'
          ? `<polygon points="${xMarker.toFixed(1)},${(cy - 5.2).toFixed(1)} ${(xMarker + 5.2).toFixed(1)},${cy.toFixed(1)} ${xMarker.toFixed(1)},${(cy + 5.2).toFixed(1)} ${(xMarker - 5.2).toFixed(1)},${cy.toFixed(1)}" fill="#ffffff" stroke="${st.accent}" stroke-width="2"/>`
          : `<circle cx="${xMarker.toFixed(1)}" cy="${cy.toFixed(1)}" r="5" fill="${st.accent}" stroke="#ffffff" stroke-width="2"/>`;
        const dateX = flipped ? (textX + it.titleW + 8) : textX;
        const titleX = flipped ? textX : (textX + dateW + 8);
        const alertX = flipped ? (textX - 9) : (titleX + it.titleW + 8);
        const alertDot = ev.outOfRange
          ? `<circle cx="${Math.max(boxL + 9, Math.min(boxR - 8, alertX)).toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="#d93025"><title>${plural(ev.outOfRange, 'показник поза референсом', 'показники поза референсом', 'показників поза референсом')}</title></circle>`
          : '';

        return `
          <g class="hbts-ev" data-ev-id="${esc(ev.id)}" data-kind="${st.id}" tabindex="0" role="button" aria-label="${esc(ev.title + ' — ' + fmtFull(ev.effDate))}" style="--ts-accent:${st.accent}">
            <rect class="hbts-ev__bg" x="${boxL.toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="${pillH}" rx="${(pillH / 2).toFixed(1)}" fill="#ffffff" fill-opacity="0.72" stroke="${st.stroke}" stroke-opacity="0.6" stroke-width="1"/>
            ${glyphSVG}
            <text x="${dateX.toFixed(1)}" y="${(cy + 4).toFixed(1)}" fill="${st.ink}" font-size="11" font-weight="700" opacity="0.82">${esc(dateTxt)}</text>
            <text x="${titleX.toFixed(1)}" y="${(cy + 4).toFixed(1)}" fill="#1f1a2b" font-size="12.5" font-weight="650">${esc(titleTxt)}</text>
            ${alertDot}
            <title>${esc(ev.title)} · ${esc(fmtFull(ev.effDate))}${ev.obs.length ? ` (${plural(ev.obs.length, 'показник', 'показники', 'показників')})` : ''}</title>
          </g>`;
      }).join('');

      svgBlock = `
        <div class="hbts-scroll" tabindex="0" role="region" aria-label="Таймлайн TimeSets">
          <svg class="hbts-svg" viewBox="0 0 ${SVG_W} ${svgH}" role="img" aria-label="Таймлайн TimeSets">
            <defs>
              <linearGradient id="hbts-pill-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="12%" stop-color="#ffffff"/>
                <stop offset="69%" stop-color="#fdfbff"/>
                <stop offset="100%" stop-color="#f2eafa"/>
              </linearGradient>
              <filter id="hbts-pill-shadow" x="-14%" y="-40%" width="128%" height="200%">
                <feDropShadow dx="0" dy="8" stdDeviation="6" flood-color="#5d3e89" flood-opacity="0.26"/>
              </filter>
            </defs>
            <g id="hbts-grid">${gridSVG}${breakSVG}<line x1="${X0}" y1="${axisY}" x2="${X1}" y2="${axisY}" stroke="#d6d0e3" stroke-width="1.2"/></g>
            <g id="hbts-ribbons">${ribbonsSVG}</g>
            <g id="hbts-guide"></g>
            <g id="hbts-events">${eventsSVG}</g>
          </svg>
        </div>`;
    } else {
      layoutCache = null;
      svgBlock = `<p class="hbts-empty-dates">У джерельних документах цього кейсу немає точних календарних дат. Задокументовані клінічні блоки доступні нижче.</p>`;
    }

    const period = m.dated.length ? `${fmtFull(m.dated[0].effDate)} — ${fmtFull(m.dated[m.dated.length - 1].effDate)}` : '';
    const viewSwitch = window.HBUX?.timelineSwitchHTML ? window.HBUX.timelineSwitchHTML('timesets') : '';

    const setPills = activeSets.map(s => {
      const cnt = m.dated.filter(e => e.kind === s.id).length;
      return `<button type="button" class="hbts-set-pill" data-set-filter="${s.id}" aria-pressed="${state.setFilter === s.id}" style="--ts-accent:${s.accent};--ts-ink:${s.ink};--ts-tint:${s.tint};--ts-stroke:${s.stroke}"><i></i><span>${esc(s.label)}</span><b>${cnt}</b></button>`;
    }).join('');

    const undatedHTML = m.undated.length ? `
      <div class="hbts-undated">
        <h3 class="hbts-undated__title">Задокументовані записи без точної дати · ${m.undated.length}</h3>
        <div class="hbts-undated__list">${m.undated.map(ev => {
          const st = setOf(ev.kind);
          const meta = [
            ev.obs.length ? plural(ev.obs.length, 'показник', 'показники', 'показників') : '',
            ev.finds.length ? plural(ev.finds.length, 'опис', 'описи', 'описів') : '',
          ].filter(Boolean).join(' · ');
          return `<button type="button" class="hbts-undated-chip" data-ev-id="${esc(ev.id)}" style="--ts-accent:${st.accent}"><i></i><span>${esc(ev.title)}</span>${meta ? `<small>${esc(meta)}</small>` : ''}</button>`;
        }).join('')}</div>
      </div>` : '';

    const summaryParts = [];
    if (period) summaryParts.push(period);
    if (m.dated.length) summaryParts.push(plural(m.dated.length, 'датований запис', 'датовані записи', 'датованих записів'));
    if (m.undated.length) summaryParts.push(`${m.undated.length} без дати`);

    const toolbarHTML = activeSets.length ? `
      <div class="hbts-toolbar">
        <div class="hbts-sets" role="group" aria-label="Фільтр клінічних груп">${setPills}</div>
        <div class="hbts-glyph-key" aria-hidden="true">
          <span><svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" fill="#523185"/></svg>Дата дослідження</span>
          <span><svg width="12" height="12" viewBox="0 0 12 12"><polygon points="6,1 11,6 6,11 1,6" fill="#fff" stroke="#523185" stroke-width="1.8"/></svg>Дата документа</span>
          <span><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="3.5" fill="#d93025"/></svg>Поза референсом</span>
        </div>
      </div>` : '';

    root.innerHTML = `
      <header class="hbts-head">
        <div>
          <h2>TimeSets</h2>
          <p>${esc(summaryParts.join(' · '))}</p>
        </div>
        <div class="hbts-controls">
          ${viewSwitch}
        </div>
      </header>
      ${toolbarHTML}
      ${svgBlock}
      ${undatedHTML}
      <p class="hbts-foot-hint">Натисніть на будь-яку подію на стрічці або капсулу без дати, щоб відкрити показники, клінічні описи й пов’язані гіпотези у бічній панелі.</p>`;

    root.querySelectorAll('[data-set-filter]').forEach(el => el.addEventListener('click', () => {
      const k = el.dataset.setFilter;
      state.setFilter = state.setFilter === k ? null : k;
      updateMapHighlight();
    }));
    root.querySelectorAll('[data-tl-mode]').forEach(b => b.addEventListener('click', () => {
      window.HBUX?.setTimelineMode(b.dataset.tlMode);
    }));
    root.querySelectorAll('.hbts-ev').forEach(el => {
      el.addEventListener('mouseenter', () => { state.hoveredId = el.dataset.evId; updateGuide(state.hoveredId); });
      el.addEventListener('mouseleave', () => { state.hoveredId = null; updateGuide(state.selectedId); });
      el.addEventListener('click', () => openEventDrawer(el.dataset.evId));
      el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openEventDrawer(el.dataset.evId); } });
    });
    root.querySelectorAll('.hbts-undated-chip').forEach(b => b.addEventListener('click', () => openEventDrawer(b.dataset.evId)));
    updateMapHighlight();
  }

  function sync() {
    const ws = document.querySelector('.hb-time-workspace');
    let root = document.getElementById('hb-timesets');
    const on = isTimeline() && ws;
    if (!on) {
      if (root) root.remove();
      document.documentElement.classList.remove('hbts-on');
      return;
    }
    const cid = currentCase();
    const pkg = window.HBUX?.loadCase(cid);
    if (!pkg) return;

    if (state.caseKey !== cid) {
      state.caseKey = cid;
      state.setFilter = null;
      state.selectedId = null;
      state.hoveredId = null;
      state.scaleMode = 'adaptive';
      state.model = buildCaseModel(pkg);
      if (root) root.dataset.rendered = '';
    }
    if (!state.model) return;

    const activeMode = window.HBUX?.getTimelineMode ? window.HBUX.getTimelineMode() : 'timesets';
    const isTS = activeMode === 'timesets';
    document.documentElement.classList.toggle('hbts-on', isTS);

    if (!root) {
      root = document.createElement('section');
      root.id = 'hb-timesets';
      root.className = 'hbts-root';
    }
    if (root.parentNode !== ws.parentNode) {
      ws.parentNode.insertBefore(root, ws.nextSibling);
    }
    if (isTS && root.dataset.rendered !== cid) {
      renderTimeSets(root, state.model);
      root.dataset.rendered = cid;
    }
    window.HBUX?.setPaneActive?.(root, isTS);
  }

  window.HBUX?.onTimelineMode(sync);

  window.HBTimeSets = {
    openRecord: (eventId) => {
      const cid = currentCase();
      if (state.caseKey !== cid || !state.model) {
        const pkg = window.HBUX?.loadCase(cid);
        if (pkg) { state.caseKey = cid; state.model = buildCaseModel(pkg); }
      }
      openEventDrawer(eventId);
    },
  };

  let q = false;
  const schedule = () => { if (q) return; q = true; setTimeout(() => { q = false; sync(); }, 20); };
  new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(schedule).observe(document.documentElement, { subtree: true, childList: true });
  for (const fn of ['pushState', 'replaceState']) {
    const o = history[fn];
    history[fn] = function () { const r = o.apply(this, arguments); schedule(); return r; };
  }
  addEventListener('popstate', schedule);
  schedule();
})();
// HB UX FIX: «Динаміка» — канонічна, спокійна проєкція трендів Графа пацієнта (кров, парна візуалізація, NGS)
(() => {
  const MON = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, one, few, many) => {
    const m10 = n % 10, m100 = n % 100;
    return n + ' ' + (m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many);
  };
  const fmtDate = d => {
    if (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) return 'Без дати';
    const [y, m, day] = d.slice(0, 10).split('-').map(Number);
    return `${day} ${MON[m - 1]} ${y}`;
  };
  const fmtDM = d => (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) ? '—' : `${d.slice(8, 10)}.${d.slice(5, 7)}`;
  const fmtDMY = d => (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) ? '—' : `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
  const parseNum = v => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v !== 'string') return null;
    const n = Number(v.trim().replace(/\s+/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  };
  // Preserve exact clinical precision (never round 101.05 to 101.1)
  const fmtNum = n => {
    if (n === null || n === undefined || !Number.isFinite(n)) return '—';
    const rounded = Math.round(n * 10000) / 10000;
    return new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 4 }).format(rounded);
  };
  const fmtSigned = (n, unit) => {
    if (n === null || !Number.isFinite(n)) return '—';
    if (Math.abs(n) < 1e-9) return 'Без зміни';
    const sign = n > 0 ? '+' : '−';
    const u = unit === '%' ? 'в. п.' : (unit || '');
    return `${sign}${fmtNum(Math.abs(n))}${u ? ' ' + u : ''}`;
  };
  const daysBetween = (a, b) => {
    if (!a || !b || !/^\d{4}-\d{2}-\d{2}/.test(a) || !/^\d{4}-\d{2}-\d{2}/.test(b)) return null;
    const ta = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
    const tb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
    return Math.round((tb - ta) / 86400000);
  };

  const REGION_LABELS = {
    neck: 'Шия',
    retro: 'Заочеревинні',
    pelvis: 'Таз',
    groin: 'Пахвинні',
    organ: 'Органи',
  };

  const params = () => new URLSearchParams(location.search);
  const currentCase = () => (window.HBUX?.caseId ? window.HBUX.caseId() : (params().get('case') || '').toLowerCase());
  const isTimeline = () => params().get('view') === 'timeline';

  const state = {
    caseKey: '',
    model: null,
    domain: 'summary', // 'summary' | 'labs' | 'imaging' | 'ngs'
    labScope: 'serial', // 'serial' | 'out' | 'all'
    labMethod: 'all',
    labQuery: '',
    imgFilter: 'all',
  };

  function methodOf(obs) {
    const label = String(obs.analyte || '').toLowerCase();
    const spec = String(obs.specimen_type || '').toLowerCase();
    const rawM = String(obs.method || '').toLowerCase();
    const isAutomatedAnalyzer =
      rawM.includes('аналізатор') ||
      rawM.includes('автомат') ||
      rawM.includes('цитометр') ||
      rawM.includes('гематологічн') ||
      label.includes('загальні нейтрофіли') ||
      /\((?:neu|neut)\s*(?:#|%)?\)/i.test(label);
    if (
      rawM.includes('мікроскоп') ||
      rawM.includes('лейкоформул') ||
      label.includes('мікроскопія') ||
      (!isAutomatedAnalyzer && (label.includes('паличкоядерн') || label.includes('сегментоядерн') || label.includes('лейколізу') || label.includes('бласт')))
    ) {
      return { key: 'smear', label: 'Мікроскопія' };
    }
    if (rawM.includes('ручн') || rawM.includes('фоніо') || label.includes('ручний метод') || label.includes('ручного підрахунку') || label.includes('за фоніо') || label.includes('у проміле')) {
      return { key: 'platelets', label: 'Ручний підрахунок' };
    }
    if (label.includes('шоє') || label.includes('шое') || label.includes('панченков')) {
      return { key: 'esr', label: 'ШОЕ' };
    }
    if (spec.includes('urine') || label.includes('сечі') || label.includes('сеча')) {
      return { key: 'urine', label: 'Сеча' };
    }
    if (rawM.includes('електрофорез') || label.includes('електрофорез') || label.includes('білкові фракц')) {
      return { key: 'electrophoresis', label: 'Електрофорез' };
    }
    return { key: 'cbc', label: 'Аналізатор / БХ' };
  }

  function parseRefBounds(refObj) {
    if (!refObj || typeof refObj !== 'object') return null;
    const lo = parseNum(refObj.low);
    const hi = parseNum(refObj.high);
    if (lo !== null && hi !== null && lo <= hi) return { lo, hi, text: refObj.text || `${fmtNum(lo)}–${fmtNum(hi)}` };
    if (lo === null && hi !== null && hi > 0) return { lo: 0, hi, text: refObj.text || `< ${fmtNum(hi)}` };
    const txt = String(refObj.text || '').trim();
    const m = txt.match(/(\d+(?:[.,]\d+)?)\s*[–—-]\s*(\d+(?:[.,]\d+)?)/);
    if (m) {
      const a = parseNum(m[1]), b = parseNum(m[2]);
      if (a !== null && b !== null && a <= b) return { lo: a, hi: b, text: txt };
    }
    const upperM = txt.match(/^(?:<|<=|≤|до)\s*(\d+(?:[.,]\d+)?)/i);
    if (upperM) {
      const b = parseNum(upperM[1]);
      if (b !== null && b > 0) return { lo: 0, hi: b, text: txt };
    }
    return txt ? { lo: null, hi: null, text: txt } : null;
  }

  function evalRangeChange(firstVal, lastVal, ref) {
    if (firstVal === null || lastVal === null || !ref || ref.lo === null || ref.hi === null) return null;
    if (Math.abs(lastVal - firstVal) < 1e-9) return null;
    const side = v => (v < ref.lo ? -1 : v > ref.hi ? 1 : 0);
    const oldS = side(firstVal), newS = side(lastVal);
    if (!oldS && !newS) return null;
    if (!oldS) return { tone: 'warn', label: 'Вийшов за межі' };
    if (!newS) return { tone: 'return', label: 'У межах' };
    if (oldS !== newS) return { tone: 'warn', label: 'За іншою межею' };
    if (newS * (lastVal - firstVal) > 0) return { tone: 'warn', label: 'Далі від межі' };
    return { tone: 'near', label: 'Ближче до межі' };
  }

  function valueStatus(val, ref) {
    if (val === null || !ref || ref.lo === null || ref.hi === null) return '';
    if (val < ref.lo) return 'нижче';
    if (val > ref.hi) return 'вище';
    return 'у межах';
  }

  // Group by concept_code when present (merges e.g. «Кальцій» + «Кальцій заг.»),
  // while strictly preserving unit + method + specimen boundaries!
  function canonicalGroupKey(obs) {
    const cc = String(obs.concept_code || '').trim().toUpperCase();
    const aKey = String(obs.analyte_key || obs.analyte || '').trim().toLowerCase();
    const base = cc || aKey;
    const unit = String(obs.canonical_unit || obs.unit || '').trim().toLowerCase();
    const meth = methodOf(obs).key;
    const spec = String(obs.specimen_type || '').trim().toLowerCase();
    return `${base}||${unit}||${meth}||${spec}`;
  }

  function clinicalPriority(series) {
    const k = series.label.toLowerCase();
    const rc = series.rangeChange?.tone;
    let score = 0;
    if (series.points.length >= 2) score += 20;
    if (rc === 'warn') score += 50;
    else if (rc === 'near') score += 25;
    else if (rc === 'return') score += 20;
    else if (series.outAny && series.points.length >= 3) score += 24;
    if (/лейкоцити|\bwbc\b/.test(k)) score += 45;
    else if (/лімфоцити.*абсол|абсол.*лімфоцит|\balc\b/.test(k)) score += 44;
    else if (/\balat\b|\balt\b|\bалт\b|\bалат\b|gpt/.test(k)) score += 43;
    else if (/\basat\b|\bast\b|\bаст\b|\bасат\b|got/.test(k)) score += 42;
    else if (/тромбоцити.*аналізатор|^тромбоцити(\s|\(|$)/.test(k)) score += 42;
    else if (/тромбоцити.*ручн/.test(k)) score += 41;
    else if (/\btsh\b|\bттг\b/.test(k)) score += 41;
    else if (/freies\s*t4|\bft4\b|вільний\s*t4|free\s*t4/.test(k)) score += 40;
    else if (/cortisol|кортизол/.test(k)) score += 39;
    else if (/гемоглобін|\bhb\b|\bhgb\b|hämoglobin/.test(k)) score += 38;
    else if (/natrium|натрій/.test(k)) score += 36;
    else if (/bilirubin|білірубін/.test(k)) score += 35;
    else if (/нейтрофіли.*абсол/.test(k)) score += 34;
    else if (/troponin|тропонін/.test(k)) score += 34;
    else if (/kreatinin|креатинін|кальцій|білок|м-градієнт|лдг|\bldh\b|феритин|ferritin|альбумін|albumin|с-реактив|\bcrp\b|шоє|шое/.test(k)) score += 26;
    if (series.relDelta !== null && Math.abs(series.relDelta) >= 0.2) score += 15;
    return score;
  }

  function buildLabModel(pkg) {
    const h = pkg?.clinical_history;
    const obsList = (h && Array.isArray(h.observations)) ? h.observations : [];
    const evMap = new Map((h?.events || []).map(e => [e.id, e]));
    const groups = new Map();

    for (const o of obsList) {
      const num = parseNum(o.value_number !== undefined && o.value_number !== null ? o.value_number : o.value_text);
      if (num === null) continue;
      const ev = evMap.get(o.event_id);
      if (ev && ev.event_kind === 'imaging_study') continue;

      const cd = o.clinical_date || {};
      const date = cd.date || ev?.date || null;
      if (!date) continue;

      const gKey = canonicalGroupKey(o);
      const meth = methodOf(o);
      const ref = parseRefBounds(o.reference);
      if (!groups.has(gKey)) {
        groups.set(gKey, {
          id: 'tr-' + groups.size,
          key: gKey,
          label: o.analyte || o.analyte_key || 'Показник',
          unit: o.unit || o.canonical_unit || '',
          method: meth,
          ref,
          points: [],
        });
      }
      const g = groups.get(gKey);
      if (!g.ref && ref) g.ref = ref;
      // Preserve clean exact numeric display
      const rawTxt = typeof o.value_text === 'string' && /^\d+(?:[.,]\d+)?$/.test(o.value_text.trim())
        ? o.value_text.trim().replace('.', ',')
        : fmtNum(num);
      g.points.push({
        date,
        dateKind: cd.label || (cd.is_collection ? 'забір' : ''),
        isCollection: Boolean(cd.is_collection),
        value: num,
        valueText: rawTxt,
        eventId: o.event_id || null,
        eventTitle: ev?.literal || '',
        pages: o.pages || ev?.pages || [],
        status: valueStatus(num, ref || g.ref),
        refText: ref?.text || '',
        sourceLocator: o.source_locator || '',
      });
    }

    const allSeries = [];
    for (const g of groups.values()) {
      g.points.sort((a, b) => a.date.localeCompare(b.date));
      const dedup = [];
      for (const p of g.points) {
        const prev = dedup[dedup.length - 1];
        if (prev && prev.date === p.date && Math.abs(prev.value - p.value) < 1e-9) continue;
        dedup.push(p);
      }
      g.points = dedup;
      const distinctDates = new Set(g.points.map(p => p.date));
      g.isSerial = distinctDates.size >= 2;
      g.first = g.points[0] || null;
      g.last = g.points[g.points.length - 1] || null;
      g.delta = g.isSerial ? (g.last.value - g.first.value) : null;
      g.relDelta = (g.isSerial && Math.abs(g.first.value) > 1e-9) ? (g.delta / Math.abs(g.first.value)) : null;
      g.rangeChange = g.isSerial ? evalRangeChange(g.first.value, g.last.value, g.ref) : null;
      g.outAny = g.points.some(p => p.status === 'вище' || p.status === 'нижче');
      g.priority = clinicalPriority(g);
      allSeries.push(g);
    }

    const serial = allSeries.filter(s => s.isSerial).sort((a, b) => b.priority - a.priority || a.label.localeCompare(b.label, 'uk'));
    const single = allSeries.filter(s => !s.isSerial).sort((a, b) => b.priority - a.priority || a.label.localeCompare(b.label, 'uk'));
    const dates = [...new Set(allSeries.flatMap(s => s.points.map(p => p.date)))].sort();
    const sharedTwoDates = dates.length === 2 ? dates : null;

    return { all: [...serial, ...single], serial, single, dates, sharedTwoDates };
  }

  function buildCaseTrendsModel(pkg) {
    const h = pkg?.clinical_history || {};
    const labs = buildLabModel(pkg);
    const imaging = h.imaging_comparisons || null;
    const molecular = h.molecular_profile || null;
    const criteria = (h.criteria && Array.isArray(h.criteria.results) && h.criteria.results.length) ? h.criteria : null;
    const notes = Array.isArray(h.dynamics_notes) ? h.dynamics_notes : [];
    const hasLabs = labs.serial.length > 0;
    const hasImg = Boolean(imaging && (imaging.rows || []).length);
    const hasMol = Boolean(molecular && (molecular.findings || []).length);
    const hasCriteria = Boolean(criteria);
    const domainCount = [hasLabs, hasImg, hasMol, hasCriteria].filter(Boolean).length;
    return { pkg, labs, imaging, molecular, criteria, notes, hasLabs, hasImg, hasMol, hasCriteria, domainCount, hasAny: domainCount > 0 };
  }

  function niceCeiling(vals) {
    const nums = vals.filter(v => typeof v === 'number' && Number.isFinite(v) && v >= 0);
    const top = Math.max(0, ...nums) * 1.08;
    if (!top) return 1;
    const mag = Math.pow(10, Math.floor(Math.log10(top)));
    return Math.ceil((top / mag) * 4) / 4 * mag;
  }

  function renderTwoPointBars(s, maxVal, full) {
    if (!s.isSerial || s.points.length < 2) return '<span class="hbtr-one-pt">1 вимір</span>';
    const pts = [s.first, s.last];
    const max = maxVal || niceCeiling([...pts.map(p => p.value), s.ref?.lo, s.ref?.hi]);
    const pct = v => `${Math.max(0, Math.min(100, (100 * v) / max)).toFixed(2)}%`;
    const refBand = (s.ref && s.ref.lo !== null && s.ref.hi !== null)
      ? `<i class="hbtr-ref-band${s.ref.hi === s.ref.lo ? ' is-limit' : ''}" style="left:${pct(s.ref.lo)};width:${pct(Math.max(0, s.ref.hi - s.ref.lo))}" title="Референс: ${esc(s.ref.text)}"></i>`
      : '';
    const lanes = pts.map((p, idx) => {
      const cls = idx === 0 ? 'is-first' : 'is-last';
      const out = p.status === 'вище' || p.status === 'нижче';
      const clickAttr = p.eventId ? ` data-open-ev="${esc(p.eventId)}" role="button" tabindex="0"` : '';
      return `<div class="hbtr-lane ${cls}${out ? ' is-out' : ''}"${clickAttr}>
        ${full ? `<time datetime="${esc(p.date)}" title="${esc(fmtDate(p.date))}">${esc(fmtDM(p.date))}</time><b class="hbtr-lane-val">${esc(p.valueText)}</b>` : ''}
        <span class="hbtr-track" aria-hidden="true">${refBand}<i class="hbtr-fill${p.value === 0 ? ' is-zero' : ''}" style="width:${pct(p.value)}"></i></span>
      </div>`;
    }).join('');
    const scale = full ? `<div class="hbtr-scale"><span>0</span><span>${esc(fmtNum(max))} ${esc(s.unit)}</span></div>` : '';
    return `<div class="hbtr-pair ${full ? 'is-wide' : 'is-compact'}">${lanes}${scale}</div>`;
  }

  const CLUSTER_GAP_MS = 90 * 86400000;

  function computeSparklineX(times, padX, W, full) {
    const n = times.length;
    const minT = times[0], maxT = times[n - 1];
    const spanT = Math.max(1, maxT - minT);
    const innerW = W - 2 * padX;

    // Group consecutive timestamps separated by >90 days into clusters.
    const clusters = [[0]];
    let emptyGapMs = 0;
    for (let i = 1; i < n; i++) {
      const dt = times[i] - times[i - 1];
      if (dt > CLUSTER_GAP_MS) {
        emptyGapMs += dt;
        clusters.push([i]);
      } else {
        clusters[clusters.length - 1].push(i);
      }
    }

    const useBroken = clusters.length >= 2 && emptyGapMs / spanT >= 0.45;
    if (!useBroken) {
      return {
        xs: times.map(t => padX + ((t - minT) / spanT) * innerW),
        clusters: [times.map((_, i) => i)],
        gapCenters: [],
      };
    }

    const gapPx = full ? 28 : 10;
    const availW = Math.max(20, innerW - gapPx * (clusters.length - 1));
    const weights = clusters.map(c => (c.length === 1 ? 0.65 : Math.max(1.2, c.length - 0.25)));
    const totalW = weights.reduce((a, b) => a + b, 0);

    const xs = new Array(n);
    const gapCenters = [];
    let cursor = padX;
    clusters.forEach((idxs, ci) => {
      const cw = (weights[ci] / totalW) * availW;
      if (idxs.length === 1) {
        xs[idxs[0]] = ci === 0 ? cursor : (ci === clusters.length - 1 ? cursor + cw : cursor + cw / 2);
      } else {
        const cMin = times[idxs[0]];
        const cMax = times[idxs[idxs.length - 1]];
        const cSpan = Math.max(1, cMax - cMin);
        const raw = idxs.map((idx, k) => (cMax === cMin
          ? cursor + (k / Math.max(1, idxs.length - 1)) * cw
          : cursor + ((times[idx] - cMin) / cSpan) * cw));
        // Gentle minimum spacing inside dense multi-day clusters so dots remain distinguishable
        const minStep = full ? Math.min(8, cw / Math.max(1, idxs.length)) : 0;
        for (let k = 1; k < raw.length; k++) {
          if (raw[k] - raw[k - 1] < minStep) raw[k] = raw[k - 1] + minStep;
        }
        const overflow = raw[raw.length - 1] - (cursor + cw);
        if (overflow > 0 && raw[raw.length - 1] > raw[0]) {
          const scale = cw / (raw[raw.length - 1] - raw[0]);
          for (let k = 0; k < raw.length; k++) raw[k] = cursor + (raw[k] - raw[0]) * scale;
        }
        idxs.forEach((idx, k) => { xs[idx] = raw[k]; });
      }
      if (ci < clusters.length - 1) {
        gapCenters.push(cursor + cw + gapPx / 2);
        cursor += cw + gapPx;
      }
    });

    return { xs, clusters, gapCenters };
  }

  function renderSparklineSVG(s, full) {
    const pts = s.points;
    if (pts.length < 2) return '<span class="hbtr-one-pt">1 вимір</span>';
    if (pts.length === 2) return renderTwoPointBars(s, null, full);

    const W = full ? 460 : 120;
    const H = full ? 92 : 30;
    const padX = full ? 24 : 6;
    const padTop = full ? 18 : 5;
    const padBot = full ? 19 : 5;
    const vals = pts.map(p => p.value);
    const refVals = (s.ref && s.ref.lo !== null && s.ref.hi !== null) ? [s.ref.lo, s.ref.hi] : [];
    const minV = Math.min(0, ...vals, ...refVals);
    const maxV = niceCeiling([...vals, ...refVals]);
    const spanV = Math.max(1e-6, maxV - minV);
    const times = pts.map(p => Date.UTC(+p.date.slice(0, 4), +p.date.slice(5, 7) - 1, +p.date.slice(8, 10)));

    const { xs, clusters, gapCenters } = computeSparklineX(times, padX, W, full);
    const yOf = v => H - padBot - ((v - minV) / spanV) * (H - padTop - padBot);

    let refRect = '';
    if (s.ref && s.ref.lo !== null && s.ref.hi !== null) {
      const yTop = yOf(s.ref.hi), yBot = yOf(s.ref.lo);
      refRect = `<rect x="${padX - 6}" y="${yTop.toFixed(1)}" width="${W - 2 * padX + 12}" height="${Math.max(2, yBot - yTop).toFixed(1)}" rx="3" fill="#d8efe4" fill-opacity="0.6"/>`;
    }
    const coords = pts.map((p, i) => [xs[i], yOf(p.value), p, i]);

    // Solid polylines inside each cluster, dashed connectors across >90-day breaks
    const segParts = [];
    clusters.forEach((idxs, ci) => {
      if (idxs.length >= 2) {
        const d = idxs.map((idx, k) => `${k ? 'L' : 'M'}${coords[idx][0].toFixed(1)},${coords[idx][1].toFixed(1)}`).join(' ');
        segParts.push(`<path d="${d}" fill="none" stroke="#6750a4" stroke-width="${full ? 2 : 1.5}" stroke-linejoin="round" stroke-linecap="round"/>`);
      }
      if (ci < clusters.length - 1) {
        const prevIdx = idxs[idxs.length - 1];
        const nextIdx = clusters[ci + 1][0];
        segParts.push(`<line x1="${coords[prevIdx][0].toFixed(1)}" y1="${coords[prevIdx][1].toFixed(1)}" x2="${coords[nextIdx][0].toFixed(1)}" y2="${coords[nextIdx][1].toFixed(1)}" stroke="#9f91bd" stroke-width="${full ? 1.5 : 1.1}" stroke-dasharray="3 3" stroke-linecap="round"/>`);
      }
    });
    const lineMarkup = segParts.join('');

    // Priority-ordered candidate selection + strict bounding-box collision avoidance
    const valuePlacements = new Map();
    const datePlacements = new Map();
    if (full) {
      let maxI = 0, minI = 0;
      vals.forEach((v, i) => { if (v > vals[maxI]) maxI = i; if (v < vals[minI]) minI = i; });
      const clusterEdges = [];
      clusters.forEach(idxs => {
        clusterEdges.push(idxs[0]);
        if (idxs.length > 1) clusterEdges.push(idxs[idxs.length - 1]);
      });

      const priority = [];
      const pushUnique = idx => { if (idx >= 0 && idx < coords.length && !priority.includes(idx)) priority.push(idx); };
      pushUnique(coords.length - 1);
      pushUnique(0);
      pushUnique(maxI);
      pushUnique(minI);
      clusterEdges.forEach(pushUnique);
      if (coords.length <= 6) {
        coords.forEach(([, , , i]) => pushUnique(i));
      }

      const anchorFor = (i, x) => {
        if (i === 0 || x < padX + 18) return { anchor: 'start', lx: Math.max(4, x - 2) };
        if (i === coords.length - 1 || x > W - padX - 18) return { anchor: 'end', lx: Math.min(W - 4, x + 2) };
        return { anchor: 'middle', lx: x };
      };
      const hSpan = (lx, w, anchor) => (
        anchor === 'start' ? [lx, lx + w]
        : anchor === 'end' ? [lx - w, lx]
        : [lx - w / 2, lx + w / 2]
      );

      // 1. Place X-axis dates without horizontal overlap (>= 6px gap)
      const placedDates = [];
      for (const i of priority) {
        const [x, , p] = coords[i];
        const txt = fmtDM(p.date);
        const { anchor, lx } = anchorFor(i, x);
        const w = txt.length * 5.8 + 4;
        const [l, r] = hSpan(lx, w, anchor);
        const collides = placedDates.some(([pl, pr]) => !(r + 6 < pl || l - 6 > pr));
        if (!collides) {
          placedDates.push([l, r]);
          datePlacements.set(i, { lx, anchor, text: txt });
        }
      }

      // 2. Place numeric value labels with 2D bounding-box collision avoidance
      const placedVals = [];
      const minY = 10.5;
      const maxY = H - padBot - 3;
      for (const i of priority) {
        const [x, y, p] = coords[i];
        const { anchor, lx } = anchorFor(i, x);
        const w = p.valueText.length * 6.4 + 4;
        const h = 10.5;
        const [x1, x2] = hSpan(lx, w, anchor);
        const candidatesY = [y - 8, y + 13, y - 17, y + 21];
        const fitsCleanly = (cy, checkDots) => {
          if (cy < minY || cy > maxY) return false;
          const y1 = cy - h + 2;
          const y2 = cy + 2;
          if (placedVals.some(b => !(x2 + 4 < b.x1 || x1 - 4 > b.x2 || y2 + 2 < b.y1 || y1 - 2 > b.y2))) return false;
          if (checkDots && coords.some(([dx, dy]) => dx >= x1 - 4 && dx <= x2 + 4 && dy >= y1 - 4 && dy <= y2 + 4)) return false;
          return true;
        };
        let chosenY = candidatesY.find(cy => fitsCleanly(cy, true));
        if (chosenY === undefined) chosenY = candidatesY.find(cy => fitsCleanly(cy, false));
        if (chosenY !== undefined) {
          placedVals.push({ x1, y1: chosenY - h + 2, x2, y2: chosenY + 2 });
          valuePlacements.set(i, { lx, ly: chosenY, anchor });
        }
      }
    }

    const baseAxis = full ? `<line x1="${padX - 6}" y1="${H - padBot}" x2="${W - padX + 6}" y2="${H - padBot}" stroke="#e4dfee" stroke-width="1"/>` : '';
    const gapMarkers = full && gapCenters.length
      ? gapCenters.map(gx => {
          const ay = H - padBot;
          return `<g class="hbtr-axis-break"><title>Перерва у спостереженні понад 90 днів</title><rect x="${(gx - 6).toFixed(1)}" y="${(ay - 5).toFixed(1)}" width="12" height="10" fill="#ffffff"/><line x1="${(gx - 4).toFixed(1)}" y1="${(ay + 4).toFixed(1)}" x2="${(gx - 1).toFixed(1)}" y2="${(ay - 4).toFixed(1)}" stroke="#8d82a3" stroke-width="1.35" stroke-linecap="round"/><line x1="${(gx + 1).toFixed(1)}" y1="${(ay + 4).toFixed(1)}" x2="${(gx + 4).toFixed(1)}" y2="${(ay - 4).toFixed(1)}" stroke="#8d82a3" stroke-width="1.35" stroke-linecap="round"/></g>`;
        }).join('')
      : '';

    const pointMarkup = coords.map(([x, y, p, i]) => {
      const out = p.status === 'вище' || p.status === 'нижче';
      const fill = out ? '#9f1239' : '#523185';
      const evAttr = p.eventId ? ` data-open-ev="${esc(p.eventId)}" class="hbtr-dot is-click"` : ' class="hbtr-dot"';
      const vp = valuePlacements.get(i);
      const valLbl = vp
        ? `<text x="${vp.lx.toFixed(1)}" y="${vp.ly.toFixed(1)}" text-anchor="${vp.anchor}" fill="${out ? '#9f1239' : '#261e36'}" stroke="#ffffff" stroke-width="3" paint-order="stroke" font-size="10.5" font-weight="700">${esc(p.valueText)}</text>`
        : '';
      const dp = datePlacements.get(i);
      const dateLbl = dp
        ? `<line x1="${x.toFixed(1)}" y1="${(y + 3.5).toFixed(1)}" x2="${x.toFixed(1)}" y2="${H - padBot}" stroke="#ece8f4" stroke-dasharray="2 2"/>
           <text x="${dp.lx.toFixed(1)}" y="${H - 5}" text-anchor="${dp.anchor}" fill="#766f82" font-size="9.5" font-weight="550">${esc(dp.text)}</text>`
        : '';
      return `${dateLbl}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${full ? 3.5 : 2.5}" fill="${fill}" stroke="#fff" stroke-width="${full ? 1.3 : 1.5}"${evAttr}><title>${esc(fmtDate(p.date))}: ${esc(p.valueText)} ${esc(s.unit)}</title></circle>${valLbl}`;
    }).join('');

    return `<div class="hbtr-spark ${full ? 'is-wide' : 'is-compact'}">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Тренд ${esc(s.label)}">${refRect}${baseAxis}${gapMarkers}${lineMarkup}${pointMarkup}</svg>
    </div>`;
  }

  function trendArrowSVG(dir) {
    if (dir === 'up') {
      return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3.5"/><path d="M4.5 7L8 3.5L11.5 7"/></svg>';
    }
    if (dir === 'down') {
      return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3V12.5"/><path d="M4.5 9L8 12.5L11.5 9"/></svg>';
    }
    return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" aria-hidden="true"><path d="M4 8H12"/></svg>';
  }

  function renderDeltaCell(s) {
    if (!s.isSerial) return '<span class="hbtr-delta is-quiet">1 вимір</span>';
    const up = s.delta > 1e-9, down = s.delta < -1e-9;
    const dir = up ? 'up' : down ? 'down' : 'flat';
    const toneCls = s.rangeChange?.tone === 'return' ? 'is-return' : `is-${dir}`;
    const arrow = `<span class="hbtr-dir-ico ${toneCls}" aria-hidden="true">${trendArrowSVG(dir)}</span>`;
    const badge = s.rangeChange ? `<span class="hbtr-badge is-${s.rangeChange.tone}">${esc(s.rangeChange.label)}</span>` : '';
    return `<span class="hbtr-delta${dir === 'flat' ? ' is-quiet' : ''}">
      <span class="hbtr-delta-val ${toneCls}">${arrow}<span>${esc(fmtSigned(s.delta, s.unit))}</span></span>
      ${badge}
    </span>`;
  }

  function buildFeaturedGroups(serial) {
    const find = rx => serial.find(s => rx.test(s.label.toLowerCase()));
    const wbc = find(/лейкоцити|\bwbc\b/);
    const lym = find(/лімфоцити.*абсол|абсол.*лімфоцит/);
    const pltA = find(/тромбоцити.*аналізатор/);
    const pltM = find(/тромбоцити.*ручн/);
    const hgb = find(/гемоглобін|\bhb\b|\bhgb\b/);
    const neut = find(/нейтрофіли.*абсол/);

    const groups = [];
    const used = new Set();
    if (wbc && lym) {
      const ceil = niceCeiling([wbc.first.value, wbc.last.value, lym.first.value, lym.last.value, wbc.ref?.hi, lym.ref?.hi]);
      groups.push({ title: 'Лейкоцити й лімфоцити', note: 'Спільна шкала', items: [wbc, lym], sharedMax: ceil });
      used.add(wbc.id); used.add(lym.id);
    }
    if (pltA && pltM) {
      const ceil = niceCeiling([pltA.first.value, pltA.last.value, pltM.first.value, pltM.last.value, pltA.ref?.hi, pltM.ref?.hi]);
      groups.push({ title: 'Тромбоцити · два методи', note: 'Спільна шкала; методи окремо', items: [pltA, pltM], sharedMax: ceil });
      used.add(pltA.id); used.add(pltM.id);
    }
    if (hgb && neut && !used.has(hgb.id) && !used.has(neut.id)) {
      groups.push({ title: 'Гемоглобін і нейтрофіли', note: 'Власна шкала', items: [hgb, neut], sharedMax: null });
      used.add(hgb.id); used.add(neut.id);
    }

    // Organ-toxicity & endocrine monitoring pairs (e.g., immunotherapy irAE trajectories)
    const alt = find(/\balat\b|\balt\b|\bалт\b|\bалат\b|gpt/);
    const ast = find(/\basat\b|\bast\b|\bаст\b|\bасат\b|got/);
    const tsh = find(/\btsh\b|\bттг\b/);
    const ft4 = find(/freies\s*t4|\bft4\b|вільний\s*t4|free\s*t4/);
    const cort = find(/cortisol|кортизол/);
    const na = find(/natrium|натрій/);
    const crea = find(/kreatinin|креатинін/);
    const bili = find(/bilirubin|білірубін/);

    if (groups.length < 3 && alt && ast && !used.has(alt.id) && !used.has(ast.id)) {
      const sameUnit = alt.unit.toLowerCase() === ast.unit.toLowerCase();
      const ceil = sameUnit ? niceCeiling([...alt.points.map(p => p.value), ...ast.points.map(p => p.value), alt.ref?.hi, ast.ref?.hi]) : null;
      groups.push({ title: 'Печінкові трансамінази', note: sameUnit ? 'АЛТ / АСТ · спільна шкала' : 'АЛТ / АСТ · власна шкала', items: [alt, ast], sharedMax: ceil });
      used.add(alt.id); used.add(ast.id);
    }
    if (groups.length < 3 && tsh && ft4 && !used.has(tsh.id) && !used.has(ft4.id)) {
      groups.push({ title: 'Тиреоїдний профіль', note: 'ТТГ і вільний T4 · власна шкала', items: [tsh, ft4], sharedMax: null });
      used.add(tsh.id); used.add(ft4.id);
    }
    if (groups.length < 3 && na && cort && !used.has(na.id) && !used.has(cort.id)) {
      groups.push({ title: 'Наднирники й електроліти', note: 'Кортизол і натрій · власна шкала', items: [cort, na], sharedMax: null });
      used.add(cort.id); used.add(na.id);
    } else if (groups.length < 3 && na && crea && !used.has(na.id) && !used.has(crea.id)) {
      groups.push({ title: 'Електроліти та нирки', note: 'Власна шкала', items: [na, crea], sharedMax: null });
      used.add(na.id); used.add(crea.id);
    } else if (groups.length < 3 && bili && crea && !used.has(bili.id) && !used.has(crea.id)) {
      groups.push({ title: 'Білірубін і креатинін', note: 'Власна шкала', items: [bili, crea], sharedMax: null });
      used.add(bili.id); used.add(crea.id);
    }

    if (!groups.length && serial.length) {
      return [{ title: 'Ключові серійні показники', note: 'Показники з найбільшим клінічним зсувом', items: serial.slice(0, 6), sharedMax: null, flatGrid: true }];
    }
    return groups;
  }

  function renderDomainBar(m) {
    if (m.domainCount < 2) return '';
    const tabs = [
      ['summary', 'Огляд змін', null],
      ...(m.hasLabs ? [['labs', 'Кров', m.labs.serial.length]] : []),
      ...(m.hasImg ? [['imaging', 'КТ', m.imaging.rows.length]] : []),
      ...(m.hasMol ? [['ngs', 'NGS', m.molecular.findings.length]] : []),
      ...(m.hasCriteria ? [['criteria', 'Критерії', m.criteria.results.length]] : []),
    ];
    return `<nav class="hbtr-domain-nav" role="tablist" aria-label="Розділи динаміки">
      ${tabs.map(([k, l, cnt]) => `<button type="button" role="tab" class="hbtr-dtab${state.domain === k ? ' is-on' : ''}" data-domain="${k}" aria-selected="${state.domain === k}">${esc(l)}${cnt !== null ? `<b>${cnt}</b>` : ''}</button>`).join('')}
    </nav>`;
  }

  function renderFocusSection(m) {
    const allWarns = m.labs.serial.filter(s => s.rangeChange?.tone === 'warn');
    const warns = allWarns.slice(0, 4);
    const img = m.imaging;
    const hasImg = m.hasImg;
    if (!warns.length && !hasImg) return '';

    let bloodCol = '';
    if (warns.length) {
      const ld = m.labs.dates || [];
      const labSpan = ld.length >= 2 ? `${fmtDMY(ld[0])} → ${fmtDMY(ld[ld.length - 1])}` : (ld[0] ? fmtDMY(ld[0]) : '');
      const outCount = m.labs.all.filter(s => s.outAny).length;
      bloodCol = `
        <article class="hbtr-focus-col is-blood">
          <div class="hbtr-fcard-head">
            <span class="hbtr-fcard-eyebrow"><i aria-hidden="true"></i>Кров · динаміка</span>
            ${labSpan ? `<span class="hbtr-fcard-dates">${esc(labSpan)}</span>` : ''}
          </div>
          <div class="hbtr-fcard-kpi">
            <strong>${allWarns.length} із ${m.labs.serial.length}</strong>
            <span>серійних показників зі зсувом поза референс</span>
          </div>
          <ul class="hbtr-focus-list">${warns.map(s => {
            const up = s.delta > 1e-9, down = s.delta < -1e-9;
            const dir = up ? 'up' : down ? 'down' : 'flat';
            const dirLabel = up ? 'підвищення' : down ? 'зниження' : 'без зміни';
            const badge = s.rangeChange ? `<span class="hbtr-badge is-${s.rangeChange.tone}">${esc(s.rangeChange.label)}</span>` : '';
            return `
            <li>
              <button type="button" class="hbtr-fitem" data-jump-row="${esc(s.id)}">
                <span class="hbtr-fitem-ico is-${dir}" title="${dirLabel}" aria-hidden="true">${trendArrowSVG(dir)}</span>
                <span class="hbtr-fitem-left">
                  <span class="hbtr-fitem-name">${esc(s.label)}</span>
                  <span class="hbtr-fitem-traj">
                    <span class="hbtr-fitem-from">${esc(s.first.valueText)}</span>
                    <span class="hbtr-fitem-arr" aria-hidden="true">→</span>
                    <b class="hbtr-fitem-to">${esc(s.last.valueText)}</b>
                    ${s.unit ? `<small>${esc(s.unit)}</small>` : ''}
                  </span>
                </span>
                <span class="hbtr-fitem-right">
                  <span class="hbtr-fitem-delta is-${dir}"><i aria-hidden="true">${trendArrowSVG(dir)}</i><span>${esc(fmtSigned(s.delta, s.unit))}</span></span>
                  ${badge}
                </span>
              </button>
            </li>`;
          }).join('')}
          </ul>
          <div class="hbtr-fcard-foot">
            <button type="button" class="hbtr-fcard-cta" data-open-all-labs="1">Показати всі ${m.labs.all.length} →</button>
            ${outCount ? `<button type="button" class="hbtr-fcard-pill" data-jump-labs-out="1">${outCount} поза референсом</button>` : ''}
          </div>
        </article>`;
    }

    let imgCol = '';
    if (hasImg) {
      const matched = img.rows.filter(r => r.state !== 'conflict' && Array.isArray(r.delta));
      const growth = matched.filter(r => r.delta.some(v => (parseNum(v) || 0) > 0)).length;
      const conflicts = img.rows.filter(r => r.state === 'conflict').length;
      const d0 = img.dates?.[0], d1 = img.dates?.[1];
      const imgSpan = d0 && d1 ? `${fmtDMY(d0)} → ${fmtDMY(d1)}` : '';
      const topRows = [...matched]
        .sort((a, b) => Math.max(...b.delta.map(v => parseNum(v) || 0)) - Math.max(...a.delta.map(v => parseNum(v) || 0)))
        .slice(0, 4);
      const topListHTML = topRows.length ? `
        <ul class="hbtr-focus-list">${topRows.map(r => {
          const regLbl = REGION_LABELS[r.region] || '';
          const dVals = (r.delta || []).map(v => parseNum(v) || 0);
          const dir = dVals.some(v => v > 0) ? 'up' : dVals.some(v => v < 0) ? 'down' : 'flat';
          const dirLabel = dir === 'up' ? 'збільшення' : dir === 'down' ? 'зменшення' : 'без зміни';
          return `
          <li>
            <button type="button" class="hbtr-fitem" data-jump-row="img-${esc(r.id)}">
              <span class="hbtr-fitem-ico is-${dir}" title="${dirLabel}" aria-hidden="true">${trendArrowSVG(dir)}</span>
              <span class="hbtr-fitem-left">
                <span class="hbtr-fitem-name">${esc(r.label)}</span>
                <span class="hbtr-fitem-traj">
                  <span class="hbtr-fitem-from">${esc((r.baseline_report || []).join(' × '))}</span>
                  <span class="hbtr-fitem-arr" aria-hidden="true">→</span>
                  <b class="hbtr-fitem-to">${esc((r.followup_report || []).join(' × '))}</b>
                  <small>мм</small>
                </span>
              </span>
              <span class="hbtr-fitem-right">
                <span class="hbtr-fitem-delta is-${dir}"><i aria-hidden="true">${trendArrowSVG(dir)}</i><span>${esc(r.delta.map(x => (parseNum(x) > 0 ? '+' : '') + x).join(' / '))} мм</span></span>
                ${regLbl ? `<span class="hbtr-badge is-region">${esc(regLbl)}</span>` : ''}
              </span>
            </button>
          </li>`;
        }).join('')}
        </ul>` : '';
      imgCol = `
        <article class="hbtr-focus-col is-img">
          <div class="hbtr-fcard-head">
            <span class="hbtr-fcard-eyebrow"><i aria-hidden="true"></i>КТ · парна динаміка</span>
            ${imgSpan ? `<span class="hbtr-fcard-dates">${esc(imgSpan)}</span>` : ''}
          </div>
          <div class="hbtr-fcard-kpi">
            <strong>${growth} із ${matched.length}</strong>
            <span>зіставних ділянок зі збільшенням</span>
          </div>
          ${topListHTML}
          <div class="hbtr-fcard-foot">
            <button type="button" class="hbtr-fcard-cta" data-domain="imaging">Показати всі ${img.rows.length} ділянок →</button>
            ${conflicts ? `<button type="button" class="hbtr-focus-warn" data-jump-img-conflicts="1">${plural(conflicts, 'пара на звірку', 'пари на звірку', 'пар на звірку')}</button>` : ''}
          </div>
        </article>`;
    }

    return `<section class="hbtr-focus" aria-labelledby="hbtr-focus-h">
      <div class="hbtr-focus-head">
        <h3 id="hbtr-focus-h">Ключові зміни</h3>
        <p>Зіставлення за датами бланків; клінічне прогресування чи відповідь визначає лікар.</p>
      </div>
      <div class="hbtr-focus-grid">${bloodCol}${imgCol}</div>
    </section>`;
  }

  function renderFeaturedLabs(m, showAllLink) {
    const { serial, dates } = m.labs;
    if (!serial.length) return '';
    const period = dates.length >= 2
      ? `${fmtDate(dates[0])} → ${fmtDate(dates[dates.length - 1])}${daysBetween(dates[0], dates[dates.length - 1]) ? ` · ${daysBetween(dates[0], dates[dates.length - 1])} днів` : ''}`
      : (dates[0] ? fmtDate(dates[0]) : '');
    const featuredGroups = buildFeaturedGroups(serial);
    const shownCount = featuredGroups.reduce((acc, g) => acc + g.items.length, 0);
    const subMeta = [
      period,
      showAllLink && shownCount < m.labs.all.length ? `показано ${shownCount} ключових із ${m.labs.all.length}` : '',
    ].filter(Boolean).join(' · ');
    return `<section class="hbtr-section" aria-labelledby="hbtr-hero-h">
      <div class="hbtr-sec-head">
        <div class="hbtr-sec-title-wrap">
          <div class="hbtr-sec-title-row">
            <h3 id="hbtr-hero-h">Головні показники крові</h3>
            ${showAllLink ? `<button type="button" class="hbtr-more-btn" data-open-all-labs="1">Показати всі ${m.labs.all.length} →</button>` : ''}
          </div>
          <p>${esc(subMeta)}</p>
        </div>
        <div class="hbtr-sec-right">
          <div class="hbtr-legend" aria-hidden="true">
            <span><i class="is-first"></i>Перший</span>
            <span><i class="is-last"></i>Останній</span>
            <span><i class="is-ref"></i>Референс</span>
          </div>
        </div>
      </div>
      <div class="hbtr-hero${featuredGroups[0].flatGrid ? ' is-flat' : ''}">
        ${featuredGroups.map(g => `
          <section class="hbtr-group">
            <div class="hbtr-group-head"><h4>${esc(g.title)}</h4><span>${esc(g.note)}</span></div>
            <div class="hbtr-group-cards">
              ${g.items.map(s => `
                <article class="hbtr-card">
                  <div class="hbtr-card-top">
                    <div class="hbtr-card-title">
                      <h5><button type="button" class="hbtr-jump" data-jump-row="${esc(s.id)}">${esc(s.label)}</button></h5>
                      <p class="hbtr-card-meta">${esc(s.unit)}${s.ref?.text ? ` · Реф. ${esc(s.ref.text)}` : ''}</p>
                    </div>
                    <div class="hbtr-card-delta">${renderDeltaCell(s)}</div>
                  </div>
                  ${s.points.length === 2 ? renderTwoPointBars(s, g.sharedMax, true) : renderSparklineSVG(s, true)}
                </article>`).join('')}
            </div>
          </section>`).join('')}
      </div>
    </section>`;
  }

  function renderLabsTableSection(m) {
    const { serial, single, all, sharedTwoDates } = m.labs;
    if (!all.length) return '';

    const outCount = all.filter(s => s.outAny).length;
    const scopeChips = [
      ['serial', 'Серійні', serial.length],
      ['out', 'Поза референсом', outCount],
      ['all', 'Усі', all.length],
    ].map(([k, l, n]) =>
      `<button type="button" class="hbj-chip${state.labScope === k ? ' is-on' : ''}" data-lab-scope="${k}" aria-pressed="${state.labScope === k}">${esc(l)}<b>${n}</b></button>`
    ).join('');

    const methCounts = {};
    for (const s of all) methCounts[s.method.key] = (methCounts[s.method.key] || 0) + 1;
    const methOpts = [
      ['all', 'Усі методи'],
      ...Object.entries({ cbc: 'Аналізатор / БХ', smear: 'Мікроскопія', platelets: 'Ручний підрахунок', esr: 'ШОЕ', urine: 'Сеча', electrophoresis: 'Електрофорез' })
        .filter(([k]) => methCounts[k])
        .map(([k, l]) => [k, `${l} (${methCounts[k]})`]),
      ...(single.length ? [['single', `Лише одна дата (${single.length})`]] : []),
    ];
    const methodSelect = methOpts.length > 2
      ? `<select class="hbtr-select" aria-label="Метод дослідження">${methOpts.map(([k, l]) => `<option value="${k}"${state.labMethod === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
      : '';

    const col1 = sharedTwoDates ? fmtDMY(sharedTwoDates[0]) : 'Перший';
    const col2 = sharedTwoDates ? fmtDMY(sharedTwoDates[1]) : 'Останній';

    const rowsHTML = all.map(s => {
      const fOut = s.first.status === 'вище' || s.first.status === 'нижче';
      const lOut = s.isSerial && (s.last.status === 'вище' || s.last.status === 'нижче');
      const fDir = s.first.status === 'вище' ? '↑' : s.first.status === 'нижче' ? '↓' : '';
      const lDir = s.isSerial ? (s.last.status === 'вище' ? '↑' : s.last.status === 'нижче' ? '↓' : '') : '';
      const ptsDetail = s.points.map(p => `
        <li>
          <time datetime="${esc(p.date)}">${esc(fmtDate(p.date))}</time>
          <b>${esc(p.valueText)} ${esc(s.unit)}</b>
          ${p.status ? `<span class="hbtr-pt-st${p.status !== 'у межах' ? ' is-out' : ''}">${esc(p.status)}</span>` : ''}
          ${p.sourceLocator ? `<small>${esc(p.sourceLocator)}</small>` : ''}
          ${p.eventId ? `<button type="button" class="hbtr-open-ev" data-open-ev="${esc(p.eventId)}">Бланк →</button>` : ''}
        </li>`).join('');
      return `<details class="hbtr-row" id="${esc(s.id)}" data-method="${esc(s.method.key)}" data-serial="${s.isSerial ? '1' : '0'}" data-out="${s.outAny ? '1' : '0'}" data-search="${esc((s.label + ' ' + s.method.label + ' ' + s.unit).toLowerCase())}">
        <summary>
          <span class="hbtr-r-name"><strong>${esc(s.label)}</strong><small>${esc(s.method.label)} · ${esc(s.unit || '—')}${s.ref?.text ? ` · реф. ${esc(s.ref.text)}` : ''}</small></span>
          <span class="hbtr-r-val${fOut ? ' is-out' : ''}"><b>${esc(s.first.valueText)}${fDir ? `<i>${fDir}</i>` : ''}</b>${!sharedTwoDates ? `<small class="hbtr-r-date">${esc(fmtDM(s.first.date))}</small>` : ''}</span>
          <span class="hbtr-r-val${lOut ? ' is-out' : ''}">${s.isSerial ? `<b>${esc(s.last.valueText)}${lDir ? `<i>${lDir}</i>` : ''}</b>${!sharedTwoDates ? `<small class="hbtr-r-date">${esc(fmtDM(s.last.date))}</small>` : ''}` : '<span class="hbtr-miss">—</span>'}</span>
          <span class="hbtr-r-delta">${renderDeltaCell(s)}</span>
          <span class="hbtr-r-plot">${s.points.length === 2 ? renderTwoPointBars(s, null, false) : renderSparklineSVG(s, false)}</span>
        </summary>
        <div class="hbtr-row-detail">
          ${s.isSerial ? `<div class="hbtr-row-detail-plot">${s.points.length === 2 ? renderTwoPointBars(s, null, true) : renderSparklineSVG(s, true)}</div>` : ''}
          <ul class="hbtr-pt-list">${ptsDetail}</ul>
        </div>
      </details>`;
    }).join('');

    const notesHTML = m.notes.length ? `
      <aside class="hbtr-notes">
        <h4>Що потребує звірки у лабораторних даних</h4>
        <ul>${m.notes.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      </aside>` : '';

    return `<section class="hbtr-section" id="hbtr-labs" aria-labelledby="hbtr-labs-h">
      <div class="hbtr-sec-head">
        <div>
          <h3 id="hbtr-labs-h">Усі лабораторні показники</h3>
          <p class="hbtr-shown" aria-live="polite"></p>
        </div>
      </div>
      <div class="hbtr-bar">
        <div class="hbj-filters" role="group" aria-label="Фільтр показників">${scopeChips}</div>
        <div class="hbtr-bar-right">
          ${methodSelect}
          <input type="search" class="hbtr-search" placeholder="Пошук показника…" aria-label="Пошук показника" value="${esc(state.labQuery)}">
        </div>
      </div>
      <div class="hbtr-sheet">
        <div class="hbtr-cols" aria-hidden="true"><span>Показник</span><span>${esc(col1)}</span><span>${esc(col2)}</span><span>Зміна</span><span>Смуга</span></div>
        <div class="hbtr-list">${rowsHTML}</div>
      </div>
      ${notesHTML}
    </section>`;
  }

  function renderImagingSection(m, compact) {
    const img = m.imaging;
    if (!m.hasImg) return '';

    const rows = img.rows;
    const d0 = img.dates?.[0], d1 = img.dates?.[1];
    const gapD = daysBetween(d0, d1);
    const conflicts = rows.filter(r => r.state === 'conflict');
    const matched = rows.filter(r => r.state !== 'conflict');
    const growth = matched.filter(r => Array.isArray(r.delta) && r.delta.some(v => (parseNum(v) || 0) > 0)).length;

    const stripCells = rows.map(r => {
      const cls = r.state === 'conflict' ? 'is-conflict' : 'is-matched';
      return `<button type="button" class="hbtr-cell ${cls}" data-jump-row="img-${esc(r.id)}" title="${esc(r.label)} · ${r.state === 'conflict' ? 'На звірку' : 'Зіставна пара'}"></button>`;
    }).join('');

    const conflictsHTML = conflicts.length ? `
      <div class="hbtr-conflicts" id="hbtr-img-conflicts">
        <h4>Потребує звірки з радіологом (${conflicts.length}) — без обчислення дельти</h4>
        <p>У тексті повторного КТ радіолог вказав інший попередній розмір, ніж записано в оригінальному бланку першого КТ.</p>
        <div class="hbtr-conflict-grid">
          ${conflicts.map(r => `
            <article class="hbtr-conflict-card">
              <div class="hbtr-conflict-top">
                <h5>${esc(r.label)}</h5>
                ${!compact ? `<button type="button" class="hbtr-jump" data-jump-row="img-${esc(r.id)}">До рядка ↓</button>` : ''}
              </div>
              <dl class="hbtr-conflict-dl">
                <div><dt>Оригінал першого КТ (${esc(fmtDMY(d0))})</dt><dd>${esc((r.baseline_report || []).join(' × '))} мм</dd></div>
                <div class="is-warn"><dt>Попереднє за текстом повтору</dt><dd>${esc((r.baseline_quoted_in_repeat || []).join(' × '))} мм</dd></div>
                <div><dt>Повторне КТ (${esc(fmtDMY(d1))})</dt><dd>${esc((r.followup_report || []).join(' × '))} мм</dd></div>
              </dl>
            </article>`).join('')}
        </div>
      </div>` : '';

    if (compact) {
      return `<section class="hbtr-section" id="hbtr-imaging" aria-labelledby="hbtr-img-h">
        <div class="hbtr-sec-head">
          <div class="hbtr-sec-title-wrap">
            <div class="hbtr-sec-title-row">
              <h3 id="hbtr-img-h">Парне порівняння КТ</h3>
              <button type="button" class="hbtr-more-btn" data-domain="imaging">Показати всі ${rows.length} ділянок →</button>
            </div>
            <p>${d0 && d1 ? `${esc(fmtDate(d0))} → ${esc(fmtDate(d1))}${gapD ? ` · ~${Math.round(gapD / 30.4)} міс` : ''}` : ''} · ${growth} із ${matched.length} зіставних ділянок зі збільшенням</p>
          </div>
          <div class="hbtr-sec-right">
            <div class="hbtr-strip" aria-hidden="true">${stripCells}</div>
          </div>
        </div>
        ${conflictsHTML}
      </section>`;
    }

    const regOrder = ['neck', 'retro', 'pelvis', 'groin', 'organ'];
    const regCounts = {};
    for (const r of rows) regCounts[r.region || 'other'] = (regCounts[r.region || 'other'] || 0) + 1;
    const regChips = [
      ['all', 'Усі ділянки', rows.length],
      ...regOrder.filter(k => regCounts[k]).map(k => [k, REGION_LABELS[k] || k, regCounts[k]]),
      ...(conflicts.length ? [['conflict', 'На звірку', conflicts.length]] : []),
    ].map(([k, l, n]) => `<button type="button" class="hbj-chip${state.imgFilter === k ? ' is-on' : ''}" data-img-filter="${k}" aria-pressed="${state.imgFilter === k}">${esc(l)}<b>${n}</b></button>`).join('');

    const nodeCeil = 75, organCeil = 225;
    const imgRowsHTML = rows.map(r => {
      const isConf = r.state === 'conflict';
      const isOrgan = r.region === 'organ' || r.entity_scope === 'organ';
      const ceil = isOrgan ? organCeil : nodeCeil;
      const bMax = Math.max(0, ...(r.baseline_report || []).map(parseNum).filter(v => v !== null));
      const fMax = Math.max(0, ...(r.followup_report || []).map(parseNum).filter(v => v !== null));
      const pct = v => `${Math.max(0, Math.min(100, (100 * v) / ceil)).toFixed(1)}%`;

      const barHTML = isConf
        ? '<span class="hbtr-conflict-pill">Розбіжна база</span>'
        : `<div class="hbtr-pair is-compact">
            <div class="hbtr-lane is-first"><span class="hbtr-track"><i class="hbtr-fill" style="width:${pct(bMax)}"></i></span></div>
            <div class="hbtr-lane is-last is-img-bar"><span class="hbtr-track"><i class="hbtr-fill" style="width:${pct(fMax)}"></i></span></div>
          </div>`;
      const dVals = (r.delta || []).map(v => parseNum(v) || 0);
      const iDir = dVals.some(v => v > 0) ? 'up' : dVals.some(v => v < 0) ? 'down' : 'flat';
      const deltaHTML = isConf
        ? '<span class="hbtr-badge is-conflict">На звірку</span>'
        : `<span class="hbtr-delta"><span class="hbtr-delta-val is-${iDir}"><span class="hbtr-dir-ico is-${iDir}" aria-hidden="true">${trendArrowSVG(iDir)}</span><span>${esc((r.delta || []).map(x => (parseNum(x) > 0 ? '+' : '') + x).join(' / '))} мм</span></span></span>`;

      return `<details class="hbtr-row hbtr-img-row${isConf ? ' is-conflict' : ''}" id="img-${esc(r.id)}" data-region="${esc(r.region || 'other')}" data-conflict="${isConf ? '1' : '0'}">
        <summary>
          <span class="hbtr-r-name"><strong>${esc(r.label)}</strong><small>${esc(REGION_LABELS[r.region] || '')} · 0–${ceil} мм</small></span>
          <span class="hbtr-r-val"><b>${esc((r.baseline_report || []).join(' × '))}</b></span>
          <span class="hbtr-r-val"><b>${esc((r.followup_report || []).join(' × '))}</b></span>
          <span class="hbtr-r-delta">${deltaHTML}</span>
          <span class="hbtr-r-plot">${barHTML}</span>
        </summary>
        <div class="hbtr-row-detail">
          <p class="hbtr-row-ref">${isConf
            ? `Оригінал першого КТ (${esc(fmtDMY(d0))}): <b>${esc((r.baseline_report || []).join(' × '))} мм</b> · Попереднє за текстом повтору: <b>${esc((r.baseline_quoted_in_repeat || []).join(' × '))} мм</b> · Повторне КТ (${esc(fmtDMY(d1))}): <b>${esc((r.followup_report || []).join(' × '))} мм</b>`
            : `Перше КТ (${esc(fmtDMY(d0))}): <b>${esc((r.baseline_report || []).join(' × '))} мм</b> → Повторне КТ (${esc(fmtDMY(d1))}): <b>${esc((r.followup_report || []).join(' × '))} мм</b> · вихідні розміри збігаються з оригіналом.`}</p>
          <div class="hbtr-ev-actions">
            ${img.baseline_event_id ? `<button type="button" class="hbtr-open-ev" data-open-ev="${esc(img.baseline_event_id)}">Перше КТ →</button>` : ''}
            ${img.followup_event_id ? `<button type="button" class="hbtr-open-ev" data-open-ev="${esc(img.followup_event_id)}">Повторне КТ →</button>` : ''}
          </div>
        </div>
      </details>`;
    }).join('');

    const extraObs = Array.isArray(img.narrative_notes) && img.narrative_notes.length ? `
      <div class="hbtr-img-notes">
        <h4>Що ще зазначено в описах КТ</h4>
        <dl>${img.narrative_notes.map(([t, body]) => `<div><dt>${esc(t)}</dt><dd>${esc(body)}</dd></div>`).join('')}</dl>
      </div>` : '';

    return `<section class="hbtr-section" id="hbtr-imaging" aria-labelledby="hbtr-img-h">
      <div class="hbtr-sec-head">
        <div>
          <h3 id="hbtr-img-h">Парне порівняння візуалізації · КТ</h3>
          <p>${d0 && d1 ? `${esc(fmtDate(d0))} → ${esc(fmtDate(d1))}${gapD ? ` · ${gapD} днів (~${Math.round(gapD / 30.4)} міс)` : ''}` : ''} · ${growth} із ${matched.length} зіставних рядків зі збільшенням${conflicts.length ? ` · ${conflicts.length} на звірку` : ''}</p>
        </div>
        <div class="hbtr-strip" role="group" aria-label="Карта повноти порівняння">${stripCells}</div>
      </div>
      ${conflictsHTML}
      <div class="hbtr-bar"><div class="hbj-filters" role="group" aria-label="Фільтр ділянок КТ">${regChips}</div></div>
      <div class="hbtr-sheet">
        <div class="hbtr-cols" aria-hidden="true"><span>Ділянка</span><span>${esc(fmtDMY(d0))} (мм)</span><span>${esc(fmtDMY(d1))} (мм)</span><span>Дельта</span><span>Смуга</span></div>
        <div class="hbtr-list">${imgRowsHTML}</div>
      </div>
      ${extraObs}
    </section>`;
  }

  function renderMolecularSection(m) {
    const mol = m.molecular;
    if (!m.hasMol) return '';

    const datesLine = [
      mol.sample_date ? `Забір ${fmtDate(mol.sample_date)}` : '',
      mol.received_date ? `отримано ${fmtDate(mol.received_date)}` : '',
      mol.reported_date ? `висновок ${fmtDate(mol.reported_date)}` : '',
    ].filter(Boolean).join(' · ');

    const cards = mol.findings.map(f => {
      const tone = f.tone || (/патогенн|немутован/i.test(f.meaning || '') ? 'high' : /vus|невизнач/i.test(f.meaning || '') ? 'vus' : 'neutral');
      return `<article class="hbtr-ngs-card is-${tone}">
        <span class="hbtr-ngs-gene">${esc(f.gene)}</span>
        <strong>${esc(f.value)}</strong>
        <p>${esc(f.meaning)}</p>
      </article>`;
    }).join('');

    const methodDL = Array.isArray(mol.method_fields) && mol.method_fields.length
      ? `<dl class="hbtr-ngs-dl">${mol.method_fields.map(x => `<div><dt>${esc(x.label)}</dt><dd>${esc(x.value)}</dd></div>`).join('')}</dl>`
      : '';

    return `<section class="hbtr-section" id="hbtr-molecular" aria-labelledby="hbtr-mol-h">
      <div class="hbtr-sec-head">
        <div class="hbtr-sec-title-wrap">
          <div class="hbtr-sec-title-row">
            <h3 id="hbtr-mol-h">Молекулярно-генетичний профіль · NGS</h3>
            ${mol.event_id ? `<button type="button" class="hbtr-more-btn" data-open-ev="${esc(mol.event_id)}">Висновок NGS →</button>` : ''}
          </div>
          <p>${esc(datesLine)}${datesLine ? ' · ' : ''}Одноразове дослідження</p>
        </div>
      </div>
      ${mol.referral_diagnosis ? `<p class="hbtr-ngs-context">Діагноз у направленні: <b>${esc(mol.referral_diagnosis)}</b>. Стадію незалежно не перевірено.</p>` : ''}
      <div class="hbtr-ngs-grid">${cards}</div>
      <details class="hbtr-ngs-tech">
        <summary>Негативні гени панелі, метод і межа детекції (LOD)</summary>
        ${mol.negative_genes ? `<p><strong>У межах панелі мутацій не виявлено:</strong> ${esc(mol.negative_genes)}.</p>` : ''}
        ${methodDL}
        ${mol.lod_note ? `<p class="hbtr-ngs-caveat">${esc(mol.lod_note)}</p>` : ''}
      </details>
    </section>`;
  }

  function applyLabFilters(root) {
    let shown = 0, total = 0;
    const sc = state.labScope, mth = state.labMethod, q = state.labQuery.trim().toLowerCase();
    root.querySelectorAll('#hbtr-labs .hbtr-row').forEach(el => {
      total++;
      const serial = el.dataset.serial === '1';
      const out = el.dataset.out === '1';
      const meth = el.dataset.method;
      const matchS = sc === 'all' ? true : sc === 'serial' ? serial : out;
      const matchM = mth === 'all' ? true : mth === 'single' ? !serial : meth === mth;
      const matchQ = !q || (el.dataset.search || '').includes(q);
      const on = matchS && matchM && matchQ;
      el.hidden = !on;
      if (on) shown++;
    });
    const elShown = root.querySelector('.hbtr-shown');
    if (elShown) elShown.textContent = `Показано ${shown} із ${total} показників`;
  }

  function applyImgFilters(root) {
    const f = state.imgFilter;
    root.querySelectorAll('#hbtr-imaging .hbtr-img-row').forEach(el => {
      const on = f === 'all' ? true : f === 'conflict' ? el.dataset.conflict === '1' : el.dataset.region === f;
      el.hidden = !on;
    });
  }

  function renderCriteriaTabSection(m) {
    if (!m.hasCriteria || !window.HBCriteria?.renderHTML) return '';
    return `<section class="hbcr-card is-in-trends" id="hb-trends-criteria" aria-label="Матриця клінічних критеріїв">${window.HBCriteria.renderHTML(m.pkg, 'all')}</section>`;
  }

  function render(root, m) {
    const subParts = [];
    if (m.labs.serial.length) subParts.push(plural(m.labs.serial.length, 'серійний показник крові', 'серійні показники крові', 'серійних показників крові'));
    if (m.hasImg) subParts.push(`${m.imaging.rows.length} ділянок КТ`);
    if (m.hasMol) subParts.push('профіль NGS');
    if (m.hasCriteria) subParts.push(plural(m.criteria.results.length, 'клінічний критерій', 'клінічні критерії', 'клінічних критеріїв'));

    let bodyHTML = '';
    if (!m.hasAny) {
      bodyHTML = `<div class="hbtr-empty">
        <p>У цьому кейсі немає повторюваних числових показників або парних візуалізацій за кількома датами.</p>
        <button type="button" class="hbtr-back-btn" data-tl-mode="timesets">Повернутися до TimeSets</button>
      </div>`;
    } else if (m.domainCount >= 2) {
      const d = state.domain;
      const inner = d === 'labs'
        ? `${renderFeaturedLabs(m, false)}${renderLabsTableSection(m)}`
        : d === 'imaging'
          ? renderImagingSection(m, false)
          : d === 'ngs'
            ? renderMolecularSection(m)
            : d === 'criteria'
              ? renderCriteriaTabSection(m)
              : `${renderFocusSection(m)}${renderFeaturedLabs(m, true)}${renderImagingSection(m, true)}${renderMolecularSection(m)}`;
      bodyHTML = `${renderDomainBar(m)}<div class="hbtr-pane">${inner}</div>`;
    } else {
      bodyHTML = `<div class="hbtr-pane">${renderFeaturedLabs(m, false)}${renderLabsTableSection(m)}</div>`;
    }

    root.innerHTML = `
      <header class="hbtr-head">
        <div>
          <h2>Динаміка й тренди</h2>
          <p>${esc(subParts.length ? subParts.join(' · ') : 'Проєкція Графа пацієнта')}</p>
        </div>
        ${window.HBUX?.timelineSwitchHTML ? window.HBUX.timelineSwitchHTML('trends') : ''}
      </header>
      ${bodyHTML}`;

    applyLabFilters(root);
    applyImgFilters(root);
    const crPane = root.querySelector('#hb-trends-criteria');
    if (crPane && window.HBCriteria?.bindEvents) window.HBCriteria.bindEvents(crPane);
  }

  function sync() {
    const ws = document.querySelector('.hb-time-workspace');
    let root = document.getElementById('hb-trends');
    const on = isTimeline() && ws;
    if (!on) {
      if (root) root.remove();
      document.documentElement.classList.remove('hbtr-on');
      return;
    }
    const cid = currentCase();
    const pkg = window.HBUX?.loadCase(cid);
    if (!pkg) return;

    if (state.caseKey !== cid) {
      state.caseKey = cid;
      state.model = buildCaseTrendsModel(pkg);
      state.domain = state.model.domainCount >= 2 ? 'summary' : 'labs';
      state.labScope = state.model.labs.serial.length ? 'serial' : 'all';
      state.labMethod = 'all';
      state.labQuery = '';
      state.imgFilter = 'all';
      if (root) root.dataset.rendered = '';
    }

    if (!root) {
      root = document.createElement('section');
      root.id = 'hb-trends';
      root.className = 'hbtr-root';
      root.addEventListener('click', ev => {
        const tl = ev.target.closest('[data-tl-mode]');
        if (tl) { window.HBUX?.setTimelineMode(tl.dataset.tlMode); return; }

        const dom = ev.target.closest('[data-domain]');
        if (dom) {
          state.domain = dom.dataset.domain;
          render(root, state.model);
          return;
        }
        const openAllLabs = ev.target.closest('[data-open-all-labs]');
        if (openAllLabs) {
          state.domain = 'labs';
          state.labScope = 'all';
          state.labMethod = 'all';
          state.labQuery = '';
          render(root, state.model);
          root.querySelector('#hbtr-labs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        const jConf = ev.target.closest('[data-jump-img-conflicts]');
        if (jConf) {
          state.domain = 'imaging';
          state.imgFilter = 'conflict';
          render(root, state.model);
          root.querySelector('#hbtr-img-conflicts')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        const jOut = ev.target.closest('[data-jump-labs-out]');
        if (jOut) {
          state.domain = 'labs';
          state.labScope = 'out';
          state.labMethod = 'all';
          state.labQuery = '';
          render(root, state.model);
          root.querySelector('#hbtr-labs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        const ls = ev.target.closest('[data-lab-scope]');
        if (ls) {
          state.labScope = ls.dataset.labScope;
          root.querySelectorAll('[data-lab-scope]').forEach(b => {
            const act = b === ls; b.classList.toggle('is-on', act); b.setAttribute('aria-pressed', String(act));
          });
          applyLabFilters(root);
          return;
        }
        const imf = ev.target.closest('[data-img-filter]');
        if (imf) {
          state.imgFilter = imf.dataset.imgFilter;
          root.querySelectorAll('[data-img-filter]').forEach(b => {
            const act = b === imf; b.classList.toggle('is-on', act); b.setAttribute('aria-pressed', String(act));
          });
          applyImgFilters(root);
          return;
        }
        const jump = ev.target.closest('[data-jump-row]');
        if (jump) {
          const id = jump.dataset.jumpRow;
          if (id.startsWith('tr-')) {
            if (state.model.domainCount >= 2 && state.domain !== 'labs') {
              state.domain = 'labs';
              state.labScope = 'all';
              state.labMethod = 'all';
              state.labQuery = '';
              render(root, state.model);
            } else {
              state.labScope = 'all'; state.labMethod = 'all'; state.labQuery = '';
              const inp = root.querySelector('.hbtr-search'); if (inp) inp.value = '';
              const sel = root.querySelector('.hbtr-select'); if (sel) sel.value = 'all';
              root.querySelectorAll('[data-lab-scope]').forEach(b => {
                const act = b.dataset.labScope === 'all'; b.classList.toggle('is-on', act); b.setAttribute('aria-pressed', String(act));
              });
              applyLabFilters(root);
            }
          } else if (id.startsWith('img-')) {
            if (state.model.domainCount >= 2 && state.domain !== 'imaging') {
              state.domain = 'imaging';
              state.imgFilter = 'all';
              render(root, state.model);
            } else {
              state.imgFilter = 'all';
              root.querySelectorAll('[data-img-filter]').forEach(b => {
                const act = b.dataset.imgFilter === 'all'; b.classList.toggle('is-on', act); b.setAttribute('aria-pressed', String(act));
              });
              applyImgFilters(root);
            }
          }
          const target = root.querySelector('#' + CSS.escape(id));
          if (target) {
            target.open = true;
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.add('is-flash');
            setTimeout(() => target.classList.remove('is-flash'), 1200);
          }
          return;
        }
        const openBtn = ev.target.closest('[data-open-ev]');
        if (openBtn && window.HBTimeSets) {
          window.HBTimeSets.openRecord(openBtn.dataset.openEv);
        }
      });
      root.addEventListener('input', ev => {
        if (ev.target.matches('.hbtr-search')) {
          state.labQuery = ev.target.value || '';
          applyLabFilters(root);
        }
      });
      root.addEventListener('change', ev => {
        if (ev.target.matches('.hbtr-select')) {
          state.labMethod = ev.target.value || 'all';
          applyLabFilters(root);
        }
      });
    }

    if (root.parentNode !== ws.parentNode) {
      ws.parentNode.appendChild(root);
    }

    const activeMode = window.HBUX?.getTimelineMode ? window.HBUX.getTimelineMode() : 'timesets';
    const isTrends = activeMode === 'trends';
    document.documentElement.classList.toggle('hbtr-on', isTrends);
    if (isTrends && root.dataset.rendered !== cid) {
      render(root, state.model);
      root.dataset.rendered = cid;
    }
    window.HBUX?.setPaneActive?.(root, isTrends);
  }

  window.HBUX?.onTimelineMode(sync);
  window.HBTrends = {
    open: () => window.HBUX?.setTimelineMode('trends'),
    close: () => window.HBUX?.setTimelineMode('timesets'),
    isActive: () => window.HBUX?.getTimelineMode() === 'trends',
    hasData: cid => {
      const pkg = window.HBUX?.loadCase(cid || currentCase());
      return pkg ? buildCaseTrendsModel(pkg).hasAny : false;
    },
  };

  let q = false;
  const schedule = () => { if (q) return; q = true; setTimeout(() => { q = false; sync(); }, 20); };
  new MutationObserver(schedule).observe(document.documentElement, { subtree: true, childList: true });
  for (const fn of ['pushState', 'replaceState']) {
    const o = history[fn];
    history[fn] = function () { const r = o.apply(this, arguments); schedule(); return r; };
  }
  addEventListener('popstate', schedule);
  schedule();
})();
// HB UX: Інтерактивна «Матриця критеріїв» — детермінована проєкція clinical_history.criteria поверх Графа пацієнта
(() => {
  const esc = s => window.HBUX ? window.HBUX.esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtNum = n => {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const r = Math.round(Number(n) * 10000) / 10000;
    return new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 4 }).format(r);
  };
  const fmtDMY = d => (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) ? '' : `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
  const plural = (n, a, b, c) => window.HBUX ? window.HBUX.plural(n, a, b, c) : `${n} ${c}`;

  const SET_LABELS = {
    'CTCAE-HEPATIC': 'Печінковий профіль',
    'CTCAE-ENDOCRINE': 'Ендокринний профіль',
    'CTCAE-METABOLIC': 'Електроліти й обмін',
    'CTCAE-CARDIAC': 'Кардіо / міокард',
    'IWCLL': 'Діагностика iwCLL',
    'IWCLL-STAGE': 'Стадіювання й показання',
    'CRAB': 'IMWG · CRAB',
    'SLiM': 'IMWG · SLiM',
  };

  function statusMeta(r) {
    const st = String(r.status || '').toLowerCase();
    if (st === 'met' || st === 'confirmed' || st === 'present_requires_attribution') {
      return {
        bucket: 'met',
        cls: 'is-met',
        label: st === 'present_requires_attribution' ? 'Поріг перетнуто' : 'Виконано',
        sub: st === 'present_requires_attribution' ? 'потрібна оцінка зв’язку' : '',
      };
    }
    if (st === 'not_met' || st === 'absent') {
      return { bucket: 'not_met', cls: 'is-not-met', label: 'Не досягнуто', sub: '' };
    }
    return { bucket: 'unknown', cls: 'is-unknown', label: 'Немає даних', sub: 'перевірити у плані' };
  }

  function resolveEventMap(pkg) {
    const obsToEv = new Map();
    const findToEv = new Map();
    const ch = pkg?.clinical_history || {};
    for (const o of ch.observations || []) {
      if (o.id && o.event_id) obsToEv.set(o.id, o.event_id);
    }
    for (const f of ch.findings || []) {
      if (f.id && f.event_id) findToEv.set(f.id, f.event_id);
    }
    return { obsToEv, findToEv };
  }

  function renderMatrixHTML(pkg, filterState) {
    const cr = pkg?.clinical_history?.criteria;
    if (!cr || !Array.isArray(cr.results) || !cr.results.length) return '';

    const { obsToEv, findToEv } = resolveEventMap(pkg);
    const items = cr.results.map(r => ({ r, meta: statusMeta(r) }));
    const counts = {
      all: items.length,
      met: items.filter(x => x.meta.bucket === 'met').length,
      not_met: items.filter(x => x.meta.bucket === 'not_met').length,
      unknown: items.filter(x => x.meta.bucket === 'unknown').length,
    };

    // Sort: met/crossed first, then missing/unknown, then not_met (clinician triage order)
    const order = { met: 0, unknown: 1, not_met: 2 };
    const sorted = [...items].sort((a, b) => order[a.meta.bucket] - order[b.meta.bucket]);
    const activeFilter = filterState || 'all';

    const chips = [
      ['all', 'Усі', counts.all, 'is-all'],
      ...(counts.met ? [['met', 'Поріг перетнуто', counts.met, 'is-met']] : []),
      ...(counts.unknown ? [['unknown', 'Немає даних', counts.unknown, 'is-unknown']] : []),
      ...(counts.not_met ? [['not_met', 'Не досягнуто', counts.not_met, 'is-not-met']] : []),
    ].map(([k, lbl, cnt, cls]) =>
      `<button type="button" class="hbcr-chip ${cls}${activeFilter === k ? ' is-on' : ''}" data-cr-filter="${k}" aria-pressed="${activeFilter === k}">${esc(lbl)}<b>${cnt}</b></button>`
    ).join('');

    const rowsHTML = sorted.map(({ r, meta }) => {
      const hidden = activeFilter !== 'all' && meta.bucket !== activeFilter ? ' hidden' : '';
      const evs = Array.isArray(r.evidence) ? r.evidence : [];
      // Pick the primary selected evidence or highest/lowest matched observation
      const selId = r.selected_evidence_object_id;
      const selEv = evs.find(e => e.id === selId) || evs[0] || null;
      const obsVal = r.observed_value !== null && r.observed_value !== undefined
        ? `${fmtNum(r.observed_value)}${selEv?.unit ? ' ' + selEv.unit : (r.unit ? ' ' + r.unit : '')}`
        : (selEv && selEv.value !== undefined && selEv.value !== null
          ? `${fmtNum(selEv.value)}${selEv.unit ? ' ' + selEv.unit : ''}`
          : null);
      const obsDate = fmtDMY(r.observed_date || selEv?.date || '');
      const setLbl = SET_LABELS[r.set || r.criterion_set] || r.set || r.criterion_set || '';
      const letter = r.letter || r.criterion_letter || '·';

      // Build evidence detail list (unique by date + value, prioritized by selected first)
      const detailEvs = [];
      const seenKey = new Set();
      const orderedEvs = selEv ? [selEv, ...evs.filter(e => e !== selEv)] : evs;
      for (const e of orderedEvs) {
        const k = `${e.date || ''}|${e.value ?? e.text ?? ''}|${e.unit || ''}`;
        if (seenKey.has(k)) continue;
        seenKey.add(k);
        detailEvs.push(e);
        if (detailEvs.length >= 6) break;
      }

      const evListHTML = detailEvs.length ? `
        <ul class="hbcr-ev-list">${detailEvs.map(e => {
          const evId = e.kind === 'observation' ? obsToEv.get(e.id) : findToEv.get(e.id);
          const isSel = e.id === selId;
          const vTxt = e.kind === 'observation'
            ? `${fmtNum(e.value)}${e.unit ? ' ' + e.unit : ''}`
            : String(e.text || '').slice(0, 140);
          return `<li${isSel ? ' class="is-selected"' : ''}>
            <time>${esc(fmtDMY(e.date) || 'Без дати')}</time>
            <b>${esc(vTxt)}</b>
            ${isSel ? '<span class="hbcr-sel-tag">вирішальний вимір</span>' : ''}
            ${evId ? `<button type="button" class="hbcr-open-ev" data-cr-open-ev="${esc(evId)}">Бланк →</button>` : ''}
          </li>`;
        }).join('')}</ul>`
        : `<div class="hbcr-missing-box">
            <span>У завантажених бланках не знайдено вимірів за цим критерієм.</span>
            <button type="button" class="hbcr-plan-btn" data-cr-goto-plan="1">Перейти до Плану →</button>
          </div>`;

      const factCol = obsVal
        ? `<span class="hbcr-fact-val"><b>${esc(obsVal)}</b>${obsDate ? `<small>${esc(obsDate)}${evs.length > 1 ? ` · ${plural(evs.length, 'вимір', 'виміри', 'вимірів')}` : ''}</small>` : ''}</span>`
        : `<span class="hbcr-fact-miss">Немає вимірів у бланках</span>`;

      return `<details class="hbcr-row ${meta.cls}" data-cr-bucket="${meta.bucket}"${hidden}>
        <summary>
          <span class="hbcr-c-main">
            <i class="hbcr-letter ${meta.cls}" aria-hidden="true">${esc(letter)}</i>
            <span class="hbcr-c-text">
              <strong>${esc(r.label || r.id)}</strong>
              ${setLbl ? `<small>${esc(setLbl)}</small>` : ''}
            </span>
          </span>
          <span class="hbcr-c-fact">${factCol}</span>
          <span class="hbcr-c-status">
            <span class="hbcr-pill ${meta.cls}"><i></i>${esc(meta.label)}</span>
            ${meta.sub ? `<small class="hbcr-status-sub">${esc(meta.sub)}</small>` : ''}
          </span>
        </summary>
        <div class="hbcr-detail">
          ${r.statement ? `<p class="hbcr-stmt">${esc(r.statement)}</p>` : ''}
          ${evListHTML}
        </div>
      </details>`;
    }).join('');

    return `
      <header class="hbcr-head">
        <div class="hbcr-head-left">
          <span class="hbcr-eyebrow"><i aria-hidden="true"></i>Матриця критеріїв · детермінована перевірка</span>
          <h3>${esc(cr.guideline || 'Клінічні критерії настанови')}</h3>
        </div>
        <div class="hbcr-filters" role="group" aria-label="Фільтр критеріїв">${chips}</div>
      </header>
      ${cr.not_a_diagnosis ? `<p class="hbcr-policy">${esc(cr.not_a_diagnosis)}</p>` : ''}
      <div class="hbcr-sheet">
        <div class="hbcr-cols" aria-hidden="true">
          <span>Критерій і поріг настанови</span>
          <span>Факт із Графа пацієнта</span>
          <span>Статус</span>
        </div>
        <div class="hbcr-list">${rowsHTML}</div>
      </div>
      <footer class="hbcr-foot">
        ${cr.citation ? `<span>${esc(cr.citation)}</span>` : '<span></span>'}
        <em>clinical_criteria · verified: false (рішення за лікарем)</em>
      </footer>`;
  }

  let currentFilter = 'all';
  let lastSig = '';

  function bindEvents(root) {
    if (root.dataset.bound === '1') return;
    root.dataset.bound = '1';
    root.addEventListener('click', ev => {
      const fBtn = ev.target.closest('[data-cr-filter]');
      if (fBtn) {
        currentFilter = fBtn.dataset.crFilter;
        root.querySelectorAll('[data-cr-filter]').forEach(b => {
          const on = b.dataset.crFilter === currentFilter;
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', String(on));
        });
        root.querySelectorAll('.hbcr-row').forEach(row => {
          row.hidden = currentFilter !== 'all' && row.dataset.crBucket !== currentFilter;
        });
        return;
      }
      const openBtn = ev.target.closest('[data-cr-open-ev]');
      if (openBtn) {
        const evId = openBtn.dataset.crOpenEv;
        if (window.HBTimeSets?.openRecord) {
          window.HBTimeSets.openRecord(evId);
        } else {
          const u = new URL(location.href);
          u.searchParams.set('view', 'timeline');
          location.href = u.href;
        }
        return;
      }
      const planBtn = ev.target.closest('[data-cr-goto-plan]');
      if (planBtn) {
        const u = new URL(location.href);
        u.searchParams.set('view', 'gaps');
        location.href = u.href;
      }
    });
  }

  function sync() {
    const view = window.HBUX?.view ? window.HBUX.view() : new URLSearchParams(location.search).get('view');
    let card = document.getElementById('hb-criteria-card');
    if (view !== 'overview') {
      if (card) card.remove();
      lastSig = '';
      return;
    }
    const anchor = document.querySelector('.hb-overview-differential') || document.querySelector('.hb-overview-top');
    if (!anchor || !anchor.parentNode) return;
    const cid = window.HBUX?.caseId ? window.HBUX.caseId() : '';
    const pkg = window.HBUX?.loadCase ? window.HBUX.loadCase(cid) : null;
    const cr = pkg?.clinical_history?.criteria;
    if (!cr || !Array.isArray(cr.results) || !cr.results.length) {
      if (card) card.remove();
      lastSig = '';
      return;
    }
    const sig = cid + '|' + cr.results.length + '|' + (cr.guideline || '');
    if (!card) {
      card = document.createElement('section');
      card.id = 'hb-criteria-card';
      card.className = 'hbcr-card hb-overview-island';
      card.setAttribute('aria-label', 'Матриця клінічних критеріїв');
      bindEvents(card);
    }
    if (card.previousElementSibling !== anchor) {
      anchor.parentNode.insertBefore(card, anchor.nextSibling);
    }
    if (lastSig !== sig) {
      currentFilter = 'all';
      card.innerHTML = renderMatrixHTML(pkg, currentFilter);
      lastSig = sig;
    }
  }

  window.HBCriteria = {
    renderHTML: renderMatrixHTML,
    bindEvents,
  };

  let q = false;
  const schedule = () => { if (q) return; q = true; setTimeout(() => { q = false; sync(); }, 25); };
  new MutationObserver(schedule).observe(document.documentElement, { subtree: true, childList: true });
  for (const fn of ['pushState', 'replaceState']) {
    const o = history[fn];
    history[fn] = function () { const r = o.apply(this, arguments); schedule(); return r; };
  }
  addEventListener('popstate', schedule);
  schedule();
})();
// HB UX FIX: naming — «Перебіг» (що і коли) vs «Дані й джерела» (цифри й документи)
(() => {
  const RAIL = { 'Таймлайн': 'Перебіг', 'Історія': 'Дані' };
  const MOBILE = { 'Таймлайн': 'Перебіг', 'Історія': 'Дані' };
  const HEAD = { 'Історія': 'Дані й джерела', 'Історія хвороби': 'TimeSets' };
  const swapText = (el, map) => {
    for (const n of el.childNodes) if (n.nodeType === 3) { const t = n.nodeValue.trim(); if (map[t]) n.nodeValue = n.nodeValue.replace(t, map[t]); }
  };
  const fix = () => {
    document.querySelectorAll('.hb-rail .MuiListItemButton-root').forEach(b => {
      const a = b.getAttribute('aria-label'); if (RAIL[a]) b.setAttribute('aria-label', RAIL[a]);
      b.querySelectorAll('span').forEach(s => swapText(s, RAIL));
    });
    document.querySelectorAll('.hb-mobile-nav .MuiBottomNavigationAction-label').forEach(s => swapText(s, MOBILE));
    document.querySelectorAll('.MuiTooltip-tooltip').forEach(t => swapText(t, RAIL));
    document.querySelectorAll('main h1, main h2').forEach(h => { if (h.closest('.hb-case-strip')) return; swapText(h, HEAD); });
    const st = document.getElementById('history-tab-sources');
    if (st) swapText(st, { 'Джерела': 'Документи' });
    document.querySelectorAll('.hb-case-strip .hb-case-count').forEach(btn => {
      for (const n of btn.childNodes) if (n.nodeType === 3 && /джерел/.test(n.nodeValue))
        n.nodeValue = n.nodeValue.replace(/джерела(?![а-яіїєґ])/i, 'документи').replace(/джерело(?![а-яіїєґ])/i, 'документ').replace(/джерел(?![а-яіїєґ])/i, 'документів');
    });
    document.querySelectorAll('.hb-canvas > .hb-run-id').forEach(el => {
      const pending = /не записане/.test(el.textContent || '') ? 'true' : 'false';
      if (el.dataset.pending !== pending) el.dataset.pending = pending;
    });
    const ev = document.getElementById('history-tab-events');
    if (ev) {
      ev.style.display = 'none';
      if (ev.getAttribute('aria-selected') === 'true') document.getElementById('history-tab-measurements')?.click();
    }
  };
  let q = false;
  new MutationObserver(() => { if (q) return; q = true; setTimeout(() => { q = false; fix(); }, 16); })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  fix();
})();
// HB UX FIX: «Джерельні опори» — положення джерел, на які спирається кандидатне міркування
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return n + ' ' + (m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c); };
  const P = () => new URLSearchParams(location.search);
  const caseId = () => window.HBUX.caseId();
  const view = () => P().get('view');
  const load = id => window.HBUX.loadCase(id);


  const TYPE = { guideline: ['Настанова', 'guide'], evidence_summary: ['Огляд доказів', 'review'], pmid: ['Публікація PubMed', 'pub'] };
  const STATE = {
    present: ['є в даних', 'ok'], assessed_absent: ['перевірено: немає', 'ok'], not_measured: ['не вимірювали', 'gap'],
    not_reported: ['не описано', 'gap'], indeterminate: ['невизначено', 'gap'], conflicting: ['суперечливо', 'warn'],
  };
  const DISC = { specific: ['розрізняє гіпотези', 'spec'], shared: ['спільна ознака', 'shared'], undetermined: ['розрізнювальність не встановлена', 'undet'] };

  function patientGender(d) {
    const raw = String(
      d?.patient_projection?.patient?.sex ??
      d?.clinical_history?.patient?.sex ??
      ''
    ).trim().toLowerCase();
    const isFemale = /^(?:f|female|ж|жінка|жіноча|жен)$/.test(raw);
    return isFemale
      ? { at: 'У пацієнтки', gen: 'пацієнтки' }
      : { at: 'У пацієнта', gen: 'пацієнта' };
  }

  function model(d) {
    const c = d?.projection?.candidate; if (!c || !(c.evidence_matrix || []).length) return null;
    const lib = d.reasoning_log?.source_library || [];
    const byTitle = new Map(lib.map(x => [x.title, x]));
    const ev = new Map((c.external_evidence || []).map(e => {
      const L = byTitle.get(e.title) || {};
      const [tLabel, tCls] = TYPE[e.source_type] || [L.type_label || 'Джерело', 'other'];
      return [e.id, { id: e.id, thesis: e.proposition, applicability: e.applicability, title: e.title, year: e.year || L.year,
        url: L.url || (/^PMID:/.test(L.bibliographic_id || '') ? 'https://pubmed.ncbi.nlm.nih.gov/' + L.bibliographic_id.slice(5) + '/' : ''),
        pmid: (L.bibliographic_id || '').replace(/^PMID:/, ''), tLabel, tCls,
        short: window.HBUX.shortCitation(e.title, e.year || L.year) }];
    }));
    const hyp = new Map((c.hypotheses || []).map(h => [h.id, h]));
    const work = new Map((c.workup || []).map(w => [w.id, w]));
    return { c, ev, hyp, work, matrix: c.evidence_matrix, pubs: new Set([...ev.values()].map(e => e.title)).size, patientWord: patientGender(d) };
  }

  // positions that support a given hypothesis: matrix rows + workup steps discriminating it
  function forHypothesis(m, hid) {
    const ids = new Set();
    for (const r of m.matrix) if ((r.hypothesis_ids || []).includes(hid)) (r.evidence_refs || []).forEach(x => ids.add(x));
    return [...ids].map(i => m.ev.get(i)).filter(Boolean);
  }
  const shortTitle = t => { const w = String(t || '').split(/\s+/); return w.length > 7 ? w.slice(0, 7).join(' ') + '…' : t; };
  const hLabel = h => h ? (h.rank ? h.rank + ' · ' : '') + (h.short_label || h.label) : '';

  function citeHTML(e) {
    return `<div class="hbs-cite"><span class="hbs-type hbs-type--${e.tCls}">${esc(e.tLabel)}</span>
      <b class="hbs-short">${esc(e.short)}</b><span class="hbs-title" title="${esc(e.title)}">${esc(shortTitle(e.title))}</span>
      ${e.url ? `<a class="hbs-link" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${e.pmid ? 'PMID ' + esc(e.pmid) : 'Джерело'}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3H3v10h10v-3M9 3h4v4M13 3L7 9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>` : ''}</div>`;
  }
  function thesisHTML(e) {
    return `<li class="hbs-thesis" id="hbs-${esc(e.id)}"><p>${esc(e.thesis)}</p>${citeHTML(e)}
      ${e.applicability ? `<details class="hbs-why"><summary>Чому застосовно до кейсу</summary><p>${esc(e.applicability)}</p></details>` : ''}</li>`;
  }

  let filter = 'all';
  function render(root, m) {
    const diag = [...m.hyp.values()].filter(h => m.matrix.some(r => (r.hypothesis_ids || []).includes(h.id)))
      .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
    const wf = filter.startsWith('w:') ? filter.slice(2) : null;
    const rows = m.matrix.filter(r => filter === 'all' || (wf ? (r.workup_refs || []).includes(wf) : (r.hypothesis_ids || []).includes(filter)));
    const usedInRows = new Set(m.matrix.flatMap(r => r.evidence_refs || []));
    const other = [...m.ev.values()].filter(e => !usedInRows.has(e.id));
    const chips = [['all', 'Усі питання', m.matrix.length], ...diag.map(h => [h.id, hLabel(h), m.matrix.filter(r => (r.hypothesis_ids || []).includes(h.id)).length])]
      .map(([k, l, n]) => `<button type="button" class="hbj-chip${filter === k ? ' is-on' : ''}" data-hfilter="${esc(k)}" aria-pressed="${filter === k}">${esc(l)}<b>${n}</b></button>`).join('')
      + (wf && m.work.get(wf) ? `<button type="button" class="hbj-chip is-on" data-hfilter="all" aria-pressed="true">Крок плану: ${esc(m.work.get(wf).label)} ✕</button>` : '');

    const cards = rows.map(r => {
      const [sL, sC] = STATE[r.patient_state] || [r.patient_state, 'gap'];
      const [dL, dC] = DISC[r.discriminating_value] || ['', 'undet'];
      const evs = (r.evidence_refs || []).map(i => m.ev.get(i)).filter(Boolean);
      const hs = (r.hypothesis_ids || []).map(i => m.hyp.get(i)).filter(Boolean);
      const ws = (r.workup_refs || []).map(i => m.work.get(i)).filter(Boolean);
      return `<article class="hbs-card" id="hbs-row-${esc(r.id)}">
        <header class="hbs-card__head">
          <h3>${esc(r.discriminator)}</h3>
          <div class="hbs-meta"><span class="hbs-disc hbs-disc--${dC}">${esc(dL)}</span>${hs.map(h => `<span class="hbs-hyp">${esc(hLabel(h))}</span>`).join('')}</div>
        </header>
        <div class="hbs-cols">
          <section class="hbs-patient"><h4>${esc(m.patientWord.at)} <span class="hbs-state hbs-state--${sC}">${esc(sL)}</span></h4>
            <p>${esc(r.patient_interpretation)}</p>
            ${(r.missing_data || []).length ? `<p class="hbs-missing"><b>Бракує:</b> ${esc(r.missing_data.join(' '))}</p>` : ''}</section>
          <section class="hbs-sources"><h4>Що кажуть джерела <span class="hbs-count">${plural(evs.length, 'положення', 'положення', 'положень')}</span></h4>
            <ol>${evs.map(thesisHTML).join('')}</ol></section>
        </div>
        ${ws.length ? `<footer class="hbs-next"><span>Що перевірити:</span>${ws.map(w => `<button type="button" class="hbs-step" data-workup="${esc(w.id)}">${esc(w.label)}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('')}</footer>` : ''}
      </article>`;
    }).join('');

    root.innerHTML = `<header class="hbj-head">
        <div><h2>Джерельні опори</h2>
        <p>${plural(m.matrix.length, 'розрізнювальне питання', 'розрізнювальні питання', 'розрізнювальних питань')} · ${plural(m.ev.size, 'положення', 'положення', 'положень')} з ${plural(m.pubs, 'публікації', 'публікацій', 'публікацій')}</p></div>
        <div class="hbj-switch" role="group" aria-label="Подання міркування">
          <button type="button" data-smode="article" aria-pressed="false">Розбір</button>
          <button type="button" data-smode="supports" aria-pressed="true">Джерельні опори</button>
        </div>
      </header>
      <p class="hbs-rule">Настанова визначає правило або дію. Наявність ознаки підтверджують лише дані ${esc(m.patientWord.gen)} — тому вони стоять поруч, а не разом.</p>
      <div class="hbj-filters" role="group" aria-label="Гіпотеза">${chips}</div>
      <div class="hbs-list">${cards || '<p class="hbj-empty">Для цієї гіпотези розрізнювальних питань немає.</p>'}</div>
      ${other.length && filter === 'all' ? `<details class="hbs-other"><summary>Положення, використані лише у відповідях і плані · ${other.length}</summary><ol>${other.map(thesisHTML).join('')}</ol></details>` : ''}`;
  }

  // switch placed above the article
  function articleSwitch(m) {
    let sw = document.getElementById('hbs-article-switch');
    const art = document.querySelector('.hb-reasoning-article');
    if (!art) return;
    if (!sw) {
      sw = document.createElement('div'); sw.id = 'hbs-article-switch'; sw.className = 'hbs-article-switch';
      sw.addEventListener('click', onClick);
    }
    const sig = caseId() + '|' + m.ev.size;
    if (sw.dataset.sig !== sig) {
      sw.dataset.sig = sig;
      sw.innerHTML = `<div class="hbj-switch" role="group" aria-label="Подання міркування"><button type="button" data-smode="article" aria-pressed="true">Розбір</button><button type="button" data-smode="supports" aria-pressed="false">Джерельні опори · ${m.ev.size}</button></div>`;
    }
    const header = art.querySelector('.hb-reasoning-article__header');
    if (header && sw.parentNode !== header) header.appendChild(sw);
  }

  let mode = 'article';
  function onClick(ev) {
    const t = ev.target.closest('button'); if (!t) return;
    if (t.dataset.smode) { mode = t.dataset.smode; sync(); window.scrollTo({ top: 0 }); }
    else if (t.dataset.hfilter) { filter = t.dataset.hfilter; const r = document.getElementById('hb-supports'); if (r) r.dataset.sig = ''; sync(); }
    else if (t.dataset.workup) {
      try { sessionStorage.setItem('hb-scroll-to', 'workup-' + t.dataset.workup); } catch (e) {}
      const u = new URL(location.href); u.searchParams.set('view', 'gaps'); u.searchParams.delete('hb_support'); location.href = u.href;
    }
  }

  // hypothesis card on overview: compact, aligned "Джерельні опори"
  function overviewLink(m) {
    const card = document.querySelector('.hb-overview-differential .hb-v1-leading');
    if (!card) return;
    const sel = document.querySelector('.hb-overview-differential .hb-v1-diff__row[aria-pressed="true"]');
    const hid = sel?.dataset.hypothesisId || P().get('hypothesis') || 'H1';
    if (!hid) return;
    const evs = forHypothesis(m, hid);
    let box = card.querySelector('.hbs-onhyp');
    if (!evs.length) { if (box) box.remove(); return; }
    const sig = caseId() + '|' + hid;
    if (box && box.dataset.sig === sig) return;
    if (!box) { box = document.createElement('div'); box.className = 'hbs-onhyp'; }
    box.dataset.h = hid;
    box.dataset.sig = sig;
    const pubs = [...new Map(evs.map(e => [e.title, e])).values()];
    const maxChips = 4;
    const chipLabel = e => {
      const yr = e.year ? String(e.year) : '';
      let s = String(e.short || e.title || '').trim();
      if (yr) s = s.replace(new RegExp('(?:,\\s*|\\s+)' + yr + '$'), '').trim();
      if (s.length > 34) {
        const cut = s.slice(0, 34).replace(/\s+\S*$/, '').replace(/[,.:;–—-]+$/, '');
        s = (cut.length >= 16 ? cut : s.slice(0, 32)) + '…';
      }
      return { text: s, yr };
    };
    const chipsHTML = pubs.slice(0, maxChips).map(e => {
      const { text, yr } = chipLabel(e);
      return `<button type="button" class="hbs-onhyp__chip" data-goto-supports="${esc(hid)}" title="${esc(e.tLabel + ' · ' + e.title)}"><i class="hbs-dot hbs-dot--${e.tCls}" aria-hidden="true"></i><span class="hbs-onhyp__name">${esc(text)}</span>${yr ? `<em class="hbs-onhyp__yr">${esc(yr)}</em>` : ''}</button>`;
    }).join('') + (pubs.length > maxChips ? `<button type="button" class="hbs-onhyp__chip is-more" data-goto-supports="${esc(hid)}">+${pubs.length - maxChips}</button>` : '');
    box.innerHTML = `<div class="hbs-onhyp__head">
        <span class="hbs-onhyp__label">Джерельні опори</span>
        <button type="button" class="hbs-onhyp__go" data-goto-supports="${esc(hid)}">${plural(evs.length, 'положення', 'положення', 'положень')}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </div>
      <div class="hbs-onhyp__chips">${chipsHTML}</div>`;
    const anchor = card.querySelector('.hb-v1-leading__headline');
    if (anchor && box.parentNode !== anchor) anchor.appendChild(box);
  }
  function planLinks(m) {
    document.querySelectorAll('article.hb-workup-item[id^="workup-W"]').forEach(a => {
      const wid = a.id.slice(7); if (a.querySelector('.hbs-onstep')) return;
      const n = m.matrix.filter(r => (r.workup_refs || []).includes(wid)).length;
      const w = m.work.get(wid); const nEv = w ? (w.evidence_refs || []).length : 0;
      if (!n && !nEv) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hbs-onstep';
      if (n) b.dataset.gotoSupports = wid;
      b.textContent = 'Джерельні опори · ' + plural(nEv || n, 'положення', 'положення', 'положень');
      if (!n) b.disabled = true;
      a.appendChild(b);
    });
  }
  document.addEventListener('click', ev => {
    const t = ev.target.closest('[data-goto-supports]'); if (!t) return;
    const u = new URL(location.href); u.searchParams.set('view', 'reasoning'); u.searchParams.set('hb_support', t.dataset.gotoSupports); location.href = u.href;
  });

  function sync() {
    const d = load(caseId()); const m = d && model(d);
    if (!m) return;
    if (view() === 'overview') overviewLink(m);
    if (view() === 'gaps') planLinks(m);
    const art = document.querySelector('.hb-reasoning-article');
    let root = document.getElementById('hb-supports');
    if (view() !== 'reasoning' || !art) { if (root) root.remove(); document.documentElement.classList.remove('hbs-on'); return; }
    const deep = P().get('hb_support');
    if (deep && !sync.deepDone) { sync.deepDone = true; mode = 'supports'; if (m.hyp.has(deep)) filter = deep; else if (/^W\d+$/.test(deep) && m.work.has(deep)) filter = 'w:' + deep; }
    articleSwitch(m);
    if (!root) { root = document.createElement('section'); root.id = 'hb-supports'; root.className = 'hbj hbs'; root.addEventListener('click', onClick); }
    const host = art.parentNode;
    if (root.parentNode !== host || root.nextElementSibling !== art) host.insertBefore(root, art);
    const sig = caseId() + '|' + filter;
    if (root.dataset.sig !== sig) { render(root, m); root.dataset.sig = sig; }
    const isSup = mode === 'supports';
    document.documentElement.classList.toggle('hbs-on', isSup);
    window.HBUX?.setPaneActive?.(root, isSup);
    window.HBUX?.setPaneActive?.(document.getElementById('hbs-article-switch'), !isSup);
  }

  // scroll to a remembered target after navigation (e.g. plan step)
  function pendingScroll() {
    let id = null; try { id = sessionStorage.getItem('hb-scroll-to'); } catch (e) {}
    if (!id) return;
    const el = document.getElementById(id);
    if (el) { try { sessionStorage.removeItem('hb-scroll-to'); } catch (e) {} setTimeout(() => { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.focus?.({ preventScroll: true }); el.classList.add('hbs-flash'); setTimeout(() => el.classList.remove('hbs-flash'), 2200); }, 150); }
  }

  let q = false;
  const schedule = () => { if (q) return; q = true; setTimeout(() => { q = false; sync(); pendingScroll(); }, 16); };
  new MutationObserver(schedule).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed'] });
  addEventListener('popstate', schedule);
  schedule();
})();
// HB UX FIX: «Розгляд даних» — grouped, filterable record review instead of one flat list.
// Clinically meaningful groups first; the bulk of non-specific records is folded by default.
(() => {
  const CATS = [
    ['Потребує пояснення', 'explain'],
    ['Пов’язано з аргументацією', 'linked'],
    ['Окремий процес', 'separate'],
    ['Неспецифічні дані', 'nonspecific'],
  ];
  const ORDER = new Map(CATS.map(([label, key], i) => [key, i + 1]));
  const keyOf = label => (CATS.find(([l]) => l === label) || [null, 'other'])[1];
  const { esc, plural } = window.HBUX;

  function enhance(box) {
    const arts = [...box.querySelectorAll(':scope > article')];
    if (!arts.length) return;
    const counts = {};
    let changed = false;
    for (const a of arts) {
      const cat = a.querySelector(':scope > p');
      const k = keyOf((cat?.textContent || '').trim());
      if (a.dataset.cat !== k) { a.dataset.cat = k; changed = true; }
      a.style.order = String(ORDER.get(k) || 9);
      counts[k] = (counts[k] || 0) + 1;
      const link = a.querySelector(':scope > a');
      if (link && !link.classList.contains('hbo-ext')) {
        link.classList.add('hbo-ext'); link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', 'Відкрити запис у MedLens');
      }
    }
    // first article of each group carries the group heading
    const seen = new Set();
    [...arts].sort((x, y) => (ORDER.get(x.dataset.cat) || 9) - (ORDER.get(y.dataset.cat) || 9)).forEach(a => {
      const first = !seen.has(a.dataset.cat); seen.add(a.dataset.cat);
      if (first) { a.dataset.first = 'true'; a.dataset.count = String(counts[a.dataset.cat]); a.dataset.groupLabel = (CATS.find(([, k]) => k === a.dataset.cat) || ['Інше'])[0]; }
      else if (a.dataset.first) { delete a.dataset.first; delete a.dataset.count; delete a.dataset.groupLabel; }
    });
    let bar = box.querySelector(':scope > .hbo-bar');
    if (!bar || changed) {
      if (!box.dataset.filter) box.dataset.filter = 'relevant';
      const relevant = arts.length - (counts.nonspecific || 0);
      const chips = [['relevant', 'Важливі для міркування', relevant], ...CATS.filter(([, k]) => counts[k]).map(([l, k]) => [k, l, counts[k]]), ['all', 'Усі', arts.length]]
        .map(([k, l, n]) => `<button type="button" class="hbj-chip${box.dataset.filter === k ? ' is-on' : ''}" data-ofilter="${k}" aria-pressed="${box.dataset.filter === k}">${esc(l)}<b>${n}</b></button>`).join('');
      if (!bar) {
        bar = document.createElement('div'); bar.className = 'hbo-bar';
        bar.addEventListener('click', ev => {
          const t = ev.target.closest('[data-ofilter]'); if (!t) return;
          box.dataset.filter = t.dataset.ofilter;
          bar.querySelectorAll('[data-ofilter]').forEach(b => { const on = b === t; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
          apply(box);
        });
        bar.addEventListener('input', ev => { if (ev.target.matches('.hbo-search')) { box.dataset.q = ev.target.value.trim().toLowerCase(); apply(box); } });
        const intro = box.querySelector(':scope > p');
        (intro || box.querySelector(':scope > summary')).after(bar);
      }
      bar.innerHTML = `<div class="hbj-filters" role="group" aria-label="Група записів">${chips}</div>
        <input class="hbo-search" type="search" placeholder="Пошук у записах" aria-label="Пошук у записах" value="${esc(box.dataset.q || '')}">
        <p class="hbo-hint" aria-live="polite"></p>`;
    }
    apply(box);
  }

  function apply(box) {
    const f = box.dataset.filter || 'relevant', q = box.dataset.q || '';
    let shown = 0;
    box.querySelectorAll(':scope > article').forEach(a => {
      const inGroup = f === 'all' || (f === 'relevant' ? a.dataset.cat !== 'nonspecific' : a.dataset.cat === f);
      const hit = !q || a.textContent.toLowerCase().includes(q);
      const on = inGroup && hit;
      a.hidden = !on; if (on) shown++;
    });
    const hint = box.querySelector('.hbo-hint');
    if (hint) hint.textContent = `Показано ${plural(shown, 'запис', 'записи', 'записів')}` + (f === 'relevant' ? ' · неспецифічні дані згорнуто' : '');
  }

  window.HBUX.observe(() => {
    const box = document.getElementById('reasoning-observations');
    if (box) enhance(box);
  });
})();
// HB UX FIX: tidy a source artifact ": - " in visible text
(() => {
  const fix = () => {
    const main = document.querySelector('main'); if (!main) return;
    const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, { acceptNode: n => /:\s+-\s+/.test(n.nodeValue) ? 1 : 2 });
    const list = []; while (w.nextNode()) list.push(w.currentNode);
    list.forEach(n => { n.nodeValue = n.nodeValue.replace(/:\s+-\s+/g, ': '); });
  };
  let q = false;
  new MutationObserver(() => { if (q) return; q = true; setTimeout(() => { q = false; fix(); }, 16); })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  fix();
})();
