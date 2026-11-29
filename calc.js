/* ===========================================================
   2026년 귀속 절세 계산 엔진
   - 소득세법 제47조(근로소득공제), 제55조(세율), 제59조(근로소득세액공제),
     제59조의2(자녀세액공제), 제59조의3(연금계좌), 제59조의4(표준세액공제),
     조세특례제한법 제86조의3(노란우산), 제95조의2(월세), 제126조의2(신용카드)
   - 모든 금액 단위는 '원'
   =========================================================== */
(function (global) {
  'use strict';

  var MAN = 10000;

  /* ---------- 종합소득세 기본세율 (2026년 귀속, 소득세법 §55) ---------- */
  var BRACKETS = [
    { upTo: 14000000, rate: 0.06, prog: 0 },
    { upTo: 50000000, rate: 0.15, prog: 1260000 },
    { upTo: 88000000, rate: 0.24, prog: 5760000 },
    { upTo: 150000000, rate: 0.35, prog: 15440000 },
    { upTo: 300000000, rate: 0.38, prog: 19940000 },
    { upTo: 500000000, rate: 0.40, prog: 25940000 },
    { upTo: 1000000000, rate: 0.42, prog: 35940000 },
    { upTo: Infinity, rate: 0.45, prog: 65940000 }
  ];

  function taxOnBase(base) {
    if (!(base > 0)) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i].upTo) {
        return Math.max(0, Math.floor(base * BRACKETS[i].rate - BRACKETS[i].prog));
      }
    }
    return 0;
  }

  function marginalRate(base) {
    for (var i = 0; i < BRACKETS.length; i++) {
      if (base <= BRACKETS[i].upTo) return BRACKETS[i].rate;
    }
    return 0.45;
  }

  /* ---------- 근로소득공제 (소득세법 §47, 한도 2,000만원) ---------- */
  function laborDeduction(gross) {
    var d;
    if (gross <= 5000000) d = gross * 0.7;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.4;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.floor(Math.min(d, 20000000, gross));
  }

  /* ---------- 근로소득세액공제 (소득세법 §59) ---------- */
  function wageIncomeCredit(computed) {
    return computed <= 1300000 ? computed * 0.55 : 715000 + (computed - 1300000) * 0.3;
  }
  function wageCreditLimit(gross) {
    if (gross <= 33000000) return 740000;
    if (gross <= 70000000) return Math.max(660000, 740000 - (gross - 33000000) * 0.008);
    if (gross <= 120000000) return Math.max(500000, 660000 - (gross - 70000000) * 0.5);
    return Math.max(200000, 500000 - (gross - 120000000) * 0.5);
  }
  function wageCredit(computed, gross) {
    return Math.floor(Math.min(wageIncomeCredit(computed), wageCreditLimit(gross)));
  }

  /* ---------- 자녀세액공제 (소득세법 §59의2 / 2026년 귀속 대상 나이 9세 이상) ---------- */
  function childCredit(n) {
    n = Math.max(0, Math.floor(n || 0));
    if (n === 0) return 0;
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 550000 + (n - 2) * 400000;
  }

  /* ---------- 연금계좌 세액공제 (한도 900만원, 총급여 5,500만 기준 15%/12%) ---------- */
  function pensionCredit(paid, incomeForRate) {
    var eligible = Math.min(Math.max(0, paid || 0), 9000000);
    var rate = incomeForRate <= 55000000 ? 0.15 : 0.12;
    return { eligible: Math.floor(eligible), rate: rate, credit: Math.floor(eligible * rate) };
  }

  /* ---------- 신용카드 등 소득공제 (조특법 §126의2, 2026년 자녀 가산 반영) ---------- */
  function cardBaseCap(gross, children) {
    var bonus = children >= 2 ? 1000000 : children === 1 ? 500000 : 0;
    return (gross <= 70000000 ? 3000000 : 2500000) + bonus;
  }
  function cardDeduction(o) {
    var gross = o.gross || 0;
    var credit = o.credit || 0;
    var debit = o.debit || 0;
    var market = o.market || 0;   // 전통시장 + 대중교통
    var threshold = gross * 0.25;
    var rem = threshold;
    var creditCounted = Math.min(credit, rem); rem -= creditCounted;
    var creditOver = credit - creditCounted;
    var debitCounted = Math.min(debit, rem); rem -= debitCounted;
    var debitOver = debit - debitCounted;
    var generalRaw = creditOver * 0.15 + debitOver * 0.30;
    var general = Math.min(generalRaw, cardBaseCap(gross, o.children || 0));
    var extraCap = gross <= 70000000 ? 3000000 : 2000000;
    var extra = Math.min(market * 0.40, extraCap);
    var spending = credit + debit + market;
    var overThreshold = Math.max(0, spending - threshold);
    return {
      amount: Math.floor(general + extra),
      general: Math.floor(general),
      extra: Math.floor(extra),
      threshold: Math.floor(threshold),
      spending: Math.floor(spending),
      overThreshold: Math.floor(overThreshold),
      shortfall: Math.max(0, Math.floor(threshold - spending)),
      capHeadroom: Math.max(0, Math.floor(cardBaseCap(gross, o.children || 0) - generalRaw))
    };
  }

  /* ---------- 노란우산공제 소득공제 한도 (조특법 §86의3) ---------- */
  function noranLimit(businessIncome) {
    if (businessIncome <= 40000000) return 6000000;
    if (businessIncome <= 60000000) return 5000000;
    if (businessIncome <= 100000000) return 4000000;
    return 2000000;
  }

  /* ---------- 4대보험 본인부담 추정 (2026년 요율) ---------- */
  function estimateSocial(gross) {
    var monthly = gross / 12;
    var npBase = Math.min(Math.max(monthly, 410000), 6590000);
    var np = npBase * 0.0475 * 12;              // 국민연금 9.5% 중 근로자 4.75%
    var hi = monthly * 0.0719 * 0.5 * 12;        // 건강보험 7.19% 중 근로자 50%
    var ltc = hi * (0.9448 / 7.19);              // 장기요양 (건강보험료 × 13.14%)
    var ei = monthly * 0.009 * 12;               // 고용보험 근로자 0.9%
    return Math.round(np + hi + ltc + ei);
  }

  /* ---------- 필요경비 (인적용역 940*** 단순경비율, 4,000만원 초과분은 초과율) ---------- */
  function expenseByRate(income, r1, r2) {
    var first = Math.min(income, 40000000) * r1;
    var over = Math.max(0, income - 40000000) * (r2 == null ? r1 : r2);
    return Math.floor(first + over);
  }

  /* ---------- 원천징수 3.3% (소득세 3% + 지방소득세 0.3%, 10원 미만 절사) ---------- */
  function withheld33(income) {
    var incomeTax = Math.floor((income * 0.03) / 10) * 10;
    var localTax = Math.floor((income * 0.003) / 10) * 10;
    return { incomeTax: incomeTax, localTax: localTax, total: incomeTax + localTax };
  }

  /* ---------- 소득공제 종합한도 (2,500만원: 카드·노란우산 등) ---------- */
  function capDeductions(items) {
    var total = 0;
    items.forEach(function (v) { total += v; });
    if (total <= 25000000) return { total: total, excess: 0 };
    return { total: 25000000, excess: total - 25000000 };
  }

  /* =========================================================
     직장인 (근로소득 연말정산)
     ========================================================= */
  function computeEmployee(s) {
    var gross = s.gross || 0;
    var children = s.children || 0;
    var people = Math.max(1, s.family || 1);
    var labor = laborDeduction(gross);
    var laborIncome = gross - labor;

    var basic = 1500000 * people;
    var social = (s.social === null || s.social === undefined) ? estimateSocial(gross) : s.social;
    social = Math.max(0, social);
    var card = cardDeduction({ gross: gross, credit: s.credit, debit: s.debit, market: s.market, children: children });

    var capped = capDeductions([card.amount]);
    var deductions = basic + social + capped.total;
    var base = Math.max(0, laborIncome - deductions);
    var computed = taxOnBase(base);

    var pen = pensionCredit(s.pension, gross);
    var insurance = Math.floor(Math.min(Math.max(0, s.insurance || 0), 1000000) * 0.12);
    var medicalRaw = Math.max(0, (s.medical || 0) - gross * 0.03);
    var medical = Math.floor(Math.min(medicalRaw, 7000000) * 0.15);
    var education = Math.floor(Math.min(Math.max(0, s.education || 0), 3000000 * Math.max(1, children)) * 0.15);
    var donation = Math.floor(
      Math.min(Math.max(0, s.donation || 0), 10000000) * 0.15 +
      Math.max(0, (s.donation || 0) - 10000000) * 0.30
    );
    var rentRate = gross <= 55000000 ? 0.17 : (gross <= 80000000 ? 0.15 : 0);
    var rent = Math.floor(Math.min(Math.max(0, s.rent || 0), 10000000) * rentRate);

    var wage = wageCredit(computed, gross);
    var child = childCredit(children);
    var special = insurance + medical + education + donation + rent;
    var standard = special < 130000 ? 130000 : 0;

    var credits = wage + child + pen.credit + special + standard;
    var determined = Math.max(0, computed - credits);
    var localTax = Math.floor(determined * 0.1);
    var totalBurden = determined + localTax;

    var withheldTotal = s.prepaid ? Math.floor(s.prepaid * 1.1) : null;
    var diff = withheldTotal === null ? null : withheldTotal - totalBurden;

    return {
      mode: 'employee',
      gross: gross,
      laborDeduction: labor,
      laborIncome: laborIncome,
      people: people,
      basic: basic,
      social: social,
      socialEstimated: (s.social === null || s.social === undefined),
      card: card,
      deductions: deductions,
      taxBase: base,
      computedTax: computed,
      marginalRate: marginalRate(base),
      credits: {
        wage: wage, child: child, pension: pen.credit, pensionEligible: pen.eligible, pensionRate: pen.rate,
        insurance: insurance, medical: medical, education: education, donation: donation, rent: rent,
        standard: standard, special: special, total: credits
      },
      determined: determined,
      localTax: localTax,
      totalBurden: totalBurden,
      withheld: withheldTotal,
      diff: diff,
      rentRate: rentRate,
      childCount: children
    };
  }

  /* =========================================================
     프리랜서 (사업소득 3.3%)
     ========================================================= */
  function computeFreelancer(s) {
    var income = s.income || 0;
    var children = s.children || 0;
    var people = Math.max(1, s.family || 1);
    var expense = expenseByRate(income, s.rate1, s.rate2);
    var businessIncome = Math.max(0, income - expense);

    var basic = 1500000 * people;
    var noranPaid = Math.max(0, s.noran || 0);
    var noranCap = noranLimit(businessIncome);
    var noran = Math.min(noranPaid, noranCap);
    var social = Math.max(0, s.social || 0);

    var capped = capDeductions([noran]);
    var deductions = basic + social + capped.total;
    var base = Math.max(0, businessIncome - deductions);
    var computed = taxOnBase(base);

    var pen = pensionCredit(s.pension, businessIncome);
    var child = childCredit(children);
    var standard = 70000;
    var credits = pen.credit + child + standard;
    var determined = Math.max(0, computed - credits);
    var localTax = Math.floor(determined * 0.1);

    var wh = withheld33(income);
    var totalBurden = determined + localTax;
    var diff = wh.total - totalBurden;

    return {
      mode: 'freelancer',
      income: income,
      expense: expense,
      expenseRate: income > 0 ? expense / income : 0,
      businessIncome: businessIncome,
      people: people,
      basic: basic,
      noran: noran, noranCap: noranCap, noranPaid: noranPaid,
      social: social,
      deductions: deductions,
      taxBase: base,
      computedTax: computed,
      marginalRate: marginalRate(base),
      credits: {
        pension: pen.credit, pensionEligible: pen.eligible, pensionRate: pen.rate,
        child: child, standard: standard, total: credits
      },
      determined: determined,
      localTax: localTax,
      totalBurden: totalBurden,
      withheld: wh,
      diff: diff,
      childCount: children
    };
  }

  /* =========================================================
     N잡러 (근로소득 + 사업소득 합산)
     ========================================================= */
  function computeNjob(s) {
    var gross = s.gross || 0;
    var side = s.side || 0;
    var children = s.children || 0;
    var people = Math.max(1, s.family || 1);

    var labor = laborDeduction(gross);
    var laborIncome = gross - labor;
    var expense = expenseByRate(side, s.rate1, s.rate2);
    var sideIncome = Math.max(0, side - expense);
    var totalIncome = laborIncome + sideIncome;

    var basic = 1500000 * people;
    var social = (s.social === null || s.social === undefined) ? estimateSocial(gross) : Math.max(0, s.social);
    var card = cardDeduction({ gross: gross, credit: s.credit, debit: s.debit, market: s.market, children: children });
    var noran = Math.min(Math.max(0, s.noran || 0), noranLimit(sideIncome));

    var capped = capDeductions([card.amount, noran]);
    var deductions = basic + social + capped.total;
    var base = Math.max(0, totalIncome - deductions);
    var computed = taxOnBase(base);

    var laborShare = totalIncome > 0 ? laborIncome / totalIncome : 0;
    var wage = wageCredit(computed * laborShare, gross);
    var child = childCredit(children);
    var pen = pensionCredit(s.pension, gross);
    var credits = wage + child + pen.credit;
    var determined = Math.max(0, computed - credits);
    var localTax = Math.floor(determined * 0.1);
    var totalBurden = determined + localTax;

    var wh33 = withheld33(side);
    var prepaid = s.prepaid ? Math.floor(s.prepaid * 1.1) : 0;
    var withheldTotal = wh33.total + prepaid;
    var diff = withheldTotal - totalBurden;

    // 부업이 만든 추가 세금: 부업 없는 경우와 비교
    var only = computeEmployee({
      gross: gross, family: people, children: children, pension: s.pension || 0,
      credit: s.credit, debit: s.debit, market: s.market, rent: 0,
      social: s.social, prepaid: null
    });

    return {
      mode: 'njob',
      gross: gross, laborDeduction: labor, laborIncome: laborIncome,
      side: side, expense: expense, sideIncome: sideIncome,
      totalIncome: totalIncome,
      people: people, basic: basic, social: social,
      socialEstimated: (s.social === null || s.social === undefined),
      card: card, noran: noran, noranCap: noranLimit(sideIncome),
      deductions: deductions, taxBase: base,
      computedTax: computed, marginalRate: marginalRate(base),
      credits: {
        wage: wage, child: child, pension: pen.credit, pensionEligible: pen.eligible, pensionRate: pen.rate,
        total: credits
      },
      determined: determined, localTax: localTax, totalBurden: totalBurden,
      withheld: wh33, withheldTotal: withheldTotal, prepaid: prepaid, diff: diff,
      extraFromSide: Math.max(0, totalBurden - only.totalBurden),
      childCount: children
    };
  }

  function compute(state) {
    if (state.mode === 'freelancer') return computeFreelancer(state);
    if (state.mode === 'njob') return computeNjob(state);
    return computeEmployee(state);
  }

  /* =========================================================
     절세 포인트 (시나리오를 다시 계산해 '실제 줄어드는 세금'으로 산출)
     ========================================================= */
  function totalOf(state) {
    var r = compute(state);
    return r.totalBurden;
  }

  function buildTips(state) {
    var base = compute(state);
    var before = base.totalBurden;
    var tips = [];

    function add(o) {
      if (o.amount > 0) tips.push(o);
    }

    // 1) 연금저축·IRP 남은 한도
    var paid = Math.max(0, state.pension || 0);
    var remain = Math.max(0, 9000000 - paid);
    if (remain > 0) {
      var s2 = Object.assign({}, state, { pension: paid + remain });
      var after = totalOf(s2);
      var saved = before - after;
      if (saved > 0) {
        add({
          key: 'pension',
          title: '연금저축·IRP ' + wonShort(remain) + ' 더 넣기',
          amount: saved,
          amountLabel: '세금 약 ' + won(saved) + ' 감소',
          body: '세액공제 한도 900만원 중 ' + wonShort(remain) + '이 비어 있어요. 총급여 ' +
            manwon(5500) + ' 기준 ' + (base.credits.pensionRate === 0.15 ? '15%' : '12%') +
            '(지방소득세 포함 ' + (base.credits.pensionRate === 0.15 ? '16.5%' : '13.2%') +
            ')를 돌려받는 구조라, 넣는 순간 세금이 줄어듭니다. 12월 31일 납입분까지 2026년 귀속입니다.',
          deadline: '12월 31일까지 납입'
        });
      }
    }

    // 2) 노란우산 (사업소득)
    if (base.mode !== 'employee') {
      var bIncome = base.mode === 'freelancer' ? base.businessIncome : base.sideIncome;
      var cap = noranLimit(bIncome);
      var paidN = Math.max(0, state.noran || 0);
      var remainN = Math.max(0, cap - paidN);
      if (remainN > 0 && bIncome > 0) {
        var s3 = Object.assign({}, state, { noran: paidN + remainN });
        var savedN = before - totalOf(s3);
        if (savedN > 0) {
          add({
            key: 'noran',
            title: '노란우산공제 ' + wonShort(remainN) + ' 추가 납입',
            amount: savedN,
            amountLabel: '세금 약 ' + won(savedN) + ' 감소',
            body: '사업소득금액 ' + wonShort(bIncome) + ' 구간의 소득공제 한도는 ' + wonShort(cap) +
              '이고 지금 ' + wonShort(paidN) + '을 넣었어요. 소득공제라서 내 세율(' +
              Math.round(base.marginalRate * 100) + '%)만큼 세금이 줄고, 폐업·노후 때 목돈으로 돌아옵니다.',
            deadline: '12월 31일까지 납입'
          });
        }
      }
    }

    // 3) 신용카드 문턱/한도
    if (base.mode !== 'freelancer') {
      var c = base.card;
      if (c.shortfall > 0) {
        var need = c.shortfall;
        var s4 = Object.assign({}, state, { debit: (state.debit || 0) + need + 1000000 });
        var savedC = before - totalOf(s4);
        add({
          key: 'card',
          title: '카드 사용액이 공제 문턱에 ' + wonShort(need) + ' 모자라요',
          amount: savedC,
          amountLabel: savedC > 0 ? '체크카드 100만원 추가 시 약 ' + won(savedC) + ' 감소' : '문턱 미달',
          body: '신용카드 등 소득공제는 총급여의 25%(' + wonShort(c.threshold) + ')를 넘게 쓴 금액부터 적용돼요. ' +
            '지금까지 ' + wonShort(c.spending) + '을 썼으니, 남은 기간 체크카드·현금영수증(공제율 30%)으로 채우면 그다음부터 바로 공제가 시작됩니다.',
          deadline: '12월 31일 사용분까지'
        });
      } else if (c.capHeadroom > 100000) {
        var s5 = Object.assign({}, state, { debit: (state.debit || 0) + 1000000 });
        var savedC2 = before - totalOf(s5);
        add({
          key: 'card',
          title: '카드 공제 한도가 ' + wonShort(c.capHeadroom) + ' 남았어요',
          amount: savedC2,
          amountLabel: savedC2 > 0 ? '체크카드 100만원 추가 시 약 ' + won(savedC2) + ' 감소' : '한도 여유',
          body: '지금 공제액은 ' + wonShort(c.amount) + '. 남은 한도 안에서 체크카드·현금영수증(30%)을 쓰면 신용카드(15%)의 두 배로 공제됩니다.',
          deadline: '12월 31일 사용분까지'
        });
      }
    }

    // 4) 월세 세액공제
    if (base.mode === 'employee' && (state.rent || 0) === 0 && base.rentRate > 0) {
      var rentAssumed = 600000 * 12;
      var s6 = Object.assign({}, state, { rent: rentAssumed });
      var savedR = before - totalOf(s6);
      add({
        key: 'rent',
        title: '월세 세액공제를 아직 안 넣었어요',
        amount: savedR,
        amountLabel: '월세 60만원 기준 약 ' + won(savedR) + ' 감소',
        body: '무주택 세대주(요건 충족 시 세대원)라면 연 1,000만원까지 월세의 ' +
          Math.round(base.rentRate * 100) + '%를 세액공제받아요. 2026년부터는 다른 시·군·구에 사는 배우자도 추가 공제됩니다.',
        deadline: '회사 연말정산 제출 시'
      });
    }

    // 5) 부양가족
    if (base.mode !== 'freelancer' && (state.family || 1) <= 1 && (state.income || 0) === 0) {
      var s7 = Object.assign({}, state, { family: 2 });
      var savedF = before - totalOf(s7);
      add({
        key: 'family',
        title: '부양가족 기본공제 1명 추가 (150만원)',
        amount: savedF,
        amountLabel: '세금 약 ' + won(savedF) + ' 감소',
        body: '60세 이상 부모님, 소득 요건을 충족하는 배우자·자녀는 1인당 150만원 기본공제 대상이에요. ' +
          '지금은 본인 1명만 반영돼 있습니다.',
        deadline: '회사 연말정산 제출 시'
      });
    }

    // 6) 고향사랑기부금 (직장인·프리랜서 공통 아이디어)
    if (base.determined > 0) {
      var s8 = Object.assign({}, state, { donation: (state.donation || 0) + 100000 });
      var savedD = before - totalOf(s8);
      if (savedD > 0) {
        add({
          key: 'donation',
          title: '고향사랑기부 10만원 (세금보다 혜택이 큼)',
          amount: savedD,
          amountLabel: '세금 약 ' + won(savedD) + ' 감소 + 답례품',
          body: '10만원 이하는 기부금액의 100/110을 세액공제해요. 10만원을 내면 세금이 거의 그대로 줄어 실질 부담이 0에 가깝고, 지자체 답례품이 따로 옵니다(연말정산 반영은 12월 31일 기부분까지).',
          deadline: '12월 31일까지 기부'
        });
      }
    }

    // 7) 프리랜서: 장부·경비 점검
    if (base.mode === 'freelancer' && base.income > 0) {
      var potential = base.businessIncome * 0.08;
      add({
        key: 'ledger',
        title: '경비율 대신 장부신고가 유리한지 점검',
        amount: 0,
        amountLabel: '최대 ' + wonShort(potential) + ' 규모',
        body: '단순경비율은 업종 평균 경비를 인정하는 방식이라, 실제 경비(외주·장비·통신·차량·임차료)가 그보다 많으면 장부신고가 유리해요. 적격증빙(세금계산서·카드·현금영수증)을 모아 두면 5월 신고에서 경비로 인정됩니다.',
        deadline: '5월 신고 전'
      });
    }

    // 8) N잡러: 3.3% 환급 안내
    if (base.mode === 'njob' && base.side > 0) {
      add({
        key: 'refund33',
        title: '부업 3.3%는 미리 낸 세금 — 5월에 정산',
        amount: 0,
        amountLabel: '원천징수 ' + wonShort(base.withheld.total),
        body: '부업 수입 ' + wonShort(base.side) + '에서 이미 ' + wonShort(base.withheld.total) +
          '이 떼였습니다. 5월 종합소득세 신고에서 본세와 비교해 남으면 환급, 모자라면 추가 납부예요. 신고를 안 하면 환급도 없습니다.',
        deadline: '2027년 5월 31일까지'
      });
    }

    tips.sort(function (a, b) { return b.amount - a.amount; });
    return tips;
  }

  /* ---------- 표시용 헬퍼 ---------- */
  function won(n) {
    n = Math.round(n || 0);
    return n.toLocaleString('ko-KR') + '원';
  }
  function wonShort(n) {
    n = Math.round(n || 0);
    if (Math.abs(n) >= 100000000) {
      var eok = n / 100000000;
      return (Math.round(eok * 100) / 100).toString().replace(/\.?0+$/, '') + '억원';
    }
    if (Math.abs(n) >= 10000) {
      var man = n / 10000;
      return (Math.round(man * 10) / 10).toString().replace(/\.0$/, '') + '만원';
    }
    return n.toLocaleString('ko-KR') + '원';
  }
  function manwon(n) {
    return n.toLocaleString('ko-KR') + '만원';
  }

  global.TaxCalc = {
    compute: compute,
    buildTips: buildTips,
    taxOnBase: taxOnBase,
    laborDeduction: laborDeduction,
    wageCredit: wageCredit,
    childCredit: childCredit,
    cardDeduction: cardDeduction,
    noranLimit: noranLimit,
    estimateSocial: estimateSocial,
    withheld33: withheld33,
    expenseByRate: expenseByRate,
    won: won,
    wonShort: wonShort
  };
})(typeof window !== 'undefined' ? window : globalThis);
