/**
 * TOLMACH92 — Conversion-First Dark Editorial Engine
 * Hydrates 100% from window.siteData (data.js) with zero external dependencies.
 */

const ACTIVITY_OPTIONS = [
  { value: 1.35, label: "Низкая", desc: "Офис, минимум шагов" },
  { value: 1.55, label: "Средняя", desc: "7–9 тыс. шагов + зал" },
  { value: 1.7, label: "Высокая", desc: "Активный день + спорт" },
  { value: 1.85, label: "Максимум", desc: "Тяжёлый ритм / 2-разовый" }
];

const FORMAT_OPTIONS = [
  { id: "gym", label: "В зале" },
  { id: "home", label: "Дома" },
  { id: "hybrid", label: "Гибрид" }
];

const FREQUENCY_OPTIONS = [
  "2-3 раза/нед",
  "3-4 раза/нед",
  "4-5 раз/нед"
];

const DISCIPLINES = [
  "OLD SCHOOL СИСТЕМА",
  "НАБОР МЫШЕЧНОЙ МАССЫ",
  "СУШКА И РЕЛЬЕФ",
  "РЕКОМПОЗИЦИЯ ТЕЛА",
  "РАЗБОР АНАЛИЗОВ",
  "ПОДГОТОВКА К СЦЕНЕ",
  "ПОДДЕРЖКА 24/7"
];

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function calculateNutrition(plan) {
  const weight = Number(plan.weight) || 78;
  const targetWeight = Number(plan.targetWeight) || 88;
  const height = Number(plan.height) || 180;
  const activity = Number(plan.activityLevel) || 1.55;
  const goal = plan.goal || "bulk";

  const baseBmr =
    plan.gender === "female"
      ? 10 * weight + 6.25 * height - 140 - 161
      : 10 * weight + 6.25 * height - 140 + 5;

  const bmr = Math.round(baseBmr);
  const tdee = Math.round(bmr * activity);

  let targetCalories;
  let pMult;
  let fMult;

  if (goal === "cut") {
    targetCalories = Math.round(tdee * 0.8);
    pMult = 2.2;
    fMult = 0.9;
  } else if (goal === "bulk") {
    targetCalories = Math.round(tdee * 1.12);
    pMult = 2.0;
    fMult = 1.0;
  } else {
    targetCalories = Math.round(tdee * 1.08);
    pMult = 2.1;
    fMult = 1.0;
  }

  const pGrams = Math.round(weight * pMult);
  const fGrams = Math.round(weight * fMult);
  const pKcal = pGrams * 4;
  const fKcal = fGrams * 9;
  const cKcal = Math.max(0, targetCalories - pKcal - fKcal);
  const cGrams = Math.round(cKcal / 4);
  const safeTotal = Math.max(1, targetCalories);

  const diffKg = Number((targetWeight - weight).toFixed(1));
  const stepKg = diffKg / 8;
  const points = [];
  for (let week = 0; week <= 8; week += 2) {
    points.push({
      week,
      weight: Number((weight + stepKg * week).toFixed(1))
    });
  }

  const targetDateObj = new Date();
  targetDateObj.setDate(targetDateObj.getDate() + 56);
  const targetDate = targetDateObj.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  const pPct = Math.round((pKcal / safeTotal) * 100);
  const fPct = Math.round((fKcal / safeTotal) * 100);

  return {
    bmr,
    tdee,
    targetCalories,
    deficitSurplus: targetCalories - tdee,
    macros: {
      proteins: { grams: pGrams, kcal: pKcal, percent: pPct },
      fats: { grams: fGrams, kcal: fKcal, percent: fPct },
      carbs: { grams: cGrams, kcal: cKcal, percent: Math.max(0, 100 - pPct - fPct) }
    },
    timeline: {
      points,
      targetDate,
      diffKg
    }
  };
}

function buildTelegramUrl(client, plan, nutrition, tier) {
  const username = (client.telegramUsername || "").replace(/^@/, "");
  const goalObj = (client.goals || []).find((g) => g.id === plan.goal);
  const goalLabel = goalObj ? goalObj.title : plan.goal;
  const genderLabel = plan.gender === "female" ? "Женщина" : "Мужчина";
  const formatObj = FORMAT_OPTIONS.find((f) => f.id === plan.format);
  const formatLabel = formatObj ? formatObj.label : plan.format;
  const actObj = ACTIVITY_OPTIONS.find((a) => a.value === Number(plan.activityLevel));
  const actLabel = actObj ? actObj.label : `${plan.activityLevel}`;
  const diff = nutrition.timeline.diffKg;
  const diffStr = diff > 0 ? `+${diff} кг` : `${diff} кг`;
  const m = nutrition.macros;

  const lines = [
    `Привет, ${client.firstName || client.name || ""}! Хочу разобрать мой план тренировок и питания.`,
    "",
    `🎯 Цель: ${goalLabel}`,
    `👤 Параметры: ${genderLabel}, рост ${plan.height} см`,
    `⚖️ Вес: ${plan.weight} кг → ${plan.targetWeight} кг (${diffStr})`,
    `🏃 Активность: ${actLabel}`,
    `🏋️ Формат: ${formatLabel} · ${plan.workoutsPerWeek}`,
    `⚡ Главный барьер: ${plan.barrier}`,
    `🔥 Расчёт КБЖУ: ${nutrition.targetCalories} ккал (Б ${m.proteins.grams}г / Ж ${m.fats.grams}г / У ${m.carbs.grams}г)`
  ];

  if (tier) {
    lines.push(`💎 Интересен тариф: ${tier.name}${tier.price ? ` (${tier.price})` : ""}`);
  }

  return `https://t.me/${encodeURIComponent(username)}?text=${encodeURIComponent(lines.join("\n"))}`;
}

function renderMacroDonut(nutrition, palette) {
  const m = nutrition.macros;
  const r = 34;
  const c = 2 * Math.PI * r;
  const pLen = (m.proteins.percent / 100) * c;
  const fLen = (m.fats.percent / 100) * c;
  const cLen = Math.max(0, c - pLen - fLen);
  const pColor = (palette && palette.color) || "#FF6A2B";
  const fColor = (palette && palette.soft) || "#FFB347";

  return `
    <svg viewBox="0 0 88 88" class="dom-donut-svg" aria-label="Соотношение БЖУ">
      <circle cx="44" cy="44" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="8"/>
      <circle cx="44" cy="44" r="${r}" fill="none" stroke="${esc(pColor)}" stroke-width="8" stroke-linecap="butt"
        stroke-dasharray="${pLen.toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="0" transform="rotate(-90 44 44)"/>
      <circle cx="44" cy="44" r="${r}" fill="none" stroke="${esc(fColor)}" stroke-width="8" stroke-linecap="butt"
        stroke-dasharray="${fLen.toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="${(-pLen).toFixed(1)}" transform="rotate(-90 44 44)"/>
      <circle cx="44" cy="44" r="${r}" fill="none" stroke="#FFFFFF" stroke-opacity="0.88" stroke-width="8" stroke-linecap="butt"
        stroke-dasharray="${cLen.toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="${(-(pLen + fLen)).toFixed(1)}" transform="rotate(-90 44 44)"/>
      <text x="44" y="42" text-anchor="middle" class="dom-donut-val">${nutrition.targetCalories}</text>
      <text x="44" y="54" text-anchor="middle" class="dom-donut-sub">ККАЛ</text>
    </svg>
  `;
}

