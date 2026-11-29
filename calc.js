/* ===========================================================
   2026년 귀속 절세 계산 엔진
   - 소득세법 제47조(근로소득공제), 제55조(세율), 제59조(근로소득세액공제),
     제59조의2(자녀세액공제), 제59조의3(연금계좌), 제59조의4(표준세액공제),
     조세특례제한법 제86조의3(노란우산), 제95조의2(월세), 제126조의2(신용카드)
   - 금액 단위는 '원'
   =========================================================== */
(function (global) {
  'use strict';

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
    if (computed <= 0) return 0;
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

  /* ---------- 연금계좌 세액공제 (한도 900만원, 15%/12%) ---------- */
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
    var market = o.market || 0;   // 전통시장 + 대중교통 (문턱 계산에서 제외)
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
    return {
      amount: Math.floor(general + extra),
      general: Math.floor(general),
      extra: Math.floor(extra),
      threshold: Math.floor(threshold),
      spending: Math.floor(spending),
      shortfall: Math.max(0, Math.floor(threshold - (credit + debit))),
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

  /* ---------- 4대보험 본인부담 (2026년 요율) ---------- */
  function estimateSocialParts(gross) {
    var monthly = gross / 12;
    var npBase = Math.min(Math.max(monthly, 410000), 6590000);
    var pension = npBase * 0.0475 * 12;          // 국민연금 9.5% 중 근로자 4.75%
    var hi = monthly * 0.0719 * 0.5 * 12;        // 건강보험 7.19% 중 근로자 50%
    var ltc = hi * (0.9448 / 7.19);              // 장기요양 (건강보험료의 13.14%)
    var ei = monthly * 0.009 * 12;               // 고용보험 근로자 0.9%
    var health = hi + ltc + ei;
    return {
      pension: Math.round(pension),
      health: Math.round(health),
      total: Math.round(pension + health),
      estimated: true
    };
  }
  function estimateSocial(gross) { return estimateSocialParts(gross).total; }

  function socialParts(s, gross) {
    if (s.social !== null && s.social !== undefined && s.social !== '') {
      var est = estimateSocialParts(gross || 0);
      var total = Math.max(0, s.social);
      var sum = est.pension + est.health;
      var ratio = sum > 0 ? est.pension / sum : 0.5;
      return {
        pension: Math.round(total * ratio),
        health: Math.round(total * (1 - ratio)),
        total: total,
        estimated: false
      };
    }
    return estimateSocialParts(gross || 0);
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

  /* ---------- 소득공제 종합한도 (2,500만원) ---------- */
  function capDeductions(items) {
    var total = 0;
    items.forEach(function (v) { total += v; });
    if (total <= 25000000) return { total: total, excess: 0 };
    return { total: 25000000, excess: total - 25000000 };
  }

  /* =========================================================
     직장인 (근로소득 연말정산)
     - 건강·고용보험료(특별소득공제)와 표준세액공제는 함께 받을 수 없어
       두 경우를 모두 계산해 유리한 쪽을 씁니다(국세청 안내 방식).
     ========================================================= */
  function computeEmployee(s) {
    var gross = s.gross || 0;
    var children = s.children || 0;
    var people = Math.max(1, s.family || 1);
    var labor = laborDeduction(gross);
    var laborIncome = gross - labor;

    var basic = 1500000 * people;
    var sp = socialParts(s, gross);
    var card = cardDeduction({ gross: gross, credit: s.credit, debit: s.debit, market: s.market, children: children });
    var cap = capDeductions([card.amount]);
    var commonDed = basic + sp.pension + cap.total;

    var pen = pensionCredit(s.pension, gross);
    var insurance = Math.floor(Math.min(Math.max(0, s.insurance || 0), 1000000) * 0.12);
    var medical = Math.floor(Math.min(Math.max(0, (s.medical || 0) - gross * 0.03), 7000000) * 0.15);
    var education = Math.floor(Math.min(Math.max(0, s.education || 0), 3000000 * Math.max(1, children)) * 0.15);
    var donation = Math.floor(
      Math.min(Math.max(0, s.donation || 0), 10000000) * 0.15 +
      Math.max(0, (s.donation || 0) - 10000000) * 0.30
    );
    var rentRate = gross <= 55000000 ? 0.17 : (gross <= 80000000 ? 0.15 : 0);
    var rent = Math.floor(Math.min(Math.max(0, s.rent || 0), 10000000) * rentRate);
    var special = insurance + medical + education + donation + rent;

    function scenario(useHealth, standard) {
      var deductions = commonDed + (useHealth ? sp.health : 0);
      var base = Math.max(0, laborIncome - deductions);
      var computed = taxOnBase(base);
      var child = childCredit(children);
      var wage = wageCredit(computed, gross);
      var credits = wage + child + pen.credit + special + standard;
      var determined = Math.max(0, computed - credits);
      var localTax = Math.floor(determined * 0.1);
      return {
        deductions: deductions, taxBase: base, computedTax: computed,
        wage: wage, child: child, standard: standard,
        credits: credits, determined: determined, localTax: localTax,
        totalBurden: determined + localTax
      };
    }

    var stdAmount = special < 130000 ? 130000 : 0;
    var optionA = scenario(true, 0);                    // 건강보험료 등 특별소득공제
    var optionB = scenario(false, stdAmount);           // 표준세액공제
    var useB = optionB.determined < optionA.determined;
    var r = useB ? optionB : optionA;

    var withheldTotal = (s.prepaid !== null && s.prepaid !== undefined)
      ? Math.floor(s.prepaid * 1.1) : null;

    return {
      mode: 'employee',
      gross: gross,
      laborDeduction: labor,
      laborIncome: laborIncome,
      people: people,
      basic: basic,
      social: sp.total,
      socialPension: sp.pension,
      socialHealthUsed: useB ? 0 : sp.health,
      socialEstimated: sp.estimated,
      usedStandard: useB,
      card: card,
      deductions: r.deductions,
      taxBase: r.taxBase,
      computedTax: r.computedTax,
      marginalRate: marginalRate(r.taxBase),
      credits: {
        wage: r.wage, child: r.child,
        pension: pen.credit, pensionEligible: pen.eligible, pensionRate: pen.rate,
        insurance: insurance, medical: medical, education: education, donation: donation, rent: rent,
        standard: r.standard, special: special, total: r.credits
      },
      determined: r.determined,
      localTax: r.localTax,
      totalBurden: r.totalBurden,
      withheld: withheldTotal,
      diff: withheldTotal === null ? null : withheldTotal - r.totalBurden,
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
    var noranCap = noranLimit(businessIncome);
    var noran = Math.min(Math.max(0, s.noran || 0), noranCap);
    var social = Math.max(0, s.social || 0);
    var capped = capDeductions([noran]);
    var pen = pensionCredit(s.pension, businessIncome);
    var child = childCredit(children);

    function scenario(useSocial, standard) {
      var deductions = basic + capped.total + (useSocial ? social : 0);
      var base = Math.max(0, businessIncome - deductions);
      var computed = taxOnBase(base);
      var credits = pen.credit + child + standard;
      var determined = Math.max(0, computed - credits);
      var localTax = Math.floor(determined * 0.1);
      return {
        deductions: deductions, taxBase: base, computedTax: computed,
        standard: standard, credits: credits,
        determined: determined, localTax: localTax, totalBurden: determined + localTax
      };
    }

    var optionA = scenario(true, 0);       // 국민연금·건강보험료 소득공제
    var optionB = scenario(false, 70000);  // 표준세액공제 7만원
    var useB = social > 0 && optionB.determined < optionA.determined;
    var r = (social > 0) ? (useB ? optionB : optionA) : scenario(false, 70000);

    var wh = withheld33(income);
    return {
      mode: 'freelancer',
      income: income,
      expense: expense,
      expenseRate: income > 0 ? expense / income : 0,
      businessIncome: businessIncome,
      people: people,
      basic: basic,
      noran: noran, noranCap: noranCap, noranPaid: Math.max(0, s.noran || 0),
      social: social,
      socialUsed: useB ? 0 : social,
      deductions: r.deductions,
      taxBase: r.taxBase,
      computedTax: r.computedTax,
      marginalRate: marginalRate(r.taxBase),
      credits: {
        pension: pen.credit, pensionEligible: pen.eligible, pensionRate: pen.rate,
        child: child, standard: r.standard, total: r.credits
      },
      determined: r.determined,
      localTax: r.localTax,
      totalBurden: r.totalBurden,
      withheld: wh,
      diff: wh.total - r.totalBurden,
      childCount: children
    };
  }

  /* =========================================================
     N잡러 (근로소득 + 사업소득 합산과세)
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
    var sp = socialParts(s, gross);
    var card = cardDeduction({ gross: gross, credit: s.credit, debit: s.debit, market: s.market, children: children });
    var noran = Math.min(Math.max(0, s.noran || 0), noranLimit(sideIncome));
    var cap = capDeductions([card.amount, noran]);
    var commonDed = basic + sp.pension + cap.total;

    var pen = pensionCredit(s.pension, gross);
    var laborShare = totalIncome > 0 ? laborIncome / totalIncome : 0;

    function scenario(useHealth, standard) {
      var deductions = commonDed + (useHealth ? sp.health : 0);
      var base = Math.max(0, totalIncome - deductions);
      var computed = taxOnBase(base);
      var child = childCredit(children);
      var wage = wageCredit(computed * laborShare, gross);
      var credits = wage + child + pen.credit + standard;
      var determined = Math.max(0, computed - credits);
      var localTax = Math.floor(determined * 0.1);
      return {
        deductions: deductions, taxBase: base, computedTax: computed,
        wage: wage, child: child, standard: standard, credits: credits,
        determined: determined, localTax: localTax, totalBurden: determined + localTax
      };
    }

    var optionA = scenario(true, 0);
    var optionB = scenario(false, 130000);
    var useB = optionB.determined < optionA.determined;
    var r = useB ? optionB : optionA;

    var wh33 = withheld33(side);
    var prepaid = (s.prepaid !== null && s.prepaid !== undefined) ? Math.floor(s.prepaid * 1.1) : 0;
    var withheldTotal = wh33.total + prepaid;

    // 부업이 만든 추가 세금: 부업이 없을 때와 비교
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
      people: people, basic: basic,
      social: sp.total, socialPension: sp.pension, socialHealthUsed: useB ? 0 : sp.health,
      socialEstimated: sp.estimated, usedStandard: useB,
      card: card, noran: noran, noranCap: noranLimit(sideIncome),
      deductions: r.deductions, taxBase: r.taxBase,
      computedTax: r.computedTax, marginalRate: marginalRate(r.taxBase),
      credits: {
        wage: r.wage, child: r.child,
        pension: pen.credit, pensionEligible: pen.eligible, pensionRate: pen.rate,
        standard: r.standard, total: r.credits
      },
      determined: r.determined, localTax: r.localTax, totalBurden: r.totalBurden,
      withheld: wh33, withheldTotal: withheldTotal, prepaid: prepaid,
      diff: withheldTotal - r.totalBurden,
      extraFromSide: Math.max(0, r.totalBurden - only.totalBurden),
      onlyTotal: only.totalBurden,
      childCount: children
    };
  }

  function compute(state) {
    if (state.mode === 'freelancer') return computeFreelancer(state);
    if (state.mode === 'njob') return computeNjob(state);
    return computeEmployee(state);
  }

  /* =========================================================
     절세 포인트 — 시나리오를 다시 계산해 '실제 줄어드는 세금'으로 산출
     ========================================================= */
  function buildTips(state) {
    var base = compute(state);
    var before = base.totalBurden;
    var tips = [];

    function totalOf(st) { return compute(st).totalBurden; }
    function add(o) { if (o.amount > 0) tips.push(o); }

    /* 1) 연금저축·IRP 남은 한도 */
    var paid = Math.max(0, state.pension || 0);
    var remain = Math.max(0, 9000000 - paid);
    if (remain > 0) {
      var saved = before - totalOf(Object.assign({}, state, { pension: paid + remain }));
      if (saved > 0) {
        var rate = base.credits.pensionRate;
        add({
          key: 'pension',
          title: '연금저축·IRP ' + wonShort(remain) + ' 더 넣기',
          amount: saved,
          amountLabel: '세금 약 ' + won(saved) + ' 감소',
          body: '세액공제 한도 900만원 중 ' + wonShort(remain) + '이 비어 있어요. ' +
            Math.round(rate * 100) + '%(지방소득세 포함 ' + (rate * 1.1 * 100).toFixed(1) + '%)가 ' +
            '그대로 세금에서 빠지는 구조라, 넣는 순간 환급액이 늘어납니다. 12월 31일 납입분까지 2026년 귀속입니다.',
          deadline: '12월 31일까지 납입'
        });
      }
    }

    /* 2) 노란우산 (사업소득) */
    if (base.mode !== 'employee') {
      var bIncome = base.mode === 'freelancer' ? base.businessIncome : base.sideIncome;
      var capN = noranLimit(bIncome);
      var paidN = Math.max(0, state.noran || 0);
      var remainN = Math.max(0, capN - paidN);
      if (remainN > 0 && bIncome > 0) {
        var savedN = before - totalOf(Object.assign({}, state, { noran: paidN + remainN }));
        if (savedN > 0) {
          add({
            key: 'noran',
            title: '노란우산공제 ' + wonShort(remainN) + ' 추가 납입',
            amount: savedN,
            amountLabel: '세금 약 ' + won(savedN) + ' 감소',
            body: '사업소득금액 ' + wonShort(bIncome) + ' 구간의 소득공제 한도는 ' + wonShort(capN) +
              ', 지금 ' + wonShort(paidN) + '을 넣었어요. 소득공제라 내 세율(' +
              Math.round(base.marginalRate * 100) + '%)만큼 세금이 줄고, 폐업·노후 때 목돈으로 돌아옵니다.',
            deadline: '12월 31일까지 납입'
          });
        }
      }
    }

    /* 3) 신용카드 문턱·한도 */
    if (base.mode !== 'freelancer') {
      var c = base.card;
      if (c.shortfall > 0) {
        var savedC = before - totalOf(Object.assign({}, state, { debit: (state.debit || 0) + c.shortfall + 1000000 }));
        add({
          key: 'card',
          title: '카드 사용액이 공제 문턱에 ' + wonShort(c.shortfall) + ' 모자라요',
          amount: savedC || 1,
          amountLabel: savedC > 0 ? '체크카드 100만원 더 쓰면 약 ' + won(savedC) + ' 감소' : '문턱 미달',
          body: '신용카드 등 소득공제는 총급여의 25%(' + wonShort(c.threshold) + ')를 넘게 쓴 금액부터 적용돼요. ' +
            '지금까지 ' + wonShort(c.spending) + '을 썼으니, 남은 결제를 체크카드·현금영수증(공제율 30%)으로 하면 문턱을 넘는 순간부터 공제가 시작됩니다.',
          deadline: '12월 31일 사용분까지'
        });
      } else if (c.capHeadroom > 100000) {
        var savedC2 = before - totalOf(Object.assign({}, state, { debit: (state.debit || 0) + 1000000 }));
        add({
          key: 'card',
          title: '카드 공제 한도가 ' + wonShort(c.capHeadroom) + ' 남았어요',
          amount: savedC2 || 1,
          amountLabel: savedC2 > 0 ? '체크카드 100만원 더 쓰면 약 ' + won(savedC2) + ' 감소' : '한도 여유',
          body: '지금 공제액은 ' + wonShort(c.amount) + '. 남은 한도 안에서 체크카드·현금영수증(30%)을 쓰면 신용카드(15%)의 두 배로 공제됩니다.',
          deadline: '12월 31일 사용분까지'
        });
      }
    }

    /* 4) 월세 세액공제 */
    if (base.mode === 'employee' && (state.rent || 0) === 0 && base.rentRate > 0) {
      var savedR = before - totalOf(Object.assign({}, state, { rent: 600000 * 12 }));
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

    /* 5) 부양가족 */
    if (base.mode !== 'freelancer' && (state.family || 1) <= 1) {
      var savedF = before - totalOf(Object.assign({}, state, { family: 2 }));
      add({
        key: 'family',
        title: '부양가족 기본공제 1명 추가 (150만원)',
        amount: savedF,
        amountLabel: '세금 약 ' + won(savedF) + ' 감소',
        body: '60세 이상 부모님, 소득 요건을 충족하는 배우자·자녀는 1인당 150만원 기본공제 대상이에요. 지금은 본인 1명만 반영돼 있습니다.',
        deadline: '회사 연말정산 제출 시'
      });
    }

    /* 6) 고향사랑기부금 */
    if (base.determined > 0 && base.mode === 'employee') {
      var savedD = before - totalOf(Object.assign({}, state, { donation: (state.donation || 0) + 100000 }));
      if (savedD > 0) {
        add({
          key: 'donation',
          title: '고향사랑기부 10만원 (실질 부담 거의 0)',
          amount: savedD,
          amountLabel: '세금 약 ' + won(savedD) + ' 감소 + 답례품',
          body: '10만원 이하는 기부금액의 100/110을 세액공제해요. 10만원을 내면 세금이 거의 그대로 줄어 실질 부담이 0에 가깝고, 지자체 답례품이 따로 옵니다.',
          deadline: '12월 31일까지 기부'
        });
      }
    }

    /* 7) 프리랜서: 장부·경비 점검 */
    if (base.mode === 'freelancer' && base.businessIncome > 0) {
      add({
        key: 'ledger',
        title: '경비율 대신 장부신고가 유리한지 점검',
        amount: Math.round(base.businessIncome * 0.005),
        amountLabel: '현재 경비율 ' + Math.round(base.expenseRate * 100) + '% 적용 중',
        body: '단순경비율은 업종 평균 경비를 인정하는 방식이에요. 실제 경비(외주·장비·통신·차량·임차료)가 경비율보다 많으면 장부신고가 유리합니다. 적격증빙을 모아 두면 5월 신고에서 경비로 인정됩니다.',
        deadline: '2027년 5월 신고 전'
      });
    }

    /* 8) N잡러: 3.3% 정산 안내 */
    if (base.mode === 'njob' && base.side > 0) {
      add({
        key: 'refund33',
        title: '부업 3.3%는 미리 낸 세금 — 5월에 정산',
        amount: Math.round(base.withheld.total * 0.01),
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
    var a = Math.abs(n);
    var sign = n < 0 ? '-' : '';
    if (a >= 100000000) {
      return sign + trim(a / 100000000) + '억원';
    }
    if (a >= 10000) {
      return sign + trim(a / 10000) + '만원';
    }
    return sign + a.toLocaleString('ko-KR') + '원';
  }
  function trim(v) {
    return (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');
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
    estimateSocialParts: estimateSocialParts,
    withheld33: withheld33,
    expenseByRate: expenseByRate,
    won: won,
    wonShort: wonShort,
    trim: trim
  };
})(typeof window !== 'undefined' ? window : globalThis);
