/* About Us
   - Home-style IntersectionObserver reveals + arcs.
   - Milestone cables scrub with scroll (show down / hide up).
   - Sticky pin for the process card (desktop).
   - Flex case-study accordion.
   - Companies marquee. */

(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var canObserve = "IntersectionObserver" in window;
  var pinQuery = window.matchMedia("(min-width: 1025px)");

  initHomeStyleReveals();
  initMilestoneCables();
  initCouplerOutlineDraw();
  initApartArc();
  initApartPin();
  initCaseCards();
  initCompaniesMarquee();

  /* ---- Home-style opacity reveals ---- */
  function initHomeStyleReveals() {
    var nodes = document.querySelectorAll(
      [
        ".introLead",
        ".introBody",
        ".casesHeading",
        ".companiesHeading",
        ".logoMark",
        ".historyItem",
        ".promisePoint",
      ].join(",")
    );

    if (!nodes.length) return;

    if (reduceMotion.matches || !canObserve) {
      Array.prototype.forEach.call(nodes, function (node) {
        node.classList.add("is-visible");
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        });
      },
      {
        threshold: 0.18,
        rootMargin: "0px 0px -8% 0px",
      }
    );

    Array.prototype.forEach.call(nodes, function (node) {
      node.classList.add("aboutReveal");
      observer.observe(node);
    });
  }

  /* ---- Milestones: scroll-scrubbed cables (show on the way down, hide up) ---- */
  function initMilestoneCables() {
    var root = document.querySelector("[data-milestones]");
    if (!root) return;

    var svg = root.querySelector(".milestoneCables");
    var items = Array.prototype.slice.call(root.querySelectorAll(".milestone"));
    var endCoupler = root.querySelector(".milestoneCouplerEnd");
    if (!svg || !items.length) return;

    var SVG_NS = "http://www.w3.org/2000/svg";
    var joins = [];
    var active = false;
    var ticking = false;

    items.forEach(function (item, index) {
      var next = items[index + 1];
      var from = item.querySelector(".milestoneCouplerOut");
      var to = next ? next.querySelector(".milestoneCouplerIn") : endCoupler;
      if (!from || !to) return;

      var path = document.createElementNS(SVG_NS, "path");
      svg.appendChild(path);

      joins.push({
        from: from,
        to: to,
        row: item,
        nextRow: next || null,
        path: path,
        length: 0,
        top: 0,
        bottom: 0,
      });

      from.style.opacity = "0";
      to.style.opacity = "0";
    });

    if (!joins.length) return;

    function round(value) {
      return Math.round(value * 10) / 10;
    }

    function clamp(value, min, max) {
      return Math.min(max, Math.max(min, value));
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

    function dropPath(x, ay, by) {
      var length = by - ay;
      var mid = ay + length * 0.5;
      var sway = Math.min(10, Math.max(4, length * 0.035));

      return [
        "M" + point(x, ay),
        "C" + point(x + sway, ay + length * 0.22),
        point(x + sway, ay + length * 0.38),
        point(x, mid),
        "C" + point(x - sway, ay + length * 0.62),
        point(x - sway, ay + length * 0.78),
        point(x, by),
      ].join(" ");
    }

    function measure() {
      var box = svg.getBoundingClientRect();
      if (!box.width || !box.height) return;

      svg.setAttribute(
        "viewBox",
        "0 0 " + round(box.width) + " " + round(box.height)
      );

      joins.forEach(function (join) {
        var from = join.from.getBoundingClientRect();
        var to = join.to.getBoundingClientRect();
        var ax = from.left + from.width / 2 - box.left;
        var ay = from.bottom - 2 - box.top;
        var bx = to.left + to.width / 2 - box.left;
        var by = to.top + 2 - box.top;
        var d;

        if (by - ay < 8 && Math.abs(bx - ax) < 8) {
          join.path.setAttribute("d", "");
          join.length = 0;
          return;
        }

        if (Math.abs(bx - ax) < from.width * 2) {
          d = dropPath((ax + bx) / 2, ay, by);
          join.top = ay;
          join.bottom = by;
        } else {
          var gap = 40;
          var bandTop = join.row.getBoundingClientRect().bottom - box.top + gap;
          var bandBottom =
            (join.nextRow
              ? join.nextRow.getBoundingClientRect().top
              : box.bottom) -
            box.top -
            gap;
          d = sweepPath(ax, ay, bx, by, bandTop, bandBottom);
          join.top = Math.min(ay, bandTop);
          join.bottom = Math.max(by, bandBottom);
        }

        join.path.setAttribute("d", d);
        join.length = join.path.getTotalLength();
        join.path.style.strokeDasharray = join.length + " " + join.length;
      });

      draw();
    }

    function draw() {
      if (reduceMotion.matches) {
        joins.forEach(function (join) {
          if (!join.length) return;
          join.path.style.strokeDashoffset = "0";
          join.path.style.opacity = "1";
          join.from.style.opacity = "1";
          join.to.style.opacity = "1";
        });
        return;
      }

      var box = svg.getBoundingClientRect();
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

        join.path.style.strokeDashoffset = String(
          round(join.length * (1 - progress))
        );
        join.path.style.opacity = String(
          progress <= 0 ? 0 : Math.min(1, 0.15 + progress * 1.2)
        );

        join.from.style.opacity = String(clamp(progress / 0.2, 0, 1));
        join.to.style.opacity = String(clamp((progress - 0.7) / 0.3, 0, 1));
      });
    }

    function onScroll() {
      if (!active || ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        draw();
      });
    }

    measure();

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(measure, 120);
    });

    if (reduceMotion.matches || !canObserve) {
      draw();
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          active = entry.isIntersecting;
          if (active) {
            window.addEventListener("scroll", onScroll, { passive: true });
            draw();
          } else {
            window.removeEventListener("scroll", onScroll);
          }
        });
      },
      { rootMargin: "20% 0px 20% 0px" }
    );

    observer.observe(root);
  }

  /* ---- What sets us apart: coupler bullet icons ---- */
  function initCouplerOutlineDraw() {
    var hosts = document.querySelectorAll(".apartPointIcon[data-coupler-src]");
    if (!hosts.length) return;

    var src = hosts[0].getAttribute("data-coupler-src");
    if (!src) return;

    fetch(src)
      .then(function (res) {
        if (!res.ok) throw new Error("Coupler SVG fetch failed");
        return res.text();
      })
      .then(function (markup) {
        Array.prototype.forEach.call(hosts, function (host, index) {
          host.innerHTML = markup;
          var svg = host.querySelector("svg");
          if (!svg) return;

          svg.setAttribute("role", "presentation");
          svg.removeAttribute("width");
          svg.removeAttribute("height");
          if (!svg.getAttribute("viewBox")) {
            svg.setAttribute("viewBox", "0 0 220 178");
          }

          uniquifySvgIds(svg, "-c" + index);

          var paths = Array.prototype.slice.call(svg.querySelectorAll("path"));
          var prepared = [];

          paths.forEach(function (path) {
            var length = 0;
            try {
              length = path.getTotalLength();
            } catch (err) {
              return;
            }
            if (length < 0.5) return;

            path.style.strokeDasharray = String(length);
            path.style.strokeDashoffset = String(length);
            path.style.transition = "none";
            prepared.push({ el: path, length: length });
          });

          host.classList.add("is-ready");

          function drawCoupler() {
            prepared.forEach(function (item, pathIndex) {
              var duration = Math.min(1400, Math.max(600, item.length * 2));
              var delay = Math.min(700, pathIndex * 6);

              item.el.style.transition =
                "stroke-dashoffset " +
                duration +
                "ms cubic-bezier(0.45, 0, 0.2, 1) " +
                delay +
                "ms";
              item.el.style.strokeDashoffset = "0";
            });
          }

          function showCouplerStatic() {
            prepared.forEach(function (item) {
              item.el.style.transition = "none";
              item.el.style.strokeDashoffset = "0";
            });
          }

          if (reduceMotion.matches) {
            showCouplerStatic();
            return;
          }

          if (!canObserve) {
            drawCoupler();
            return;
          }

          var drawn = false;
          var observer = new IntersectionObserver(
            function (entries, obs) {
              entries.forEach(function (entry) {
                if (!entry.isIntersecting || drawn) return;
                drawn = true;
                drawCoupler();
                obs.unobserve(host);
              });
            },
            {
              threshold: 0.35,
              rootMargin: "0px 0px -8% 0px",
            }
          );

          observer.observe(host);
        });
      })
      .catch(function () {
        Array.prototype.forEach.call(hosts, function (host) {
          var img = document.createElement("img");
          img.src = src;
          img.alt = "";
          host.appendChild(img);
          host.classList.add("is-ready");
        });
      });
  }

  /* ---- What sets us apart: corner arc wipe ---- */
  function initApartArc() {
    var panel = document.querySelector(".apartPanel");
    if (!panel) return;

    if (reduceMotion.matches || !canObserve) {
      panel.classList.add("is-inView");
      return;
    }

    var observer = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          panel.classList.add("is-inView");
          obs.unobserve(panel);
        });
      },
      {
        threshold: 0.2,
        rootMargin: "0px 0px -8% 0px",
      }
    );

    observer.observe(panel);
  }

  /* ---- What sets us apart: sticky pin + paced steps (desktop) ----
     Tall track + sticky panel. Scroll progress through the track lights
     steps 1→5. Header hides while the panel is locked. */
  function initApartPin() {
    var track = document.querySelector("[data-apart-pin]");
    var panel = track && track.querySelector(".apartPanel");
    var list = document.querySelector("[data-process-steps]");
    if (!track || !panel || !list) return;

    var steps = Array.prototype.slice.call(list.querySelectorAll(".processStep"));
    if (!steps.length) return;

    var current = 0;
    var pinned = false;
    var ticking = false;

    function apply(count) {
      if (count === current) return;
      current = count;
      steps.forEach(function (step, index) {
        step.classList.toggle("is-active", index < current);
        step.classList.toggle("is-done", index < current - 1);
      });
    }

    function setPinned(next) {
      if (next === pinned) return;
      pinned = next;
      document.body.classList.toggle("is-apartPinned", pinned);
      panel.classList.toggle("is-pinned", pinned);
    }

    function clamp(value, min, max) {
      return Math.min(max, Math.max(min, value));
    }

    function update() {
      ticking = false;

      if (reduceMotion.matches || !pinQuery.matches) {
        setPinned(false);
        apply(steps.length);
        return;
      }

      var rect = track.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var scrollable = Math.max(1, track.offsetHeight - vh);
      var scrolled = clamp(-rect.top, 0, scrollable);
      var progress = scrolled / scrollable;

      var isLocked = rect.top <= 0 && rect.bottom > vh + 1;
      setPinned(isLocked);

      var count;
      if (progress <= 0.02) {
        count = isLocked ? 1 : 0;
      } else if (progress >= 0.98) {
        count = steps.length;
      } else {
        count = Math.min(
          steps.length,
          Math.max(1, Math.ceil(progress * steps.length))
        );
      }

      apply(count);
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    function onModeChange() {
      update();
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    if (pinQuery.addEventListener) {
      pinQuery.addEventListener("change", onModeChange);
    } else if (pinQuery.addListener) {
      pinQuery.addListener(onModeChange);
    }

    update();
  }

  /* ---- Case studies: simple flex accordion ---- */
  function initCaseCards() {
    var root = document.querySelector("[data-case-cards]");
    if (!root) return;

    var cards = Array.prototype.slice.call(root.querySelectorAll(".caseCard"));
    if (cards.length < 2) return;

    // Warm image decode so the first hover is not fighting decode/paint.
    cards.forEach(function (card) {
      var img = card.querySelector(".caseCardImage");
      if (!img || typeof img.decode !== "function") return;
      img.decode().catch(function () {});
    });

    function activate(card) {
      if (card.classList.contains("is-active")) return;
      cards.forEach(function (other) {
        other.classList.toggle("is-active", other === card);
      });
    }

    cards.forEach(function (card) {
      card.addEventListener("pointerenter", function () {
        activate(card);
      });
      card.addEventListener("focus", function () {
        activate(card);
      });
      card.addEventListener("click", function () {
        activate(card);
      });
    });
  }

  /* ---- Companies marquee ---- */
  function initCompaniesMarquee() {
    var root = document.querySelector(".companiesMarquees");
    var source = root && root.querySelector(".companiesSource");
    if (!root || !source) return;

    var items = Array.prototype.slice.call(source.children);
    if (!items.length || reduceMotion.matches) return;

    function cloneGroup(hidden) {
      var group = document.createElement("ul");
      group.className = "companiesGroup";
      if (hidden) group.setAttribute("aria-hidden", "true");

      items.forEach(function (item) {
        var clone = item.cloneNode(true);
        if (hidden) {
          var img = clone.querySelector("img");
          if (img) img.alt = "";
        }
        group.appendChild(clone);
      });

      return group;
    }

    function makeMarquee(directionClass, hideWhole) {
      var marquee = document.createElement("div");
      marquee.className = "companiesMarquee " + directionClass;
      if (hideWhole) marquee.setAttribute("aria-hidden", "true");

      var track = document.createElement("div");
      track.className = "companiesTrack";
      track.appendChild(cloneGroup(hideWhole));
      track.appendChild(cloneGroup(true));
      marquee.appendChild(track);

      return marquee;
    }

    root.appendChild(makeMarquee("companiesMarqueeLtr", false));
    root.appendChild(makeMarquee("companiesMarqueeRtl", true));
    source.setAttribute("hidden", "");
    root.classList.add("companiesMarqueesAnimated");
  }

  function uniquifySvgIds(svg, suffix) {
    var nodes = svg.querySelectorAll("[id]");
    var ids = [];
    var i;

    for (i = 0; i < nodes.length; i++) {
      ids.push(nodes[i].getAttribute("id"));
    }

    ids.sort(function (a, b) {
      return b.length - a.length;
    });

    var html = svg.innerHTML;
    for (i = 0; i < ids.length; i++) {
      var oldId = ids[i];
      var newId = oldId + suffix;
      html = html.split("#" + oldId).join("#" + newId);
      html = html.split('id="' + oldId + '"').join('id="' + newId + '"');
    }
    svg.innerHTML = html;
  }
})();
