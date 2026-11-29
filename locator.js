/* BG Courier Locator for ConvertBuilder checkouts. Vanilla JS, no dependencies. */
(function () {
  "use strict";

  var CSS_HREF_RE = /locator\.css(\?|$)/;
  var STYLE_ID = "bgl-locator-css";
  var ROOT_SEL = "#bg-courier-locator, [data-bg-courier-locator]";

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function dashfix(s) {
    return String(s || "").replace(/[\u2013\u2014\u2212]/g, "-").trim();
  }

  function parsePrice(v, fallback) {
    if (v == null || v === "") return fallback;
    var n = parseFloat(String(v).replace(",", ".").replace(/[^\d.]/g, ""));
    return isFinite(n) ? n : fallback;
  }

  function formatPrice(n, currency) {
    var s = (Math.round(n * 100) / 100).toFixed(2).replace(".", ",");
    return s + (currency || "€");
  }

  var DIGRAPHS = [
    ["sht", "щ"], ["sch", "щ"], ["zh", "ж"], ["ts", "ц"], ["ch", "ч"],
    ["sh", "ш"], ["yu", "ю"], ["ya", "я"], ["yo", "йо"], ["ju", "ю"], ["ja", "я"]
  ];
  var LAT = {
    a: "а", b: "б", c: "ц", d: "д", e: "е", f: "ф", g: "г", h: "х",
    i: "и", j: "й", k: "к", l: "л", m: "м", n: "н", o: "о", p: "п",
    q: "я", r: "р", s: "с", t: "т", u: "у", v: "в", w: "в", x: "кс",
    y: "й", z: "з"
  };

  function normalize(s) {
    s = dashfix(s).toLowerCase();
    try { s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
    var i, pair;
    for (i = 0; i < DIGRAPHS.length; i++) {
      pair = DIGRAPHS[i];
      s = s.split(pair[0]).join(pair[1]);
    }
    s = s.replace(/[a-z]/g, function (ch) { return LAT[ch] || ch; });
    s = s.replace(/й/g, "и").replace(/ь/g, "");
    return s.replace(/\s+/g, " ").trim();
  }

  function haystack(o) {
    return normalize([o.name, o.nameEn, o.city, o.cityEn, o.address, o.zip, o.id].join(" "));
  }

  function injectCss(scriptEl) {
    if (document.getElementById(STYLE_ID)) return;
    if ($all("link[rel='stylesheet']").some(function (l) { return CSS_HREF_RE.test(l.href || ""); })) return;
    var href = "";
    if (scriptEl && scriptEl.src) href = scriptEl.src.replace(/locator\.js(\?.*)?$/, "locator.css$1");
    if (href) {
      var link = document.createElement("link");
      link.id = STYLE_ID;
      link.rel = "stylesheet";
      link.href = href;
      document.head.appendChild(link);
    }
  }

  function hideNativeField(name) {
    $all("input[name='" + name + "'], textarea[name='" + name + "']").forEach(function (el) {
      el.classList.add("bgl-native-hidden");
      el.setAttribute("tabindex", "-1");
      if (el.id) {
        $all("label[for='" + el.id + "']").forEach(function (lab) {
          lab.classList.add("bgl-native-hidden");
        });
      }
    });
  }

  function setNative(name, value) {
    $all("input[name='" + name + "'], textarea[name='" + name + "']").forEach(function (el) {
      el.value = value;
      try {
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } catch (e) {}
    });
  }

  function methodScore(text, courier, typ) {
    var t = normalize(text);
    var cOk = courier === "econt" ? t.indexOf("еконт") >= 0 : t.indexOf("спиди") >= 0;
    if (!cOk) return 0;
    var words = typ === "address" ? ["адрес"] : typ === "box" ? ["автомат", "еконтомат", "apt"] : ["офис"];
    var i;
    for (i = 0; i < words.length; i++) {
      if (t.indexOf(words[i]) >= 0) return 3;
    }
    if (typ !== "address" && t.indexOf("офис") >= 0) return 1;
    return 0;
  }

  function clickShipping(courier, typ) {
    var best = null, bestScore = 0;
    var nodes = $all("input[type='radio'], option");
    nodes.forEach(function (el) {
      var labelText = "";
      if (el.id) {
        $all("label[for='" + el.id + "']").forEach(function (lab) { labelText += " " + lab.textContent; });
      }
      if (el.parentElement) labelText += " " + el.parentElement.textContent;
      labelText += " " + (el.value || "") + " " + (el.getAttribute("title") || "");
      var score = methodScore(labelText, courier, typ);
      if (score > bestScore) { bestScore = score; best = el; }
    });
    if (!best) return false;
    if (best.tagName === "OPTION") {
      best.selected = true;
      if (best.parentElement) {
        try { best.parentElement.dispatchEvent(new Event("change", { bubbles: true })); } catch (e) {}
      }
      return true;
    }
    best.checked = true;
    try {
      best.dispatchEvent(new Event("input", { bubbles: true }));
      best.dispatchEvent(new Event("change", { bubbles: true }));
      best.click();
    } catch (e) {}
    return true;
  }

  function cfgFrom(el) {
    var d = el.dataset || {};
    return {
      url: d.officesUrl || d.offices || "data/offices.json",
      currency: d.currency || "€",
      days: d.days || "1-3 работни дни",
      prices: {
        econt: {
          office: parsePrice(d.priceEcontOffice, 3.5),
          box: parsePrice(d.priceEcontBox, parsePrice(d.priceEcontOffice, 3.5)),
          address: parsePrice(d.priceEcontAddress, 4.5)
        },
        speedy: {
          office: parsePrice(d.priceSpeedyOffice, 3),
          box: parsePrice(d.priceSpeedyBox, parsePrice(d.priceSpeedyOffice, 3)),
          address: parsePrice(d.priceSpeedyAddress, 4)
        }
      }
    };
  }

  function courierLabel(c) { return c === "econt" ? "Еконт" : "Спиди"; }
  function typeLabel(t) { return t === "box" ? "автомат" : t === "address" ? "адрес" : "офис"; }

  function formatSelection(courier, typ, office, addr) {
    if (typ === "address") {
      var parts = [];
      if (addr.city) parts.push("гр. " + addr.city);
      if (addr.zip) parts.push(addr.zip);
      if (addr.line) parts.push(addr.line);
      return courierLabel(courier) + " до адрес: " + parts.join(", ");
    }
    return courierLabel(courier) + " " + typeLabel(typ) + " " + office.id + " " + office.name + ", " + office.address;
  }

  function build(root, cfg, data) {
    var offices = (data.offices || []).map(function (o) {
      o.name = dashfix(o.name);
      o.address = dashfix(o.address);
      o.city = dashfix(o.city);
      o._q = haystack(o);
      return o;
    });

    var state = {
      tab: "office",
      courier: "econt",
      query: "",
      selected: null,
      addr: { city: "", zip: "", line: "" }
    };

    root.className = (root.className ? root.className + " " : "") + "bgl-root";
    root.innerHTML = [
      '<div class="bgl-title">Доставка</div>',
      '<div class="bgl-tabs" role="tablist">',
      tabBtn("office", "До офис"),
      tabBtn("box", "До автомат"),
      tabBtn("address", "До адрес"),
      "</div>",
      '<div class="bgl-cards" data-role="cards"></div>',
      '<div data-role="panel"></div>',
      '<div class="bgl-error" data-role="error" role="alert"></div>'
    ].join("");

    function tabBtn(id, label) {
      return '<button type="button" class="bgl-tab" role="tab" data-tab="' + id + '" aria-selected="false">' + label + "</button>";
    }

    var panel = $("[data-role='panel']", root);
    var cards = $("[data-role='cards']", root);
    var errorBox = $("[data-role='error']", root);

    function price(c, t) { return cfg.prices[c][t]; }

    function renderCards() {
      var html = ["econt", "speedy"].map(function (c) {
        var p = formatPrice(price(c, state.tab), cfg.currency);
        var checked = state.courier === c ? "true" : "false";
        return (
          '<button type="button" class="bgl-card" role="radio" aria-checked="' + checked + '" data-courier="' + c + '">' +
            '<span class="bgl-logo bgl-logo-' + c + '">' + courierLabel(c) + "</span>" +
            '<span class="bgl-card-body">' +
              '<span class="bgl-card-name">' + courierLabel(c) + "</span>" +
              '<span class="bgl-card-meta">' + p + " · " + cfg.days + "</span>" +
            "</span>" +
            '<span class="bgl-radio" aria-hidden="true"></span>' +
          "</button>"
        );
      });
      cards.innerHTML = html.join("");
    }

    function scoreOffice(o, q) {
      var city = normalize(o.city);
      var name = normalize(o.name);
      if (city === q) return 100;
      if (city.indexOf(q) === 0) return 80;
      if (city.indexOf(q) >= 0) return 60;
      if (name.indexOf(q) === 0) return 50;
      if (name.indexOf(q) >= 0) return 30;
      if (o._q.indexOf(q) >= 0) return 10;
      return 0;
    }
    function filtered() {
      var q = normalize(state.query);
      var list = offices.filter(function (o) {
        return o.courier === state.courier && o.type === state.tab;
      });
      if (q.length < 2) return { rows: [], needQuery: true, total: list.length };
      var scored = list.map(function (o) { return { o: o, s: scoreOffice(o, q) }; }).filter(function (x) { return x.s > 0; });
      scored.sort(function (a, b) {
        if (b.s !== a.s) return b.s - a.s;
        var c = a.o.city.localeCompare(b.o.city, "bg");
        if (c) return c;
        return a.o.name.localeCompare(b.o.name, "bg");
      });
      return { rows: scored.slice(0, 80).map(function (x) { return x.o; }), needQuery: false, total: scored.length, clipped: scored.length > 80 };
    }

    function renderPanel() {
      $all(".bgl-tab", root).forEach(function (btn) {
        btn.setAttribute("aria-selected", btn.getAttribute("data-tab") === state.tab ? "true" : "false");
      });
      if (state.tab === "address") {
        panel.innerHTML =
          '<div class="bgl-address-fields">' +
            '<div><label class="bgl-label" for="bgl-city">Град</label>' +
            '<input class="bgl-input" id="bgl-city" name="bgl-city" type="text" autocomplete="address-level2" value=""></div>' +
            '<div><label class="bgl-label" for="bgl-zip">Пощенски код</label>' +
            '<input class="bgl-input" id="bgl-zip" name="bgl-zip" type="text" inputmode="numeric" autocomplete="postal-code" value=""></div>' +
            '<div><label class="bgl-label" for="bgl-line">Адрес</label>' +
            '<input class="bgl-input" id="bgl-line" name="bgl-line" type="text" autocomplete="street-address" value=""></div>' +
          "</div>";
        $("#bgl-city", root).value = state.addr.city;
        $("#bgl-zip", root).value = state.addr.zip;
        $("#bgl-line", root).value = state.addr.line;
        return;
      }
      var res = filtered();
      var listHtml = "";
      if (res.needQuery) {
        listHtml = '<p class="bgl-hint">Напиши град, офис или адрес, за да видиш списъка.</p>';
      } else if (!res.total) {
        listHtml = '<p class="bgl-hint">Няма резултати. Опитай с друго име на град или офис.</p>';
      } else {
        listHtml = '<p class="bgl-count">Намерени ' + res.total + (res.clipped ? ", показани първите 80" : "") + "</p>";
        listHtml += '<div class="bgl-list" role="listbox">';
        listHtml += res.rows.map(function (o) {
          var sel = state.selected && state.selected.courier === o.courier && String(state.selected.id) === String(o.id) ? "true" : "false";
          return (
            '<button type="button" class="bgl-item" role="option" aria-selected="' + sel + '" data-id="' + o.id + '">' +
              '<div class="bgl-item-name">' + escapeHtml(o.name) + "</div>" +
              '<div class="bgl-item-addr">' + escapeHtml([o.city, o.zip, o.address].filter(Boolean).join(", ")) + "</div>" +
            "</button>"
          );
        }).join("");
        listHtml += "</div>";
      }
      if (state.selected && state.selected.courier === state.courier && state.selected.type === state.tab) {
        listHtml += '<div class="bgl-selected"><strong>Избрано:</strong> ' +
          escapeHtml(state.selected.name) + "<br>" + escapeHtml(state.selected.address) + "</div>";
      }
      panel.innerHTML =
        '<input class="bgl-search" type="search" enterkeyhint="search" placeholder="Напиши град, офис или адрес..." value="">' +
        listHtml;
      var search = $(".bgl-search", root);
      search.value = state.query;
    }

    function escapeHtml(s) {
      return String(s || "").replace(/[&<>"']/g, function (ch) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
      });
    }

    function showError(msg) {
      if (!msg) {
        errorBox.classList.remove("is-visible");
        errorBox.textContent = "";
        return;
      }
      errorBox.textContent = msg;
      errorBox.classList.add("is-visible");
      try { errorBox.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
    }

    function syncNative() {
      var typ = state.tab;
      var text = "";
      var city = "";
      var zip = "";
      if (typ === "address") {
        if (!state.addr.city && !state.addr.line) {
          setNative("shippingCity", "");
          setNative("shippingAddress", "");
          return false;
        }
        text = formatSelection(state.courier, typ, null, state.addr);
        city = state.addr.city;
        zip = state.addr.zip;
      } else if (state.selected && state.selected.courier === state.courier && state.selected.type === typ) {
        text = formatSelection(state.courier, typ, state.selected);
        city = state.selected.city;
        zip = state.selected.zip || "";
      } else {
        setNative("shippingCity", "");
        setNative("shippingAddress", "");
        return false;
      }
      setNative("shippingCity", city);
      setNative("shippingAddress", text);
      if (zip) {
        setNative("shippingZip", zip);
        setNative("shippingZipCode", zip);
        setNative("shippingPostcode", zip);
      }
      var clicked = clickShipping(state.courier, typ);
      if (!clicked && typ === "box") clickShipping(state.courier, "office");
      return true;
    }

    function isValid() {
      if (state.tab === "address") {
        return !!(state.addr.city && state.addr.line);
      }
      return !!(state.selected && state.selected.courier === state.courier && state.selected.type === state.tab);
    }

    function validate() {
      if (isValid()) {
        syncNative();
        showError("");
        return true;
      }
      var msg = state.tab === "address"
        ? "Попълни град и адрес за доставка."
        : "Избери офис или автомат от списъка, или премини към доставка до адрес.";
      showError(msg);
      return false;
    }

    function render() {
      renderCards();
      renderPanel();
      syncNative();
    }

    root.addEventListener("click", function (ev) {
      var tab = ev.target.closest("[data-tab]");
      if (tab && root.contains(tab)) {
        state.tab = tab.getAttribute("data-tab");
        if (state.tab !== "address") state.addr = { city: state.addr.city, zip: state.addr.zip, line: state.addr.line };
        if (state.selected && state.selected.type !== state.tab) state.selected = null;
        showError("");
        render();
        return;
      }
      var card = ev.target.closest("[data-courier]");
      if (card && root.contains(card)) {
        state.courier = card.getAttribute("data-courier");
        if (state.selected && state.selected.courier !== state.courier) state.selected = null;
        showError("");
        render();
        return;
      }
      var item = ev.target.closest(".bgl-item");
      if (item && root.contains(item)) {
        var id = item.getAttribute("data-id");
        state.selected = offices.filter(function (o) {
          return o.courier === state.courier && o.type === state.tab && String(o.id) === String(id);
        })[0] || null;
        showError("");
        render();
      }
    });

    root.addEventListener("input", function (ev) {
      var t = ev.target;
      if (t.classList.contains("bgl-search")) {
        state.query = t.value;
        var keep = t.selectionStart;
        renderPanel();
        var again = $(".bgl-search", root);
        if (again) {
          again.focus();
          try { again.setSelectionRange(keep, keep); } catch (e) {}
        }
        return;
      }
      if (t.id === "bgl-city") state.addr.city = t.value.trim();
      if (t.id === "bgl-zip") state.addr.zip = t.value.trim();
      if (t.id === "bgl-line") state.addr.line = t.value.trim();
      if (t.id === "bgl-city" || t.id === "bgl-zip" || t.id === "bgl-line") {
        showError("");
        syncNative();
      }
    });

    function bindGuard() {
      $all("form").forEach(function (form) {
        if (form.getAttribute("data-bgl-bound")) return;
        form.setAttribute("data-bgl-bound", "1");
        form.addEventListener("submit", function (ev) {
          if (!validate()) ev.preventDefault();
        });
      });
      document.addEventListener("click", function (ev) {
        var btn = ev.target.closest("a[data-role='continue'], a[data-role='payment'], button[type='submit'], input[type='submit'], a.btn");
        if (!btn) return;
        if (root.contains(btn)) return;
        var label = (btn.textContent || btn.getAttribute("title") || "").toLowerCase();
        var looksSubmit = btn.matches("button[type='submit'], input[type='submit'], a[data-role='continue'], a[data-role='payment']") ||
          /завърши|poruch|поръч|checkout|continue|плащ/.test(label);
        if (!looksSubmit) return;
        if (!validate()) {
          ev.preventDefault();
          ev.stopPropagation();
        }
      }, true);
    }

    hideNativeField("shippingAddress");
    hideNativeField("shippingCity");
    render();
    bindGuard();
    var obs = new MutationObserver(function () {
      if (state.selected || (state.tab === "address" && state.addr.city)) syncNative();
    });
    obs.observe(document.body, { childList: true, subtree: true });
    root._bglValidate = validate;
  }

  function boot(root) {
    var cfg = cfgFrom(root);
    root.innerHTML = '<p class="bgl-hint" style="padding:8px">Зареждане на офисите...</p>';
    fetch(cfg.url, { credentials: "omit" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.offices) throw new Error("bad data");
        build(root, cfg, data);
      })
      .catch(function () {
        root.innerHTML = '<div class="bgl-error is-visible">Списъкът с офиси не се зареди. Провери връзката и опитай отново, или поръчай по телефона.</div>';
      });
  }

  function ready() {
    injectCss(document.currentScript);
    $all(ROOT_SEL).forEach(function (root) {
      if (root.getAttribute("data-bgl-ready")) return;
      root.setAttribute("data-bgl-ready", "1");
      boot(root);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
})();
