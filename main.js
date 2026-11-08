(function () {
  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  // ---------------------------------------------------------------- copy email
  var status = document.querySelector('.copy-status');
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var value = btn.getAttribute('data-copy');
      var done = function (ok) {
        btn.textContent = ok ? 'Copied' : 'Copy';
        if (status) status.textContent = ok ? 'Email address copied to clipboard.' : 'Copy failed — select the address and copy it manually.';
        setTimeout(function () { btn.textContent = 'Copy'; }, 2000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(function () { done(true); }, function () { done(false); });
      } else { done(false); }
    });
  });

  // ------------------------------------------------- pointer spotlight on cards
  if (finePointer) {
    document.querySelectorAll('.project, .work-row').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });
  }

  // Header gets a solid backing once content starts scrolling beneath it.
  var siteHeader = document.querySelector('.site-header');
  if (siteHeader) {
    var onHeaderScroll = function () { siteHeader.classList.toggle('is-scrolled', window.scrollY > 40); };
    window.addEventListener('scroll', onHeaderScroll, { passive: true });
    onHeaderScroll();
  }

  // ------------------------------------------------------------ section rail
  var railLinks = Array.prototype.slice.call(document.querySelectorAll('[data-rail]'));
  function setChapter(i) {
    railLinks.forEach(function (a, k) {
      if (k === i) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
  }
  setChapter(0);

  // -------------------------------------------------------------- the world
  var host = document.querySelector('[data-world]');
  var world = null;
  var pingButtons = document.querySelectorAll('[data-ping]');
  pingButtons.forEach(function (b) { b.hidden = true; });
  if (host && webglAvailable()) {
    var load = function () {
      import('./world.js')
        .then(function (m) {
          world = m.mountWorld(host, {
            sections: Array.prototype.slice.call(document.querySelectorAll('[data-cam]')),
            preset: host.dataset.preset,
            reducedMotion: reduceMotion,
            onChapter: setChapter,
          });
          host.classList.add('is-live');
          root.classList.add('world-live');
          pingButtons.forEach(function (b) {
            b.hidden = false;
            b.addEventListener('click', function () { world.ping(); });
          });
        })
        .catch(function (err) { console.warn('3D world unavailable:', err); });
    };
    if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 400 }); else setTimeout(load, 60);
  }

  // Rail falls back to IntersectionObserver when the world isn't running.
  if (railLinks.length && 'IntersectionObserver' in window) {
    var cams = Array.prototype.slice.call(document.querySelectorAll('[data-cam]'));
    var io = new IntersectionObserver(function (entries) {
      if (world) return;
      entries.forEach(function (en) { if (en.isIntersecting) setChapter(cams.indexOf(en.target)); });
    }, { rootMargin: '-45% 0px -45% 0px' });
    cams.forEach(function (c) { io.observe(c); });
  }

  var gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
  if (reduceMotion || !gsap || !ScrollTrigger) {
    root.classList.remove('js-intro');
    return;
  }
  gsap.registerPlugin(ScrollTrigger);

  // ------------------------------------------- smooth scroll (single engine)
  if (window.Lenis) {
    var lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        var target = id.length > 1 && document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        var skip = a.classList.contains('skip-link');
        lenis.scrollTo(target, { immediate: skip, duration: 1.6, offset: skip ? 0 : -10 });
        if (skip) target.focus({ preventScroll: true });
        else history.replaceState(null, '', id);
      });
    });
  }

  // ------------------------------- split headings into masked, accessible words
  function splitWords(el) {
    var label = el.textContent.replace(/\s+/g, ' ').trim();
    var visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    visual.className = 'split';
    while (el.firstChild) visual.appendChild(el.firstChild);
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'); w.className = 'w';
            var i = document.createElement('span'); i.className = 'wi'; i.textContent = part;
            w.appendChild(i); frag.appendChild(w);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1) { walk(child); }
      });
    })(visual);
    var sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = label;
    el.appendChild(sr);
    el.appendChild(visual);
    return visual.querySelectorAll('.wi');
  }

  var ease = 'expo.out';

  // ------------------------------------------------ one orchestrated entrance
  var intro = gsap.timeline({ defaults: { ease: ease } });
  if (host) intro.fromTo(host, { autoAlpha: 0 }, { autoAlpha: 1, duration: 2.2, ease: 'power2.out' }, 0);
  var introTitle = document.querySelector('[data-split="intro"]');
  if (introTitle) intro.from(splitWords(introTitle), { yPercent: 115, rotate: 4, duration: 1.4, stagger: 0.05 }, 0.2);
  var introEls = gsap.utils.toArray('[data-intro]');
  if (introEls.length) intro.from(introEls, { y: 26, autoAlpha: 0, duration: 1.2, stagger: 0.09 }, 0.55);
  var termLines = gsap.utils.toArray('[data-term]');
  if (termLines.length) intro.from(termLines, { autoAlpha: 0, x: -10, duration: 0.5, stagger: 0.12, ease: 'power2.out' }, 1.1);
  root.classList.remove('js-intro');

  // ------------------------------------------------ chapter headings & content
  gsap.utils.toArray('[data-split]:not([data-split="intro"])').forEach(function (h) {
    gsap.from(splitWords(h), {
      yPercent: 115, rotate: 3, duration: 1.2, ease: ease, stagger: 0.045,
      scrollTrigger: { trigger: h, start: 'top 85%', once: true }
    });
  });
  gsap.utils.toArray('.kicker').forEach(function (k) {
    gsap.from(k, { autoAlpha: 0, x: -16, duration: 0.9, ease: ease, scrollTrigger: { trigger: k, start: 'top 88%', once: true } });
  });

  if (document.querySelector('[data-reveal]')) gsap.set('[data-reveal]', { autoAlpha: 0, y: 34 });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 92%',
    once: true,
    onEnter: function (batch) {
      gsap.to(batch, { y: 0, autoAlpha: 1, duration: 1.1, ease: ease, stagger: 0.07, overwrite: true });
    }
  });

  gsap.utils.toArray('.timeline').forEach(function (list) {
    gsap.fromTo(list, { '--spine': 0 }, {
      '--spine': 1, ease: 'none',
      scrollTrigger: { trigger: list, start: 'top 80%', end: 'bottom 55%', scrub: 0.6 }
    });
  });

  // Hero copy lifts away as the camera starts to travel.
  var heroCol = document.querySelector('.chapter--intro .col');
  if (heroCol) {
    gsap.to(heroCol, {
      yPercent: -8, autoAlpha: 0, ease: 'none',
      scrollTrigger: { trigger: '.chapter--intro', start: 'top top', end: 'bottom 20%', scrub: true }
    });
  }

  // Scroll progress hairline in the header
  var bar = document.createElement('span');
  bar.className = 'progress';
  bar.setAttribute('aria-hidden', 'true');
  var header = document.querySelector('.site-header');
  if (header && document.body.classList.contains('page-journey')) {
    header.appendChild(bar);
    gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
  }

  // ------------------------------------------------------- magnetic buttons
  if (finePointer) {
    document.querySelectorAll('[data-magnetic]').forEach(function (btn) {
      var xTo = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'power3.out' });
      var yTo = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'power3.out' });
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        xTo((e.clientX - r.left - r.width / 2) * 0.22);
        yTo((e.clientY - r.top - r.height / 2) * 0.32);
      });
      btn.addEventListener('pointerleave', function () { xTo(0); yTo(0); });
    });
  }

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });

  function webglAvailable() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }
})();
