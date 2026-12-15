// Scenario tests for the SOSTAC® tool against the fake PostgREST (run from runner.html).
// Each suite returns {name: true|false|detail}. Suites: runV8Suite (saving), runV9Suite (merge,
// links, content), runV10Suite (rows, connector posts, hints), runV11Suite (Community Management), runCompleteSuite (ticks only when complete),
// runDozentSuite (lecturer overview ticks like the tool).
window.PAGE = 'build/tool.html';
window.set = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
window.fresh = async function (code, row) {
  localStorage.clear();
  const w = await loadFrame(PAGE + '?' + Date.now());
  if (row) w.__fake.setRow(code, row.data, row.ms);
  w.__fake.clearLog(); w.__fake.cfg({ delay: 0, offline: false });
  w.document.getElementById('groupIdInput').value = code;
  await w.initGroup(); await sleep(600);
  return w;
};
window.relogin = async function (code) {
  const w = await loadFrame(PAGE + '?' + Date.now());
  w.document.getElementById('groupIdInput').value = code;
  await w.initGroup(); await sleep(800);
  return w;
};
window.srv = (w, code) => (w.__fake.db()[code] || {}).data || {};
window.msg = w => w.document.getElementById('syncMsg').textContent;
window.banner = w => w.document.getElementById('conflictWarn').style.display === 'block';
window.mateWrites = (w, code, patch, plusMs) => {
  const r = w.__fake.db()[code]; Object.assign(r.data, patch); w.__fake.setRow(code, r.data, Date.now() + (plusMs || 1000));
};

