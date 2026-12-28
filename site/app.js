/* ==========================================================================
   لوکال. — application
   Plain JavaScript. Works from file:// (no fetch, no modules, no framework).
   All texts and prices come from site/config.js.
   ========================================================================== */
(function () {
  "use strict";

  var C = window.COFFEE_CONFIG;
  var SD = window.SCENE_DATA;
  var UI = C.ui;

  /* ---------- tiny helpers ---------- */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
  function toFa(value) {
    return String(value).replace(/\d/g, function (d) { return FA_DIGITS[+d]; }).replace(/,/g, "٬");
  }
  function formatNumber(n) {
    return toFa(Number(n).toLocaleString("en-US"));
  }
  function formatPrice(n) {
    return formatNumber(n / 1000) + " " + UI.currency;
  }
  function priceHtml(n) {
    return '<span class="price-num">' + formatNumber(n / 1000) + '</span><span class="price-unit"> ' +
      UI.currency + "</span>";
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function brandHtml() {
    var name = C.brand;
    if (name.slice(-1) === ".") {
      return '<span class="brand-mark">' + name.slice(0, -1) + '</span><span class="brand-dot">.</span>';
    }
    return '<span class="brand-mark">' + name + "</span>";
  }
  function titleHtml(title) {
    var lines = String(title).split("/").map(function (s) { return s.trim(); }).filter(Boolean);
    return lines.map(function (line, i) {
      return '<span class="line ' + (i === 0 ? "line--thin" : "line--bold") + '">' + line + "</span>";
    }).join("");
  }
  function emailLink(cls) {
    return '<a class="' + cls + '" href="mailto:' + C.email + '" dir="ltr">' + C.email + "</a>";
  }

  var ICON = {
    close: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 2.5l11 11M13.5 2.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    check: '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M1.8 6.4l2.7 2.7 5.7-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  function roastBeanSvg(filled) {
    if (filled) {
      return '<svg viewBox="0 0 24 34" aria-hidden="true" focusable="false">' +
        '<ellipse cx="12" cy="17" rx="8.4" ry="14.4" fill="#b0663a"/>' +
        '<path d="M12 4.4c-3.4 6.6 3.2 12.4 0 25.2" fill="none" stroke="#f7f3ee" stroke-width="1.7" stroke-linecap="round" opacity=".82"/>' +
        "</svg>";
    }
    return '<svg viewBox="0 0 24 34" aria-hidden="true" focusable="false">' +
      '<ellipse cx="12" cy="17" rx="8.4" ry="14.4" fill="none" stroke="rgba(21,17,15,.3)" stroke-width="1.5"/>' +
      '<path d="M12 4.4c-3.4 6.6 3.2 12.4 0 25.2" fill="none" stroke="rgba(21,17,15,.24)" stroke-width="1.5" stroke-linecap="round"/>' +
      "</svg>";
  }
  function artBeanSvg(kind) {
    return '<svg class="bean-art bean-art--' + kind + '" viewBox="0 0 24 34" aria-hidden="true" focusable="false">' +
      '<ellipse cx="12" cy="17" rx="8.4" ry="14.4" fill="currentColor"/>' +
      '<path d="M12 4.4c-3.4 6.6 3.2 12.4 0 25.2" fill="none" stroke="#d0d6c4" stroke-width="1.7" stroke-linecap="round" opacity=".78"/>' +
      "</svg>";
  }

  /* ---------- scene frame files (shared by the loader and the scene) ---------- */

  var MOBILE_QUERY = "(max-width: 900px), (orientation: portrait) and (max-width: 1100px)";
  function framePack() { return window.matchMedia(MOBILE_QUERY).matches ? "mobile" : "desktop"; }
  function frameUrl(pack, idx) { return "assets/frames/" + pack + "/f_" + String(idx + 1).padStart(4, "0") + ".webp"; }

  /* ---------- storage ---------- */

  var CART_KEY = "local-coffee-cart-v1";
  var GRIND_KEY = "local-coffee-grind-v1";
  var store = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
    }
  };

  var GRINDS = C.scene.grinder.tools.map(function (t) { return t.grind; });
  var DEFAULT_GRIND = "متوسط";
  var PRODUCTS = {};
  C.products.items.forEach(function (p) { PRODUCTS[p.id] = p; });
  var PLAN = {
    id: C.plan.id,
    name: C.plan.name,
    price: C.plan.price,
    isPlan: true,
    tone: "plan",
    sub: UI.planCartSub
  };
  function itemInfo(id) { return PRODUCTS[id] || (id === PLAN.id ? PLAN : null); }

  var state = {
    grind: store.get(GRIND_KEY, DEFAULT_GRIND),
    reducedMotion: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  };
  if (GRINDS.indexOf(state.grind) === -1) state.grind = DEFAULT_GRIND;

  var cart = (function loadCart() {
    var raw = store.get(CART_KEY, []);
    var out = [];
    if (!Array.isArray(raw)) return out;
    raw.forEach(function (it) {
      if (!it || !itemInfo(it.id)) return;
      var info = itemInfo(it.id);
      var grind = GRINDS.indexOf(it.grind) !== -1 ? it.grind : state.grind;
      var qty = clamp(parseInt(it.qty, 10) || 1, 1, 99);
      var found = out.filter(function (o) { return o.id === it.id && o.grind === grind; })[0];
      if (found) found.qty = clamp(found.qty + qty, 1, 99);
      else out.push({ id: it.id, grind: grind, qty: qty });
    });
    return out;
  })();

  function saveCart() { store.set(CART_KEY, cart); }
  function cartCount() { return cart.reduce(function (s, it) { return s + it.qty; }, 0); }
  function cartTotal() { return cart.reduce(function (s, it) { return s + itemInfo(it.id).price * it.qty; }, 0); }
  function setGrind(grind) {
    if (GRINDS.indexOf(grind) === -1) return;
    state.grind = grind;
    store.set(GRIND_KEY, grind);
    updateGrindUI();
  }
  function addToCart(id, grind, qty) {
    var info = itemInfo(id);
    if (!info) return;
    if (GRINDS.indexOf(grind) === -1) grind = state.grind;
    qty = clamp(qty || 1, 1, 99);
    var found = cart.filter(function (it) { return it.id === id && it.grind === grind; })[0];
    if (found) found.qty = clamp(found.qty + qty, 1, 99);
    else cart.push({ id: id, grind: grind, qty: qty });
    saveCart();
    renderCart();
    updateCartCount();
    openCart();
  }

  /* ---------- markup builders: loader, header, menu, cart ---------- */

  function loaderMarkup() {
    return '<div class="loader" id="loader" role="status" aria-label="' + UI.loading + '">' +
      '<div class="loader-inner">' +
        '<div class="loader-brand">' + brandHtml() + "</div>" +
        '<div class="loader-track"><span class="loader-fill" id="loaderFill"></span></div>' +
      "</div></div>";
  }

  function headerMarkup() {
    var nav = C.nav.map(function (n) {
      return '<a class="nav-link" href="#' + n.id + '" data-scroll="' + n.id + '">' + n.label + "</a>";
    }).join("");
    return '<a class="skip-link" href="#main" id="skipLink">' + UI.skipToContent + "</a>" +
      '<header class="site-header" id="siteHeader">' +
        '<div class="header-inner">' +
          '<a class="brand" href="#scene" data-scroll="top" aria-label="' + C.brand + '">' + brandHtml() + "</a>" +
          '<nav class="main-nav" aria-label="' + UI.navLabel + '">' + nav + "</nav>" +
          '<div class="header-actions">' +
            '<button type="button" class="cart-pill" id="cartOpenBtn" aria-haspopup="dialog" aria-controls="cartPanel">' +
              UI.cartButton + ' <span class="dot">·</span> <span data-cart-count>' + toFa(0) + '</span>' +
            "</button>" +
            '<button type="button" class="menu-btn" id="menuOpenBtn" aria-label="' + UI.menuOpen + '" aria-expanded="false" aria-controls="mobileMenu">' +
              "<span></span><span></span>" +
            "</button>" +
          "</div>" +
        "</div>" +
      "</header>";
  }

  function menuMarkup() {
    var links = C.nav.map(function (n, i) {
      return '<a class="mobile-link" href="#' + n.id + '" data-scroll="' + n.id + '">' +
        '<span class="num">' + toFa(String(i + 1).padStart(2, "0")) + "</span><span>" + n.label + "</span></a>";
    }).join("");
    return '<div class="mobile-menu" id="mobileMenu" role="dialog" aria-modal="true" aria-label="' + UI.menuLabel + '" aria-hidden="true" inert>' +
      '<div class="menu-head">' +
        '<span class="brand">' + brandHtml() + "</span>" +
        '<button type="button" class="icon-btn" id="menuCloseBtn" aria-label="' + UI.menuClose + '">' + ICON.close + "</button>" +
      "</div>" +
      '<nav class="mobile-nav" aria-label="' + UI.navLabel + '">' + links + "</nav>" +
      '<div class="mobile-foot">' +
        '<button type="button" class="cart-pill" id="menuCartBtn">' + UI.cartButton + ' <span class="dot">·</span> <span data-cart-count>' + toFa(0) + '</span></button>' +
        emailLink("mobile-email") +
        '<span class="mobile-city">' + C.city + "</span>" +
      "</div>" +
    "</div>";
  }

  function cartShellMarkup() {
    return '<div class="cart-overlay" id="cartOverlay" aria-hidden="true"></div>' +
      '<aside class="cart-panel" id="cartPanel" role="dialog" aria-modal="true" aria-labelledby="cartTitle" aria-hidden="true" inert tabindex="-1">' +
        '<div class="cart-head">' +
          '<h2 class="cart-title" id="cartTitle">' + UI.cartTitle + ' <span class="cart-title-count" id="cartTitleCount"></span></h2>' +
          '<button type="button" class="icon-btn" id="cartCloseBtn" aria-label="' + UI.cartClose + '">' + ICON.close + "</button>" +
        "</div>" +
        '<div class="cart-body" id="cartBody"></div>' +
        '<div class="cart-foot" id="cartFoot"></div>' +
      "</aside>";
  }

  /* ---------- markup builders: scene ---------- */

  function sceneMomentExtra(i, m) {
    if (i === 0 || i === 4) {
      return '<div class="moment-actions">' + m.buttons.map(function (b) {
        return '<a class="btn btn--' + b.kind + '" href="#' + b.target + '" data-scroll="' + b.target + '">' + b.label + "</a>";
      }).join("") + "</div>";
    }
    if (i === 1) {
      var tools = C.scene.grinder.tools.map(function (t) {
        return '<label class="pill-radio"><input type="radio" name="scene-tool" value="' + t.grind + '" data-scene-tool' +
          (t.grind === state.grind ? " checked" : "") + '><span>' + t.name + "</span></label>";
      }).join("");
      return '<div class="moment-choices"><div class="pill-group" role="radiogroup" aria-label="' + UI.sceneChoice + '">' + tools + "</div></div>";
    }
    if (i === 2) {
      return '<div class="moment-stats">' + m.stats.map(function (s) {
        return '<div class="stat"><strong>' + s.value + "</strong><span>" + s.label + "</span></div>";
      }).join("") + "</div>";
    }
    return "";
  }

  function grainSizes(grind) {
    return C.scene.grinder.grainSizes[grind] || [0.6, 0.72, 0.84, 0.96, 1.08];
  }
  function grainSpans(grind) {
    return grainSizes(grind).map(function (s) {
      return '<span class="grain" style="--s:' + s + '"></span>';
    }).join("");
  }

  function sceneCards(i, m) {
    if (i === 1) {
      return '<aside class="moment-cards moment-cards--grind" aria-live="polite">' +
        '<div class="mini-card grind-card">' +
          '<span class="mini-label">' + C.scene.grinder.cardTitle + "</span>" +
          '<strong class="grind-value" id="sceneGrindValue">' + state.grind + "</strong>" +
          '<div class="grind-grains" id="sceneGrindGrains" aria-hidden="true">' + grainSpans(state.grind) + "</div>" +
        "</div>" +
      "</aside>";
    }
    if (i === 4) {
      return '<aside class="moment-cards moment-cards--two">' + m.cards.map(function (c) {
        return '<div class="mini-card info-card"><span class="mini-label">' + c.label + ':</span><strong>' + c.value + "</strong></div>";
      }).join("") + "</aside>";
    }
    return "";
  }

  function sceneMarkup() {
    var moments = C.scene.moments.map(function (m, i) {
      return '<article class="moment moment--' + (i + 1) + ' side-' + m.side + '" data-moment="' + i + '" aria-hidden="true" inert>' +
        '<div class="moment-text">' +
          '<div class="eyebrow"><span class="eyebrow-dot"></span><span>' + m.label + "</span></div>" +
          '<h2 class="scene-title">' + titleHtml(m.title) + "</h2>" +
          (m.body ? '<p class="moment-body">' + m.body + "</p>" : "") +
          sceneMomentExtra(i, m) +
        "</div>" +
        sceneCards(i, m) +
      "</article>";
    }).join("");
    var indicator = C.scene.indicator.map(function (name, i) {
      return '<button type="button" class="indicator-btn" data-jump-moment="' + i + '" aria-label="' + name + '">' +
        '<span class="indicator-line"></span><span class="indicator-label">' + name + "</span></button>";
    }).join("");
    return '<section class="scene" id="scene" aria-label="' + C.scene.moments[0].label + '">' +
      '<div class="scene-pin" id="scenePin">' +
        '<canvas class="scene-canvas" id="sceneCanvas" aria-hidden="true"></canvas>' +
        '<div class="scene-ui" id="sceneUi">' + moments + "</div>" +
        '<nav class="scene-indicator" aria-label="' + UI.sceneIndicator + '">' + indicator + "</nav>" +
        '<div class="scroll-hint" id="scrollHint" aria-hidden="true"><span class="mouse"><span class="mouse-wheel"></span></span><span>' + C.scene.scrollHint + "</span></div>" +
        '<p class="sr-only" id="sceneLive" aria-live="polite"></p>' +
      "</div>" +
    "</section>";
  }

  /* ---------- markup builders: lower sections ---------- */

  function sectionHead(sec, cls) {
    return '<div class="sec-head sec-head--split reveal ' + (cls || "") + '">' +
      '<div class="sec-head-main">' +
        '<div class="eyebrow"><span class="eyebrow-dot"></span><span>' + sec.label + "</span></div>" +
        '<h2 class="sec-title">' + titleHtml(sec.title) + "</h2>" +
      "</div>" +
      '<p class="sec-lead">' + sec.body + "</p>" +
    "</div>";
  }

  function productsMarkup() {
    var P = C.products;
    var cards = P.items.map(function (p, i) {
      var beans = "";
      for (var b = 1; b <= 5; b++) beans += roastBeanSvg(b <= p.roast);
      return '<article class="product-card tone-' + p.tone + ' reveal" style="--d:' + (i * 0.08) + 's">' +
        '<div class="product-top">' + (p.badge ? '<span class="product-badge">' + p.badge + "</span>" : "") + "</div>" +
        '<figure class="product-fig"><img class="product-bag" src="' + p.bag + '" alt="' + p.name + ' — ' + p.origin + '" loading="lazy" decoding="async" draggable="false"></figure>' +
        '<div class="product-headrow"><h3 class="product-name">' + p.name + '</h3><span class="product-origin">' + p.origin + "</span></div>" +
        '<div class="product-rule"></div>' +
        '<div class="product-meta">' +
          '<div class="meta-row"><span class="meta-label">' + P.roastLabel + '</span><span class="roast-beans" role="img" aria-label="' + P.roastLabel + " " + toFa(p.roast) + ' از ۵">' + beans + "</span></div>" +
          '<div class="meta-row"><span class="meta-label">' + P.tasteLabel + '</span><span class="meta-value">' + p.taste + "</span></div>" +
        "</div>" +
        '<div class="product-foot">' +
          '<div class="product-price">' + priceHtml(p.price) + "</div>" +
          '<button type="button" class="btn btn--dark" data-add="' + p.id + '">' + UI.addToCart + "</button>" +
        "</div>" +
      "</article>";
    }).join("");
    return '<section class="section section--products" id="products" aria-labelledby="productsTitle">' +
      '<div class="container">' +
        sectionHead({ label: P.label, title: P.title, body: P.body }).replace("<h2 class=\"sec-title\">", "<h2 class=\"sec-title\" id=\"productsTitle\">") +
        '<div class="products-grid">' + cards + "</div>" +
      "</div>" +
    "</section>";
  }

  function finderMarkup() {
    var F = C.finder;
    function pillGroup(name, options, selected) {
      return '<div class="pill-group" role="radiogroup" aria-label="' + name + '">' + options.map(function (o) {
        return '<label class="pill-radio"><input type="radio" name="' + name + '" value="' + o + '"' + (o === selected ? " checked" : "") + '><span>' + o + "</span></label>";
      }).join("") + "</div>";
    }
    var selectedGrind = F.q1.options.filter(function (o) { return o.name === F.q1.default; })[0].grind;
    var selectedQ2 = F.q2.options.filter(function (o) { return o.name === F.q2.default; })[0];
    var first = PRODUCTS[selectedQ2.product];
    return '<section class="section section--finder" id="finder" aria-label="' + F.label + '">' +
      '<div class="container">' +
        '<div class="finder-panel reveal">' +
          '<div class="finder-q">' +
            '<div class="eyebrow"><span class="eyebrow-dot"></span><span>' + F.label + "</span></div>" +
            '<h2 class="sec-title" style="margin-top:12px">' + titleHtml(F.title) + "</h2>" +
            '<p class="finder-lead">' + F.body + "</p>" +
            '<div class="finder-question"><p class="finder-qtitle" id="finderQ1Label">' + F.q1.title + "</p>" +
              pillGroup("finder-tool", F.q1.options.map(function (o) { return o.name; }), F.q1.default) + "</div>" +
            '<div class="finder-question"><p class="finder-qtitle" id="finderQ2Label">' + F.q2.title + "</p>" +
              pillGroup("finder-taste", F.q2.options.map(function (o) { return o.name; }), F.q2.default) + "</div>" +
          "</div>" +
          '<div class="finder-result tone-' + first.tone + '" id="finderResult" aria-live="polite">' +
            '<div class="finder-result-info">' +
              '<div class="finder-result-label"><span class="eyebrow-dot"></span><span>' + F.resultLabel + "</span></div>" +
              '<div class="finder-product-head"><h3 class="finder-name" id="finderName">' + first.name + '</h3><span class="finder-origin" id="finderOrigin">' + first.origin + "</span></div>" +
              '<p class="finder-reason" id="finderReason">' + selectedQ2.reason + "</p>" +
              '<p class="finder-grind">' + UI.grindColon + ' <strong id="finderGrind">' + selectedGrind + "</strong></p>" +
              '<div class="finder-buy"><div class="finder-price" id="finderPrice">' + priceHtml(first.price) + "</div>" +
                '<button type="button" class="btn btn--dark" id="finderAddBtn">' + UI.addToCart + "</button></div>" +
            "</div>" +
            '<div class="finder-bag-wrap"><img class="finder-bag" id="finderBag" src="' + first.bag + '" alt="' + first.name + '" loading="lazy" decoding="async" draggable="false"></div>' +
          "</div>" +
        "</div>" +
      "</div>" +
    "</section>";
  }

  function whyMarkup() {
    var W = C.why, T = W.tiles;
    var days = T.week.days.map(function (d, i) {
      return '<span class="day-box' + (i === 0 ? " is-first" : "") + '">' + d + "</span>";
    }).join("");
    var art = "";
    for (var i = 0; i < 6; i++) art += artBeanSvg(i === 2 ? "accent" : "dark");
    return '<section class="section section--why" id="why" aria-labelledby="whyTitle">' +
      '<div class="container">' +
        sectionHead({ label: W.label, title: W.title, body: W.body }).replace("<h2 class=\"sec-title\">", "<h2 class=\"sec-title\" id=\"whyTitle\">") +
        '<div class="why-grid">' +
          '<article class="tile tile--beans reveal">' +
            '<img class="tile-img" src="' + T.beans.image + '" alt="" loading="lazy" decoding="async">' +
            '<div class="tile-text"><h3>' + T.beans.title + "</h3><p>" + T.beans.body + "</p></div>" +
          "</article>" +
          '<article class="tile tile--grind reveal" style="--d:.08s">' +
            '<img class="tile-img" src="' + T.grind.image + '" alt="" loading="lazy" decoding="async">' +
            '<div class="tile-text"><h3>' + T.grind.title + "</h3><p>" + T.grind.body + "</p></div>" +
          "</article>" +
          '<article class="tile tile--week reveal">' +
            '<div class="tile-text"><h3>' + T.week.title + "</h3><p>" + T.week.body + "</p></div>" +
            '<div class="week-cal" role="img" aria-label="' + T.week.title + ' — ' + T.week.extra + '">' + days + '<span class="week-extra">' + T.week.extra + "</span></div>" +
          "</article>" +
          '<article class="tile tile--batches reveal" style="--d:.08s">' +
            '<div class="beans-art" aria-hidden="true">' + art + "</div>" +
            '<div class="tile-text"><h3>' + T.batches.title + "</h3><p>" + T.batches.body + "</p></div>" +
          "</article>" +
        "</div>" +
      "</div>" +
    "</section>";
  }

  function guideMarkup() {
    var G = C.guide;
    var pills = G.tools.map(function (t) {
      return '<label class="pill-radio"><input type="radio" name="guide-tool" value="' + t.name + '"' + (t.name === G.defaultTool ? " checked" : "") + '><span>' + t.name + "</span></label>";
    }).join("");
    var labels = G.rowLabels.map(function (l) { return '<span class="spec-label">' + l + "</span>"; }).join("");
    return '<section class="section section--guide" id="guide" aria-labelledby="guideTitle">' +
      '<div class="container">' +
        sectionHead({ label: G.label, title: G.title, body: G.body }).replace("<h2 class=\"sec-title\">", "<h2 class=\"sec-title\" id=\"guideTitle\">") +
        '<div class="guide-grid">' +
          '<figure class="guide-figure reveal"><img src="' + G.image + '" alt="' + G.imageAlt + '" loading="lazy" decoding="async"></figure>' +
          '<div class="guide-controls reveal" style="--d:.08s">' +
            '<div class="pill-group" role="radiogroup" aria-label="' + G.label + '">' + pills + "</div>" +
            '<div class="guide-row">' +
              '<span class="cups-label" id="guideCupsLabel">' + G.cupsLabel + "</span>" +
              '<div class="cup-counter" role="group" aria-labelledby="guideCupsLabel">' +
                '<button type="button" class="cup-btn" id="cupMinus" data-cup="dec" aria-label="' + UI.decrease + '">−</button>' +
                '<span class="cup-value" id="guideCups" aria-live="polite">' + toFa(G.defaultCups) + "</span>" +
                '<button type="button" class="cup-btn" id="cupPlus" data-cup="inc" aria-label="' + UI.increase + '">+</button>' +
              "</div>" +
            "</div>" +
            '<div class="guide-specs" id="guideSpecs">' +
              labels +
              '<span class="spec-value" id="specCoffee"></span>' +
              '<span class="spec-value" id="specWater"></span>' +
              '<span class="spec-value" id="specTemp"></span>' +
              '<span class="spec-value" id="specTime"></span>' +
              '<span class="spec-value" id="specGrind"></span>' +
            "</div>" +
            '<ol class="guide-steps" id="guideSteps"></ol>' +
          "</div>" +
        "</div>" +
      "</div>" +
    "</section>";
  }

  function planMarkup() {
    var P = C.plan;
    var points = P.points.map(function (pt) {
      return '<li><span class="check-icon">' + ICON.check + "</span><span>" + pt + "</span></li>";
    }).join("");
    return '<section class="section section--plan" id="plan" aria-labelledby="planTitle">' +
      '<div class="container">' +
        '<div class="plan-panel reveal">' +
          '<div class="plan-copy">' +
            '<div class="eyebrow"><span class="eyebrow-dot"></span><span>' + P.label + "</span></div>" +
            '<h2 class="sec-title" id="planTitle">' + titleHtml(P.title) + "</h2>" +
            '<p class="plan-lead">' + P.body + "</p>" +
            '<ul class="plan-points">' + points + "</ul>" +
            '<div class="plan-price">' + formatNumber(P.price / 1000) + ' ' + UI.currency + '<span class="per">' + UI.perMonth + "</span></div>" +
            '<button type="button" class="btn btn--cream" data-add-plan>' + P.button + "</button>" +
          "</div>" +
          '<div class="plan-media"><img src="' + P.image + '" alt="' + P.imageAlt + '" loading="lazy" decoding="async"></div>' +
        "</div>" +
      "</div>" +
    "</section>";
  }

  function storyMarkup() {
    var S = C.story;
    return '<section class="section section--story" id="story" aria-labelledby="storyTitle">' +
      '<div class="container">' +
        '<div class="story-grid">' +
          '<div class="story-copy reveal">' +
            '<div class="eyebrow"><span class="eyebrow-dot"></span><span>' + S.label + "</span></div>" +
            '<h2 class="sec-title" id="storyTitle">' + titleHtml(S.title) + "</h2>" +
            '<p class="story-large">' + S.large + "</p>" +
            '<p class="story-small">' + S.small + "</p>" +
            '<a class="btn btn--dark" href="#products" data-scroll="products">' + S.button + "</a>" +
          "</div>" +
          '<figure class="story-figure reveal" style="--d:.08s"><img src="' + S.image + '" alt="' + S.imageAlt + '" loading="lazy" decoding="async"></figure>' +
        "</div>" +
      "</div>" +
    "</section>";
  }

  function faqMarkup() {
    var F = C.faq;
    var items = F.items.map(function (it, i) {
      var open = i === 0;
      return '<div class="faq-item' + (open ? " is-open" : "") + '">' +
        '<h3><button type="button" class="faq-q" id="faq-q-' + i + '" aria-expanded="' + (open ? "true" : "false") + '" aria-controls="faq-a-' + i + '" data-faq="' + i + '">' +
          '<span class="faq-qtext">' + it.q + '</span><span class="faq-icon" aria-hidden="true"></span></button></h3>' +
        '<div class="faq-a" id="faq-a-' + i + '" role="region" aria-labelledby="faq-q-' + i + '"' + (open ? "" : " inert") + '><div class="faq-a-inner"><p>' + it.a + "</p></div></div>" +
      "</div>";
    }).join("");
    return '<section class="section section--faq" id="faq" aria-labelledby="faqTitle">' +
      '<div class="container">' +
        '<div class="faq-grid">' +
          '<div class="faq-intro reveal">' +
            '<div class="eyebrow"><span class="eyebrow-dot"></span><span>' + F.label + "</span></div>" +
            '<h2 class="sec-title" id="faqTitle">' + titleHtml(F.title) + "</h2>" +
            '<p class="faq-contact">' + F.body + "<br>" + emailLink("faq-email") + "</p>" +
          "</div>" +
          '<div class="faq-list reveal" style="--d:.06s" role="list">' + items + "</div>" +
        "</div>" +
      "</div>" +
    "</section>";
  }

  function footerMarkup() {
    var F = C.footer;
    var coffeeLinks = C.products.items.map(function (p) {
      return '<li><a class="footer-link" href="#products" data-scroll="products">' + p.name + "</a></li>";
    }).join("") + '<li><a class="footer-link" href="#plan" data-scroll="plan">' + F.planLink + "</a></li>";
    var sectionLinks = C.nav.map(function (n) {
      return '<li><a class="footer-link" href="#' + n.id + '" data-scroll="' + n.id + '">' + n.label + "</a></li>";
    }).join("");
    return '<footer class="site-footer" id="footer">' +
      '<div class="container">' +
        '<div class="footer-top reveal">' +
          '<h2 class="footer-headline">' + titleHtml(F.headline) + "</h2>" +
          '<a class="btn btn--cream" href="#products" data-scroll="products">' + F.button + "</a>" +
        "</div>" +
        '<div class="footer-cols">' +
          '<div class="footer-col footer-col--brand">' +
            '<div class="footer-brand">' + brandHtml() + "</div>" +
            '<p class="footer-tagline">' + F.tagline + "</p>" +
          "</div>" +
          '<div class="footer-col"><h3>' + F.colCoffee + '</h3><ul>' + coffeeLinks + "</ul></div>" +
          '<div class="footer-col"><h3>' + F.colSections + '</h3><ul>' + sectionLinks + "</ul></div>" +
          '<div class="footer-col"><h3>' + F.colContact + '</h3><ul><li><span class="footer-link">' + C.city + '</span></li><li>' + emailLink("footer-link footer-email") + "</li></ul></div>" +
        "</div>" +
        '<div class="footer-bottom">' +
          '<div class="footer-copy"><span>© ' + C.year + '</span><span class="brand-inline">' + C.brand + '</span><span>' + F.rights + "</span></div>" +
          '<a class="footer-top-link" href="#scene" data-scroll="top">' + F.backToTop + "</a>" +
        "</div>" +
      "</div>" +
    "</footer>";
  }

  /* ---------- cart rendering & order text ---------- */

  var currentOrderText = "";

  function buildOrderText() {
    var lines = [UI.orderHeading, "", UI.orderItems];
    cart.forEach(function (it, idx) {
      var info = itemInfo(it.id);
      lines.push(toFa(idx + 1) + ". " + info.name + (info.origin ? " — " + info.origin : ""));
      lines.push("   " + UI.orderGrind + ": " + it.grind);
      lines.push("   " + UI.orderQty + ": " + toFa(it.qty));
      lines.push("   " + UI.orderPrice + ": " + formatPrice(info.price * it.qty));
    });
    lines.push("");
    lines.push(UI.orderTotal + ": " + formatPrice(cartTotal()));
    lines.push("");
    lines.push(UI.orderName + ": " + UI.orderBlank);
    lines.push(UI.orderPhone + ": " + UI.orderBlank);
    lines.push(UI.orderAddress + ": " + UI.orderBlank);
    return lines.join("\n");
  }

  function orderMailto(text) {
    return "mailto:" + C.email + "?subject=" + encodeURIComponent(UI.orderSubject) +
      "&body=" + encodeURIComponent(text);
  }

  function renderCart() {
    var body = $("#cartBody"), foot = $("#cartFoot");
    if (!body || !foot) return;
    var count = cartCount();
    var titleCount = $("#cartTitleCount");
    if (titleCount) titleCount.textContent = count ? "(" + toFa(count) + ")" : "";
    currentOrderText = "";

    if (!cart.length) {
      foot.hidden = true;
      foot.innerHTML = "";
      body.innerHTML = '<div class="cart-empty">' +
        "<p>" + UI.cartEmpty + "</p>" +
        '<a class="btn btn--dark" href="#products" data-cart-empty-cta>' + UI.cartEmptyCta + "</a>" +
      "</div>";
      return;
    }

    foot.hidden = false;
    var items = cart.map(function (it, i) {
      var info = itemInfo(it.id);
      var thumb = info.isPlan
        ? '<div class="cart-thumb cart-thumb--plan">' + UI.planThumb + "</div>"
        : '<div class="cart-thumb tone-' + info.tone + '"><img src="' + info.bag + '" alt="" draggable="false"></div>';
      var sub = info.isPlan ? info.sub : info.origin;
      var options = GRINDS.map(function (g) {
        return '<option value="' + g + '"' + (g === it.grind ? " selected" : "") + ">" + g + "</option>";
      }).join("");
      return '<li class="cart-item" data-index="' + i + '">' + thumb +
        '<div class="cart-info">' +
          '<div class="cart-item-head"><h3 class="cart-item-name">' + info.name + "</h3>" +
            '<button type="button" class="cart-remove" data-action="remove" aria-label="' + UI.remove + " " + info.name + '">' + ICON.close + "</button></div>" +
          '<p class="cart-item-sub">' + sub + "</p>" +
          '<label class="cart-grind"><span>' + UI.grindLabel + '</span><select data-cart-grind aria-label="' + UI.grindLabel + " " + info.name + '">' + options + "</select></label>" +
          '<div class="cart-item-foot">' +
            '<div class="qty" role="group" aria-label="' + UI.orderQty + ' ' + info.name + '">' +
              '<button type="button" data-action="dec" aria-label="' + UI.decrease + '"' + (it.qty <= 1 ? " disabled" : "") + ">−</button>" +
              '<span class="qty-val" aria-live="polite">' + toFa(it.qty) + "</span>" +
              '<button type="button" data-action="inc" aria-label="' + UI.increase + '">+</button>' +
            "</div>" +
            '<span class="cart-price">' + formatPrice(info.price * it.qty) + "</span>" +
          "</div>" +
        "</div>" +
      "</li>";
    }).join("");

    body.innerHTML = '<ul class="cart-items" aria-label="' + UI.cartItemsLabel + '">' + items + "</ul>";
    foot.innerHTML =
      '<div class="cart-total"><span>' + UI.total + '</span><strong>' + formatPrice(cartTotal()) + "</strong></div>" +
      '<button type="button" class="btn btn--dark btn--block" id="checkoutBtn">' + UI.checkout + "</button>" +
      '<div class="order-note" id="orderNote" hidden>' +
        "<p>" + UI.orderReady + " " + emailLink("order-email-link") + "</p>" +
        '<button type="button" class="btn btn--outline" id="copyOrderBtn">' + UI.copyOrder + "</button>" +
        '<span class="order-copy-status" id="copyStatus" role="status"></span>' +
        '<textarea class="order-text" id="orderTextArea" readonly rows="8" aria-label="' + UI.copyOrder + '" hidden></textarea>' +
      "</div>";
  }

  function updateCartCount() {
    var n = toFa(cartCount());
    $$("[data-cart-count]").forEach(function (el) { el.textContent = n; });
  }

  function changeCartQty(index, delta) {
    var it = cart[index];
    if (!it) return;
    it.qty = clamp(it.qty + delta, 1, 99);
    saveCart(); renderCart(); updateCartCount();
  }

  function changeCartGrind(index, grind) {
    var it = cart[index];
    if (!it || GRINDS.indexOf(grind) === -1) return;
    var other = cart.filter(function (o, i) { return i !== index && o.id === it.id && o.grind === grind; })[0];
    if (other) {
      other.qty = clamp(other.qty + it.qty, 1, 99);
      cart.splice(index, 1);
    } else {
      it.grind = grind;
    }
    saveCart(); renderCart(); updateCartCount();
  }

  function removeCartItem(index) {
    if (!cart[index]) return;
    cart.splice(index, 1);
    saveCart(); renderCart(); updateCartCount();
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyOrderText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function submitOrder() {
    if (!cart.length) return;
    currentOrderText = buildOrderText();
    var note = $("#orderNote"), area = $("#orderTextArea"), status = $("#copyStatus"), btn = $("#copyOrderBtn");
    if (!note) return;
    note.hidden = false;
    if (status) status.textContent = "";
    if (area) { area.value = currentOrderText; area.hidden = true; }
    if (btn) btn.textContent = UI.copyOrder;
    // Open the visitor's mail app with the whole order.
    var a = document.createElement("a");
    a.href = orderMailto(currentOrderText);
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  /* ---------- grind card, finder, brew guide, FAQ ---------- */

  function updateGrindUI() {
    var val = $("#sceneGrindValue"), grains = $("#sceneGrindGrains");
    var sizes = grainSizes(state.grind);
    if (val) val.textContent = state.grind;
    if (grains) {
      var spans = $$(".grain", grains);
      if (spans.length !== sizes.length) {
        grains.innerHTML = grainSpans(state.grind);
      } else {
        spans.forEach(function (sp, i) { sp.style.setProperty("--s", sizes[i]); });
      }
    }
    $$('input[name="scene-tool"]').forEach(function (inp) { inp.checked = inp.value === state.grind; });
  }

  var finder = { tool: C.finder.q1.default, taste: C.finder.q2.default };

  function finderProduct() {
    var tool = C.finder.q1.options.filter(function (o) { return o.name === finder.tool; })[0] || C.finder.q1.options[0];
    var taste = C.finder.q2.options.filter(function (o) { return o.name === finder.taste; })[0] || C.finder.q2.options[0];
    return { tool: tool, taste: taste, product: PRODUCTS[taste.product], grind: tool.grind };
  }

  function updateFinder() {
    var f = finderProduct(), p = f.product, box = $("#finderResult");
    if (!box || !p) return;
    box.classList.remove("tone-beige", "tone-grey", "tone-green");
    box.classList.add("tone-" + p.tone);
    $("#finderName").textContent = p.name;
    $("#finderOrigin").textContent = p.origin;
    $("#finderReason").textContent = f.taste.reason;
    $("#finderGrind").textContent = f.grind;
    $("#finderPrice").innerHTML = priceHtml(p.price);
    var bag = $("#finderBag");
    bag.src = p.bag;
    bag.alt = p.name;
  }

  var guide = { tool: C.guide.defaultTool, cups: C.guide.defaultCups };

  function updateGuide() {
    var G = C.guide;
    var tool = G.tools.filter(function (t) { return t.name === guide.tool; })[0] || G.tools[0];
    guide.cups = clamp(guide.cups, G.minCups, G.maxCups);
    var cups = guide.cups;
    var set = function (id, text) { var el = $(id); if (el) el.textContent = text; };
    set("#specCoffee", toFa(tool.coffee * cups) + " " + UI.gram);
    set("#specWater", toFa(tool.water * cups) + " " + tool.waterUnit);
    set("#specTemp", tool.temp);
    set("#specTime", tool.time);
    set("#specGrind", tool.grind);
    set("#guideCups", toFa(cups));
    var minus = $("#cupMinus"), plus = $("#cupPlus");
    if (minus) minus.disabled = cups <= G.minCups;
    if (plus) plus.disabled = cups >= G.maxCups;
    var steps = $("#guideSteps");
    if (steps) {
      steps.innerHTML = tool.steps.map(function (s, i) {
        return '<li class="guide-step"><span class="step-num">' + toFa(i + 1) + '</span><span class="step-text">' + s + "</span></li>";
      }).join("");
    }
    $$('input[name="guide-tool"]').forEach(function (inp) { inp.checked = inp.value === guide.tool; });
  }

  function toggleFaq(btn) {
    var item = btn.closest(".faq-item");
    if (!item) return;
    var wasOpen = item.classList.contains("is-open");
    $$(".faq-item").forEach(function (other) {
      var open = !wasOpen && other === item;
      other.classList.toggle("is-open", open);
      var b = $(".faq-q", other), a = $(".faq-a", other);
      if (b) b.setAttribute("aria-expanded", open ? "true" : "false");
      if (a) {
        if (open) a.removeAttribute("inert");
        else a.setAttribute("inert", "");
      }
    });
  }

  /* ======================================================================
     SCENE ENGINE
     Scroll-driven canvas film: PCHIP frame curve, two 95ms low-pass
     filters, cross-blended frames, 28 reusable small canvases with
     willReadFrequently, decode 17 ahead / 6 behind, boxes drive layout.
     ====================================================================== */

  function makePchip(xs, ys) {
    var n = xs.length, h = [], d = [], m = [], i;
    for (i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) { m[i] = 0; }
      else {
        var w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
        m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
    }
    function edge(h0, h1, d0, d1) {
      var v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
      if (v * d0 <= 0) v = 0;
      else if (d0 * d1 <= 0 && Math.abs(v) > 3 * Math.abs(d0)) v = 3 * d0;
      return v;
    }
    m[0] = edge(h[0], h[1], d[0], d[1]);
    m[n - 1] = edge(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
    return function (x) {
      if (x <= xs[0]) return ys[0];
      if (x >= xs[n - 1]) return ys[n - 1];
      var lo = 0, hi = n - 1;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
      var t = (x - xs[lo]) / h[lo], t2 = t * t, t3 = t2 * t;
      var h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      return h00 * ys[lo] + h10 * h[lo] * m[lo] + h01 * ys[lo + 1] + h11 * h[lo] * m[lo + 1];
    };
  }

  function initScene(opts) {
    opts = opts || {};
    var sceneEl = $("#scene"), pinEl = $("#scenePin"), canvas = $("#sceneCanvas");
    var hintEl = $("#scrollHint"), liveEl = $("#sceneLive");
    if (!sceneEl || !pinEl || !canvas || !SD) return null;
    var ctx = canvas.getContext("2d", { alpha: false });
    var N = SD.frameCount, FRAME_W = SD.desktop.width, FRAME_H = SD.desktop.height;
    var TOTAL = SD.totalScreens;
    var mqMobile = window.matchMedia(MOBILE_QUERY);

    var moments = SD.moments.map(function (m, i) {
      var c = C.scene.moments[i] || {};
      return { start: m.start - 1, end: m.end - 1, hStart: m.hStart, hEnd: m.hEnd, box: m.box, side: c.side || "left", label: c.label || "", title: c.title || "" };
    });
    var momentEls = $$(".moment", sceneEl);
    var textEls = [], cardEls = [];
    momentEls.forEach(function (el) { textEls.push($(".moment-text", el)); cardEls.push($(".moment-cards", el)); });
    var indicatorBtns = $$(".indicator-btn", sceneEl);
    var centers = moments.map(function (m) { return (m.hStart + m.hEnd) / 2; });

    /* --- frame value from scroll position (screen heights) --- */
    var nx = [], ny = [];
    moments.forEach(function (m) { nx.push(m.hStart, m.hEnd); ny.push(m.start, m.end); });
    var hermite = makePchip(nx, ny);
    function frameAtH(h) { return clamp(hermite(clamp(h, 0, TOTAL)), 0, N - 1); }

    var INV_N = 7120, invF = new Float64Array(INV_N + 1), ii;
    for (ii = 0; ii <= INV_N; ii++) invF[ii] = frameAtH(TOTAL * ii / INV_N);
    function hFromFrame(f) {
      f = clamp(f, 0, N - 1);
      var lo = 0, hi = INV_N;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (invF[mid] <= f) lo = mid; else hi = mid; }
      var span = invF[hi] - invF[lo];
      var frac = span > 1e-9 ? (f - invF[lo]) / span : 0;
      return clamp((lo + clamp(frac, 0, 1)) * TOTAL / INV_N, 0, TOTAL);
    }

    /* --- frame pack + fixed pool of small canvases --- */
    var pack = framePack();
    var POOL_SIZE = 28;
    var poolW = mqMobile.matches ? 840 : 960;
    var poolH = Math.round(poolW * FRAME_H / FRAME_W);
    var pool = [], cache = new Map(), inflight = new Map();
    for (ii = 0; ii < POOL_SIZE; ii++) {
      var pcv = document.createElement("canvas");
      pcv.width = poolW; pcv.height = poolH;
      var pctx = pcv.getContext("2d", { willReadFrequently: true });
      pool.push({ cv: pcv, ctx: pctx, key: null });
    }

    var cssW = 1, cssH = 1, anchors = [], currentTy = [0, 0, 0, 0, 0];
    var rawFrame = 0, v1 = 0, v2 = 0, rawH = 0, lastScrollTime = -1e9;
    var lastDrawn = -1e9, lastT = 0, sceneDirty = true, lastPrefetchCenter = -999;
    var prefetchBusy = false, prefetchAgain = false;
    var activeIdx = -1, announceTimer = 0;
    var momentState = moments.map(function () { return { o: -1, y: NaN, live: null, inert: null, aria: null, vis: null }; });
    var hintState = -1;

    function currentCenter() { return clamp(Math.round(v2 || 0), 0, N - 1); }

    function acquireSlot(idx) {
      var s;
      for (s = 0; s < POOL_SIZE; s++) { if (pool[s].key === null) return s; }
      var c = currentCenter(), best = -1, bestD = -1;
      cache.forEach(function (slot, key) {
        if (key === idx) return;
        var d = Math.abs(key - c);
        if (d > bestD) { bestD = d; best = slot; }
      });
      if (best < 0) best = 0;
      var oldKey = pool[best].key;
      if (oldKey !== null) cache.delete(oldKey);
      pool[best].key = null;
      return best;
    }

    function loadFrame(idx) {
      if (idx < 0 || idx >= N) return Promise.resolve(false);
      if (cache.has(idx)) return Promise.resolve(true);
      if (inflight.has(idx)) return inflight.get(idx);
      var p = new Promise(function (resolve) {
        var img = new Image();
        img.decoding = "async";
        var done = false;
        function finish(ok) {
          if (done) return;
          done = true;
          if (ok && !cache.has(idx)) {
            var slot = acquireSlot(idx), entry = pool[slot];
            try {
              entry.ctx.setTransform(1, 0, 0, 1, 0, 0);
              entry.ctx.clearRect(0, 0, poolW, poolH);
              entry.ctx.drawImage(img, 0, 0, poolW, poolH);
              entry.key = idx;
              cache.set(idx, slot);
              sceneDirty = true;
            } catch (e) { /* draw failed; keep old slot */ }
          }
          resolve(ok);
        }
        img.onerror = function () { finish(false); };
        img.src = frameUrl(pack, idx);
        if (img.decode) {
          img.decode().then(function () { finish(true); }, function () {
            if (img.complete && img.naturalWidth > 0) finish(true);
            else { img.onload = function () { finish(true); }; img.onerror = function () { finish(false); }; }
          });
        } else {
          img.onload = function () { finish(true); };
        }
      });
      inflight.set(idx, p);
      p.then(function () { inflight.delete(idx); if (!prefetchBusy) schedulePrefetch(); });
      return p;
    }

    function schedulePrefetch() {
      if (prefetchBusy) { prefetchAgain = true; return; }
      runPrefetch();
    }

    function runPrefetch() {
      prefetchBusy = true;
      prefetchAgain = false;
      var center = currentCenter();
      var order = [0], d;
      for (d = 1; d <= 17; d++) { order.push(d); if (d <= 6) order.push(-d); }
      var todo = [];
      order.forEach(function (off) {
        var idx = center + off;
        if (idx >= 0 && idx < N && !cache.has(idx) && !inflight.has(idx)) todo.push(idx);
      });
      function lane() {
        if (prefetchAgain || !todo.length) return Promise.resolve();
        var idx = todo.shift();
        return loadFrame(idx).then(lane, lane);
      }
      Promise.all([lane(), lane(), lane()]).then(function () {
        prefetchBusy = false;
        if (prefetchAgain) { prefetchAgain = false; runPrefetch(); }
      });
    }

    /* --- layout: measured boxes keep all objects clear of text and cards --- */
    function computeAnchors() {
      var W = cssW, H = cssH, edge = Math.max(24, (W - 1320) / 2);
      pinEl.style.setProperty("--edge", edge + "px");
      var pr = pinEl.getBoundingClientRect();
      var mobile = mqMobile.matches;
      anchors = moments.map(function (m, i) {
        function rel(el) {
          var r = el.getBoundingClientRect();
          return { left: r.left - pr.left, top: r.top - pr.top - (currentTy[i] || 0), right: r.right - pr.left, bottom: r.bottom - pr.top - (currentTy[i] || 0), width: r.width, height: r.height };
        }
        var tr = rel(textEls[i]);
        var cr = cardEls[i] ? rel(cardEls[i]) : null;
        var free;
        if (mobile) {
          var contentTop = Math.min(tr.top, cr ? cr.top : Infinity);
          free = { x0: 14, x1: W - 14, y0: clamp(0.095 * H, 76, 96), y1: contentTop - 10 };
        } else {
          free = { x0: 20, x1: W - 20, y0: 84, y1: H - Math.max(46, 0.055 * H) };
          if (m.side === "right") free.x1 = Math.min(free.x1, tr.left - 28);
          else free.x0 = Math.max(free.x0, tr.right + 28);
          if (cr) {
            var ccx = (cr.left + cr.right) / 2;
            if (ccx < W / 2) free.x0 = Math.max(free.x0, cr.right + 22);
            else free.x1 = Math.min(free.x1, cr.left - 22);
          }
        }
        if (free.x1 - free.x0 < 80) { var mx = (free.x0 + free.x1) / 2; free.x0 = mx - 40; free.x1 = mx + 40; }
        var freeW = Math.max(80, free.x1 - free.x0);
        var freeH = Math.max(80, free.y1 - free.y0);
        var s0 = Math.min(W / FRAME_W, H / FRAME_H);
        var bw = (m.box[2] - m.box[0]) * FRAME_W * s0;
        var bh = (m.box[3] - m.box[1]) * FRAME_H * s0;
        var k = Math.min((freeW * 0.94) / bw, (freeH * 0.92) / bh);
        k = clamp(k, 0.3, 4.5);
        var scale = s0 * k;
        var cx = (free.x0 + free.x1) / 2;
        var cy = (free.y0 + free.y1) / 2;
        var tx = cx - FRAME_W * scale * ((m.box[0] + m.box[2]) / 2);
        var ty = cy - FRAME_H * scale * ((m.box[1] + m.box[3]) / 2);
        return { scale: scale, tx: tx, ty: ty, free: free, text: tr, cards: cr };
      });
      sceneDirty = true;
    }

    function placementAt(h) {
      if (!anchors.length) return { scale: 1, tx: 0, ty: 0 };
      if (h <= centers[0]) return anchors[0];
      var last = centers.length - 1;
      if (h >= centers[last]) return anchors[last];
      for (var i = 0; i < last; i++) {
        if (h <= centers[i + 1]) {
          var t = smoothstep(centers[i], centers[i + 1], h);
          var a = anchors[i], b = anchors[i + 1];
          return { scale: a.scale + (b.scale - a.scale) * t, tx: a.tx + (b.tx - a.tx) * t, ty: a.ty + (b.ty - a.ty) * t };
        }
      }
      return anchors[last];
    }

    /* --- text blocks move with the smoothed scroll --- */
    function updateMoments(h) {
      var i, m, o, y;
      for (i = 0; i < moments.length; i++) {
        m = moments[i]; o = 1; y = 0;
        if (h < m.hStart) {
          if (i > 0) {
            var prevEnd = moments[i - 1].hEnd;
            var q = clamp((h - prevEnd) / (m.hStart - prevEnd), 0, 1);
            var e = smoothstep(0.18, 0.86, q);
            o = e; y = (1 - e) * 90;
          }
        } else if (h > m.hEnd) {
          if (i < moments.length - 1) {
            var nextStart = moments[i + 1].hStart;
            var q2 = clamp((h - m.hEnd) / (nextStart - m.hEnd), 0, 1);
            var e2 = smoothstep(0, 0.52, q2);
            o = 1 - smoothstep(0.02, 0.58, q2); y = -90 * e2;
          }
        }
        if (state.reducedMotion) y = 0;
        currentTy[i] = y;
        var st = momentState[i], el = momentEls[i];
        var live = o > 0.55, inert = o <= 0.35, aria = o > 0.35 ? "false" : "true", vis = o > 0.008;
        if (Math.abs(o - st.o) > 0.002 || Math.abs(y - st.y) > 0.04 || live !== st.live || inert !== st.inert) {
          el.style.opacity = o < 0.004 ? "0" : o.toFixed(3);
          el.style.transform = "translate3d(0," + y.toFixed(2) + "px,0)";
          st.o = o; st.y = y;
        }
        if (vis !== st.vis) { el.style.visibility = vis ? "visible" : "hidden"; st.vis = vis; }
        if (live !== st.live) { el.classList.toggle("is-live", live); st.live = live; }
        if (inert !== st.inert) { if (inert) el.setAttribute("inert", ""); else el.removeAttribute("inert"); st.inert = inert; }
        if (aria !== st.aria) { el.setAttribute("aria-hidden", aria); st.aria = aria; }
      }
      // bottom scroll hint only at the start
      var ho = 1 - smoothstep(0.1, 0.4, h);
      if (Math.abs(ho - hintState) > 0.01) {
        hintState = ho;
        hintEl.style.opacity = ho.toFixed(3);
        hintEl.style.visibility = ho > 0.01 ? "visible" : "hidden";
      }
      // nearest moment indicator + quiet announcement after scrolling settles
      var active = 0, best = Infinity;
      for (i = 0; i < moments.length; i++) {
        m = moments[i];
        var dist = h < m.hStart ? m.hStart - h : (h > m.hEnd ? h - m.hEnd : 0);
        if (dist < best - 0.0001) { best = dist; active = i; }
      }
      if (active !== activeIdx) {
        activeIdx = active;
        indicatorBtns.forEach(function (b, bi) {
          b.classList.toggle("is-active", bi === active);
          if (bi === active) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
        });
        clearTimeout(announceTimer);
        announceTimer = setTimeout(function () {
          var mm = C.scene.moments[active];
          if (liveEl && mm) liveEl.textContent = mm.label + " — " + mm.title.replace(/\s*\/\s*/g, " ");
        }, state.reducedMotion ? 0 : 420);
      }
    }

    /* --- drawing --- */
    function pickSlot(idx) {
      if (cache.has(idx)) return cache.get(idx);
      if (idx >= 0 && idx < N && !inflight.has(idx)) loadFrame(idx);
      for (var d = 1; d <= 12; d++) {
        if (cache.has(idx - d)) return cache.get(idx - d);
        if (cache.has(idx + d)) return cache.get(idx + d);
      }
      return -1;
    }

    function renderScene(pos, h) {
      if (!cssW || !cssH) return;
      var aim = placementAt(h);
      var cw = canvas.width, ch = canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#c8c2c0";
      ctx.fillRect(0, 0, cw, ch);
      ctx.setTransform(cw / cssW, 0, 0, ch / cssH, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      var dw = FRAME_W * aim.scale, dh = FRAME_H * aim.scale;
      var f = clamp(pos, 0, N - 1);
      var i0 = Math.floor(f), frac = f - i0, i1 = Math.min(i0 + 1, N - 1);
      function drawIdx(idx) {
        var slot = pickSlot(idx);
        if (slot >= 0) ctx.drawImage(pool[slot].cv, aim.tx, aim.ty, dw, dh);
      }
      if (frac < 0.002 || i0 === i1) {
        drawIdx(i0);
      } else {
        drawIdx(i0);
        ctx.globalAlpha = frac;
        drawIdx(i1);
        ctx.globalAlpha = 1;
      }
      // on phones and upright tablets the picture melts into the background
      if (mqMobile.matches) {
        var g = ctx.createLinearGradient(0, cssH * 0.7, 0, cssH * 0.975);
        g.addColorStop(0, "rgba(200,194,192,0)");
        g.addColorStop(0.55, "rgba(200,194,192,0.88)");
        g.addColorStop(1, "rgba(200,194,192,1)");
        ctx.fillStyle = g;
        ctx.fillRect(0, cssH * 0.7, cssW, cssH * 0.3);
      }
    }

    function recalcLayout() {
      cssW = pinEl.clientWidth || window.innerWidth;
      cssH = pinEl.clientHeight || window.innerHeight;
      var dpr = Math.min(window.devicePixelRatio || 1, 1920 / cssW, 2);
      if (!(dpr > 0)) dpr = 1;
      var cw = Math.min(1920, Math.max(1, Math.round(cssW * dpr)));
      var ch = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      computeAnchors();
    }

    function readScroll() {
      var r = sceneEl.getBoundingClientRect();
      var pinH = pinEl.clientHeight || window.innerHeight;
      var total = Math.max(1, sceneEl.offsetHeight - pinH);
      rawH = clamp(-r.top / total, 0, 1) * TOTAL;
      rawFrame = frameAtH(rawH);
    }

    function loop(now) {
      requestAnimationFrame(loop);
      if (!lastT) lastT = now;
      var dt = clamp((now - lastT) / 1000, 0.001, 0.05);
      lastT = now;
      var idle = (now - lastScrollTime) > 150;
      var follow = idle ? Math.round(rawFrame) : rawFrame;
      var k = 1 - Math.exp(-dt / 0.095);
      v1 += (follow - v1) * k;
      v2 += (v1 - v2) * k;
      if (idle && Math.abs(v1 - follow) < 0.0006 && Math.abs(v2 - follow) < 0.0006) { v1 = follow; v2 = follow; }
      v2 = clamp(v2, 0, N - 1);
      var hS = hFromFrame(v2);
      updateMoments(hS);
      if (sceneDirty || Math.abs(v2 - lastDrawn) > 0.0004) {
        renderScene(v2, hS);
        lastDrawn = v2;
        sceneDirty = false;
      }
      var c = Math.round(v2);
      if (c !== lastPrefetchCenter) { lastPrefetchCenter = c; schedulePrefetch(); }
    }

    var resizeTimer = 0;
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { recalcLayout(); }, 110);
    }
    function onScroll() {
      readScroll();
      lastScrollTime = performance.now();
      if (opts.onScroll) opts.onScroll();
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });
    if (mqMobile.addEventListener) mqMobile.addEventListener("change", onResize);

    // initial state
    recalcLayout();
    readScroll();
    lastScrollTime = -1e9;
    v1 = v2 = Math.round(rawFrame);
    var hInit = hFromFrame(v2);
    updateMoments(hInit);
    renderScene(v2, hInit);
    lastDrawn = v2;
    sceneDirty = false;
    requestAnimationFrame(loop);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { recalcLayout(); });

    return {
      scrollToMoment: function (i) {
        var m = moments[clamp(i, 0, moments.length - 1)];
        if (!m) return;
        var hc = (m.hStart + m.hEnd) / 2;
        var pinH = pinEl.clientHeight || window.innerHeight;
        var total = Math.max(1, sceneEl.offsetHeight - pinH);
        var top = window.scrollY + sceneEl.getBoundingClientRect().top + (hc / TOTAL) * total;
        window.scrollTo({ top: Math.max(0, top), behavior: state.reducedMotion ? "auto" : "smooth" });
      }
    };
  }

  /* ---------- scrolling, overlays, loader, events, boot ---------- */

  var sceneCtl = null;
  var menuOpen = false, cartOpen = false;
  var lastFocusMenu = null, lastFocusCart = null;
  var menuEl, cartPanelEl, overlayEl, headerEl, menuBtn, cartOpenBtn, cartCloseBtn, menuCloseBtn;

  function scrollToTarget(id) {
    var behavior = state.reducedMotion ? "auto" : "smooth";
    if (id === "top" || id === "scene" || id === "main") {
      window.scrollTo({ top: 0, behavior: behavior });
      return;
    }
    var el = document.getElementById(id);
    if (!el) return;
    var top = el.getBoundingClientRect().top + window.scrollY - (72 + 8);
    window.scrollTo({ top: Math.max(0, top), behavior: behavior });
  }

  function focusables(container) {
    return $$('a[href], button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])', container)
      .filter(function (el) { return el.getClientRects().length > 0 && !el.disabled; });
  }

  function trapFocus(e, container) {
    if (e.key !== "Tab") return;
    var list = focusables(container);
    if (!list.length) return;
    var first = list[0], last = list[list.length - 1];
    if (!container.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function openMenu() {
    if (menuOpen) return;
    if (cartOpen) closeCart(true);
    menuOpen = true;
    lastFocusMenu = document.activeElement;
    menuEl.classList.add("is-open");
    menuEl.removeAttribute("inert");
    menuEl.setAttribute("aria-hidden", "false");
    menuBtn.setAttribute("aria-expanded", "true");
    document.body.classList.add("no-scroll", "menu-open");
    setTimeout(function () { menuCloseBtn.focus({ preventScroll: true }); }, 70);
  }

  function closeMenu(skipFocus) {
    if (!menuOpen) return;
    menuOpen = false;
    menuEl.classList.remove("is-open");
    menuEl.setAttribute("inert", "");
    menuEl.setAttribute("aria-hidden", "true");
    menuBtn.setAttribute("aria-expanded", "false");
    document.body.classList.remove("no-scroll", "menu-open");
    if (!skipFocus && lastFocusMenu && lastFocusMenu.focus) lastFocusMenu.focus({ preventScroll: true });
  }

  function openCart() {
    if (cartOpen) return;
    lastFocusCart = document.activeElement;
    cartOpen = true;
    overlayEl.classList.add("is-open");
    overlayEl.setAttribute("aria-hidden", "false");
    cartPanelEl.classList.add("is-open");
    cartPanelEl.removeAttribute("inert");
    cartPanelEl.setAttribute("aria-hidden", "false");
    document.body.classList.add("no-scroll", "cart-open");
    setTimeout(function () { cartCloseBtn.focus({ preventScroll: true }); }, 90);
  }

  function closeCart(skipFocus) {
    if (!cartOpen) return;
    cartOpen = false;
    overlayEl.classList.remove("is-open");
    overlayEl.setAttribute("aria-hidden", "true");
    cartPanelEl.classList.remove("is-open");
    cartPanelEl.setAttribute("aria-hidden", "true");
    cartPanelEl.setAttribute("inert", "");
    document.body.classList.remove("no-scroll", "cart-open");
    if (!skipFocus) {
      var target = lastFocusCart;
      if (!target || !document.contains(target) || (menuEl && menuEl.contains(target)) || target.getClientRects().length === 0) target = cartOpenBtn;
      if (target && target.focus) target.focus({ preventScroll: true });
    }
  }

  function refocusCart(index, action) {
    var li = cartPanelEl.querySelector('.cart-item[data-index="' + index + '"]');
    if (li) {
      var el = li.querySelector('[data-action="' + action + '"]');
      if (el && !el.disabled) { el.focus({ preventScroll: true }); return; }
      if (action === "dec") {
        var inc = li.querySelector('[data-action="inc"]');
        if (inc) { inc.focus({ preventScroll: true }); return; }
      }
      var other = li.querySelector('[data-action="remove"]');
      if (other) { other.focus({ preventScroll: true }); return; }
    }
    var items = cartPanelEl.querySelectorAll(".cart-item");
    if (items.length) {
      var last = items[items.length - 1].querySelector('[data-action="remove"]');
      if (last) { last.focus({ preventScroll: true }); return; }
    }
    var emptyCta = cartPanelEl.querySelector("[data-cart-empty-cta]");
    if (emptyCta) { emptyCta.focus({ preventScroll: true }); return; }
    if (cartCloseBtn) cartCloseBtn.focus({ preventScroll: true });
  }

  function handleCartClick(e) {
    var emptyCta = e.target.closest("[data-cart-empty-cta]");
    if (emptyCta) {
      e.preventDefault();
      closeCart(true);
      setTimeout(function () { scrollToTarget("products"); }, 30);
      return;
    }
    var actionBtn = e.target.closest("[data-action]");
    if (actionBtn) {
      var li = actionBtn.closest(".cart-item");
      if (!li) return;
      var index = parseInt(li.getAttribute("data-index"), 10);
      var action = actionBtn.getAttribute("data-action");
      if (action === "dec") changeCartQty(index, -1);
      else if (action === "inc") changeCartQty(index, 1);
      else if (action === "remove") removeCartItem(index);
      refocusCart(index, action === "inc" ? "inc" : "dec");
      return;
    }
    if (e.target.closest("#checkoutBtn")) { submitOrder(); return; }
    if (e.target.closest("#copyOrderBtn")) {
      var btn = $("#copyOrderBtn"), status = $("#copyStatus"), area = $("#orderTextArea");
      copyOrderText(currentOrderText || buildOrderText()).then(function (ok) {
        if (ok) {
          if (btn) btn.textContent = UI.copied;
          if (status) status.textContent = "";
        } else {
          if (status) status.textContent = UI.copyFailed;
          if (area) {
            area.value = currentOrderText || buildOrderText();
            area.hidden = false;
            area.focus();
            area.select();
          }
        }
      });
    }
  }

  function initReveal() {
    var els = $$(".reveal");
    if (state.reducedMotion || !("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -5% 0px" });
    els.forEach(function (el) { io.observe(el); });
  }

  function initLoader() {
    var loader = $("#loader"), fill = $("#loaderFill");
    if (!loader) return;
    var pack = framePack();
    function loadImage(i, decode) {
      return new Promise(function (resolve) {
        var img = new Image(), done = false;
        function fin() { if (done) return; done = true; resolve(); }
        img.onerror = fin;
        if (decode) img.decoding = "async";
        img.src = frameUrl(pack, i);
        if (decode && img.decode) {
          img.decode().then(fin, function () {
            if (img.complete && img.naturalWidth > 0) fin();
            else { img.onload = fin; img.onerror = fin; }
          });
        } else {
          img.onload = fin;
        }
      });
    }
    var N = SD.frameCount, essential = [], i;
    for (i = 0; i < N; i += 4) essential.push(i);
    var total = essential.length, done = 0, opened = false, bgStarted = false;
    var loaded = new Array(N).fill(false);
    var start = performance.now();
    var minDelay = state.reducedMotion ? 250 : 520;
    var hardTimer = 0;

    function startBackground() {
      if (bgStarted) return;
      bgStarted = true;
      /* any essential frame not ready at the hard cap stays first in the background queue */
      var rest = [];
      for (var j = 0; j < N; j++) if (!loaded[j]) rest.push(j);
      setTimeout(function () {
        var q = rest.slice();
        function blane() {
          var idx = q.shift();
          if (idx === undefined) return Promise.resolve();
          if (loaded[idx]) return blane();
          return loadImage(idx, false).then(function () {
            loaded[idx] = true;
            return new Promise(function (r) { setTimeout(r, 18); });
          }).then(blane);
        }
        Promise.all([blane(), blane()]).catch(function () {});
      }, 300);
    }

    function open() {
      if (opened) return;
      opened = true;
      clearTimeout(hardTimer);
      fill.style.transform = "scaleX(1)";
      loader.classList.add("is-done");
      document.body.classList.remove("is-loading");
      startBackground();
      setTimeout(function () { loader.setAttribute("hidden", ""); }, state.reducedMotion ? 30 : 680);
    }

    function complete() {
      if (done < total || opened) return;
      clearTimeout(hardTimer);
      var wait = Math.max(0, minDelay - (performance.now() - start));
      setTimeout(open, wait);
    }

    /* fade takes 0.55s; the 4.5s cap keeps the whole loader under 6s even with page startup delay */
    hardTimer = setTimeout(open, 4500);
    var queue = essential.slice();
    function lane() {
      var idx = queue.shift();
      if (idx === undefined) return Promise.resolve();
      return loadImage(idx, true).then(function () {
        loaded[idx] = true;
        done++;
        fill.style.transform = "scaleX(" + clamp(done / total, 0.01, 1).toFixed(3) + ")";
        if (done >= total) complete();
        return lane();
      });
    }
    Promise.all([lane(), lane(), lane(), lane(), lane(), lane()]).then(complete);
  }

  function initApp() {
    document.documentElement.classList.add("js");
    document.title = C.metaTitle || C.brand;
    var app = $("#app");
    if (!app) return;

    app.innerHTML =
      loaderMarkup() +
      headerMarkup() +
      menuMarkup() +
      cartShellMarkup() +
      '<main id="main" tabindex="-1">' +
        sceneMarkup() +
        '<div class="lower">' +
          productsMarkup() + finderMarkup() + whyMarkup() + guideMarkup() + planMarkup() + storyMarkup() + faqMarkup() +
        "</div>" +
      "</main>" +
      footerMarkup();

    headerEl = $("#siteHeader");
    menuEl = $("#mobileMenu");
    overlayEl = $("#cartOverlay");
    cartPanelEl = $("#cartPanel");
    menuBtn = $("#menuOpenBtn");
    menuCloseBtn = $("#menuCloseBtn");
    cartOpenBtn = $("#cartOpenBtn");
    cartCloseBtn = $("#cartCloseBtn");
    var productsEl = $("#products");

    function updateHeader() {
      if (!headerEl || !productsEl) return;
      var r = productsEl.getBoundingClientRect();
      headerEl.classList.toggle("is-solid", r.top <= 72.5);
    }

    renderCart();
    updateCartCount();
    updateGrindUI();
    updateFinder();
    updateGuide();

    sceneCtl = initScene({ onScroll: updateHeader });
    updateHeader();
    initReveal();

    /* header + menu + cart open/close */
    menuBtn.addEventListener("click", openMenu);
    menuCloseBtn.addEventListener("click", function () { closeMenu(); });
    cartOpenBtn.addEventListener("click", openCart);
    cartCloseBtn.addEventListener("click", function () { closeCart(); });
    overlayEl.addEventListener("click", function () { closeCart(); });
    $("#menuCartBtn").addEventListener("click", function () {
      closeMenu(true);
      openCart();
    });
    cartPanelEl.addEventListener("click", handleCartClick);
    cartPanelEl.addEventListener("change", function (e) {
      var sel = e.target.closest("[data-cart-grind]");
      if (!sel) return;
      var li = sel.closest(".cart-item");
      if (li) {
        var idx = parseInt(li.getAttribute("data-index"), 10);
        changeCartGrind(idx, sel.value);
        var nli = cartPanelEl.querySelector('.cart-item[data-index="' + idx + '"]') || cartPanelEl.querySelector(".cart-item");
        var nsel = nli ? nli.querySelector("[data-cart-grind]") : null;
        if (nsel) nsel.focus({ preventScroll: true });
      }
    });

    /* global clicks */
    document.addEventListener("click", function (e) {
      var jump = e.target.closest("[data-jump-moment]");
      if (jump) {
        if (sceneCtl) sceneCtl.scrollToMoment(parseInt(jump.getAttribute("data-jump-moment"), 10));
        return;
      }
      var cupBtn = e.target.closest("[data-cup]");
      if (cupBtn) {
        guide.cups += cupBtn.getAttribute("data-cup") === "inc" ? 1 : -1;
        updateGuide();
        return;
      }
      var scrollEl = e.target.closest("[data-scroll]");
      if (scrollEl) {
        e.preventDefault();
        var id = scrollEl.getAttribute("data-scroll");
        if (scrollEl.closest("#mobileMenu")) {
          closeMenu(true);
          setTimeout(function () { scrollToTarget(id); }, 30);
        } else if (scrollEl.closest("#cartPanel")) {
          closeCart(true);
          setTimeout(function () { scrollToTarget(id); }, 30);
        } else {
          scrollToTarget(id);
        }
        return;
      }
      var add = e.target.closest("[data-add]");
      if (add) { addToCart(add.getAttribute("data-add"), state.grind); return; }
      if (e.target.closest("[data-add-plan]")) { addToCart(PLAN.id, state.grind); return; }
      var faqBtn = e.target.closest(".faq-q");
      if (faqBtn) { toggleFaq(faqBtn); return; }
      if (e.target.closest("#finderAddBtn")) {
        var f = finderProduct();
        if (f.product) { setGrind(f.grind); addToCart(f.product.id, f.grind); }
        return;
      }
      var skip = e.target.closest("#skipLink");
      if (skip) {
        e.preventDefault();
        var main = $("#main");
        if (main) main.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    });

    /* global changes (radio pills, selects) */
    document.addEventListener("change", function (e) {
      var t = e.target;
      if (t.matches('input[name="scene-tool"]')) { setGrind(t.value); return; }
      if (t.matches('input[name="finder-tool"]')) { finder.tool = t.value; updateFinder(); return; }
      if (t.matches('input[name="finder-taste"]')) { finder.taste = t.value; updateFinder(); return; }
      if (t.matches('input[name="guide-tool"]')) { guide.tool = t.value; updateGuide(); return; }
    });

    /* keyboard: Esc closes, Tab stays in open overlay */
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" || e.key === "Esc") {
        if (menuOpen) { e.preventDefault(); closeMenu(); }
        else if (cartOpen) { e.preventDefault(); closeCart(); }
        return;
      }
      if (e.key === "Tab") {
        if (menuOpen) trapFocus(e, menuEl);
        else if (cartOpen) trapFocus(e, cartPanelEl);
      }
    });

    initLoader();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initApp);
  else initApp();
})();
