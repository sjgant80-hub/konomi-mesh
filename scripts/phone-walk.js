// phone-walk.js — K4, measured in a real browser. Paste it into the console of the live page opened at a phone viewport (375 × 812, touch emulation),
// or run it with the browser pane's script tool. It drives the page like a person with a thumb: the sample notes, Build, every rung, a question,
// the export, the file loaded back, the same question. It returns the object that goes into data/k4.json.
(async () => {
  const B = window.__build, S = B.S, $ = (id) => document.getElementById(id), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (f, ms, what) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(250); } throw new Error('timed out: ' + what); };
  const out = { at: new Date().toISOString(), viewport: innerWidth, height: innerHeight, maxTouchPoints: navigator.maxTouchPoints, coarse: matchMedia('(pointer: coarse)').matches, ua: navigator.userAgent.slice(0, 90) };
  out.touch = (navigator.maxTouchPoints > 0 && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)) ? 1 : 0;
  let actions = 0;
  const net0 = S.net;
  $('useSample').click(); actions++;
  const t0 = performance.now();
  $('bBuild').click(); actions++;
  await waitFor(() => S.info, 900000, 'the build');
  out.buildSeconds = Math.round((performance.now() - t0) / 100) / 10;
  const sideways = () => (document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1 ? 1 : 0);
  out.overflow = sideways();
  const log = [];
  for (const r of ['laptop', 'phone', 'node', 'mesh']) {
    document.querySelector(`.rung[data-rung="${r}"]`).click(); actions++;
    if (r === 'mesh') await waitFor(() => S.mesh, 300000, 'the mesh');
    await sleep(300);
    log.push([r, sideways(), $('rungCard').innerText.length > 40]);
    out.overflow = Math.max(out.overflow, sideways());
  }
  out.rungsOk = log.every((x) => x[2]) ? 1 : 0;
  // every control a thumb has to hit: its smaller side, in pixels
  const hits = [...document.querySelectorAll('button, .filebtn, input[type=range], input[type=text], input[type=password], textarea, summary, .rung')].filter((e) => e.offsetParent !== null && !e.closest('details:not([open])') || e.tagName === 'SUMMARY');
  const sizes = hits.map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.className || e.tagName, min: Math.min(r.width, r.height) }; }).filter((x) => x.min > 0);
  out.tapMin = Math.round(Math.min(...sizes.map((x) => x.min)));
  out.tapCount = sizes.length;
  out.tapSmall = sizes.filter((x) => x.min < 44).map((x) => `${x.id}:${Math.round(x.min)}`);
  // ask on the phone rung, export it, load the file back, ask again
  const q = $('notes').value.split('\n').find((l) => l.length > 120).split(/[^A-Za-z]+/).filter((w) => w.length >= 7).slice(2, 5).join(' ');
  out.question = q;
  document.querySelector('.rung[data-rung="phone"]').click(); actions++;
  $('q').value = q; $('bAsk').click(); actions++;
  await waitFor(() => /note|word for word/.test($('answer').innerText) || $('answer').innerText.length > 30, 60000, 'the answer');
  await sleep(500);
  const a1 = $('answer').querySelector('.big').innerText;
  const f = await B.call('exportFile', { rung: 'phone' }); actions++;
  out.phoneFile = f.bytes.length;
  const g = await B.call('exportFile', { rung: 'node' }); out.nodeFile = g.bytes.length;
  const l = await B.call('loadFile', { bytes: f.bytes }); actions++;
  S.loaded = true;
  $('q').value = q; $('bAsk').click(); actions++;
  await sleep(2500);
  const a2 = $('answer').querySelector('.big').innerText;
  out.sameAnswer = a1 === a2 && !l.error ? 1 : 0;
  out.answer = a2.slice(0, 120);
  out.flowOk = out.rungsOk && !l.error && a1.length > 3 ? 1 : 0;
  out.netCalls = S.net - net0; out.actions = actions;
  out.pageBytes = document.documentElement.outerHTML.length;
  return out;
})();