window.runV8Suite = async function () {
  const R = {};
  let w = await fresh('t2');
  set(w, w.document.querySelector('#tools-create input'), 'Canva Pro');
  set(w, w.document.getElementById('arch-tg2'), 'Students');
  await sleep(3500);
  w = await relogin('t2');
  R.tools_arch = w.document.querySelector('#tools-create input').value === 'Canva Pro' && w.document.getElementById('arch-tg2').value === 'Students';

  w = await fresh('t3');
  set(w, w.document.querySelector('#competitor-table input'), 'Comp A');
  w.addCompetitorRow(); set(w, w.document.querySelectorAll('#competitor-table tr')[1].querySelector('input'), 'Comp B');
  await sleep(3500);
  w.document.querySelectorAll('#competitor-table .del-btn')[0].click(); await sleep(2500);
  const html = srv(w, 't3')['__table__competitor-table'];
  R.delete_saved = !html.includes('Comp A') && html.includes('Comp B');
  R.undo_offered = w.document.getElementById('undoBar').classList.contains('show');
  w.undoRemoval(); await sleep(2500);
  R.undo_restores_and_saves = srv(w, 't3')['__table__competitor-table'].includes('Comp A') && w.document.querySelectorAll('#competitor-table tr').length === 2;

  w = await fresh('t5'); w.__fake.cfg({ delay: 4000 });
  const f = w.document.getElementById('p1-goals');
  set(w, f, 'A'); await sleep(2900); set(w, f, 'A B'); await sleep(2000); set(w, f, 'A B C'); await sleep(16000);
  R.slow_net = !banner(w) && srv(w, 't5')['p1-goals'] === 'A B C' && !w.document.getElementById('mergeModal').classList.contains('open');
  w.__fake.cfg({ delay: 1500 });
  set(w, f, 'D'); await w.manualSave(); set(w, f, 'D E'); await w.manualSave(); await sleep(5000);
  R.save_now = !banner(w) && srv(w, 't5')['p1-goals'] === 'D E';
  w.__fake.cfg({ delay: 0 });

  w = await fresh('t7');
  set(w, w.document.getElementById('p1-pain'), 'first'); await sleep(3000);
  w.__fake.cfg({ offline: true });
  set(w, w.document.getElementById('p1-pain'), 'typed before closing'); await sleep(1800);
  w = await loadFrame(PAGE + '?' + Date.now()); w.__fake.cfg({ offline: false });
  w.document.getElementById('groupIdInput').value = 't7'; await w.initGroup(); await sleep(3000);
  R.pending_sent_at_login = srv(w, 't7')['p1-pain'] === 'typed before closing';

  // unsent local edit + team-mate edit of ANOTHER field -> merged without asking
  w.__fake.cfg({ offline: true });
  set(w, w.document.getElementById('p1-pain'), 'my offline edit'); await sleep(1800);
  w = await loadFrame(PAGE + '?' + Date.now());
  mateWrites(w, 't7', { 'p1-trust': 'team-mate entry' });
  w.__fake.cfg({ offline: false });
  w.document.getElementById('groupIdInput').value = 't7'; await w.initGroup(); await sleep(3500);
  R.login_merge_auto = srv(w, 't7')['p1-pain'] === 'my offline edit' && srv(w, 't7')['p1-trust'] === 'team-mate entry' && !w.document.getElementById('mergeModal').classList.contains('open');

  const plans = await (await fetch('fixtures/plans.json', { cache: 'no-store' })).json();
  const big = plans.reduce((a, p) => JSON.stringify(p.data).length > JSON.stringify(a.data).length ? p : a);
  const data = JSON.parse(JSON.stringify(big.data));
  data['zz-from-connector'] = 'keep me'; data.__meta__.custom = 42;
  w = await fresh('t9', { data, ms: Date.now() });
  set(w, w.document.getElementById('p2-name'), 'edited'); await sleep(3500);
  const s9 = srv(w, 't9');
  R.unknown_keys_kept = s9['zz-from-connector'] === 'keep me' && s9.__meta__.custom === 42 && s9['p2-name'] === 'edited';
  w.__fake.clearLog(); set(w, w.document.getElementById('p2-name'), 'again'); w.flushNow(); await sleep(800);
  const e = w.__fake.log().filter(x => x.m !== 'GET')[0];
  R.flush_big_without_keepalive = !!e && !e.keepalive;

  w = await fresh('t10');
  w.prepPrint(); set(w, w.document.getElementById('p1-demo'), 'after print'); await sleep(3500);
  R.print_guard = srv(w, 't10')['p1-demo'] === 'after print' && w.document.querySelectorAll('.field-hidden').length === 0;
  mateWrites(w, 't10', { 'p1-goals': 'from team-mate' }, 2000);
  await w.checkForRemoteChanges(); await sleep(400);
  R.quiet_update = w.document.getElementById('p1-goals').value === 'from team-mate' && !banner(w);

  localStorage.clear(); w = await loadFrame(PAGE + '?' + Date.now()); w.__fake.cfg({ delay: 800 }); w.__fake.clearLog();
  w.document.getElementById('groupIdInput').value = 't13';
  await Promise.all([w.initGroup(), w.initGroup()]); await sleep(500);
  R.double_enter_one_load = w.__fake.log().filter(x => x.m === 'GET').length === 1; w.__fake.cfg({ delay: 0 });
  return R;
};

