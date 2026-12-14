(() => {
  const fields = ['mtdTxn', 'mtdCashIn', 'mtdCashOut', 'mtdB2br', 'mtdB2bs'];
  const $ = id => document.getElementById('degrowth-' + id);
  let records = [];
  let request = 0;

  function previousDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
    const [year, month, day] = value.split('-').map(Number);
    const current = new Date(Date.UTC(year, month - 1, day));
    const previous = new Date(Date.UTC(year, month - 2, day));
    if (current.toISOString().slice(0, 10) !== value || previous.getUTCDate() !== day) return '';
    return previous.toISOString().slice(0, 10);
  }

  function amount(value) {
    const cleaned = String(value ?? '').trim().replace(/,/g, '');
    return /^-?\d+(?:\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
  }

  function compare(current, prior) {
    const now = morningColumnMap(current.headers);
    const before = morningColumnMap(prior.headers);
    if (['dso','agent','agentName', ...fields].some(key => now[key] < 0)) {
      throw new Error('The current Morning Report must include DSO, AGENT, AGENTNAME and all five MTD columns.');
    }
    if (['agent','mtdTxn'].some(key => before[key] < 0)) {
      throw new Error('The previous Morning Report must include AGENT and MTD_TXN.');
    }
    function byAgent(report, map) {
      const index = new Map();
      for (const row of report.rows) {
        const agent = reportAgentKey(row[map.agent]);
        if (!agent) continue;
        if (index.has(agent)) throw new Error('Duplicate AGENT in a source report: ' + agent);
        index.set(agent, row);
      }
      return index;
    }
    const earlier = byAgent(prior, before);
    return Array.from(byAgent(current, now), ([agent, row]) => {
      const baseline = amount(earlier.get(agent)?.[before.mtdTxn]);
      const latest = amount(row[now.mtdTxn]);
      const dso = normalizeScopeWallet(row[now.dso]);
      if (!dso || !Number.isFinite(baseline) || baseline <= 0 || !Number.isFinite(latest) || latest < 0 || latest >= baseline) return null;
      return {
        agent, dso, name: String(row[now.agentName] ?? ''),
        values: fields.map(key => amount(row[now[key]])),
        decline: (baseline - latest) / baseline * 100
      };
    }).filter(Boolean).sort((a, b) => b.decline - a.decline || a.agent.localeCompare(b.agent));
  }

  function syncOptions(select, values, label) {
    const last = select.value;
    select.replaceChildren(new Option(label, ''), ...values.map(value => new Option(value, value)));
    if (values.includes(last)) select.value = last;
  }

  function render() {
    const allowed = $('dss').value ? getAssignedDsoWalletsForDss($('dss').value) : null;
    const scoped = allowed ? records.filter(row => allowed.has(row.dso)) : records;
    syncOptions($('dso'), [...new Set(scoped.map(row => row.dso))].sort(), 'All DSO');
    const rows = scoped.filter(row => !$('dso').value || row.dso === $('dso').value);
    $('count').textContent = rows.length.toLocaleString() + ' degrowth Uddokta';
    $('body').innerHTML = rows.map(row => '<tr>' + [row.dso, row.agent, row.name,
      ...row.values.map(value => Number.isFinite(value) ? formatMorningNumber(value) : '—'),
      row.decline.toFixed(2) + '%'
    ].map((value, index) => '<td' + (index >= 3 ? ' class="degrowth-number"' : '') + '>' + escapeMorningHtml(value) + '</td>').join('') + '</tr>').join('')
      || '<tr><td colspan="9">No matching degrowth Uddokta.</td></tr>';
  }

  function clearResults() {
    records = [];
    $('body').replaceChildren();
    $('count').textContent = '';
    $('result').hidden = true;
    syncOptions($('dso'), [], 'All DSO');
  }

  function syncDates() {
    request++;
    $('generate').disabled = false;
    clearResults();
    const prior = previousDate($('date').value);
    $('prior-date').textContent = prior || '—';
    $('status').textContent = prior ? '' : 'Select a date that also exists in the previous month.';
  }

  async function loadMorningByDate(date) {
    const archived = await firebaseRestReadFresh('morning_report_chunks/by_date/' + date);
    const report = archived || await firebaseRestReadFresh('morning_report_current');
    if (report?.asOf !== date) throw new Error('Morning Report পাওয়া যায়নি। MTD তারিখ: ' + date);
    return resolveChunkedReport('morning', report);
  }

  async function generate(event) {
    event.preventDefault();
    if (!['Admin','DM'].includes(getRoleInfo().role)) return;
    const date = $('date').value;
    const priorDate = previousDate(date);
    if (!priorDate || date > getDhakaToday()) {
      $('status').textContent = 'Select a valid date that also exists in the previous month.';
      return;
    }
    const id = ++request;
    const generation = appSessionGeneration;
    const live = () => id === request && currentUser && generation === appSessionGeneration;
    clearResults();
    $('generate').disabled = true;
    $('status').textContent = 'Comparing reports…';
    try {
      const [now, before] = await Promise.all([loadMorningByDate(date), loadMorningByDate(priorDate)]);
      if (!live()) return;
      records = compare(now, before);
      syncOptions($('dss'), [...dssDsoAssignmentIndex.keys()].sort(), 'All DSS');
      $('status').textContent = 'MTD comparison: ' + priorDate + ' → ' + date;
      $('result').hidden = false;
      render();
    } catch (error) {
      if (live()) $('status').textContent = error.message;
    } finally {
      if (live()) $('generate').disabled = false;
    }
  }

  window.openMtdDegrowthReport = () => {
    $('date').max = getDhakaToday();
    if (!$('date').value) {
      $('date').value = DmsTargets.morningAsOf(getDhakaToday());
      syncDates();
    }
  };
  window.clearMtdDegrowthReport = () => {
    $('form').reset();
    syncDates();
    syncOptions($('dss'), [], 'All DSS');
  };
  $('form').addEventListener('submit', generate);
  $('form').addEventListener('change', syncDates);
  $('dss').addEventListener('change', () => { $('dso').value = ''; render(); });
  $('dso').addEventListener('change', render);
})();
