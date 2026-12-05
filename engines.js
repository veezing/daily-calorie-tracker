/* ============================================================================
   SF-400 Protocol Ledger v6.2 — Modular Core Engine (engines.js)
   Pure logic & data rules: Taxonomies, Calendar, Customizable Household
   Measures, Prep/Finish Matrix, Meds & Supps Scheduler, DB Deduplicator.
   ============================================================================ */

window.SF400Engines = (function () {
  const DEFAULT_MEAL_WINDOWS = [
    { id: 'Meal 1', label: 'Meal 1 (Early Morning)' },
    { id: 'Meal 2', label: 'Meal 2 (Breakfast)' },
    { id: 'Meal 3', label: 'Meal 3 (Midday Refuel)' },
    { id: 'Meal 4', label: 'Meal 4 (Lunch)' },
    { id: 'Meal 5', label: 'Meal 5 (Street Refuel)' },
    { id: 'Meal 6', label: 'Meal 6 (Evening Snack)' },
    { id: 'Meal 7', label: 'Meal 7 (Dinner)' }
  ];

  const DAY_TYPE_TAGS = [
    'Active Fuel',
    'Routine A',
    'Routine B',
    'Aerobic Road',
    'Somatic Triage',
    'Rest / Recovery'
  ];

  const CATEGORY_PREFIX_MAP = {
    'Dals & Legumes': 'DL',
    'Vegetables & Sabzis': 'VS',
    'Paneer & Soy Mains': 'PN',
    'Breakfast & Tiffin': 'BF',
    'Breads & Bases': 'BR',
    'Dairy & Protein Staples': 'DP',
    'Rusks, Biscuits & Snacks': 'SN',
    'Produce, Condiments & Oils': 'PC',
    'Outside & Street Food': 'OS',
    'Sweets & Treats': 'SW'
  };

  const PREFIX_CATEGORY_MAP = Object.fromEntries(
    Object.entries(CATEGORY_PREFIX_MAP).map(([cat, pre]) => [pre, cat])
  );

  const CATEGORY_STAPLE_MAP = {
    'Dals & Legumes': 'dal',
    'Vegetables & Sabzis': 'sabzi',
    'Paneer & Soy Mains': 'paneer',
    'Breakfast & Tiffin': 'breakfast',
    'Breads & Bases': 'roti'
  };

  const DEFAULT_TAXONOMY = Object.keys(CATEGORY_PREFIX_MAP);

  const TDEE_MODES = [
    { id: 'rest', label: 'Rest Baseline (2,100)', kcal: 2100 },
    { id: 'moderate', label: 'Moderate / Track (2,450)', kcal: 2450 },
    { id: 'kinetic', label: 'High Kinetic / Sortie (2,700)', kcal: 2700 }
  ];

  const QUICK_MEAL_PRESETS = [
    'Early Morning',
    'Breakfast',
    'Brunch',
    'Midday Refuel',
    'Lunch',
    'Evening Snack',
    'Street Refuel',
    'Dinner',
    'Late Night'
  ];

  // Customizable Household Measures Defaults (Editable by User in UI)
  const DEFAULT_HOUSEHOLD_SIZES = {
    smallKatori: 100,
    mediumKatori: 150,
    largeBowl: 220,
    cuttingCup: 90,
    smallGlass: 150,
    regGlass: 220,
    largeMug: 300,
    tspLevel: 5,
    tspHeaped: 8,
    tbsp: 15,
    smallRoti: 30,
    regRoti: 35,
    largeRoti: 50,
    regParatha: 80,
    breadSlice: 28
  };

  const DEFAULT_MED_REGIMENS = [
    {
      id: 'reg-b12',
      name: 'Oral Vitamin B12',
      type: 'supplement',
      doseUnit: '1 tab',
      frequency: 'daily',
      dosesPerDay: 1,
      dayOfWeek: 3,
      totalCourseDoses: 60,
      priorDoses: 0,
      startDay: 98,
      endDay: null,
      legacyKey: 'b12Taken'
    },
    {
      id: 'reg-d3',
      name: 'Weekly Vitamin D3',
      type: 'supplement',
      doseUnit: '1 cap (60k IU)',
      frequency: 'weekly',
      dosesPerDay: 1,
      dayOfWeek: 3,
      totalCourseDoses: 8,
      priorDoses: 0,
      startDay: 98,
      endDay: null,
      legacyKey: 'd3Taken'
    }
  ];

  const MED_FREQUENCIES = [
    { id: 'daily', label: 'Daily (1×)', dosesPerDay: 1 },
    { id: 'bd', label: 'Twice Daily (BD — 2×)', dosesPerDay: 2 },
    { id: 'tds', label: 'Thrice Daily (TDS — 3×)', dosesPerDay: 3 },
    { id: 'alternate', label: 'Alternate Days', dosesPerDay: 1 },
    { id: 'weekly', label: 'Weekly', dosesPerDay: 1 },
    { id: 'biweekly', label: 'Bi-Weekly (Every 14d)', dosesPerDay: 1 },
    { id: 'monthly', label: 'Monthly (Every 30d)', dosesPerDay: 1 },
    { id: 'prn', label: 'As Needed (PRN)', dosesPerDay: 1 }
  ];

  function getNextRowIdForCategory(dbArray, categoryName) {
    const prefix = CATEGORY_PREFIX_MAP[categoryName];
    if (!prefix) return 'Custom';
    let maxNum = 0;
    (dbArray || []).forEach(item => {
      const rid = (item.rowId || '').trim().toUpperCase();
      if (rid.startsWith(prefix + '-')) {
        const num = parseInt(rid.slice(prefix.length + 1), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });
    return `${prefix}-${String(maxNum + 1).padStart(2, '0')}`;
  }

  function getTodayProtocolDayIndex() {
    const baseDate = new Date(2026, 9, 24); // Oct 24, 2026 = Day 104
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((todayMidnight - baseDate) / 86400000);
    return Math.max(105, 104 + diffDays);
  }

  function getDayIndexForDate(year, month, day) {
    const baseDate = new Date(2026, 9, 24);
    const target = new Date(year, month, day);
    return 104 + Math.round((target - baseDate) / 86400000);
  }

  function getDefaultWindowNameForHour() {
    const h = new Date().getHours();
    if (h < 8) return 'Early Morning';
    if (h < 11) return 'Breakfast';
    if (h < 13) return 'Brunch';
    if (h < 16) return 'Lunch';
    if (h < 19) return 'Evening Snack';
    if (h < 22) return 'Dinner';
    return 'Late Night';
  }

  function extractWindowDescriptor(label) {
    if (!label) return 'Meal';
    const m = label.match(/^Meal\s*\d+\s*\((.+)\)$/i);
    if (m) return m[1].trim();
    const stripped = label.replace(/^Meal\s*\d+\s*/i, '').trim();
    return stripped || label.trim();
  }

  function renumberWindowsList(windows) {
    return (windows || []).map((w, idx) => {
      const desc = extractWindowDescriptor(w.label);
      return {
        ...w,
        label: desc && desc.toLowerCase() !== `meal ${idx + 1}` ? `Meal ${idx + 1} (${desc})` : `Meal ${idx + 1}`
      };
    });
  }

  function getHouseholdPresetsForItem(item, customSizes) {
    if (!item) return [];
    const s = { ...DEFAULT_HOUSEHOLD_SIZES, ...(customSizes || {}) };
    const name = (item.name || '').toLowerCase();
    const cat = (item.category || '').toLowerCase();
    const tag = (item.stapleTag || '').toLowerCase();
    const mode = item.mode || '100g';

    if (mode === 'unit') {
      const uLabel = name.includes('slice') ? 'Slice' : name.includes('rusk') ? 'Rusk' : name.includes('soup') ? 'Cup/Pack' : 'Piece';
      return [
        { id: 'u-half', label: `½ ${uLabel}`, qty: 0.5, isUnits: true },
        { id: 'u-1', label: `1 ${uLabel}`, qty: 1, isUnits: true },
        { id: 'u-2', label: `2 ${uLabel}s`, qty: 2, isUnits: true },
        { id: 'u-3', label: `3 ${uLabel}s`, qty: 3, isUnits: true }
      ];
    }

    // Liquids: milk, sambar, soup, soda, vinegar
    if (tag === 'milk' || (mode === '100ml' && (name.includes('milk') || name.includes('soda') || name.includes('sambar') || name.includes('soup') || name.includes('tea') || name.includes('coffee')))) {
      return [
        { id: 'liq-cut', label: '½ Cup / Cutting', qty: Number(s.cuttingCup), unit: 'ml' },
        { id: 'liq-cup', label: '1 Cup / Sm Glass', qty: Number(s.smallGlass), unit: 'ml' },
        { id: 'liq-glass', label: '1 Reg Glass', qty: Number(s.regGlass), unit: 'ml' },
        { id: 'liq-mug', label: '1 Large Mug', qty: Number(s.largeMug), unit: 'ml' }
      ];
    }

    // Spoons & Spreads
    if (
      tag === 'butter' || tag === 'sattu' ||
      name.includes('oil') || name.includes('ghee') || name.includes('sugar') ||
      name.includes('sauce') || name.includes('ketchup') || name.includes('chutney') ||
      name.includes('pickle') || name.includes('achaar') || name.includes('coffee') || name.includes('vinegar')
    ) {
      const u = mode === '100ml' ? 'ml' : 'g';
      return [
        { id: 'sp-tsp', label: '1 tsp (Level)', qty: Number(s.tspLevel), unit: u },
        { id: 'sp-htsp', label: '1 Heaped tsp', qty: Number(s.tspHeaped), unit: u },
        { id: 'sp-tbsp', label: '1 tbsp', qty: Number(s.tbsp), unit: u },
        { id: 'sp-2tbsp', label: '2 tbsp / Scoop', qty: Number(s.tbsp) * 2, unit: u }
      ];
    }

    // Breads & Parathas
    if (tag === 'roti' || tag === 'bread' || cat.includes('bread')) {
      if (name.includes('paratha')) {
        const regP = Number(s.regParatha);
        return [
          { id: 'br-sm-p', label: '1 Small Paratha', qty: Math.round(regP * 0.8), unit: 'g' },
          { id: 'br-reg-p', label: '1 Regular Paratha', qty: regP, unit: 'g' },
          { id: 'br-lg-p', label: '1 Large Paratha', qty: Math.round(regP * 1.25), unit: 'g' }
        ];
      }
      if (name.includes('tandoori')) {
        return [
          { id: 'br-t1', label: '1 Tandoori Roti', qty: 55, unit: 'g' },
          { id: 'br-t2', label: '2 Tandoori Rotis', qty: 110, unit: 'g' },
          { id: 'br-t3', label: '3 Tandoori Rotis', qty: 165, unit: 'g' }
        ];
      }
      if (name.includes('bread')) {
        const sl = Number(s.breadSlice);
        return [
          { id: 'br-s1', label: '1 Slice', qty: sl, unit: 'g' },
          { id: 'br-s2', label: '2 Slices', qty: sl * 2, unit: 'g' },
          { id: 'br-s4', label: '4 Slices', qty: sl * 4, unit: 'g' }
        ];
      }
      if (name.includes('poori')) {
        return [
          { id: 'br-p2', label: '2 Pooris', qty: 50, unit: 'g' },
          { id: 'br-p4', label: '4 Pooris', qty: 100, unit: 'g' },
          { id: 'br-p5', label: '5 Pooris', qty: 125, unit: 'g' }
        ];
      }
      return [
        { id: 'br-r1', label: '1 Small Roti', qty: Number(s.smallRoti), unit: 'g' },
        { id: 'br-r2', label: '1 Reg Roti', qty: Number(s.regRoti), unit: 'g' },
        { id: 'br-r3', label: '2 Reg Rotis', qty: Number(s.regRoti) * 2, unit: 'g' },
        { id: 'br-r4', label: '1 Large Roti', qty: Number(s.largeRoti), unit: 'g' }
      ];
    }

    // Katori / Bowl items
    if (
      tag === 'dal' || tag === 'sabzi' || tag === 'paneer' || tag === 'dahi' ||
      tag === 'breakfast' || tag === 'fruit' || tag === 'soya' ||
      cat.includes('dal') || cat.includes('sabzi') || cat.includes('paneer') || cat.includes('breakfast')
    ) {
      const u = mode === '100ml' ? 'ml' : 'g';
      if (tag === 'soya') {
        return [
          { id: 'soy-sm', label: 'Small Handful (Dry)', qty: 25, unit: 'g' },
          { id: 'soy-md', label: '1 Katori (Dry)', qty: 40, unit: 'g' },
          { id: 'soy-lg', label: 'Large Portion (Dry)', qty: 50, unit: 'g' }
        ];
      }
      if (tag === 'paneer' && name.includes('paneer') && !name.includes('matar') && !name.includes('kadhai')) {
        return [
          { id: 'pan-sm', label: 'Small Block', qty: 50, unit: 'g' },
          { id: 'pan-md', label: 'Medium Block', qty: 75, unit: 'g' },
          { id: 'pan-lg', label: 'Large Block', qty: 100, unit: 'g' }
        ];
      }
      return [
        { id: 'kat-sm', label: 'Small Katori', qty: Number(s.smallKatori), unit: u },
        { id: 'kat-md', label: 'Medium Katori', qty: Number(s.mediumKatori), unit: u },
        { id: 'kat-lg', label: 'Large Bowl', qty: Number(s.largeBowl), unit: u }
      ];
    }

    const u = mode === '100ml' ? 'ml' : 'g';
    return [
      { id: 'gen-sm', label: 'Small Portion', qty: 50, unit: u },
      { id: 'gen-md', label: 'Medium Portion', qty: 100, unit: u },
      { id: 'gen-lg', label: 'Large Portion', qty: 150, unit: u }
    ];
  }

  function getPrepModifiersForItem(item) {
    if (!item) return [];
    const cat = (item.category || '').toLowerCase();
    const tag = (item.stapleTag || '').toLowerCase();
    const rid = (item.rowId || '').toUpperCase();

    if (tag === 'dal' || rid.startsWith('DL-') || cat.includes('dal')) {
      return [
        { id: 'base', label: 'Heeng-Jeera / NONG (Base)', per100: true, defaultFatG: 0, kcal: 0, p: 0, c: 0, f: 0 },
        { id: 'tadka_lt', label: 'Light Tomato-Jeera Tadka', per100: true, defaultFatG: 1.8, kcal: 18, p: 0, c: 0.5, f: 1.8 },
        { id: 'tadka_full', label: 'Full Onion-Garlic-Ghee Tadka', per100: true, defaultFatG: 3.8, kcal: 38, p: 0, c: 1.0, f: 3.8 },
        { id: 'custom_fat', label: 'Custom Ghee / Oil (g)', per100: false, defaultFatG: 2.0, kcal: 18, p: 0, c: 0, f: 2.0 }
      ];
    }

    if (tag === 'roti' || tag === 'bread' || rid.startsWith('BR-') || cat.includes('bread')) {
      return [
        { id: 'base', label: 'Dry / NONG (Base)', per100: false, defaultFatG: 0, kcal: 0, p: 0, c: 0, f: 0 },
        { id: 'ghee_lt', label: 'Light Ghee Brush (+2.5g)', per100: false, defaultFatG: 2.5, kcal: 22.5, p: 0, c: 0, f: 2.5 },
        { id: 'ghee_1tsp', label: '1 tsp Ghee / Butter (+5g)', per100: false, defaultFatG: 5.0, kcal: 45, p: 0, c: 0, f: 5.0 },
        { id: 'custom_fat', label: 'Custom Ghee / Butter (g)', per100: false, defaultFatG: 1.5, kcal: 13.5, p: 0, c: 0, f: 1.5 }
      ];
    }

    if (tag === 'sabzi' || tag === 'paneer' || rid.startsWith('VS-') || rid.startsWith('PN-') || cat.includes('sabzi') || cat.includes('paneer')) {
      return [
        { id: 'base', label: 'NONG / Dry-Seared (Base)', per100: true, defaultFatG: 0, kcal: 0, p: 0, c: 0, f: 0 },
        { id: 'oil_lt', label: 'Light Oil Tadka (+2g/100g)', per100: true, defaultFatG: 2.0, kcal: 18, p: 0, c: 0, f: 2.0 },
        { id: 'oil_rich', label: 'Rich Gravy (+5g/100g)', per100: true, defaultFatG: 5.0, kcal: 45, p: 0, c: 0, f: 5.0 },
        { id: 'custom_fat', label: 'Custom Oil / Ghee (g)', per100: false, defaultFatG: 2.5, kcal: 22.5, p: 0, c: 0, f: 2.5 }
      ];
    }

    return [];
  }

  function isRegimenScheduledOnDay(reg, dayIndex) {
    if (!reg) return false;
    const start = Number(reg.startDay || 1);
    if (dayIndex < start) return false;
    if (reg.endDay !== null && reg.endDay !== undefined && dayIndex > Number(reg.endDay)) return false;

    const diff = dayIndex - start;
    const freq = reg.frequency || 'daily';
    if (freq === 'daily' || freq === 'bd' || freq === 'tds' || freq === 'prn') return true;
    if (freq === 'alternate') return diff % 2 === 0;
    if (freq === 'weekly') {
      const baseDate = new Date(2026, 9, 24);
      const target = new Date(baseDate.getTime() + (dayIndex - 104) * 86400000);
      return target.getDay() === Number(reg.dayOfWeek ?? 3);
    }
    if (freq === 'biweekly') return diff % 14 === 0;
    if (freq === 'monthly') return diff % 30 === 0;
    return true;
  }

  function getRegimenDoseCountOnDay(reg, dayObj) {
    if (!reg || !dayObj) return 0;
    const medLogs = dayObj.medLogs || {};
    if (medLogs[reg.id] !== undefined) return Number(medLogs[reg.id]) || 0;
    if (reg.legacyKey && dayObj.anchors && dayObj.anchors[reg.legacyKey]) return 1;
    return 0;
  }

  function getCalendarInfoForDay(dayIndex) {
    const baseDate = new Date(2026, 9, 24); // Month 9 = October
    const diff = dayIndex - 104;
    const target = new Date(baseDate.getTime() + diff * 86400000);
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const wDay = weekdays[target.getDay()];
    const mName = months[target.getMonth()];
    const dNum = target.getDate();
    return {
      year: target.getFullYear(),
      month: target.getMonth(),
      dayOfMonth: dNum,
      weekday: wDay,
      dateStr: `${wDay}, ${mName} ${dNum}`,
      isWednesday: target.getDay() === 3,
      defaultLabel: `${wDay}, ${mName} ${dNum} — Active Fuel`
    };
  }

  function pruneEmptyFutureDays(archiveObj, minProtectedDay = 105) {
    const cleaned = {};
    Object.keys(archiveObj || {}).forEach((k) => {
      const idx = Number(k);
      const d = archiveObj[k];
      if (!d) return;
      const hasItems = Array.isArray(d.items) && d.items.length > 0;
      const hasManual = d.manualKcal !== null && d.manualKcal !== undefined && Number(d.manualKcal) > 0;
      const bm = d.bodyMetrics || {};
      const hasBody = Boolean(bm.weightKg || bm.waistCm || bm.chestCm || bm.bicepCm || bm.shouldersCm || bm.thighCm);
      const anc = d.anchors || {};
      const hasMedLogs = d.medLogs && Object.values(d.medLogs).some(v => Number(v) > 0);
      const hasAnchors = Boolean(anc.waterMl > 0 || anc.zeroSodaCans > 0 || anc.b12Taken || anc.d3Taken || hasMedLogs);
      const isPaused = Boolean(d.isPaused);
      if (idx <= minProtectedDay || hasItems || hasManual || hasBody || hasAnchors || isPaused) {
        cleaned[idx] = d;
      }
    });
    return cleaned;
  }

  function getDayMetrics(dayObj) {
    if (!dayObj) return { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    if (dayObj.items && dayObj.items.length > 0) {
      const raw = dayObj.items.reduce((acc, item) => ({
        kcal: acc.kcal + Number(item.kcal || 0),
        protein: acc.protein + Number(item.protein || 0),
        carbs: acc.carbs + Number(item.carbs || 0),
        fat: acc.fat + Number(item.fat || 0)
      }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
      return {
        kcal: Number(raw.kcal.toFixed(1)),
        protein: Number(raw.protein.toFixed(1)),
        carbs: Number(raw.carbs.toFixed(1)),
        fat: Number(raw.fat.toFixed(1))
      };
    }
    return {
      kcal: Number((dayObj.manualKcal || 0).toFixed(1)),
      protein: Number((dayObj.manualProtein || 0).toFixed(1)),
      carbs: Number((dayObj.manualCarbs || 0).toFixed(1)),
      fat: Number((dayObj.manualFat || 0).toFixed(1))
    };
  }

  function getDayTdee(dayObj, defaultTdee = 2450) {
    if (!dayObj) return defaultTdee;
    const base = Number(dayObj.tdeeBase || defaultTdee);
    const bonus = Number(dayObj.kineticBurnKcal || 0);
    return Number((base + bonus).toFixed(0));
  }

  // Non-destructive Database Deduplicator & Nomenclature Cleaner
  // Identifies redundant tadka/duplicate preparation rows now handled by the Prep Matrix
  function findRedundantPrepRows(masterDb) {
    const redundantIds = new Set();
    const reasons = [];
    const byName = (masterDb || []).map(r => ({
      row: r,
      lc: (r.name || '').toLowerCase(),
      rid: (r.rowId || '').toUpperCase()
    }));

    // Rule 1: Black Masoor Dal Tadka (DL-16) when Sabut/Black Masoor Dal (DL-12) exists
    const hasBaseBlackMasoor = byName.some(x => x.lc.includes('black masoor') && !x.lc.includes('tadka'));
    if (hasBaseBlackMasoor) {
      byName.filter(x => x.lc.includes('black masoor') && x.lc.includes('tadka')).forEach(x => {
        redundantIds.add(x.row.id);
        reasons.push(`[${x.row.rowId}] ${x.row.name} → handled by Black Masoor Dal + Prep Matrix`);
      });
    }

    // Rule 2: Poori duplicate (unit vs gram basis) — keep gram basis (BR-06) which has Household Measures for 2/4/5 pooris
    const hasGramPoori = byName.some(x => x.lc.includes('poori') && x.row.mode === '100g');
    if (hasGramPoori) {
      byName.filter(x => x.lc.includes('poori') && x.row.mode === 'unit').forEach(x => {
        redundantIds.add(x.row.id);
        reasons.push(`[${x.row.rowId}] ${x.row.name} → unified under Home Atta Poori (100g + Household Pieces)`);
      });
    }

    // Rule 3: Exact normalized name duplicates (ignoring parenthetical tags like "(Gram Basis)" or "(Hing-Jeera NONG)")
    const seen = new Map();
    byName.forEach(x => {
      if (redundantIds.has(x.row.id)) return;
      const core = x.lc
        .replace(/\(.*?\)/g, '')
        .replace(/\b(tadka|nong|gram basis|home-style|homemade)\b/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!core || core.length < 5) return;
      if (seen.has(core)) {
        const first = seen.get(core);
        // Only flag if same category and one is clearly a tadka/oil duplicate of the same dish
        if (first.row.category === x.row.category && (x.lc.includes('tadka') || x.lc.includes('ghee') || x.lc.includes('gram basis'))) {
          redundantIds.add(x.row.id);
          reasons.push(`[${x.row.rowId}] ${x.row.name} → duplicate of [${first.row.rowId}] ${first.row.name}`);
        }
      } else {
        seen.set(core, x);
      }
    });

    return { redundantIds, reasons };
  }

  function exportCleanDatabaseJs(daysArchive, viewedDayIndex, masterDb, mealPresets, protocolRules) {
    const payload = {
      daysArchive: pruneEmptyFutureDays(daysArchive, 105),
      viewedDayIndex,
      masterDb,
      mealPresets,
      protocolRules
    };
    return `// Auto-exported SF-400 Protocol Ledger Database (v6.2)\nwindow.DEFAULT_PROTOCOL_DATA = ${JSON.stringify(payload, null, 2)};\n`;
  }

  return {
    DEFAULT_MEAL_WINDOWS,
    DAY_TYPE_TAGS,
    CATEGORY_PREFIX_MAP,
    PREFIX_CATEGORY_MAP,
    CATEGORY_STAPLE_MAP,
    DEFAULT_TAXONOMY,
    TDEE_MODES,
    QUICK_MEAL_PRESETS,
    DEFAULT_HOUSEHOLD_SIZES,
    DEFAULT_MED_REGIMENS,
    MED_FREQUENCIES,
    getNextRowIdForCategory,
    getTodayProtocolDayIndex,
    getDayIndexForDate,
    getDefaultWindowNameForHour,
    extractWindowDescriptor,
    renumberWindowsList,
    getHouseholdPresetsForItem,
    getPrepModifiersForItem,
    isRegimenScheduledOnDay,
    getRegimenDoseCountOnDay,
    getCalendarInfoForDay,
    pruneEmptyFutureDays,
    getDayMetrics,
    getDayTdee,
    findRedundantPrepRows,
    exportCleanDatabaseJs
  };
})();