window.runV9Suite = async function () {
  const R = {};
  // 1 team-mate edits another field while I type -> merged, no dialog, nothing lost
  let w = await fresh('m1');
  set(w, w.document.getElementById('p1-name'), 'Sarah'); await sleep(3500);
  mateWrites(w, 'm1', { 'p2-name': 'Ben (by mate)' });
  set(w, w.document.getElementById('p1-goals'), 'my goals'); await sleep(4500);
  let s = srv(w, 'm1');
  R.merge_auto = s['p2-name'] === 'Ben (by mate)' && s['p1-goals'] === 'my goals' && !banner(w)
    && w.document.getElementById('p2-name').value === 'Ben (by mate)' && !w.document.getElementById('mergeModal').classList.contains('open');
  // 2 both edit the same field -> dialog; take theirs
  mateWrites(w, 'm1', { 'p1-goals': 'mate goals' });
  set(w, w.document.getElementById('p1-goals'), 'my new goals'); await sleep(4500);
  R.dialog_on_same_field = w.document.getElementById('mergeModal').classList.contains('open') && w.document.querySelectorAll('#mergeList .merge-item').length === 1;
  R.dialog_label = (w.document.querySelector('#mergeList legend') || {}).textContent;
  w.finishMerge('theirs'); await sleep(4000);
  s = srv(w, 'm1');
  R.dialog_take_theirs = s['p1-goals'] === 'mate goals' && w.document.getElementById('p1-goals').value === 'mate goals' && !banner(w);
  // 3 both edit the same table: dialog, keep mine
  set(w, w.document.querySelector('#pillars-table input'), 'Mine pillar'); await sleep(3500);
  const r = w.__fake.db()['m1'];
  r.data['__table__pillars-table'] = r.data['__table__pillars-table'].replace('value="Mine pillar"', 'value="Mate pillar"');
  w.__fake.setRow('m1', r.data, Date.now() + 1500);
  set(w, w.document.querySelector('#pillars-table input'), 'Mine pillar 2'); await sleep(4500);
  R.table_conflict_dialog = w.document.getElementById('mergeModal').classList.contains('open');
  w.finishMerge('mine'); await sleep(4000);
  R.table_keep_mine = (srv(w, 'm1')['__table__pillars-table'] || '').includes('Mine pillar 2');
  // 4 who am I goes into the save
  w.setWhoAmI('Anna'); set(w, w.document.getElementById('p1-demo'), 'x'); await sleep(3500);
  R.editor_saved = (srv(w, 'm1').__meta__ || {}).editor === 'Anna';
  // 5 links: sketch -> persona, architecture, platform KPIs, suggestions
  w = await fresh('l1');
  set(w, w.document.getElementById('ps1-name'), 'Renate, 64'); set(w, w.document.getElementById('ps1-motives'), 'local help');
  set(w, w.document.getElementById('ps1-tg'), 'Local donors');
  w.copyFromSketch(1);
  R.copy_sketch = w.document.getElementById('p1-name').value === 'Renate, 64' && w.document.getElementById('p1-goals').value === 'local help'
    && w.document.getElementById('p1-demo').value === 'Target group: Local donors';
  const card = w.document.querySelector('#platform-list .plat-card');
  set(w, card.querySelector('.plat-body textarea'), 'reach young locals');
  const ps = card.querySelector('.persona-select'); ps.value = 'Persona 1'; ps.dispatchEvent(new w.Event('change', { bubbles: true }));
  const ins = card.querySelectorAll('.plat-body input[type=text]'); set(w, ins[0], 'Reels'); set(w, ins[3], 'shares per post');
  set(w, w.document.getElementById('obj-business'), 'Raise 2,500 €');
  w.fillArchitecture();
  R.fill_architecture = w.document.getElementById('arch-vision').value === 'Raise 2,500 €' && w.document.getElementById('arch-tg1').value.startsWith('Renate')
    && w.document.getElementById('arch-ch1').value.includes('Instagram') && w.document.getElementById('arch-op1').value.includes('shares per post');
  w.addPlatformKpis(); w.addPlatformKpis();
  R.platform_kpis_once = [...w.document.querySelectorAll('#kpi-table tr')].filter(tr => (tr.querySelector('input') || {}).value === 'shares per post').length === 1;
  const m = w.document.querySelectorAll('#member-table input'); set(w, m[0], 'Anna Müller');
  set(w, w.document.querySelector('#pillars-table input'), 'Impact stories');
  w.refresh(); await sleep(600);
  R.suggestions = [...w.document.querySelectorAll('#dl-members option')].some(o => o.value === 'Anna Müller')
    && [...w.document.querySelectorAll('#dl-pillars option')].some(o => o.value === 'Impact stories')
    && w.document.querySelector('#calendar-table tr td:nth-child(6) input').getAttribute('list') === 'dl-pillars'
    && w.document.querySelector('#pres1-table input').getAttribute('list') === 'dl-members';
  // 6 SMART -> KPI fills empty cells
  set(w, w.document.querySelector('#smart-tbody textarea'), 'Get 60 donations');
  const si = w.document.querySelectorAll('#smart-tbody tr')[0].querySelectorAll('input'); set(w, si[0], 'donations'); set(w, si[1], '60');
  w.syncSmartToKpis(false);
  const kr = [...w.document.querySelectorAll('#kpi-table tr')].find(tr => (tr.querySelector('input') || {}).value === 'donations');
  R.smart_to_kpi = !!kr && kr.querySelectorAll('input')[3].value === '60';
  // 7 progress by blocks, done box, echo, legacy rows
  w.updateProgress(); w.refreshDerived();
  R.phase_cards = w.document.querySelector('.ov-card[onclick="showTab(1)"] .ov-count').textContent;
  R.done_box_open = w.document.getElementById('done-box').classList.contains('open-items');
  set(w, w.document.getElementById('sit-opportunity'), 'Christmas peak'); w.refreshDerived();
  R.echo = w.document.getElementById('echo-objectives').textContent.includes('Christmas peak');
  R.legacy_hidden_when_empty = getComputedStyle(w.document.getElementById('brief-course').closest('.form-row')).display === 'none';
  // 8 old plan: legacy fields with content stay visible; "Purchase" becomes "Donation"; script in table markup removed
  const plans = await (await fetch('fixtures/plans.json', { cache: 'no-store' })).json();
  const old = plans.find(p => (p.data['__table__campaign-list'] || '').includes('<option selected="">Purchase'));
  const od = JSON.parse(JSON.stringify(old.data));
  od['brief-course'] = 'SMM WiSe';
  od['__table__team-table'] = (od['__table__team-table'] || '') + '<tr><td><input value="x" onfocus="alert(1)"></td><td><script>window.__pwned=1<\/script></td></tr>';
  w = await fresh('o1', { data: od, ms: Date.now() });
  R.legacy_visible_with_value = getComputedStyle(w.document.getElementById('brief-course').closest('.form-row')).display !== 'none';
  R.purchase_to_donation = [...w.document.querySelectorAll('#campaign-list .phase-select')].some(s => s.value === 'Donation');
  R.markup_sanitised = !w.__pwned && !w.document.querySelector('#team-table [onfocus]') && !w.document.querySelector('#team-table script');
  R.no_write_on_login_old_plan = w.__fake.log().filter(x => x.m !== 'GET').length === 0;
  return R;
};

