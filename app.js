/* =========================================================
   N잡 세금계산소 — 화면 로직
   ========================================================= */
(function () {
  'use strict';

  var MAN = 10000;
  var T = window.TaxCalc;

  var INDUSTRY = {
    sw:        { label: '소프트웨어 프리랜서', code: '940926', r1: 0.644, r2: 0.502 },
    dev:       { label: '컴퓨터프로그래머',   code: '940909', r1: 0.641, r2: 0.497 },
    creator:   { label: '1인 미디어 콘텐츠 창작자', code: '940306', r1: 0.641, r2: 0.497 },
    writer:    { label: '작가',               code: '940100', r1: 0.587, r2: 0.422 },
    lecturer:  { label: '학원강사·재단사',     code: '940903', r1: 0.617, r2: 0.464 },
    advisor:   { label: '자문·감독·고문료',    code: '940600', r1: 0.584, r2: 0.418 },
    after:     { label: '방과후강사',          code: '940925', r1: 0.693, r2: 0.570 },
    tour:      { label: '관광통역안내사',      code: '940927', r1: 0.641, r2: 0.497 },
    insurance: { label: '보험설계사',          code: '940906', r1: 0.776, r2: 0.686 },
    driver:    { label: '대리운전기사',        code: '940913', r1: 0.737, r2: 0.632 }
  };

  var HINTS = {
    employee: '회사에서 연말정산하는 근로소득자입니다. 2027년 1월에 정산해요.',
    freelancer: '3.3%가 원천징수되는 인적용역 사업소득자입니다. 2027년 5월 종합소득세로 정산해요.',
    njob: '직장 급여와 부업(3.3%) 소득이 함께 있는 경우입니다. 두 소득이 합산 과세돼요.'
  };

  var state = { mode: 'employee' };

  /* ---------------- 유틸 ---------------- */
  function el(id) { return document.getElementById(id); }

  function num(v) {
    if (v === '' || v === null || v === undefined) return null;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isNaN(n) ? null : n;
  }

  function won(n) {
    n = Math.round(n || 0);
    return n.toLocaleString('ko-KR') + '원';
  }

  function wonShort(n) {
    n = Math.round(n || 0);
    var a = Math.abs(n);
    var sign = n < 0 ? '-' : '';
    if (a >= 100000000) {
      var eok = a / 100000000;
      return sign + trim(eok) + '억';
    }
    if (a >= 10000) {
      var man = a / 10000;
      return sign + trim(man) + '만';
    }
    return sign + a.toLocaleString('ko-KR');
  }
  function trim(v) {
    return (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------- 값 읽기 ---------------- */
  function readForm(mode) {
    var form = document.querySelector('.mode-form[data-mode="' + mode + '"]');
    var data = {};
    form.querySelectorAll('[data-key]').forEach(function (inp) {
      var key = inp.getAttribute('data-key');
      var optional = inp.getAttribute('data-optional') === 'true';
      var raw = inp.value;
      if (inp.tagName === 'SELECT') {
        if (key === 'industry') { data.industry = raw; return; }
        data[key] = Number(raw);
        return;
      }
      var v = num(raw);
      if (optional && (raw === '' || v === null)) { data[key] = null; return; }
      data[key] = v;
    });
    if (data.industry && INDUSTRY[data.industry]) {
      data.rate1 = INDUSTRY[data.industry].r1;
      data.rate2 = INDUSTRY[data.industry].r2;
    } else {
      data.rate1 = INDUSTRY.sw.r1; data.rate2 = INDUSTRY.sw.r2;
    }
    return data;
  }

  function toState(mode) {
    var d = readForm(mode);
    var s = { mode: mode };
    Object.keys(d).forEach(function (k) { s[k] = d[k]; });
    // 만원 → 원 변환
    ['gross', 'income', 'side', 'pension', 'noran', 'credit', 'debit', 'rent',
      'prepaid', 'insurance', 'medical', 'education', 'donation', 'market', 'social']
      .forEach(function (k) {
        if (s[k] !== null && s[k] !== undefined) s[k] = s[k] * MAN;
      });
    return s;
  }

  /* ---------------- 렌더 ---------------- */
  function render() {
    var mode = state.mode;
    var s = toState(mode);
    var r = T.compute(s);
    var tips = T.buildTips(s);

    renderHeadline(r, s);
    renderMini(r, s);
    renderTips(tips);
    renderBreakdown(r, s);
  }

  function renderHeadline(r, s) {
    var amountEl = el('resultAmount');
    var labelEl = el('resultLabel');
    var subEl = el('resultSub');
    amountEl.classList.remove('is-refund', 'is-pay');

    if (r.mode === 'employee') {
      if (r.diff === null) {
        labelEl.textContent = '2026년 예상 결정세액 (연)';
        amountEl.textContent = won(r.totalBurden);
        subEl.innerHTML = '지방소득세 포함. 회사에서 이미 뗀 소득세를 <a href="#calc">더 정확하게</a>에 넣으면 환급액까지 계산됩니다.';
      } else if (r.diff >= 0) {
        labelEl.textContent = '예상 환급액';
        amountEl.textContent = won(r.diff);
        amountEl.classList.add('is-refund');
        subEl.textContent = '지방소득세 포함 순액 · 결정세액 ' + won(r.totalBurden) + ' / 기납부 ' + won(r.withheld);
      } else {
        labelEl.textContent = '예상 추가 납부액';
        amountEl.textContent = won(-r.diff);
        amountEl.classList.add('is-pay');
        subEl.textContent = '지방소득세 포함 순액 · 결정세액 ' + won(r.totalBurden) + ' / 기납부 ' + won(r.withheld);
      }
      return;
    }

    if (r.mode === 'freelancer') {
      if (r.diff >= 0) {
        labelEl.textContent = '5월 종합소득세 예상 환급액';
        amountEl.textContent = won(r.diff);
        amountEl.classList.add('is-refund');
      } else {
        labelEl.textContent = '5월 종합소득세 예상 추가 납부액';
        amountEl.textContent = won(-r.diff);
        amountEl.classList.add('is-pay');
      }
      subEl.textContent = '원천징수 3.3% ' + won(r.withheld.total) + ' · 결정세액 ' + won(r.totalBurden) +
        ' · 정산 시점 2027년 5월';
      return;
    }

    // N잡러
    if (r.prepaid > 0) {
      if (r.diff >= 0) {
        labelEl.textContent = '예상 환급액 (합산 정산)';
        amountEl.textContent = won(r.diff);
        amountEl.classList.add('is-refund');
      } else {
        labelEl.textContent = '예상 추가 납부액 (합산 정산)';
        amountEl.textContent = won(-r.diff);
        amountEl.classList.add('is-pay');
      }
      subEl.textContent = '부업 원천징수 ' + won(r.withheld.total) + ' + 직장 기납부 ' + won(r.prepaid) +
        ' · 결정세액 ' + won(r.totalBurden);
    } else {
      labelEl.textContent = '2026년 예상 결정세액 (연)';
      amountEl.textContent = won(r.totalBurden);
      subEl.textContent = '부업 ' + wonShort(r.side) + '에서 뗀 3.3%(' + won(r.withheld.total) +
        ')는 5월에 정산됩니다. 직장에서 뗀 소득세를 넣으면 환급액까지 계산됩니다.';
    }
  }

  function renderMini(r, s) {
    var grid = el('miniGrid');
    var rows = [];
    if (r.mode === 'employee') {
      rows = [
        ['과세표준', wonShort(r.taxBase)],
        ['산출세액', wonShort(r.computedTax)],
        ['총부담(지방세 포함)', wonShort(r.totalBurden)]
      ];
    } else if (r.mode === 'freelancer') {
      rows = [
        ['필요경비(' + Math.round(r.expenseRate * 100) + '%)', wonShort(r.expense)],
        ['사업소득금액', wonShort(r.businessIncome)],
        ['총부담(지방세 포함)', wonShort(r.totalBurden)]
      ];
    } else {
      rows = [
        ['합산 소득금액', wonShort(r.totalIncome)],
        ['부업이 만든 세금', wonShort(r.extraFromSide)],
        ['총부담(지방세 포함)', wonShort(r.totalBurden)]
      ];
    }
    grid.innerHTML = rows.map(function (row) {
      return '<div class="mini"><dt>' + esc(row[0]) + '</dt><dd>' + esc(row[1]) + '</dd></div>';
    }).join('');
  }

  function renderTips(tips) {
    var list = el('tipList');
    if (!tips.length) {
      list.innerHTML = '<li class="tip" style="padding-left:14px"><p class="tip-title">지금은 추가 절세 여지가 크지 않아요</p>' +
        '<p class="tip-body">아래 ‘12월에 해두면 1월이 편한 일’ 체크리스트를 확인해 보세요.</p></li>';
      return;
    }
    list.innerHTML = tips.slice(0, 3).map(function (t) {
      return '<li class="tip">' +
        '<div class="tip-top"><p class="tip-title">' + esc(t.title) + '</p>' +
        '<span class="tip-amount">' + esc(t.amountLabel) + '</span></div>' +
        '<p class="tip-body">' + esc(t.body) + '</p>' +
        (t.deadline ? '<span class="tip-deadline">' + esc(t.deadline) + '</span>' : '') +
        '</li>';
    }).join('');
  }

  function row(label, value, cls) {
    return '<div class="bd-row ' + (cls || '') + '"><span>' + esc(label) + '</span><span>' +
      esc(typeof value === 'number' ? won(value) : value) + '</span></div>';
  }

  function group(title, rows) {
    return '<div class="bd-group"><h3>' + esc(title) + '</h3>' + rows.join('') + '</div>';
  }

  function neg(label, value) {
    return '<div class="bd-row"><span>' + esc(label) + '</span><span class="neg">-' +
      esc(won(value)) + '</span></div>';
  }

  function renderBreakdown(r, s) {
    var body = el('breakdownBody');
    var out = [];

    if (r.mode === 'employee' || r.mode === 'njob') {
      var incomeRows = [row('총급여', r.gross), neg('근로소득공제', r.laborDeduction)];
      if (r.mode === 'njob') {
        incomeRows.push(row('부업 수입금액', r.side));
        incomeRows.push(neg('필요경비(' + Math.round((r.expense / (r.side || 1)) * 100) + '%)', r.expense));
        incomeRows.push(row('사업소득금액', r.sideIncome));
        incomeRows.push(row('종합소득금액', r.totalIncome, 'is-total'));
      } else {
        incomeRows.push(row('근로소득금액', r.laborIncome, 'is-total'));
      }
      out.push(group('1. 소득', incomeRows));

      var dedRows = [neg('기본공제 (1인당 150만원 × ' + r.people + '명)', r.basic)];
      if (r.socialPension) {
        dedRows.push(neg('국민연금보험료 (본인부담' + (r.socialEstimated ? ' 추정' : '') + ')', r.socialPension));
      }
      if (r.socialHealthUsed) {
        dedRows.push(neg('건강·장기요양·고용보험료 (특별소득공제)', r.socialHealthUsed));
      } else if (r.credits.standard) {
        dedRows.push(row('건강보험료 공제 대신 표준세액공제 적용', '→ 세액공제로 반영', ''));
      }
      dedRows.push(neg('신용카드 등 소득공제', r.card.amount));
      if (r.noran) dedRows.push(neg('노란우산공제', r.noran));
      dedRows.push(row('과세표준', r.taxBase, 'is-total'));
      out.push(group('2. 소득공제', dedRows));

      var taxRows = [
        row('산출세액 (한계세율 ' + Math.round(r.marginalRate * 100) + '%)', r.computedTax)
      ];
      if (r.credits.wage) taxRows.push(neg('근로소득세액공제', r.credits.wage));
      if (r.credits.child) taxRows.push(neg('자녀세액공제', r.credits.child));
      if (r.credits.pension) taxRows.push(neg('연금계좌 세액공제 (' + wonShort(r.credits.pensionEligible) + ' × ' + Math.round(r.credits.pensionRate * 100) + '%)', r.credits.pension));
      if (r.credits.insurance) taxRows.push(neg('보장성보험료 세액공제', r.credits.insurance));
      if (r.credits.medical) taxRows.push(neg('의료비 세액공제', r.credits.medical));
      if (r.credits.education) taxRows.push(neg('교육비 세액공제', r.credits.education));
      if (r.credits.donation) taxRows.push(neg('기부금 세액공제', r.credits.donation));
      if (r.credits.rent) taxRows.push(neg('월세 세액공제', r.credits.rent));
      if (r.credits.standard) taxRows.push(neg('표준세액공제', r.credits.standard));
      taxRows.push(row('결정세액', r.determined, 'is-total'));
      taxRows.push(row('개인지방소득세 (10%)', r.localTax));
      taxRows.push(row('총 부담', r.totalBurden, 'is-total'));
      out.push(group('3. 세액', taxRows));

      if (r.withheld !== null && r.withheld !== undefined) {
        var w = [row('기납부 세액', r.withheld)];
        w.push(r.diff >= 0 ? row('환급 예상', r.diff, 'is-total') : row('추가 납부 예상', -r.diff, 'is-total'));
        out.push(group('4. 정산', w));
      }
    } else {
      out.push(group('1. 사업소득', [
        row('수입금액 (3.3% 전)', r.income),
        neg('필요경비 (' + Math.round(r.expenseRate * 100) + '%, 단순경비율)', r.expense),
        row('사업소득금액', r.businessIncome, 'is-total')
      ]));

      var d2 = [neg('기본공제 (1인당 150만원 × ' + r.people + '명)', r.basic)];
      if (r.noran) d2.push(neg('노란우산공제 (한도 ' + wonShort(r.noranCap) + ')', r.noran));
      if (r.socialUsed) d2.push(neg('국민연금·건강보험료', r.socialUsed));
      d2.push(row('과세표준', r.taxBase, 'is-total'));
      out.push(group('2. 소득공제', d2));

      var t2 = [row('산출세액 (한계세율 ' + Math.round(r.marginalRate * 100) + '%)', r.computedTax)];
      if (r.credits.pension) t2.push(neg('연금계좌 세액공제 (' + Math.round(r.credits.pensionRate * 100) + '%)', r.credits.pension));
      if (r.credits.child) t2.push(neg('자녀세액공제', r.credits.child));
      t2.push(neg('표준세액공제', r.credits.standard));
      t2.push(row('결정세액', r.determined, 'is-total'));
      t2.push(row('개인지방소득세 (10%)', r.localTax));
      t2.push(row('총 부담', r.totalBurden, 'is-total'));
      out.push(group('3. 세액', t2));

      out.push(group('4. 정산 (2027년 5월)', [
        row('원천징수 소득세 3%', r.withheld.incomeTax),
        row('원천징수 지방소득세 0.3%', r.withheld.localTax),
        row('기납부 합계', r.withheld.total),
        r.diff >= 0 ? row('환급 예상', r.diff, 'is-total') : row('추가 납부 예상', -r.diff, 'is-total')
      ]));
    }

    body.innerHTML = out.join('');
  }

  /* ---------------- 모드 전환 ---------------- */
  function setMode(mode, push) {
    state.mode = mode;
    document.querySelectorAll('.tab').forEach(function (b) {
      var on = b.getAttribute('data-mode') === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.mode-form').forEach(function (f) {
      f.classList.toggle('is-hidden', f.getAttribute('data-mode') !== mode);
    });
    el('tabHint').textContent = HINTS[mode];
    if (push && history.replaceState) {
      history.replaceState(null, '', mode === 'employee' ? location.pathname : '?mode=' + mode);
    }
    render();
  }

  /* ---------------- 초기화 ---------------- */
  var defaults = {};
  function captureDefaults() {
    document.querySelectorAll('.mode-form').forEach(function (form) {
      var mode = form.getAttribute('data-mode');
      defaults[mode] = {};
      form.querySelectorAll('[data-key]').forEach(function (inp) {
        defaults[mode][inp.getAttribute('data-key')] = inp.value;
      });
    });
  }
  function resetForm() {
    var mode = state.mode;
    var form = document.querySelector('.mode-form[data-mode="' + mode + '"]');
    form.querySelectorAll('[data-key]').forEach(function (inp) {
      var k = inp.getAttribute('data-key');
      if (defaults[mode][k] !== undefined) inp.value = defaults[mode][k];
    });
    render();
  }

  /* ---------------- 이벤트 ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    captureDefaults();

    document.querySelectorAll('.tab').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode'), true); });
    });

    document.querySelectorAll('.mode-form').forEach(function (form) {
      form.addEventListener('input', render);
      form.addEventListener('change', render);
      form.addEventListener('submit', function (e) { e.preventDefault(); });
      // Enter로 폼 제출되지 않도록
      form.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); render(); }
      });
    });

    el('resetBtn').addEventListener('click', resetForm);

    var m = new URLSearchParams(location.search).get('mode');
    if (m && ['employee', 'freelancer', 'njob'].indexOf(m) >= 0) setMode(m, false);
    else setMode('employee', false);
  });
})();
