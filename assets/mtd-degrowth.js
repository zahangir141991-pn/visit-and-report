(() => {
  const reportColumns = ['dso', 'agent', 'agentName', 'mtdTxn'];
  const $ = id => document.getElementById('degrowth-' + id);
  let records = [];
  const sortColumns = [
    ['prior', 'baseline', 'Last Month MTD_TXN'],
    ['current', 'latest', 'Current Month MTD_TXN'],
    ['decline', 'decline', 'Degrowth %']
  ];
  let sortKey = 'baseline';
  let descending = true;
  let request = 0;
  let missingDate = '';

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
    if (now.status < 0) throw new Error('বর্তমান Morning Report-এ Account Status কলাম নেই। Active উদ্যোক্তা যাচাই করা যাচ্ছে না।');
    if (reportColumns.some(key => now[key] < 0)) {
      throw new Error('The current Morning Report must include DSO, AGENT, AGENTNAME and MTD_TXN.');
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
    const active = {...current, rows: current.rows.filter(row => morningRowIsActive(row, now))};
    return Array.from(byAgent(active, now), ([agent, row]) => {
      const baseline = amount(earlier.get(agent)?.[before.mtdTxn]);
      const latest = amount(row[now.mtdTxn]);
      const dso = normalizeScopeWallet(row[now.dso]);
      if (!dso || !Number.isFinite(baseline) || baseline <= 0 || !Number.isFinite(latest) || latest < 0 || latest >= baseline) return null;
      return {
        agent, dso, name: String(row[now.agentName] ?? ''),
        baseline, latest,
        decline: (baseline - latest) / baseline * 100
      };
    }).filter(Boolean);
  }

  function syncOptions(select, values, label) {
    const last = select.value;
    select.replaceChildren(new Option(label, ''), ...values.map(value => new Option(value, value)));
    if (values.includes(last)) select.value = last;
  }

  function renderSummary(target, rows, keyForRow) {
    const totals = new Map();
    for (const row of rows) {
      const key = keyForRow(row);
      const total = totals.get(key) || {count: 0, amount: 0};
      total.count++;
      total.amount += row.baseline - row.latest;
      totals.set(key, total);
    }
    target.innerHTML = Array.from(totals).sort((a, b) => b[1].amount - a[1].amount || a[0].localeCompare(b[0]))
      .map(([label, total]) => '<tr><th scope="row">' + escapeMorningHtml(label) + '</th><td class="degrowth-number">'
        + formatMorningNumber(total.count) + '</td><td class="degrowth-number">'
        + formatMorningNumber(total.amount) + '</td></tr>').join('')
      || '<tr><td colspan="3">No matching degrowth Uddokta.</td></tr>';
  }

  function render() {
    const allowed = ['Admin','DM'].includes(getRoleInfo().role) && $('dss').value ? getAssignedDsoWalletsForDss($('dss').value) : null;
    const scoped = allowed ? records.filter(row => allowed.has(row.dso)) : records;
    const role = getRoleInfo();
    if (role.role === 'DSO') {
      const wallet = normalizeScopeWallet(role.dsoWallet);
      $('dso').replaceChildren(new Option(wallet, wallet));
    } else {
      syncOptions($('dso'), [...new Set(scoped.map(row => row.dso))].sort(), 'All DSO');
    }
    const rows = scoped.filter(row => !$('dso').value || row.dso === $('dso').value);
    rows.sort((a, b) => (descending ? b[sortKey] - a[sortKey] : a[sortKey] - b[sortKey])
      || a.agent.localeCompare(b.agent));
    for (const [id, key, label] of sortColumns) {
      const active = key === sortKey;
      $(id + '-sort-header').setAttribute('aria-sort', active ? (descending ? 'descending' : 'ascending') : 'none');
      $(id + '-sort-icon').textContent = active && !descending ? '↑' : '↓';
      $(id + '-sort').setAttribute('aria-label', label + ', sort '
        + (active && descending ? 'smallest to largest' : 'largest to smallest'));
    }
    const view = $('summary-view').value;
    $('dss-summary').hidden = view !== 'dss' || role.role === 'DSO';
    $('dso-summary').hidden = view !== 'dso';
    $('details').hidden = !$('dss-summary').hidden || !$('dso-summary').hidden;
    if (!$('dss-summary').hidden) renderSummary($('dss-summary-body'), rows, row => (role.role === 'DSS' ? role.dssName : getDssNameForWallet(row.dso)) || 'Unassigned');
    if (!$('dso-summary').hidden) renderSummary($('dso-summary-body'), rows, row => row.dso);
    $('count').textContent = rows.length.toLocaleString() + ' degrowth Uddokta';
    $('body').innerHTML = rows.map(row => '<tr>' + [row.dso, row.agent, row.name,
      formatMorningNumber(row.baseline), formatMorningNumber(row.latest),
      row.decline.toFixed(2) + '%'
    ].map((value, index) => '<td' + (index >= 3 ? ' class="degrowth-number"' : '') + '>' + escapeMorningHtml(value) + '</td>').join('') + '</tr>').join('')
      || '<tr><td colspan="6">No matching degrowth Uddokta.</td></tr>';
  }

  function clearResults() {
    records = [];
    missingDate = '';
    $('archive').hidden = true;
    $('archive-file').value = '';
    $('body').replaceChildren();
    $('count').textContent = '';
    $('result').hidden = true;
    syncOptions($('dso'), [], 'All DSO');
  }

  function syncDates() {
    request++;
    clearResults();
    const prior = previousDate($('date').value);
    $('prior-date').textContent = prior || '—';
    $('status').textContent = prior ? '' : 'Select a date that also exists in the previous month.';
  }

  async function loadMorningByDate(date) {
    let report;
    if (['DSS','DSO'].includes(getRoleInfo().role)) {
      report = await securePrivateRead('morning_report_archive/' + date);
    } else {
      report = await firebaseRestReadFresh('morning_report_chunks/by_date/' + date)
        || await firebaseRestReadFresh('morning_report_current');
    }
    if (report?.asOf !== date) {
      const error = new Error('Morning Report পাওয়া যায়নি। MTD তারিখ: ' + date);
      error.missingDate = date;
      throw error;
    }
    return resolveChunkedReport('morning', report);
  }

  async function loadReport(event) {
    event?.preventDefault();
    if (!['Admin','DM','DSS','DSO'].includes(getRoleInfo().role)) return;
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
      if (!live()) return;
      $('status').textContent = error.message;
      if (error.missingDate && getRoleInfo().role === 'Admin') {
        missingDate = error.missingDate;
        $('archive-date').textContent = missingDate;
        $('archive').hidden = false;
      }
    }
  }

  async function archiveMissingMorning(event) {
    event.preventDefault();
    const date = missingDate;
    const file = $('archive-file').files[0];
    if (!date || !file || getRoleInfo().role !== 'Admin') return;
    const generation = appSessionGeneration;
    const id = request;
    const live = () => id === request && generation === appSessionGeneration && getRoleInfo().role === 'Admin';
    $('archive-save').disabled = true;
    $('status').textContent = 'Saving the original Morning Report for ' + date + '…';
    try {
      let loaderTimeout;
      try {
        await Promise.race([
          ensureXlsxSdk(),
          new Promise((_, reject) => {
            loaderTimeout = setTimeout(() => reject(new Error('Excel reader timed out. Try again.')), 12000);
          })
        ]);
      } finally {
        clearTimeout(loaderTimeout);
      }
      const book = XLSX.read(await file.arrayBuffer(), {type:'array'});
      let report;
      for (const name of book.SheetNames) {
        const [headers, ...rows] = XLSX.utils.sheet_to_json(book.Sheets[name], {header:1, defval:'', raw:false, blankrows:false});
        if (!headers || !rows.length) continue;
        const map = morningColumnMap(headers);
        if (reportColumns.every(key => map[key] >= 0)) {
          report = {headers, rows, sheetName:name};
          break;
        }
      }
      if (!report) throw new Error('The Excel file must contain the Morning Report columns.');
      if (!live()) return;

      const chunkRoot = 'morning_report_chunks/backfill_' + crypto.randomUUID();
      const chunks = [];
      for (let offset = 0; offset < report.rows.length; offset += 400) {
        chunks.push(report.rows.slice(offset, offset + 400));
      }
      $('status').textContent = 'Uploading Morning Report data for ' + date + '…';
      await Promise.all(chunks.map((rows, index) =>
        firebaseRestWrite(chunkRoot + '/chunk_' + index, JSON.stringify(rows), 'PUT', null, 15000)));
      if (!live()) return;

      const metadata = {
        asOf: date, headers: report.headers, sheetName: report.sheetName,
        fileName: file.name, uploadedAt: Date.now(),
        chunked: true, chunkRoot, chunkCount: chunks.length, rowCount: report.rows.length
      };
      $('status').textContent = 'Confirming the Morning archive for ' + date + '…';
      await retryDmsSessionWrite(async () => {
        const base = String(firebaseConfig.databaseURL).replace(/\/$/, '');
        const url = await authenticatedDatabaseUrl(base + '/morning_report_chunks/by_date/' + date + '.json');
        if (!live()) return;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        try {
          const response = await fetch(url, {
            method: 'PUT',
            credentials: 'omit',
            headers: {'Content-Type':'application/json', 'If-Match':'null_etag'},
            body: JSON.stringify(metadata),
            signal: controller.signal
          });
          if (!response.ok && response.status !== 412) {
            throw Object.assign(new Error('Archive confirmation failed (' + response.status + ').'), {status:response.status});
          }
        } catch (error) {
          if (error.name === 'AbortError') throw new Error('Archive confirmation timed out. Generate the report again to check whether it saved.');
          throw error;
        } finally {
          clearTimeout(timeout);
        }
      });
      if (live()) await loadReport();
    } catch (error) {
      if (live()) $('status').textContent = 'Archive failed: ' + error.message;
    } finally {
      $('archive-save').disabled = false;
    }
  }

  window.openMtdDegrowthReport = () => {
    const ownOnly = getRoleInfo().role === 'DSO';
    $('dss').parentElement.hidden = ownOnly || getRoleInfo().role === 'DSS';
    $('dso').disabled = ownOnly;
    $('dss-view-option').hidden = ownOnly;
    $('dss-view-option').disabled = ownOnly;
    if (ownOnly && $('summary-view').value === 'dss') $('summary-view').value = '';
    $('date').max = getDhakaToday();
    if (!$('date').value) {
      $('date').value = DmsTargets.morningAsOf(getDhakaToday());
    }
    syncDates();
    void loadReport();
  };
  window.clearMtdDegrowthReport = () => {
    $('form').reset();
    sortKey = 'baseline';
    descending = true;
    $('summary-view').value = '';
    syncDates();
    syncOptions($('dss'), [], 'All DSS');
  };
  $('form').addEventListener('submit', loadReport);
  $('archive').addEventListener('submit', archiveMissingMorning);
  $('date').addEventListener('change', () => {
    syncDates();
    void loadReport();
  });
  $('dss').addEventListener('change', () => { $('dso').value = ''; render(); });
  $('dso').addEventListener('change', render);
  for (const [id, key] of sortColumns) {
    $(id + '-sort').addEventListener('click', () => {
      descending = sortKey === key ? !descending : true;
      sortKey = key;
      render();
    });
  }
  $('summary-view').addEventListener('change', render);
})();