window.runV10Suite = async function () {
  const R = {};
  const rowsOf = (w, sel) => [...w.document.querySelectorAll(sel)];
  // row ids are given and saved
  let w = await fresh('r1');
  set(w, w.document.querySelector('#calendar-table input'), '01.12.'); await sleep(3500);
  R.rids_saved = /data-rid="r/.test(srv(w, 'r1')['__table__calendar-table'] || '');
  // team-mate edits row 2 while I edit row 3 of the calendar -> merged, no dialog
  const r = w.__fake.db()['r1'];
  const t = document.createElement('template'); t.innerHTML = r.data['__table__calendar-table'];
  const trs = [...t.content.children];
  trs[1].querySelectorAll('input')[0].setAttribute('value', '05.12. (mate)');
  r.data['__table__calendar-table'] = trs.map(x => x.outerHTML).join(''); w.__fake.setRow('r1', r.data, Date.now() + 1500);
  set(w, rowsOf(w, '#calendar-table > tr')[2].querySelector('input'), '07.12. (me)'); await sleep(5000);
  let h = srv(w, 'r1')['__table__calendar-table'];
  R.row_merge_auto = h.includes('05.12. (mate)') && h.includes('07.12. (me)') && h.includes('01.12.')
    && !w.document.getElementById('mergeModal').classList.contains('open');
  // both edit the SAME row -> dialog
  const r2 = w.__fake.db()['r1'];
  r2.data['__table__calendar-table'] = r2.data['__table__calendar-table'].replace('07.12. (me)', '07.12. (mate)');
  w.__fake.setRow('r1', r2.data, Date.now() + 3000);
  set(w, rowsOf(w, '#calendar-table > tr')[2].querySelector('input'), '07.12. (me, again)'); await sleep(5000);
  R.same_row_dialog = w.document.getElementById('mergeModal').classList.contains('open');
  w.finishMerge('mine'); await sleep(3500);
  // team-mate deletes a row while I add one -> both happen
  const r3 = w.__fake.db()['r1'];
  const t3 = document.createElement('template'); t3.innerHTML = r3.data['__table__calendar-table'];
  const del = [...t3.content.children][5].dataset.rid; [...t3.content.children][5].remove();
  r3.data['__table__calendar-table'] = [...t3.content.children].map(x => x.outerHTML).join(''); w.__fake.setRow('r1', r3.data, Date.now() + 4500);
  w.addCalendarRow(); set(w, rowsOf(w, '#calendar-table > tr').slice(-1)[0].querySelector('input'), '24.12. (new)'); await sleep(5000);
  h = srv(w, 'r1')['__table__calendar-table'];
  R.delete_and_add_merge = !h.includes(del) && h.includes('24.12. (new)') && !w.document.getElementById('mergeModal').classList.contains('open');
  // posts written by the connector load in the tool
  const cal = await (await fetch('fixtures/calendar_from_connector.json', { cache: 'no-store' })).json();
  w = await fresh('c1', { data: cal, ms: Date.now() });
  R.connector_posts_load = w.countPosts() >= 22 && w.__fake.log().filter(x => x.m !== 'GET').length === 0;
  // hints, prefill
  w.showTab(1); w.refreshDerived();
  R.hints_clamped = w.document.querySelectorAll('#tab-1 p.hint.clamped').length > 0 && w.document.querySelectorAll('#tab-1 .hint-more').length > 0;
  const w2 = await loadFrame(PAGE + '?' + Date.now() + '#code=Group%2007');
  R.code_prefill = w2.document.getElementById('groupIdInput').value === 'Group 07';
  return R;
};