function renderTrajectoryChart(nutrition, palette) {
  const pts = nutrition.timeline.points;
  const w = 320;
  const h = 76;
  const padX = 14;
  const padY = 12;
  const weights = pts.map((p) => p.weight);
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const span = Math.max(1, maxW - minW);
  const accentColor = (palette && palette.color) || "#FF6A2B";

  const coords = pts.map((p, idx) => {
    const x = padX + (idx / Math.max(1, pts.length - 1)) * (w - padX * 2);
    const y = h - padY - ((p.weight - minW) / span) * (h - padY * 2);
    return { ...p, x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x},${c.y}`).join(" ");
  const areaPath = `${linePath} L${coords[coords.length - 1].x},${h} L${coords[0].x},${h} Z`;

  return `
    <svg viewBox="0 0 ${w} ${h}" class="dom-chart-svg" aria-label="Траектория веса за 8 недель">
      <defs>
        <linearGradient id="dom-area-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${esc(accentColor)}" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="${esc(accentColor)}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#dom-area-grad)"/>
      <path d="${linePath}" fill="none" stroke="${esc(accentColor)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${coords
      .map(
        (c, i) =>
          `<circle cx="${c.x}" cy="${c.y}" r="${i === coords.length - 1 ? 5 : 3}" fill="${i === coords.length - 1 ? esc(accentColor) : "#FFFFFF"
          }"/>`
      )
      .join("")}
    </svg>
  `;
}

function arrowSvg(cls = "dom-icon-sm") {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>`;
}

function checkSvg(cls = "dom-icon-xs") {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
}

function sliderHandleSvg() {
  return `<svg class="dom-icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/></svg>`;
}

function starSvg() {
  return `<svg class="dom-icon-xs" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5 14.9 8.4l6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9L12 2.5Z"/></svg>`;
}

function renderPillCta({ label, href, action, variant = "primary", extraClass = "", id = "" }) {
  const cls = `dom-btn ${variant === "dark" ? "dom-btn-dark" : "dom-btn-primary"} ${extraClass}`.trim();
  const idAttr = id ? `id="${esc(id)}"` : "";
  const inner = `<span class="dom-btn-label">${esc(label)}</span><span class="dom-btn-circle">${arrowSvg()}</span>`;
  if (href) {
    return `<a ${idAttr} href="${esc(href)}" target="_blank" rel="noopener noreferrer" class="${cls}">${inner}</a>`;
  }
  return `<button ${idAttr} type="button" data-action="${esc(action || "")}" class="${cls}">${inner}</button>`;
}

function buildAccentPalette(hex) {
  const clean = String(hex || "").trim().replace("#", "");
  const isSixHex = /^[0-9a-fA-F]{6}$/.test(clean);
  const normalized = isSixHex ? `#${clean.toUpperCase()}` : "#FF6A2B";
  if (normalized === "#FF6A2B") {
    return {
      color: "#FF6A2B",
      rgb: "255, 106, 43",
      hi: "#FF7E3D",
      lo: "#FF5516",
      soft: "#FFB347"
    };
  }
  const n = parseInt(normalized.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (ch, target, amt) => Math.round(ch + (target - ch) * amt);
  const toHex = (rr, gg, bb) =>
    `#${[rr, gg, bb].map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  return {
    color: normalized,
    rgb: `${r}, ${g}, ${b}`,
    hi: toHex(mix(r, 255, 0.15), mix(g, 255, 0.15), mix(b, 255, 0.15)),
    lo: toHex(mix(r, 0, 0.16), mix(g, 0, 0.16), mix(b, 0, 0.16)),
    soft: toHex(mix(r, 255, 0.42), mix(g, 255, 0.42), mix(b, 255, 0.42))
  };
}

function initApp() {
  const client = window.siteData;
  const root = document.getElementById("root");
  if (!client || !root) return;

  if (client.meta && client.meta.title) {
    document.title = client.meta.title;
  }

  const palette = buildAccentPalette(client.accentColor);
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty("--accent-color", palette.color);
  rootStyle.setProperty("--accent-rgb", palette.rgb);
  rootStyle.setProperty("--accent-hi", palette.hi);
  rootStyle.setProperty("--accent-lo", palette.lo);
  rootStyle.setProperty("--accent-soft", palette.soft);
  rootStyle.setProperty("--accent-grad", `linear-gradient(135deg, ${palette.hi} 0%, ${palette.lo} 100%)`);
  rootStyle.setProperty("--accent-card-grad", `linear-gradient(180deg, ${palette.hi} 0%, ${palette.lo} 100%)`);
  rootStyle.setProperty("--accent-ink", client.accentInk || "#FFFFFF");
  rootStyle.setProperty("--accent-glow", client.accentGlow || `rgba(${palette.rgb}, 0.34)`);
  rootStyle.setProperty("--accent-dim", client.accentDim || `rgba(${palette.rgb}, 0.14)`);
  rootStyle.setProperty("--dom-bg", client.bgBase || "#141414");

  const defaultBarrier =
    (client.defaultPlan && client.defaultPlan.barrier) || "Нет системы и роста весов";
  const barrierOptions = Array.from(
    new Set([
      defaultBarrier,
      "Срывы и хаос в питании",
      "Вес встал на плато",
      "Не хватает времени и контроля"
    ])
  );

  const state = {
    caseIdx: 0,
    sliderPct: 50,
    peekDone: false,
    userInteractedSlider: false,
    step: 1,
    faqOpen: -1,
    selectedTierId:
      (client.tiers && client.tiers[1] && client.tiers[1].id) ||
      (client.tiers && client.tiers[0] && client.tiers[0].id) ||
      "",
    plan: {
      goal: "bulk",
      gender: "male",
      weight: 78,
      targetWeight: 88,
      height: 180,
      activityLevel: 1.55,
      format: "gym",
      workoutsPerWeek: "3-4 раза/нед",
      barrier: defaultBarrier,
      ready: false,
      ...(client.defaultPlan || {})
    }
  };

  const cases = Array.isArray(client.cases) ? client.cases : [];
  const pillars = Array.isArray(client.pillars) ? client.pillars : [];
  const reviews = Array.isArray(client.reviews) ? client.reviews : [];
  const tiers = Array.isArray(client.tiers) ? client.tiers : [];
  const processSteps = Array.isArray(client.process) ? client.process : [];
  const faqList = Array.isArray(client.faq) ? client.faq : [];
  const stats = Array.isArray(client.stats) ? client.stats : [];
  const heroLines = Array.isArray(client.heroLines)
    ? client.heroLines
    : ["ТВОЙ ПУТЬ.", "ТВОИ ПРАВИЛА.", "ТВОЙ РЕЗУЛЬТАТ."];
  const buttons = client.buttons || {};
  const heroGallery = (
    Array.isArray(client.heroImages) && client.heroImages.length
      ? client.heroImages
      : [{ src: client.heroImage, position: client.heroImagePosition || "center 10%" }]
  ).filter((item) => item && item.src);
  const primaryHeroImg = (heroGallery[0] && heroGallery[0].src) || client.heroImage;

  function getSelectedTier() {
    return tiers.find((t) => t.id === state.selectedTierId) || tiers[0] || null;
  }

  function getNutrition() {
    return calculateNutrition(state.plan);
  }

  function getTgUrl() {
    return buildTelegramUrl(client, state.plan, getNutrition(), getSelectedTier());
  }

  function renderNav() {
    const links = [
      ...(cases.length ? [{ id: "cases", label: "Результаты" }] : []),
      { id: "approach", label: "Система" },
      { id: "diagnostic", label: "Калькулятор" },
      ...(reviews.length ? [{ id: "reviews", label: "Отзывы" }] : []),
      ...(tiers.length ? [{ id: "tiers", label: "Тарифы" }] : []),
      ...(faqList.length ? [{ id: "faq", label: "FAQ" }] : [])
    ];

    return `
      <div class="dom-scroll-progress" aria-hidden="true"><span id="dom-progress-bar"></span></div>
      <header class="dom-header">
        <div class="dom-container dom-header-inner">
          <a href="#top" class="dom-brand" data-scroll="top">
            <img src="${esc(primaryHeroImg)}" alt="${esc(client.name)}" class="dom-brand-avatar"/>
            <div class="dom-brand-meta">
              <span class="dom-brand-name">${esc(client.name)}</span>
              <span class="dom-brand-sub"><span class="dom-live-dot"></span>${esc(client.liveStatus || "Онлайн")}</span>
            </div>
          </a>
          <nav class="dom-nav-links" aria-label="Навигация">
            ${links
        .map(
          (item) =>
            `<button type="button" class="dom-nav-link" data-scroll="${esc(item.id)}">${esc(item.label)}</button>`
        )
        .join("")}
          </nav>
          ${renderPillCta({
          label: buttons.navTg || "Написать в ТГ",
          href: getTgUrl(),
          id: "dom-nav-tg",
          extraClass: "dom-nav-cta"
        })}
        </div>
      </header>
    `;
  }

  function renderHero() {
    const pos = client.heroImagePosition || "center 10%";
    const marqueeContent = DISCIPLINES.map(
      (d) => `<span class="dom-discipline-item"><span class="dom-dot-sep"></span>${esc(d)}</span>`
    ).join("");

    return `
      <section id="top" class="dom-hero">
        <div class="dom-hero-glow" aria-hidden="true"></div>
        <div class="dom-container">
          <div class="dom-hero-stage">
            <div class="dom-hero-poster-card">
              <div class="dom-hero-portrait" id="dom-hero-portrait">
                ${heroGallery
        .map(
          (item, idx) =>
            `<img src="${esc(item.src)}" alt="${esc(client.name)}" class="dom-hero-slide ${idx === 0 ? "is-active" : ""}" style="object-position:${esc(item.position || pos)};" ${idx === 0 ? 'fetchpriority="high"' : 'loading="eager"'} draggable="false"/>`
        )
        .join("")}
                <div class="dom-hero-portrait-fade"></div>
                ${heroGallery.length > 1
        ? `<button type="button" class="dom-hero-nav is-prev" data-hero-nav="-1" aria-label="Предыдущее фото"><svg class="dom-icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>
                      <button type="button" class="dom-hero-nav is-next" data-hero-nav="1" aria-label="Следующее фото"><svg class="dom-icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
                      <div class="dom-hero-dots" aria-label="Переключение фото">
                        ${heroGallery
          .map(
            (_, idx) =>
              `<button type="button" class="dom-hero-dot ${idx === 0 ? "is-active" : ""}" data-hero-dot="${idx}" aria-label="Фото ${idx + 1}"></button>`
          )
          .join("")}
                      </div>`
        : ""
      }
              </div>
            </div>

            <div class="dom-hero-main" data-reveal>
              <div class="dom-hero-badges">
                ${client.scarcity
        ? `<div class="dom-status-pill"><span class="dom-live-dot"></span><span>${esc(client.scarcity)}</span></div>`
        : ""
      }
                <span class="dom-loc-pill">${esc(client.location || "ОНЛАЙН · ОФЛАЙН")}</span>
              </div>

              <h1 class="dom-hero-title">${esc(client.name)}</h1>
              <p class="dom-hero-role">${esc(client.role)}</p>

              <div class="dom-hero-slogan">
                ${heroLines
        .map((line, i) =>
          i === heroLines.length - 1
            ? `<span class="dom-accent-text">${esc(line)}</span>`
            : `<span>${esc(line)}</span>`
        )
        .join(" ")}
              </div>

              <div class="dom-hero-actions">
                ${renderPillCta({
          label: buttons.heroCalc || "Рассчитать план за 60 сек",
          action: "scroll-diagnostic",
          extraClass: "dom-btn-full-sm"
        })}
                <a href="${esc(getTgUrl())}" id="dom-hero-tg" target="_blank" rel="noopener noreferrer" class="dom-btn-ghost">
                  <span>${esc(buttons.heroTg || "Написать в Telegram")}</span>
                </a>
              </div>

              <div class="dom-hero-after-cta">
                <p class="dom-hero-bio">${esc(client.bio)}</p>

                ${stats.length
        ? `<div class="dom-hero-stats">
                        ${stats
          .slice(0, 3)
          .map(
            (s) => `
                              <div class="dom-hstat">
                                <div class="dom-hstat-num" data-count="${esc(s.value)}" data-suffix="${esc(s.suffix || "")}">${esc(s.value)}${esc(s.suffix || "")}</div>
                                <div class="dom-hstat-lbl">${esc(s.label)}</div>
                              </div>
                            `
          )
          .join("")}
                      </div>`
        : ""
      }
              </div>
            </div>
          </div>

          <div class="dom-marquee" aria-hidden="true">
            <div class="dom-marquee-track">
              <div class="dom-marquee-group">${marqueeContent}</div>
              <div class="dom-marquee-group">${marqueeContent}</div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function renderCasesSection() {
    if (!cases.length) return "";
    const active = cases[state.caseIdx] || cases[0];
    const metrics = Array.isArray(active.metrics)
      ? active.metrics
      : [
        { label: "Итог", value: active.result },
        { label: "Срок", value: active.period },
        { label: "Вес", value: `${active.from}→${active.to}` }
      ];
    const pos = active.objectPosition || "center 20%";
    const total = cases.length;
    const isMultiRow = total > 12;
    const arcCols = isMultiRow ? Math.min(9, Math.max(6, Math.ceil(total / 2))) : Math.max(1, total);

    return `
      <section id="cases" class="dom-section">
        <div class="dom-container">
          <div class="dom-arc-header" data-reveal>
            <span class="dom-eyebrow">01 · ${total} ТРАНСФОРМАЦИЙ ДО / ПОСЛЕ</span>
            <h2 class="dom-h2">Реальные <span class="dom-accent-text">результаты</span></h2>
          </div>

          <!-- Mobile: clean numeric pills 1 2 3 4 ... -->
          <div class="dom-case-pills" role="tablist" aria-label="Выбор кейса">
            ${cases
        .map((_, idx) => {
          const isActive = idx === state.caseIdx;
          return `<button type="button" role="tab" aria-selected="${isActive}" data-case-idx="${idx}" class="dom-case-pill ${isActive ? "is-active" : ""
            }">${idx + 1}</button>`;
        })
        .join("")}
          </div>

          <!-- Desktop: Dominic curved fan-arc or clean multi-row grid -->
          <div class="dom-arc-track ${isMultiRow ? "is-multi-row" : ""}" style="--arc-cols:${arcCols};" role="tablist" aria-label="Кейсы трансформаций">
            ${cases
        .map((c, idx) => {
          const isActive = idx === state.caseIdx;
          const norm = total > 1 ? (idx / (total - 1)) * 2 - 1 : 0;
          const angle = isMultiRow ? "0" : (norm * 10).toFixed(2);
          const drop = isMultiRow ? "0" : (Math.pow(norm, 2) * 26).toFixed(1);
          return `
                  <button type="button" role="tab" aria-selected="${isActive}" data-case-idx="${idx}"
                    class="dom-arc-card ${isActive ? "is-active" : ""}"
                    style="--arc-r:${angle}deg;--arc-y:${drop}px;">
                    <div class="dom-arc-img-wrap">
                      <img src="${esc(c.afterImage || c.beforeImage)}" alt="${esc(c.name)}" loading="lazy" style="object-position:${esc(
            c.objectPosition || "center 20%"
          )};"/>
                      <span class="dom-arc-idx">${idx + 1}</span>
                    </div>
                    <div class="dom-arc-cap">${esc(c.result)}</div>
                  </button>
                `;
        })
        .join("")}
          </div>

          <div class="dom-case-box dom-spot" data-reveal>
            <div class="dom-case-dossier">
              <div>
                <div class="dom-dossier-top">
                  <div>
                    <div class="dom-mono-tag" id="dom-case-counter">КЕЙС ${String(state.caseIdx + 1).padStart(2, "0")} / ${String(
          total
        ).padStart(2, "0")}</div>
                    <h3 class="dom-case-title" id="dom-case-title">${esc(active.name)}</h3>
                  </div>
                  <span class="dom-period-pill" id="dom-case-period" style="${active.period ? "" : "display:none;"}">${esc(active.period || "")}</span>
                </div>

                <div class="dom-case-metrics" id="dom-case-metrics">
                  ${metrics
        .slice(0, 3)
        .map(
          (m, i) => `
                        <div class="dom-metric-tile">
                          <div class="dom-metric-val ${i === 0 ? "is-accent" : ""}">${esc(m.value)}</div>
                          <div class="dom-metric-lbl">${esc(m.label)}</div>
                        </div>
                      `
        )
        .join("")}
                </div>

                <blockquote class="dom-case-quote" id="dom-case-quote-wrap" style="${active.quote ? "" : "display:none;"}">
                  <span class="dom-quote-mark">“</span>
                  <p id="dom-case-quote">${esc(active.quote || "")}</p>
                </blockquote>
              </div>

              <div class="dom-dossier-foot">
                <span class="dom-muted-note">Похожая цель? Подставим в расчёт</span>
                ${renderPillCta({
          label: "Хочу такой же результат",
          action: "apply-case-goal",
          extraClass: "dom-btn-full-sm"
        })}
              </div>
            </div>

            <div class="dom-case-slider-col">
              <div class="dom-ba-frame" id="dom-ba-frame">
                <img id="dom-ba-after-img" src="${esc(active.afterImage)}" alt="${esc(active.name)} — после" class="dom-ba-img" style="object-position:${esc(
          pos
        )};" draggable="false"/>
                <div class="dom-ba-before-wrap" id="dom-ba-before" style="clip-path:inset(0 ${100 - state.sliderPct}% 0 0);">
                  <img id="dom-ba-before-img" src="${esc(active.beforeImage)}" alt="${esc(active.name)} — до" class="dom-ba-img" style="object-position:${esc(
          pos
        )};" draggable="false"/>
                </div>
                <span class="dom-ba-badge is-before" id="dom-ba-badge-before">ДО · ${esc(active.from)}</span>
                <span class="dom-ba-badge is-after" id="dom-ba-badge-after">ПОСЛЕ · ${esc(active.to)}</span>
                <div class="dom-ba-divider" id="dom-ba-divider" style="left:${state.sliderPct}%;">
                  <div class="dom-ba-handle">${sliderHandleSvg()}</div>
                </div>
                <div class="dom-ba-hint">Потяни шторку влево / вправо</div>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function renderApproach() {
    if (!pillars.length && !processSteps.length) return "";

    return `
      <section id="approach" class="dom-section">
        <div class="dom-container">
          <div class="dom-section-head-split" data-reveal>
            <div>
              <span class="dom-eyebrow">02 · КАК ЭТО РАБОТАЕТ</span>
              <h2 class="dom-h2">Система и <span class="dom-accent-text">старт работы</span></h2>
            </div>
            <p class="dom-subhead">Четыре принципа old-school подхода и понятный маршрут от заявки до результата.</p>
          </div>

          ${pillars.length
        ? `<div class="dom-pillars-grid">
                  ${pillars
          .map(
            (p, idx) => `
                        <article class="dom-pillar-card dom-spot" data-reveal style="--delay:${idx * 50}ms;">
                          <div class="dom-pillar-head">
                            <span class="dom-pillar-num">${esc(p.code || String(idx + 1).padStart(2, "0"))}</span>
                            <span class="dom-pillar-tag">${esc(p.metric || p.tag || "")}</span>
                          </div>
                          <div class="dom-pillar-body">
                            <h3 class="dom-pillar-title">${esc(p.title)}</h3>
                            <p class="dom-pillar-text">${esc(p.summary)}</p>
                          </div>
                        </article>
                      `
          )
          .join("")}
                </div>`
        : ""
      }

          ${processSteps.length
        ? `<div class="dom-steps-strip" data-reveal>
                  ${processSteps
          .map(
            (s, idx) => `
                        <div class="dom-step-row">
                          <span class="dom-step-badge">0${idx + 1}</span>
                          <div class="dom-step-copy">
                            <h3 class="dom-step-title">${esc(s.title)}</h3>
                            <p class="dom-step-desc">${esc(s.text)}</p>
                          </div>
                        </div>
                      `
          )
          .join("")}
                </div>`
        : ""
      }
        </div>
      </section>
    `;
  }

  function renderHudInner(nutrition) {
    const diff = nutrition.timeline.diffKg;
    const diffText = diff > 0 ? `+${diff} кг` : `${diff} кг`;
    const deltaCal =
      nutrition.deficitSurplus > 0
        ? `+${nutrition.deficitSurplus} ккал`
        : `${nutrition.deficitSurplus} ккал`;
    const m = nutrition.macros;
    const tgUrl = getTgUrl();

    return `
      <div class="dom-hud-top">
        <span class="dom-hud-live"><span class="dom-live-dot"></span>Твой расчёт КБЖУ</span>
        <span class="dom-delta-pill">${esc(deltaCal)}</span>
      </div>

      <div class="dom-hud-summary">
        <div class="dom-hud-donut-wrap">
          ${renderMacroDonut(nutrition, palette)}
        </div>
        <div class="dom-hud-macros-col">
          <div class="dom-macros-list">
            ${[
        { label: "Белки", grams: m.proteins.grams, pct: m.proteins.percent, cls: "is-p" },
        { label: "Жиры", grams: m.fats.grams, pct: m.fats.percent, cls: "is-f" },
        { label: "Углеводы", grams: m.carbs.grams, pct: m.carbs.percent, cls: "is-c" }
      ]
        .map(
          (row) => `
                  <div class="dom-macro-row">
                    <div class="dom-macro-meta">
                      <span><i class="dom-macro-dot ${row.cls}"></i>${row.label}</span>
                      <strong>${row.grams} г · ${row.pct}%</strong>
                    </div>
                    <div class="dom-macro-track"><div class="dom-macro-fill ${row.cls}" style="width:${Math.min(100, row.pct)}%;"></div></div>
                  </div>
                `
        )
        .join("")}
          </div>
          <div class="dom-hud-subnote">Базовый обмен ${nutrition.bmr} · расход ${nutrition.tdee} · цель ${esc(diffText)}</div>
        </div>
      </div>

      <div class="dom-chart-box">
        <div class="dom-chart-head">
          <span class="dom-mono-tag">Прогноз на 8 недель</span>
          <span class="dom-chart-date">до ${esc(nutrition.timeline.targetDate)}</span>
        </div>
        ${renderTrajectoryChart(nutrition, palette)}
        <div class="dom-chart-foot">
          <span>Старт: ${state.plan.weight} кг</span>
          <span>Цель: ${state.plan.targetWeight} кг</span>
        </div>
      </div>

      ${renderPillCta({
          label: buttons.sendProtocol || "Отправить протокол Никите",
          href: tgUrl,
          id: "dom-hud-tg",
          extraClass: "dom-btn-full"
        })}
    `;
  }

  function renderStepBody() {
    const goals = Array.isArray(client.goals) ? client.goals : [];
    const diff = Number((state.plan.targetWeight - state.plan.weight).toFixed(1));
    const diffStr = diff > 0 ? `+${diff} кг` : `${diff} кг`;
    const pace = (Math.abs(diff) / 8).toFixed(1);

    if (state.step === 1) {
      return `
        <div class="dom-step-pane">
          <div class="dom-field-label">ВЫБЕРИ ГЛАВНУЮ ЦЕЛЬ</div>
          <div class="dom-goals-grid">
            ${goals
          .map((g) => {
            const active = state.plan.goal === g.id;
            return `
                  <button type="button" data-goal="${esc(g.id)}" class="dom-choice-card ${active ? "is-active" : ""}">
                    <div class="dom-choice-top">
                      <span class="dom-choice-metric">${esc(g.metric)}</span>
                      <span class="dom-choice-check">${active ? checkSvg() : ""}</span>
                    </div>
                    <div class="dom-choice-title">${esc(g.title)}</div>
                    <div class="dom-choice-hint">${esc(g.hint)}</div>
                  </button>
                `;
          })
          .join("")}
          </div>

          <div class="dom-two-col-controls">
            <div>
              <div class="dom-field-label">ПОЛ</div>
              <div class="dom-seg-group">
                ${[
          { id: "male", label: "Мужчина" },
          { id: "female", label: "Женщина" }
        ]
          .map(
            (g) =>
              `<button type="button" data-gender="${g.id}" class="dom-seg-btn ${state.plan.gender === g.id ? "is-active" : ""
              }">${g.label}</button>`
          )
          .join("")}
              </div>
            </div>

            <div>
              <div class="dom-field-label">ФОРМАТ ТРЕНИРОВОК</div>
              <div class="dom-seg-group is-three">
                ${FORMAT_OPTIONS.map(
            (f) =>
              `<button type="button" data-format="${f.id}" class="dom-seg-btn ${state.plan.format === f.id ? "is-active" : ""
              }">${f.label}</button>`
          ).join("")}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (state.step === 2) {
      const sliders = [
        { key: "weight", label: "Текущий вес", val: state.plan.weight, min: 40, max: 150, unit: "кг" },
        { key: "targetWeight", label: "Цель по весу", val: state.plan.targetWeight, min: 40, max: 150, unit: "кг" },
        { key: "height", label: "Рост", val: state.plan.height, min: 140, max: 215, unit: "см" }
      ];

      return `
        <div class="dom-step-pane">
          <div class="dom-sliders-grid">
            ${sliders
          .map((s) => {
            const pct = ((s.val - s.min) / (s.max - s.min)) * 100;
            return `
                  <div class="dom-slider-card">
                    <div class="dom-slider-head">
                      <span>${s.label}</span>
                      <strong id="dom-val-${s.key}">${s.val} ${s.unit}</strong>
                    </div>
                    <input type="range" min="${s.min}" max="${s.max}" value="${s.val}" data-slider="${s.key}" data-unit="${s.unit}" class="dom-range" style="--p:${pct.toFixed(1)}%;" aria-label="${s.label}"/>
                    <div class="dom-slider-bounds"><span>${s.min}</span><span>${s.max}</span></div>
                  </div>
                `;
          })
          .join("")}
          </div>

          <div class="dom-delta-banner">
            <span class="dom-mono-tag">Разница с целью</span>
            <strong id="dom-delta-summary">${diffStr} · ~${pace} кг / нед</strong>
          </div>

          <div>
            <div class="dom-field-label">УРОВЕНЬ АКТИВНОСТИ</div>
            <div class="dom-activity-grid">
              ${ACTIVITY_OPTIONS.map((a) => {
            const active = Number(state.plan.activityLevel) === a.value;
            return `
                  <button type="button" data-activity="${a.value}" class="dom-act-card ${active ? "is-active" : ""}">
                    <div class="dom-act-title">${a.label}</div>
                    <div class="dom-act-desc">${a.desc}</div>
                  </button>
                `;
          }).join("")}
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="dom-step-pane">
        <div>
          <div class="dom-field-label">ТРЕНИРОВОК В НЕДЕЛЮ</div>
          <div class="dom-freq-grid">
            ${FREQUENCY_OPTIONS.map(
      (freq) =>
        `<button type="button" data-freq="${esc(freq)}" class="dom-freq-btn ${state.plan.workoutsPerWeek === freq ? "is-active" : ""
        }">${esc(freq)}</button>`
    ).join("")}
          </div>
        </div>

        <div>
          <div class="dom-field-label">ГЛАВНАЯ ТРУДНОСТЬ СЕЙЧАС</div>
          <div class="dom-barriers-grid">
            ${barrierOptions
        .map((b) => {
          const active = state.plan.barrier === b;
          return `
                  <button type="button" data-barrier="${esc(b)}" class="dom-barrier-btn ${active ? "is-active" : ""}">
                    <span>${esc(b)}</span>
                    <span class="dom-barrier-mark">${active ? checkSvg() : ""}</span>
                  </button>
                `;
        })
        .join("")}
          </div>
        </div>

        <div class="dom-fix-box">
          <div>
            <div class="dom-fix-title">${state.plan.ready ? "Анкетa готова ✓" : "Зафиксировать параметры"}</div>
            <div class="dom-fix-sub">Цифры уже подставлены в сообщение для Telegram</div>
          </div>
          <button type="button" data-action="toggle-ready" class="dom-fix-btn ${state.plan.ready ? "is-ready" : ""}">
            ${esc(state.plan.ready ? buttons.readyToSend || "Готово к отправке" : buttons.fixProtocol || "Зафиксировать протокол")}
          </button>
        </div>
      </div>
    `;
  }

  function renderDiagnostic() {
    const nutrition = getNutrition();
    const stepsMeta = [
      { num: 1, title: "1. Цель" },
      { num: 2, title: "2. Параметры" },
      { num: 3, title: "3. Ритм" }
    ];

    return `
      <section id="diagnostic" class="dom-section">
        <div class="dom-container">
          <div class="dom-section-head-split" data-reveal>
            <div>
              <span class="dom-eyebrow">03 · БЕСПЛАТНЫЙ РАСЧЁТ</span>
              <h2 class="dom-h2">Собери свой <span class="dom-accent-text">план КБЖУ</span></h2>
            </div>
            <p class="dom-subhead">Ответь на 3 простых шага — калькулятор сразу покажет норму калорий, БЖУ и готовый бриф для Никиты.</p>
          </div>

          <div class="dom-diag-grid" data-reveal>
            <div class="dom-diag-builder dom-spot">
              <div class="dom-step-tabs">
                ${stepsMeta
        .map(
          (s) =>
            `<button type="button" data-step="${s.num}" class="dom-step-tab ${state.step === s.num ? "is-active" : state.step > s.num ? "is-done" : ""
            }">${s.title}</button>`
        )
        .join("")}
              </div>

              <div class="dom-step-progress">
                <div class="dom-step-progress-fill" style="width:${(state.step / 3) * 100}%;"></div>
              </div>

              <div id="dom-step-body">${renderStepBody()}</div>

              <div class="dom-step-footer">
                <button type="button" data-action="prev-step" class="dom-step-nav-btn" ${state.step === 1 ? "disabled" : ""
      }>← Назад</button>
                ${state.step < 3
        ? `<button type="button" data-action="next-step" class="dom-step-next-btn">Далее: шаг ${state.step + 1
        } →</button>`
        : `<span class="dom-mono-tag dom-accent-text">ГОТОВО · СМОТРИ РАСЧЁТ ↓</span>`
      }
              </div>
            </div>

            <aside class="dom-diag-hud" id="dom-diag-hud">
              ${renderHudInner(nutrition)}
            </aside>
          </div>
        </div>
      </section>
    `;
  }

  function renderReviews() {
    if (!reviews.length) return "";
    return `
      <section id="reviews" class="dom-section">
        <div class="dom-container">
          <div class="dom-section-head-split" data-reveal>
            <div>
              <span class="dom-eyebrow">04 · ОТЗЫВЫ</span>
              <h2 class="dom-h2">Слова тех, кто <span class="dom-accent-text">уже в форме</span></h2>
            </div>
          </div>
          <div class="dom-reviews-grid">
            ${reviews
        .map(
          (r) => `
                  <article class="dom-review-card dom-spot">
                    <div class="dom-stars" aria-label="5 из 5">${starSvg().repeat(5)}</div>
                    <p class="dom-review-text">«${esc(r.text)}»</p>
                    <div class="dom-review-author">
                      <div class="dom-review-name">${esc(r.author)}</div>
                      ${r.result ? `<div class="dom-review-res">${esc(r.result)}</div>` : ""}
                    </div>
                  </article>
                `
        )
        .join("")}
          </div>
        </div>
      </section>
    `;
  }

  function renderTiers() {
    if (!tiers.length) return "";
    return `
      <section id="tiers" class="dom-section">
        <div class="dom-container">
          <div class="dom-section-head-split" data-reveal>
            <div>
              <span class="dom-eyebrow">04 · ФОРМАТЫ РАБОТЫ</span>
              <h2 class="dom-h2">Выбери свой <span class="dom-accent-text">формат</span></h2>
            </div>
            <p class="dom-subhead">Нажми на карту тарифа — выбранный формат автоматически добавится в твою заявку.</p>
          </div>

          <div class="dom-tiers-swipe-hint">← ЛИСТАЙТЕ ТАРИФЫ →</div>

          <div class="dom-tiers-grid" id="dom-tiers-grid" data-reveal>
            ${tiers
        .map((tier, idx) => {
          const isSelected = tier.id === state.selectedTierId;
          const badgeText = tier.badge || "";
          const tgUrl = buildTelegramUrl(client, state.plan, getNutrition(), tier);

          return `
                  <article class="dom-tier-card ${isSelected ? "is-featured" : ""}" data-tier-id="${esc(tier.id)}">
                    <div class="dom-tier-head">
                      <span class="dom-mono-tag">0${idx + 1}</span>
                      <span class="dom-tier-badge" style="${badgeText ? "" : "display:none;"}">${esc(badgeText || "")}</span>
                    </div>

                    <h3 class="dom-tier-name">${esc(tier.name)}</h3>
                    <div class="dom-tier-price-row">
                      <span class="dom-tier-price">${esc(tier.price)}</span>
                      ${tier.period ? `<span class="dom-tier-period">${esc(tier.period)}</span>` : ""}
                    </div>
                    ${tier.description ? `<p class="dom-tier-desc">${esc(tier.description)}</p>` : ""}

                    <ul class="dom-tier-features">
                      ${(tier.features || [])
              .map(
                (f) => `
                            <li>
                              <span class="dom-tier-check">${checkSvg()}</span>
                              <span>${esc(f)}</span>
                            </li>
                          `
              )
              .join("")}
                    </ul>

                    <div class="dom-tier-foot">
                      ${renderPillCta({
                label: isSelected
                  ? buttons.floatingCta || "Начать работу"
                  : tier.ctaText || buttons.tariffCta || "Выбрать формат",
                href: tgUrl,
                variant: isSelected ? "dark" : "primary",
                extraClass: "dom-btn-full"
              })}
                    </div>
                  </article>
                `;
        })
        .join("")}
          </div>

          <div class="dom-tiers-dots" aria-hidden="true">
            ${tiers
        .map(
          (t) =>
            `<button type="button" data-tier-dot="${esc(t.id)}" class="dom-tier-dot ${t.id === state.selectedTierId ? "is-active" : ""
            }"></button>`
        )
        .join("")}
          </div>
        </div>
      </section>
    `;
  }

  function renderClosingBento() {
    const titleParts = Array.isArray(client.finalTitle)
      ? client.finalTitle
      : ["Твой путь и", "реальный прогресс"];
    const pos = client.heroImagePosition || "center 18%";

    return `
      <section id="closing" class="dom-section">
        <div class="dom-container">
          <div class="dom-closing-bento" data-reveal>
            <div class="dom-final-poster">
              ${client.ctaImage
        ? `<img src="${esc(client.ctaImage)}" alt="" aria-hidden="true" loading="lazy" class="dom-final-bg" style="object-position:${esc(pos)};"/>`
        : ""
      }
              <div class="dom-final-vignette" aria-hidden="true"></div>
              <div class="dom-final-content">
                ${client.scarcity
        ? `<div class="dom-status-pill"><span class="dom-live-dot"></span><span>${esc(client.scarcity)}</span></div>`
        : ""
      }
                <h2 class="dom-final-title">
                  <span>${esc(titleParts[0] || "")}</span>
                  ${titleParts[1] ? `<span class="dom-accent-text">${esc(titleParts[1])}</span>` : ""}
                </h2>
                <p class="dom-final-text">${esc(client.finalText)}</p>
                ${renderPillCta({
        label: buttons.discussTg || "Обсудить план в Telegram",
        href: getTgUrl(),
        id: "dom-final-tg",
        extraClass: "dom-btn-full-sm"
      })}
              </div>
            </div>

            ${faqList.length
        ? `<div class="dom-faq-box" id="faq">
                    <div class="dom-faq-head">
                      <span class="dom-eyebrow">05 · ВОПРОСЫ И ОТВЕТЫ</span>
                      <h2 class="dom-faq-h2">Частые <span class="dom-accent-text">вопросы</span></h2>
                    </div>
                    <div class="dom-faq-list" id="dom-faq-list">
                      ${faqList
          .map((item, idx) => {
            const isOpen = state.faqOpen === idx;
            return `
                            <div class="dom-faq-item ${isOpen ? "is-open" : ""}">
                              <button type="button" class="dom-faq-trigger" data-faq-idx="${idx}" aria-expanded="${isOpen}">
                                <span>${esc(item.q)}</span>
                                <span class="dom-faq-plus" aria-hidden="true">+</span>
                              </button>
                              <div class="dom-faq-panel">
                                <div class="dom-faq-panel-inner">
                                  <p>${esc(item.a)}</p>
                                </div>
                              </div>
                            </div>
                          `;
          })
          .join("")}
                    </div>
                  </div>`
        : ""
      }
          </div>
        </div>
      </section>
    `;
  }

  function renderFooter() {
    const year = new Date().getFullYear();
    return `
      <footer class="dom-footer">
        <div class="dom-container dom-footer-grid">
          <div class="dom-footer-brand">
            <div class="dom-brand">
              <img src="${esc(client.heroImage)}" alt="${esc(client.name)}" class="dom-brand-avatar"/>
              <div class="dom-brand-meta">
                <span class="dom-brand-name">${esc(client.name)}</span>
                <span class="dom-brand-sub">TOLMACH92 · OLD SCHOOL COACHING</span>
              </div>
            </div>
            <div class="dom-footer-copy">© ${year} ${esc(client.name)}</div>
          </div>

          <div class="dom-footer-links">
            ${cases.length ? `<a href="#cases" data-scroll="cases">Результаты</a>` : ""}
            <a href="#approach" data-scroll="approach">Система</a>
            <a href="#diagnostic" data-scroll="diagnostic">Калькулятор</a>
            <a href="#tiers" data-scroll="tiers">Тарифы</a>
            ${client.telegramUsername
        ? `<a href="${esc(getTgUrl())}" id="dom-footer-tg" target="_blank" rel="noopener noreferrer">@${esc(
          client.telegramUsername
        )}</a>`
        : ""
      }
            ${client.instagram
        ? `<a href="https://instagram.com/${encodeURIComponent(
          client.instagram
        )}" target="_blank" rel="noopener noreferrer">IG: @${esc(client.instagram)}</a>`
        : ""
      }
            <button type="button" class="dom-back-top" data-scroll="top">Наверх ↑</button>
          </div>
        </div>
      </footer>
    `;
  }

  function renderFloatingDock() {
    const nutrition = getNutrition();
    const tier = getSelectedTier();
    const m = nutrition.macros;

    return `
      <div class="dom-dock" id="dom-dock" aria-hidden="true">
        <div class="dom-dock-inner">
          <div class="dom-dock-info">
            <span class="dom-live-dot"></span>
            <div class="dom-dock-text">
              <div class="dom-dock-main" id="dom-dock-main">${nutrition.targetCalories} ккал/день${tier ? ` · ${esc(tier.name)}` : ""
      }</div>
              <div class="dom-dock-sub" id="dom-dock-sub">Б ${m.proteins.grams}г / Ж ${m.fats.grams}г / У ${m.carbs.grams}г</div>
            </div>
          </div>
          ${renderPillCta({
        label: "Записаться",
        href: getTgUrl(),
        id: "dom-dock-tg",
        extraClass: "dom-dock-cta"
      })}
        </div>
      </div>
    `;
  }

  function syncDynamicOutputs() {
    const nutrition = getNutrition();
    const tier = getSelectedTier();
    const tgUrl = getTgUrl();
    const m = nutrition.macros;

    const hudEl = document.getElementById("dom-diag-hud");
    if (hudEl) hudEl.innerHTML = renderHudInner(nutrition);

    const dockMain = document.getElementById("dom-dock-main");
    if (dockMain) {
      dockMain.textContent = `${nutrition.targetCalories} ккал/день${tier ? ` · ${tier.name}` : ""}`;
    }
    const dockSub = document.getElementById("dom-dock-sub");
    if (dockSub) {
      dockSub.textContent = `Б ${m.proteins.grams}г / Ж ${m.fats.grams}г / У ${m.carbs.grams}г`;
    }

    ["dom-nav-tg", "dom-hero-tg", "dom-final-tg", "dom-footer-tg", "dom-dock-tg"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute("href", tgUrl);
    });

    document.querySelectorAll("[data-tier-id]").forEach((card) => {
      const t = tiers.find((item) => item.id === card.dataset.tierId);
      const btn = card.querySelector(".dom-tier-foot a.dom-btn");
      if (t && btn) btn.setAttribute("href", buildTelegramUrl(client, state.plan, nutrition, t));
    });
  }

  function updateStepUi() {
    document.querySelectorAll(".dom-step-tab").forEach((btn) => {
      const n = Number(btn.dataset.step);
      btn.classList.toggle("is-active", n === state.step);
      btn.classList.toggle("is-done", n < state.step);
    });

    const fill = document.querySelector(".dom-step-progress-fill");
    if (fill) fill.style.width = `${(state.step / 3) * 100}%`;

    const body = document.getElementById("dom-step-body");
    if (body) body.innerHTML = renderStepBody();

    const footer = document.querySelector(".dom-step-footer");
    if (footer) {
      footer.innerHTML = `
        <button type="button" data-action="prev-step" class="dom-step-nav-btn" ${state.step === 1 ? "disabled" : ""
        }>← Назад</button>
        ${state.step < 3
          ? `<button type="button" data-action="next-step" class="dom-step-next-btn">Далее: шаг ${state.step + 1
          } →</button>`
          : `<span class="dom-mono-tag dom-accent-text">ГОТОВО · СМОТРИ РАСЧЁТ ↓</span>`
        }
      `;
    }

    bindStepEvents();
  }

  function selectCaseInPlace(idx) {
    state.caseIdx = idx;
    state.sliderPct = 50;
    const active = cases[state.caseIdx] || cases[0];
    if (!active) return;

    document.querySelectorAll("[data-case-idx]").forEach((btn) => {
      const isAct = Number(btn.dataset.caseIdx) === state.caseIdx;
      btn.classList.toggle("is-active", isAct);
      btn.setAttribute("aria-selected", String(isAct));
    });

    const total = cases.length;
    const counter = document.getElementById("dom-case-counter");
    if (counter) {
      counter.textContent = `КЕЙС ${String(state.caseIdx + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    }
    const titleEl = document.getElementById("dom-case-title");
    if (titleEl) titleEl.textContent = active.name || "";

    const periodEl = document.getElementById("dom-case-period");
    if (periodEl) {
      periodEl.textContent = active.period || "";
      periodEl.style.display = active.period ? "" : "none";
    }

    const metrics = Array.isArray(active.metrics)
      ? active.metrics
      : [
        { label: "Итог", value: active.result },
        { label: "Срок", value: active.period },
        { label: "Вес", value: `${active.from}→${active.to}` }
      ];
    const metricsEl = document.getElementById("dom-case-metrics");
    if (metricsEl) {
      metricsEl.innerHTML = metrics
        .slice(0, 3)
        .map(
          (m, i) => `
            <div class="dom-metric-tile">
              <div class="dom-metric-val ${i === 0 ? "is-accent" : ""}">${esc(m.value)}</div>
              <div class="dom-metric-lbl">${esc(m.label)}</div>
            </div>
          `
        )
        .join("");
    }

    const quoteWrap = document.getElementById("dom-case-quote-wrap");
    const quoteEl = document.getElementById("dom-case-quote");
    if (quoteWrap && quoteEl) {
      quoteEl.textContent = active.quote || "";
      quoteWrap.style.display = active.quote ? "" : "none";
    }

    const pos = active.objectPosition || "center 20%";
    const afterImg = document.getElementById("dom-ba-after-img");
    const beforeImg = document.getElementById("dom-ba-before-img");
    if (afterImg) {
      afterImg.src = active.afterImage;
      afterImg.alt = `${active.name} — после`;
      afterImg.style.objectPosition = pos;
    }
    if (beforeImg) {
      beforeImg.src = active.beforeImage;
      beforeImg.alt = `${active.name} — до`;
      beforeImg.style.objectPosition = pos;
    }
    const badgeBefore = document.getElementById("dom-ba-badge-before");
    const badgeAfter = document.getElementById("dom-ba-badge-after");
    if (badgeBefore) badgeBefore.textContent = `ДО · ${active.from}`;
    if (badgeAfter) badgeAfter.textContent = `ПОСЛЕ · ${active.to}`;

    const beforeWrap = document.getElementById("dom-ba-before");
    const divider = document.getElementById("dom-ba-divider");
    if (beforeWrap) beforeWrap.style.clipPath = "inset(0 50% 0 0)";
    if (divider) divider.style.left = "50%";
  }

  function applyTierSelection(scrollToCard = false, smooth = true) {
    const nutrition = getNutrition();
    document.querySelectorAll("[data-tier-id]").forEach((card) => {
      const tierId = card.dataset.tierId;
      const tier = tiers.find((t) => t.id === tierId);
      if (!tier) return;
      const isSelected = tierId === state.selectedTierId;
      card.classList.toggle("is-featured", isSelected);

      const badgeText = tier.badge || "";
      const badgeEl = card.querySelector(".dom-tier-badge");
      if (badgeEl) {
        badgeEl.textContent = badgeText || "";
        badgeEl.style.display = badgeText ? "" : "none";
      }

      const btn = card.querySelector(".dom-tier-foot a.dom-btn");
      if (btn) {
        btn.classList.toggle("dom-btn-dark", isSelected);
        btn.classList.toggle("dom-btn-primary", !isSelected);
        btn.setAttribute("href", buildTelegramUrl(client, state.plan, nutrition, tier));
        const lbl = btn.querySelector(".dom-btn-label");
        if (lbl) {
          lbl.textContent = isSelected
            ? buttons.floatingCta || "Начать работу"
            : tier.ctaText || buttons.tariffCta || "Выбрать формат";
        }
      }
    });

    document.querySelectorAll("[data-tier-dot]").forEach((dot) => {
      dot.classList.toggle("is-active", dot.dataset.tierDot === state.selectedTierId);
    });

    if (scrollToCard && window.innerWidth < 1024) {
      const grid = document.getElementById("dom-tiers-grid");
      const activeCard = document.querySelector(`[data-tier-id="${state.selectedTierId}"]`);
      if (grid && activeCard) {
        const left = activeCard.offsetLeft - (grid.clientWidth - activeCard.offsetWidth) / 2;
        grid.scrollTo({ left: Math.max(0, left), behavior: smooth ? "smooth" : "auto" });
      }
    }
  }

  function bindCaseEvents() {
    document.querySelectorAll("[data-case-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.userInteractedSlider = true;
        selectCaseInPlace(Number(btn.dataset.caseIdx) || 0);
      });
    });

    const frame = document.getElementById("dom-ba-frame");
    const beforeWrap = document.getElementById("dom-ba-before");
    const divider = document.getElementById("dom-ba-divider");
    if (frame && beforeWrap && divider) {
      let dragging = false;
      const setSliderPos = (pct) => {
        state.sliderPct = pct;
        beforeWrap.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
        divider.style.left = `${pct}%`;
      };
      const moveAt = (clientX) => {
        const rect = frame.getBoundingClientRect();
        if (!rect.width) return;
        setSliderPos(Math.max(4, Math.min(96, ((clientX - rect.left) / rect.width) * 100)));
      };

      frame.addEventListener("pointerdown", (e) => {
        state.userInteractedSlider = true;
        dragging = true;
        frame.setPointerCapture(e.pointerId);
        moveAt(e.clientX);
      });
      frame.addEventListener("pointermove", (e) => {
        if (dragging) moveAt(e.clientX);
      });
      frame.addEventListener("pointerup", () => {
        dragging = false;
      });
      frame.addEventListener("pointercancel", () => {
        dragging = false;
      });

      if (!state.peekDone && "IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const peekObs = new IntersectionObserver(
          (entries) => {
            if (!entries[0].isIntersecting || state.peekDone || state.userInteractedSlider) return;
            state.peekDone = true;
            peekObs.disconnect();
            const start = performance.now();
            const duration = 1250;
            const animatePeek = (now) => {
              if (state.userInteractedSlider) return;
              const t = Math.min(1, (now - start) / duration);
              const wave = Math.sin(t * Math.PI * 2) * (1 - t) * 14;
              setSliderPos(50 - wave);
              if (t < 1) requestAnimationFrame(animatePeek);
              else setSliderPos(50);
            };
            requestAnimationFrame(animatePeek);
          },
          { threshold: 0.45 }
        );
        peekObs.observe(frame);
      }
    }

    const applyGoalBtn = document.querySelector('[data-action="apply-case-goal"]');
    if (applyGoalBtn) {
      applyGoalBtn.addEventListener("click", () => {
        const active = cases[state.caseIdx] || cases[0];
        if (active && active.goalId) {
          state.plan.goal = active.goalId;
          state.step = 1;
          updateStepUi();
          syncDynamicOutputs();
          applyTierSelection(false);
        }
        document.getElementById("diagnostic")?.scrollIntoView({ behavior: "smooth" });
      });
    }
  }

  function bindStepEvents() {
    document.querySelectorAll("[data-goal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.plan.goal = btn.dataset.goal;
        updateStepUi();
        syncDynamicOutputs();
        applyTierSelection(false);
      });
    });

    document.querySelectorAll("[data-gender]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.plan.gender = btn.dataset.gender;
        updateStepUi();
        syncDynamicOutputs();
      });
    });

    document.querySelectorAll("[data-format]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.plan.format = btn.dataset.format;
        updateStepUi();
        syncDynamicOutputs();
      });
    });

    document.querySelectorAll("[data-slider]").forEach((input) => {
      input.addEventListener("input", () => {
        const key = input.dataset.slider;
        const unit = input.dataset.unit || "";
        const val = Number(input.value);
        const min = Number(input.min);
        const max = Number(input.max);
        state.plan[key] = val;

        const pct = ((val - min) / (max - min)) * 100;
        input.style.setProperty("--p", `${pct.toFixed(1)}%`);

        const valEl = document.getElementById(`dom-val-${key}`);
        if (valEl) valEl.textContent = `${val} ${unit}`;

        const diff = Number((state.plan.targetWeight - state.plan.weight).toFixed(1));
        const diffStr = diff > 0 ? `+${diff} кг` : `${diff} кг`;
        const pace = (Math.abs(diff) / 8).toFixed(1);
        const deltaEl = document.getElementById("dom-delta-summary");
        if (deltaEl) deltaEl.textContent = `${diffStr} · ~${pace} кг / нед`;

        syncDynamicOutputs();
      });
    });

    document.querySelectorAll("[data-activity]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.plan.activityLevel = Number(btn.dataset.activity);
        updateStepUi();
        syncDynamicOutputs();
      });
    });

    document.querySelectorAll("[data-freq]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.plan.workoutsPerWeek = btn.dataset.freq;
        updateStepUi();
        syncDynamicOutputs();
      });
    });

    document.querySelectorAll("[data-barrier]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.plan.barrier = btn.dataset.barrier;
        updateStepUi();
        syncDynamicOutputs();
      });
    });

    const toggleReady = document.querySelector('[data-action="toggle-ready"]');
    if (toggleReady) {
      toggleReady.addEventListener("click", () => {
        state.plan.ready = !state.plan.ready;
        updateStepUi();
        syncDynamicOutputs();
      });
    }

    const prevBtn = document.querySelector('[data-action="prev-step"]');
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (state.step > 1) {
          state.step -= 1;
          updateStepUi();
        }
      });
    }

    const nextBtn = document.querySelector('[data-action="next-step"]');
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (state.step < 3) {
          state.step += 1;
          updateStepUi();
        }
      });
    }
  }

  function bindTierEvents() {
    const chooseTier = (tierId) => {
      state.selectedTierId = tierId;
      applyTierSelection(true, true);
      syncDynamicOutputs();
    };

    document.querySelectorAll("[data-tier-id]").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        chooseTier(card.dataset.tierId);
      });
    });

    document.querySelectorAll("[data-tier-dot]").forEach((dot) => {
      dot.addEventListener("click", () => chooseTier(dot.dataset.tierDot));
    });

    // Center initial selected card on mobile so neighbor cards peek cleanly
    requestAnimationFrame(() => applyTierSelection(true, false));
  }

  root.innerHTML = `
    <div class="dom-root">
      ${renderNav()}
      <main>
        ${renderHero()}
        ${renderCasesSection()}
        ${renderApproach()}
        ${renderDiagnostic()}
        ${renderReviews()}
        ${renderTiers()}
        ${renderClosingBento()}
      </main>
      ${renderFooter()}
      ${renderFloatingDock()}
    </div>
  `;

  document.addEventListener("click", (e) => {
    const scrollTarget = e.target.closest("[data-scroll]");
    if (scrollTarget) {
      e.preventDefault();
      const id = scrollTarget.dataset.scroll;
      if (id === "top") window.scrollTo({ top: 0, behavior: "smooth" });
      else document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    const actionEl = e.target.closest("[data-action]");
    if (actionEl?.dataset.action === "scroll-diagnostic") {
      document.getElementById("diagnostic")?.scrollIntoView({ behavior: "smooth" });
    }
  });

  document.querySelectorAll(".dom-step-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.step = Number(tab.dataset.step) || 1;
      updateStepUi();
    });
  });

  document.querySelectorAll("[data-faq-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.faqIdx);
      state.faqOpen = state.faqOpen === idx ? -1 : idx;
      document.querySelectorAll(".dom-faq-item").forEach((item, i) => {
        const open = i === state.faqOpen;
        item.classList.toggle("is-open", open);
        const trig = item.querySelector("[data-faq-idx]");
        if (trig) trig.setAttribute("aria-expanded", String(open));
      });
    });
  });

  function bindHeroCarousel() {
    const portrait = document.getElementById("dom-hero-portrait");
    if (!portrait || heroGallery.length < 2) return;
    const slides = portrait.querySelectorAll(".dom-hero-slide");
    const dots = portrait.querySelectorAll("[data-hero-dot]");
    let current = 0;
    let timerId = null;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const goTo = (nextIdx) => {
      current = ((nextIdx % heroGallery.length) + heroGallery.length) % heroGallery.length;
      slides.forEach((s, i) => s.classList.toggle("is-active", i === current));
      dots.forEach((d, i) => d.classList.toggle("is-active", i === current));
    };

    const stopAuto = () => {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    };

    const startAuto = (delayMs = 4500) => {
      if (reduced) return;
      stopAuto();
      timerId = setInterval(() => goTo(current + 1), delayMs);
    };

    portrait.querySelectorAll("[data-hero-nav]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        goTo(current + Number(btn.dataset.heroNav || 1));
        startAuto(8000);
      });
    });

    dots.forEach((dot) => {
      dot.addEventListener("click", (e) => {
        e.stopPropagation();
        goTo(Number(dot.dataset.heroDot || 0));
        startAuto(8000);
      });
    });

    let touchStartX = 0;
    let touchStartY = 0;
    portrait.addEventListener(
      "touchstart",
      (e) => {
        const t = e.touches && e.touches[0];
        if (!t) return;
        touchStartX = t.clientX;
        touchStartY = t.clientY;
      },
      { passive: true }
    );
    portrait.addEventListener(
      "touchend",
      (e) => {
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - touchStartX;
        const dy = t.clientY - touchStartY;
        if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
          goTo(current + (dx < 0 ? 1 : -1));
          startAuto(8000);
        }
      },
      { passive: true }
    );

    portrait.addEventListener("mouseenter", stopAuto);
    portrait.addEventListener("mouseleave", () => startAuto(4500));
    startAuto(4500);
  }

  bindHeroCarousel();
  bindCaseEvents();
  bindStepEvents();
  bindTierEvents();

  document.addEventListener(
    "pointermove",
    (e) => {
      const card = e.target.closest(".dom-spot");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${((e.clientX - rect.left) / rect.width) * 100}%`);
      card.style.setProperty("--my", `${((e.clientY - rect.top) / rect.height) * 100}%`);
    },
    { passive: true }
  );

  const heroPortrait = document.getElementById("dom-hero-portrait");
  const heroSec = document.getElementById("top");
  if (heroPortrait && heroSec && window.innerWidth >= 1024 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    heroSec.addEventListener(
      "pointermove",
      (e) => {
        const r = heroSec.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        heroPortrait.style.transform = `translate3d(${(nx * -10).toFixed(1)}px, ${(ny * -8).toFixed(1)}px, 0)`;
      },
      { passive: true }
    );
    heroSec.addEventListener("pointerleave", () => {
      heroPortrait.style.transform = "translate3d(0,0,0)";
    });
  }

  const dock = document.getElementById("dom-dock");
  const progressBar = document.getElementById("dom-progress-bar");
  const handleScroll = () => {
    const sy = window.scrollY;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (progressBar) {
      progressBar.style.width = `${Math.min(100, (sy / maxScroll) * 100).toFixed(2)}%`;
    }
    const show = sy > 420 && window.innerWidth >= 1024;
    if (dock) {
      dock.classList.toggle("is-visible", show);
      dock.setAttribute("aria-hidden", String(!show));
    }
  };
  handleScroll();
  window.addEventListener("scroll", handleScroll, { passive: true });
  window.addEventListener("resize", handleScroll, { passive: true });

  if ("IntersectionObserver" in window) {
    const revealObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          en.target.classList.add("is-revealed");
          revealObs.unobserve(en.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => revealObs.observe(el));

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const countObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          const el = en.target;
          countObs.unobserve(el);
          const target = Number(el.dataset.count);
          const suffix = el.dataset.suffix || "";
          if (!target || reducedMotion) return;
          const start = performance.now();
          const dur = 1100;
          const tick = (now) => {
            const p = Math.min(1, (now - start) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            el.textContent = `${Math.round(target * eased)}${suffix}`;
            if (p < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
      },
      { threshold: 0.4 }
    );
    document.querySelectorAll("[data-count]").forEach((el) => countObs.observe(el));
  } else {
    document.querySelectorAll("[data-reveal]").forEach((el) => el.classList.add("is-revealed"));
  }

  const navSectionIds = ["cases", "approach", "diagnostic", "reviews", "tiers", "faq"].filter((id) =>
    document.getElementById(id)
  );
  if (navSectionIds.length && "IntersectionObserver" in window) {
    const navObs = new IntersectionObserver(
      (entries) => {
        const topEntry = entries
          .filter((en) => en.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!topEntry) return;
        document.querySelectorAll(".dom-nav-link").forEach((link) => {
          link.classList.toggle("is-active", link.dataset.scroll === topEntry.target.id);
        });
      },
      { rootMargin: "-26% 0px -50% 0px", threshold: [0.1, 0.35, 0.6] }
    );
    navSectionIds.forEach((id) => navObs.observe(document.getElementById(id)));
  }
}

if (typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
  } else {
    initApp();
  }
}
