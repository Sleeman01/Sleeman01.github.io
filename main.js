(function () {
  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Footer year
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  // Copy-to-clipboard (contact page)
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

  // Pointer spotlight on project cards (CSS reads --mx/--my)
  if (finePointer) {
    document.querySelectorAll('.project, .work-row').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });
  }

  // 3D system stack — only when WebGL works and motion is welcome.
  var host = document.querySelector('[data-scene]');
  if (host && !reduceMotion && webglAvailable()) {
    var load = function () {
      import('./scene.js')
        .then(function (m) {
          m.mountScene(host, { variant: host.dataset.variant, shift: host.dataset.shift });
          host.classList.add('is-live');
        })
        .catch(function (err) { console.warn('3D scene unavailable:', err); });
    };
    if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 600 }); else setTimeout(load, 120);
  }

  var gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
  if (reduceMotion || !gsap || !ScrollTrigger) {
    root.classList.remove('js-intro');
    return;
  }
  gsap.registerPlugin(ScrollTrigger);

  // Smooth scrolling: Lenis is the single smooth-scroll engine, wired to ScrollTrigger.
  if (window.Lenis) {
    var lenis = new window.Lenis({ lerp: 0.12, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
    // In-page links (skip link) should jump and move focus.
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var target = document.querySelector(a.getAttribute('href'));
        if (!target) return;
        e.preventDefault();
        lenis.scrollTo(target, { immediate: true });
        target.focus({ preventScroll: true });
      });
    });
  }

  // Split a heading into masked words while keeping one accessible, unsplit copy.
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

  var ease = 'power3.out';

  // Hero / page-head entrance: one orchestrated moment.
  var intro = gsap.timeline({ defaults: { ease: ease } });
  var introTitle = document.querySelector('[data-split="intro"]');
  var introEls = gsap.utils.toArray('[data-intro]');
  if (introTitle) intro.from(splitWords(introTitle), { yPercent: 110, duration: 1.0, stagger: 0.045 }, 0.1);
  if (introEls.length) intro.from(introEls, { y: 24, autoAlpha: 0, duration: 0.9, stagger: 0.1 }, 0.35);
  var termLines = gsap.utils.toArray('[data-term]');
  if (termLines.length) intro.from(termLines, { autoAlpha: 0, x: -8, duration: 0.4, stagger: 0.12 }, 0.9);
  var stage = document.querySelector('.hero-stage, .page-stage');
  if (stage) intro.from(stage, { autoAlpha: 0, scale: 0.96, duration: 1.6, ease: 'power2.out' }, 0);
  root.classList.remove('js-intro');

  // Section headings: word reveal on entry.
  gsap.utils.toArray('[data-split]:not([data-split="intro"])').forEach(function (h) {
    var words = splitWords(h);
    gsap.from(words, {
      yPercent: 110, duration: 0.9, ease: ease, stagger: 0.05,
      scrollTrigger: { trigger: h, start: 'top 88%', once: true }
    });
  });

  // Supporting content: short, batched rise. Hidden only once GSAP is confirmed running.
  if (document.querySelector('[data-reveal]')) gsap.set('[data-reveal]', { autoAlpha: 0 });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 90%',
    once: true,
    onEnter: function (batch) {
      gsap.fromTo(batch, { y: 28, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, ease: ease, stagger: 0.08, overwrite: true });
    }
  });
  ScrollTrigger.refresh();

  // Timeline spines draw as you scroll through them.
  gsap.utils.toArray('.timeline').forEach(function (list) {
    gsap.fromTo(list, { '--spine': 0 }, {
      '--spine': 1, ease: 'none',
      scrollTrigger: { trigger: list, start: 'top 80%', end: 'bottom 60%', scrub: 0.6 }
    });
  });

  // Hero copy drifts slightly slower than the page as you leave it.
  var heroInner = document.querySelector('.hero-copy');
  if (heroInner) {
    gsap.to(heroInner, {
      yPercent: -12, autoAlpha: 0.2, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
    });
  }

  // Magnetic buttons (fine pointers only)
  if (finePointer) {
    document.querySelectorAll('[data-magnetic]').forEach(function (btn) {
      var xTo = gsap.quickTo(btn, 'x', { duration: 0.4, ease: 'power3.out' });
      var yTo = gsap.quickTo(btn, 'y', { duration: 0.4, ease: 'power3.out' });
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        xTo((e.clientX - r.left - r.width / 2) * 0.2);
        yTo((e.clientY - r.top - r.height / 2) * 0.3);
      });
      btn.addEventListener('pointerleave', function () { xTo(0); yTo(0); });
    });
  }

  // Refresh measurements once fonts settle.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });

  function webglAvailable() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }
})();