window.runV11Suite = async function () {
  const R = {};
  const d = w => w.document;
  // Community Management (session 12): fields, fixed tables and both row tables save and load
  let w = await fresh('cm1');
  set(w, d(w).getElementById('cm-gl-welcome'), 'questions and ideas');
  set(w, d(w).getElementById('cm-l2-who'), 'Anna (partner NGO)');
  set(w, d(w).getElementById('cm-c5-text'), 'Show us the figures!');
  const g = d(w).getElementById('cm-c5-glasl'); g.value = '4'; g.dispatchEvent(new w.Event('change', { bubbles: true }));
  set(w, d(w).querySelector('#cm-rules input'), 'Negative, facts wrong');
  const a = d(w).querySelector('#cm-rules select'); a.value = 'correct'; a.dispatchEvent(new w.Event('change', { bubbles: true }));
  w.addCmRuleRow(); set(w, [...d(w).querySelectorAll('#cm-rules > tr')].slice(-1)[0].querySelector('input'), 'Joker or troll');
  set(w, d(w).querySelector('#cm-ai textarea'), 'draft replies for More information needed');
  set(w, d(w).getElementById('cm-cr-holding'), 'We are checking this and will report by 6 pm.');
  await sleep(3500);
  const s = srv(w, 'cm1');
  R.cm_fields_saved = s['cm-gl-welcome'] === 'questions and ideas' && s['cm-l2-who'] === 'Anna (partner NGO)'
    && s['cm-c5-glasl'] === '4' && s['cm-cr-holding'].startsWith('We are checking');
  R.cm_rows_saved = (s['__table__cm-rules'] || '').includes('Joker or troll') && /data-rid="cmr-1"/.test(s['__table__cm-rules'] || '')
    && (s['__table__cm-ai'] || '').includes('More information needed');
  w = await relogin('cm1');
  R.cm_reload = d(w).getElementById('cm-c5-glasl').value === '4' && d(w).querySelectorAll('#cm-rules > tr').length === 4
    && d(w).querySelector('#cm-rules select').value === 'correct' && d(w).getElementById('cm-l2-who').value === 'Anna (partner NGO)';
  // a team-mate fills another branch row while I fill a critical comment -> merged without asking
  const r = w.__fake.db()['cm1'];
  const t = document.createElement('template'); t.innerHTML = r.data['__table__cm-rules'];
  t.content.querySelector('[data-rid="cmr-2"] input').setAttribute('value', 'Constant whinger (mate)');
  r.data['__table__cm-rules'] = [...t.content.children].map(x => x.outerHTML).join(''); w.__fake.setRow('cm1', r.data, Date.now() + 1500);
  set(w, d(w).getElementById('cm-c1-text'), 'Where does my money go?'); await sleep(5000);
  const s2 = srv(w, 'cm1');
  R.cm_merge_auto = (s2['__table__cm-rules'] || '').includes('Constant whinger (mate)') && s2['cm-c1-text'] === 'Where does my money go?'
    && !d(w).getElementById('mergeModal').classList.contains('open');
  // a v10 plan without the section: nothing written at login, the section starts empty with its starter rows
  const plans = await (await fetch('fixtures/plans.json', { cache: 'no-store' })).json();
  w = await fresh('cm2', { data: JSON.parse(JSON.stringify(plans[0].data)), ms: Date.now() });
  R.cm_old_plan_no_write = w.__fake.log().filter(x => x.m !== 'GET').length === 0
    && d(w).querySelectorAll('#cm-rules > tr').length === 3 && d(w).querySelectorAll('#cm-ai > tr').length === 3
    && d(w).getElementById('cm-gl-welcome').value === '';
  // print: empty starter rows and the empty section are hidden, filled ones stay
  w = await relogin('cm1');
  w.prepPrint();
  R.cm_print = d(w).querySelector('[data-rid="cmr-3"]').classList.contains('hide-print')
    && !d(w).querySelector('[data-rid="cmr-1"]').classList.contains('hide-print')
    && !d(w).getElementById('sec-community').classList.contains('hide-print');
  w.unprepPrint();
  // the Action phase counts the four new blocks
  w.updateProgress();
  R.cm_blocks = (w.phaseStatus().find(p => p.name === 'Action') || {}).total === 8;
  return R;
};

