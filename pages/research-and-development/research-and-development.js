/* Research & Development
   - About Us-style opacity reveals as sections enter.
   - Revenue ring: band fills, figure counts up.
   - Coupler cables drawn between sections, scrubbed with scroll
     (same geometry and timing as the About Us milestone cables).
   - Product Innovations: soft focus snap on desktop, centred card carousel,
     year tracker whose rails fill between cards. */

(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var desktop = window.matchMedia("(min-width: 1025px)");
  var canObserve = "IntersectionObserver" in window;

  initReveals();
  initRevenueStat();
  initCables();
  initInnovations();
  initFocusSnap();

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function onEnter(nodes, callback, options) {
    if (reduceMotion.matches || !canObserve) {
      Array.prototype.forEach.call(nodes, callback);
      return;
    }
    var observer = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        callback(entry.target);
        obs.unobserve(entry.target);
      });
    }, options || { threshold: 0.18, rootMargin: "0px 0px -8% 0px" });
    Array.prototype.forEach.call(nodes, function (node) {
      observer.observe(node);
    });
  }

  /* ---- Opacity reveals (About Us pattern) ---- */
  function initReveals() {
    var nodes = document.querySelectorAll(
      [
        ".introLead",
        ".introBody",
        ".rowActions",
        ".teamMember",
        ".featureMedia",
        ".testingTile",
        ".professorImage",
      ].join(",")
    );
    if (!nodes.length) return;

    Array.prototype.forEach.call(nodes, function (node) {
      node.classList.add("rndReveal");
    });

    onEnter(nodes, function (node) {
      node.classList.add("is-visible");
    });
  }

  /* ---- Revenue ring ---- */
  function initRevenueStat() {
    var stat = document.querySelector("[data-revenue-stat]");
    var figure = stat && stat.querySelector("[data-count-to]");
    if (!stat || !figure) return;

    var target = parseInt(figure.getAttribute("data-count-to"), 10) || 0;

    onEnter([stat], function () {
      stat.classList.add("is-filled");
      if (reduceMotion.matches) return;

      var delay = 350;
      var duration = 1200;
      var start = null;
      figure.textContent = "0";

      function step(time) {
        if (start === null) start = time + delay;
        var t = clamp((time - start) / duration, 0, 1);
        var eased = 1 - Math.pow(1 - t, 3);
        figure.textContent = String(Math.round(target * eased));
        if (t < 1) window.requestAnimationFrame(step);
      }

      window.requestAnimationFrame(step);
    }, { threshold: 0.4 });
  }

  /* ---- Coupler cables (geometry copied from About Us milestones) ---- */
  function initCables() {
    var svg = document.querySelector("[data-cables]");
    var root = svg && svg.parentElement;
    if (!svg || !root) return;

    var SVG_NS = "http://www.w3.org/2000/svg";
    // [hanging coupler, standing coupler, the block the cable must stay above]
    var pairs = [
      [".testingCouplerOut", ".testingCouplerIn", ".innovationsSection"],
      [".professorCouplerOut", ".professorCouplerIn", ".professorSection .featureRow"],
    ];
    var joins = [];
    var ticking = false;

    pairs.forEach(function (pair) {
      var from = document.querySelector(pair[0]);
      var to = document.querySelector(pair[1]);
      var floor = document.querySelector(pair[2]);
      if (!from || !to || !floor) return;
      var path = document.createElementNS(SVG_NS, "path");
      svg.appendChild(path);
      joins.push({ from: from, to: to, floor: floor, path: path, length: 0, top: 0, bottom: 0 });
    });

    if (!joins.length) return;

    function round(value) {
      return Math.round(value * 10) / 10;
    }

    function point(x, y) {
      return round(x) + " " + round(y);
    }

    function sweepPath(ax, ay, bx, by, bandTop, bandBottom) {
      var dir = bx > ax ? 1 : -1;
      var span = Math.abs(bx - ax);
      var band = Math.max(0, bandBottom - bandTop);
      var low = Math.max(ay + 14, bandBottom);
      var peak = Math.min(by - 14, bandTop + band * 0.12);
      var rest = peak + (low - peak) * 0.34;
      var dip = peak + (low - peak) * 0.7;

      function x(ratio) {
        return ax + dir * span * ratio;
      }

      return [
        "M" + point(ax, ay),
        "C" + point(ax, ay + (low - ay) * 0.8),
        point(x(0.04), low),
        point(x(0.12), low),
        "C" + point(x(0.22), low),
        point(x(0.3), rest),
        point(x(0.42), rest),
        "C" + point(x(0.52), rest),
        point(x(0.56), dip),
        point(x(0.66), dip),
        "C" + point(x(0.76), dip),
        point(x(0.8), peak),
        point(x(0.9), peak),
        "C" + point(x(0.97), peak),
        point(bx, by - (by - peak) * 0.8),
        point(bx, by),
      ].join(" ");
    }

    function measure() {
      var box = root.getBoundingClientRect();
      if (!box.width || !box.height) return;

      svg.setAttribute("viewBox", "0 0 " + round(box.width) + " " + round(box.height));

      joins.forEach(function (join) {
        var from = join.from.getBoundingClientRect();
        var to = join.to.getBoundingClientRect();
        var ax = from.left + from.width / 2 - box.left;
        var ay = from.bottom - 2 - box.top;
        var bx = to.left + to.width / 2 - box.left;
        var by = to.top + 2 - box.top;

        if (by - ay < 8 && Math.abs(bx - ax) < 8) {
          join.path.setAttribute("d", "");
          join.length = 0;
          return;
        }

        // Band = the open gap between the edge the cable hangs from and the
        // next block, like the gap between two About Us milestone rows.
        var floor = join.floor.getBoundingClientRect();
        var bandTop = from.top - box.top + 40;
        var bandBottom = Math.min(to.bottom, floor.top) - box.top - 40;

        join.path.setAttribute("d", sweepPath(ax, ay, bx, by, bandTop, bandBottom));
        join.top = Math.min(ay, bandTop);
        join.bottom = Math.max(by, bandBottom);
        join.length = join.path.getTotalLength();
        join.path.style.strokeDasharray = join.length + " " + join.length;
      });

      draw();
    }

    function draw() {
      if (reduceMotion.matches) {
        joins.forEach(function (join) {
          join.path.style.strokeDashoffset = "0";
          join.path.style.opacity = "1";
          join.from.style.opacity = "1";
          join.to.style.opacity = "1";
        });
        return;
      }

      var box = root.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var start = vh * 0.82;
      var travel = vh * 0.45;

      joins.forEach(function (join) {
        if (!join.length) return;
        var progress = clamp(
          (start - (box.top + join.top)) / (join.bottom - join.top + travel),
          0,
          1
        );
        join.path.style.strokeDashoffset = String(round(join.length * (1 - progress)));
        join.path.style.opacity = String(progress <= 0 ? 0 : Math.min(1, 0.15 + progress * 1.2));
        join.from.style.opacity = String(clamp(progress / 0.2, 0, 1));
        join.to.style.opacity = String(clamp((progress - 0.7) / 0.3, 0, 1));
      });
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        draw();
      });
    }

    measure();
    window.addEventListener("load", measure);
    window.addEventListener("scroll", onScroll, { passive: true });

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(measure, 120);
    });

    // Lazy images and web fonts move the couplers after first paint.
    if ("ResizeObserver" in window) {
      new ResizeObserver(function () {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(measure, 120);
      }).observe(root);
    }
  }

  /* ---- Product Innovations carousel + year tracker ---- */
  function initInnovations() {
    var root = document.querySelector("[data-innovations]");
    if (!root) return;

    var section = root.closest(".innovationsSection");
    var viewport = root.querySelector(".innovationsViewport");
    var cards = Array.prototype.slice.call(root.querySelectorAll(".innovationCard"));
    var nav = root.querySelector(".innovationsNav");
    var prev = section && section.querySelector(".innovationsPrev");
    var next = section && section.querySelector(".innovationsNext");
    if (!viewport || !cards.length || !nav || !prev || !next) return;

    var items = cards.map(function (card, index) {
      var yearNode = card.querySelector(".innovationYear");
      var year = yearNode ? yearNode.textContent.trim() : String(index + 1);

      var item = document.createElement("li");
      item.className = "innovationsNavItem";

      var button = document.createElement("button");
      button.type = "button";
      button.className = "innovationsNavButton";

      var label = document.createElement("span");
      label.textContent = year;

      var dot = document.createElement("span");
      dot.className = "innovationsNavDot";
      dot.setAttribute("aria-hidden", "true");

      button.appendChild(label);
      button.appendChild(dot);
      item.appendChild(button);

      var fill = null;
      if (index < cards.length - 1) {
        var rail = document.createElement("span");
        rail.className = "innovationsNavRail";
        rail.setAttribute("aria-hidden", "true");
        fill = document.createElement("span");
        fill.className = "innovationsNavFill";
        rail.appendChild(fill);
        item.appendChild(rail);
      }

      nav.appendChild(item);
      button.addEventListener("click", function () {
        goTo(index);
      });

      return { item: item, button: button, fill: fill };
    });

    var targets = [];
    var current = -1;
    var ticking = false;

    function behavior() {
      return reduceMotion.matches ? "auto" : "smooth";
    }

    function maxScroll() {
      return Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    }

    // Scroll position that centres each card, clamped to the track ends.
    function measure() {
      var vp = viewport.getBoundingClientRect();
      var max = maxScroll();
      targets = cards.map(function (card) {
        var rect = card.getBoundingClientRect();
        var centre = rect.left - vp.left + viewport.scrollLeft + rect.width / 2;
        return clamp(centre - viewport.clientWidth / 2, 0, max);
      });
      update();
    }

    function nearest() {
      var left = viewport.scrollLeft;
      var best = 0;
      targets.forEach(function (target, index) {
        if (Math.abs(target - left) < Math.abs(targets[best] - left)) best = index;
      });
      return best;
    }

    function goTo(index) {
      index = clamp(index, 0, cards.length - 1);
      viewport.scrollTo({ left: targets[index], behavior: behavior() });
    }

    function update() {
      ticking = false;
      var left = viewport.scrollLeft;

      items.forEach(function (entry, index) {
        entry.item.classList.toggle("is-reached", left >= targets[index] - 2);
        if (!entry.fill) return;
        var from = targets[index];
        var to = targets[index + 1];
        var progress = to > from ? clamp((left - from) / (to - from), 0, 1) : left >= to ? 1 : 0;
        entry.fill.style.transform = "scaleX(" + progress.toFixed(3) + ")";
      });

      prev.disabled = left <= 1;
      next.disabled = left >= maxScroll() - 1;

      var index = nearest();
      if (index === current) return;
      current = index;
      cards.forEach(function (card, i) {
        card.classList.toggle("is-current", i === index);
      });
      // Small screens: keep the current year in view in the scrolling tracker.
      if (nav.scrollWidth > nav.clientWidth + 1) {
        var navBox = nav.getBoundingClientRect();
        var itemBox = items[index].item.getBoundingClientRect();
        nav.scrollTo({
          left: nav.scrollLeft + itemBox.left - navBox.left - (navBox.width - itemBox.width) / 2,
          behavior: behavior(),
        });
      }

      items.forEach(function (entry, i) {
        entry.item.classList.toggle("is-current", i === index);
        if (i === index) {
          entry.button.setAttribute("aria-current", "true");
        } else {
          entry.button.removeAttribute("aria-current");
        }
      });
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    prev.addEventListener("click", function () {
      goTo(nearest() - 1);
    });
    next.addEventListener("click", function () {
      goTo(nearest() + 1);
    });

    viewport.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("load", measure);

    /* Mouse drag (touch already scrolls natively). */
    var startX = null;
    var startScroll = 0;
    var pointerId = null;

    viewport.addEventListener("pointerdown", function (event) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      startX = event.clientX;
      startScroll = viewport.scrollLeft;
      pointerId = event.pointerId;
      viewport.classList.add("is-dragging");
      if (typeof viewport.setPointerCapture === "function") {
        viewport.setPointerCapture(event.pointerId);
      }
    });

    viewport.addEventListener("pointermove", function (event) {
      if (startX === null || event.pointerId !== pointerId) return;
      viewport.scrollLeft = startScroll - (event.clientX - startX);
    });

    function endDrag(event) {
      if (startX === null || (event && event.pointerId !== pointerId)) return;
      startX = null;
      pointerId = null;
      viewport.classList.remove("is-dragging");
      goTo(nearest());
    }

    viewport.addEventListener("pointerup", endDrag);
    viewport.addEventListener("pointercancel", endDrag);

    measure();
  }

  /* ---- Soft focus snap (desktop) ----
     When scrolling settles with the band's top near the top of the screen,
     ease it into place and tuck the header away. No lock: the next scroll
     moves on as normal. One snap per approach. */
  function initFocusSnap() {
    var section = document.querySelector("[data-focus-section]");
    if (!section) return;

    var settleTimer = null;
    var latched = false;
    var focused = false;

    function setFocused(next) {
      if (next === focused) return;
      focused = next;
      document.body.classList.toggle("is-innovationsFocused", focused);
    }

    function check() {
      if (reduceMotion.matches || !desktop.matches) {
        setFocused(false);
        return null;
      }
      var top = section.getBoundingClientRect().top;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      setFocused(Math.abs(top) <= 4);
      if (Math.abs(top) > vh * 0.6) latched = false;
      return { top: top, vh: vh };
    }

    function settle() {
      var state = check();
      if (!state || latched) return;
      if (Math.abs(state.top) > 4 && Math.abs(state.top) < state.vh * 0.3) {
        latched = true;
        window.scrollTo({ top: window.pageYOffset + state.top, behavior: "smooth" });
      }
    }

    window.addEventListener(
      "scroll",
      function () {
        check();
        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(settle, 140);
      },
      { passive: true }
    );
  }
})();