// A block is ticked only when every entry in it is filled (lecturer, 15.12.2026: the architecture
// was ticked when only its top box held text).
window.runCompleteSuite = async function () {
  const R = {};
  const d = w => w.document;
  const card = (w, i) => d(w).querySelector(`.ov-card[onclick="showTab(${i})"]`);
  const fillAll = root => root.querySelectorAll('input, textarea, select').forEach(f => {
    if (f.tagName === 'SELECT') { if (f.value === '' && f.options.length > 1) f.selectedIndex = 1; }
    else if (!['checkbox', 'radio', 'hidden', 'file'].includes(f.type) && !f.value.trim()) f.value = 'x';
  });
  let w = await fresh('cp1');
  // a fresh plan has no complete block (before: Platform Strategy counted because of its three platform names)
  R.fresh_nothing_complete = w.phaseStatus().every(p => p.done === 0);
  // architecture: the top box alone is not enough, all ten boxes are
  set(w, d(w).getElementById('arch-vision'), 'Warm meals for everyone in Heilbronn');
  R.arch_top_box_only = !card(w, 7).classList.contains('complete') && /0 of 1/.test(card(w, 7).querySelector('.ov-count').textContent);
  ['arch-tg1', 'arch-tg2', 'arch-tg3', 'arch-ch1', 'arch-ch2', 'arch-ch3', 'arch-op1', 'arch-op2'].forEach(id => set(w, d(w).getElementById(id), 'x'));
  R.arch_nine_of_ten = !card(w, 7).classList.contains('complete');
  set(w, d(w).getElementById('arch-op3'), 'x');
  R.arch_all_ten = card(w, 7).classList.contains('complete') && /complete/.test(card(w, 7).querySelector('.ov-count').textContent);
  // every block of every phase: all entries filled -> complete; one entry emptied again -> open
  w.addReviewRow(); w.refreshPersonaSelects();
  for (let i = 1; i <= 6; i++) w.phaseBlocks(i).forEach(fillAll);
  w.refreshCampaignSelects();
  fillAll(d(w).getElementById('calendar-table'));
  d(w).getElementById('cal-external').value = '';
  w.updateProgress();
  const st = w.phaseStatus();
  R.all_filled_all_complete = st.every(p => p.done === p.total) ? true : st.filter(p => p.done < p.total).map(p => p.name + ': ' + p.open.join(', ')).join(' | ');
  const reopened = [];
  for (let i = 1; i <= 7; i++) w.phaseBlocks(i).forEach(b => {
    const f = [...b.querySelectorAll('input[type=text], textarea')].filter(w.entryCounts).pop();
    if (!f) return;
    const v = f.value; f.value = '';
    if (w.blockCheck(b).done) reopened.push((b.querySelector('h3') || { textContent: 'Architecture' }).textContent.trim());
    f.value = v;
  });
  R.one_empty_entry_opens_block = reopened.length ? 'stayed complete: ' + reopened.join(', ') : true;
  // a dropdown on "— choose —" is an empty entry; the milestone phase dropdown is not one
  const tl = d(w).getElementById('timeline-table').closest('.subsection');
  tl.querySelectorAll('.tl-phase').forEach(s => { s.value = ''; });
  const cmc = d(w).getElementById('cm-c3-level'); cmc.value = '';
  R.select_placeholder_open = !w.blockCheck(cmc.closest('.subsection')).done && w.blockCheck(tl).done;
  cmc.value = '2';
  // fields marked (optional) do not count
  d(w).getElementById('lis-log').value = '';
  R.optional_not_required = w.blockCheck(d(w).getElementById('lis-approach').closest('.subsection')).done;
  // tables: a kept row counts in full, a table needs one row, a campaign needs one phase row
  const pil = d(w).getElementById('pillars-table');
  w.addPillarRow();
  R.empty_extra_row_open = !w.blockCheck(pil.closest('.subsection')).done;
  pil.lastElementChild.remove();
  R.removed_row_complete = w.blockCheck(pil.closest('.subsection')).done;
  const rev = d(w).getElementById('review-table');
  const keep = [...rev.children]; keep.forEach(tr => tr.remove());
  const rc = w.blockCheck(rev.closest('.subsection'));
  R.table_without_row_open = !rc.done && rc.noRows === 1;
  keep.forEach(tr => rev.appendChild(tr));
  const camp = d(w).querySelector('#campaign-list tbody');
  const phases = [...camp.children]; phases.forEach(tr => tr.remove());
  R.campaign_without_phase_open = !w.blockCheck(camp.closest('.subsection')).done;
  phases.forEach(tr => camp.appendChild(tr));
  // content calendar: twenty posts here, or the external plan named
  const cal = d(w).getElementById('calendar-table');
  const calBlock = cal.closest('.subsection');
  const spare = [...cal.children].slice(15); spare.forEach(tr => tr.remove());
  const c15 = w.blockCheck(calBlock);
  R.calendar_15_posts_open = !c15.done && c15.short;
  d(w).getElementById('cal-external').value = 'SocialHub calendar, shared with the lecturer';
  R.calendar_external_ok = w.blockCheck(calBlock).done;
  w.addCalendarRow(3);
  R.calendar_external_empty_rows_ignored = w.blockCheck(calBlock).done;
  cal.lastElementChild.querySelector('input[type=text]').value = '12.12.';
  R.calendar_external_started_row_open = !w.blockCheck(calBlock).done;
  // the open list names the block and what is missing
  d(w).getElementById('arch-op3').value = '';
  w.updateProgress(); w.updateDoneBox(w.phaseStatus(), 0);
  const box = d(w).getElementById('done-box');
  R.done_box_names_missing = box.classList.contains('open-items') && /Architecture:\s*1 empty entry/.test(box.textContent)
    && /Content Calendar \(\d+ empty entr/.test(box.textContent);
  R.bar_shows_share = parseInt(d(w).getElementById('fill-7').style.width, 10) === 90;
  return R;
};

// The lecturer overview (dozent.html) ticks the same blocks as the tool, on the stored plan.
window.runDozentSuite = async function () {
  const R = {};
  const html = await (await fetch('../dozent.html', { cache: 'no-store' })).text();
  const a = html.indexOf('// >>> completeness'), b = html.indexOf('// <<< completeness');
  if (a < 0 || b < 0) return { markers_found: false };
  const blockStatus = new Function(html.slice(a, b) + '\nreturn blockStatus;')();
  const W = {}; new Function('window', await (await fetch('../dozent-catalog.js', { cache: 'no-store' })).text())(W);
  const cat = W.SOSTAC_CATALOG;
  const KEYS = ['situation', 'objectives', 'strategy', 'tactics', 'action', 'control', 'architecture'];
  const compare = (w, data) => {
    const diffs = [];
    w.phaseStatus().forEach((p, i) => {
      const sec = cat.sections.find(s => s.key === KEYS[i]);
      const tool = w.phaseBlocks(p.i).map(x => w.blockCheck(x).done);
      const lect = sec.blocks.map(x => blockStatus(data, x).done);
      if (JSON.stringify(tool) !== JSON.stringify(lect)) diffs.push(`${p.name}: tool ${tool.map(Number).join('')} vs overview ${lect.map(Number).join('')}`);
    });
    return diffs.length ? diffs.join(' | ') : true;
  };
  const plans = await (await fetch('fixtures/plans.json', { cache: 'no-store' })).json();
  const counts = [];
  for (const p of plans) {
    localStorage.clear();
    const w = await loadFrame(PAGE + '?r=' + Date.now());
    w.__fake.setRow(p.group_id, p.data, Date.parse(p.last_saved));
    w.document.getElementById('groupIdInput').value = p.group_id;
    await w.initGroup(); await sleep(1500);
    R['same_ticks_' + p.group_id] = compare(w, p.data);
    counts.push(w.phaseStatus().reduce((s, x) => s + x.done, 0));
  }
  // a plan with every entry filled, then with single gaps
  const w = await fresh('cp2');
  const fillAll = root => root.querySelectorAll('input, textarea, select').forEach(f => {
    if (f.tagName === 'SELECT') { if (f.value === '' && f.options.length > 1) f.selectedIndex = 1; }
    else if (!['checkbox', 'radio', 'hidden', 'file'].includes(f.type) && !f.value.trim()) f.value = 'x';
  });
  w.addReviewRow(); w.refreshPersonaSelects();
  for (let i = 1; i <= 7; i++) w.phaseBlocks(i).forEach(fillAll);
  w.refreshCampaignSelects(); fillAll(w.document.getElementById('calendar-table'));
  w.document.getElementById('cal-external').value = '';
  R.full_plan_same = compare(w, w.collectData());
  w.document.getElementById('arch-op3').value = '';
  w.document.getElementById('cm-c4-level').value = '';
  w.document.getElementById('pillars-table').lastElementChild.querySelector('textarea').value = '';
  R.gaps_same = compare(w, w.collectData());
  [...w.document.querySelectorAll('#calendar-table > tr')].slice(12).forEach(tr => tr.remove());
  R.short_calendar_same = compare(w, w.collectData());
  w.document.getElementById('cal-external').value = 'SocialHub';
  w.addCalendarRow(2);
  R.external_calendar_same = compare(w, w.collectData());
  R.fixture_blocks_complete = counts.join(' ');
  return R;
};
