/* =========================================================
   한지호 · 원페이지 프로필 — 인터랙션
   1) 헤더 상태  2) 모바일 메뉴  3) 스크롤 등장
   4) 숫자 카운트업  5) FAQ 아코디언  6) 섹션 하이라이트
   7) 맨 위로 / 샘플 문의 토스트
   ========================================================= */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── 1. 헤더 스크롤 상태 ───────────────────────────── */
  var head = document.getElementById('siteHead');
  var toTop = document.getElementById('toTop');

  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (head) head.classList.toggle('is-scrolled', y > 8);
    if (toTop) toTop.classList.toggle('is-show', y > 640);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ── 2. 모바일 메뉴 ──────────────────────────────── */
  var toggle = document.getElementById('navToggle');
  var nav = document.getElementById('nav');

  function closeNav() {
    if (!nav || !toggle) return;
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', '메뉴 열기');
    document.body.classList.remove('is-locked');
  }

  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
      document.body.classList.toggle('is-locked', open);
    });

    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) closeNav();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeNav();
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth >= 900) closeNav();
    });
  }

  /* 헤더 높이를 CSS 변수로 (앵커 이동 위치 보정) */
  function syncHeadHeight() {
    if (!head) return;
    document.documentElement.style.setProperty('--head-h', head.offsetHeight + 'px');
  }
  syncHeadHeight();
  window.addEventListener('resize', syncHeadHeight);
  window.addEventListener('load', syncHeadHeight);

  /* ── 3·4. 등장 애니메이션 + 숫자 카운트업 ─────────────── */
  function countUp(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    if (isNaN(target)) return;

    if (reduceMotion) {
      el.textContent = target.toFixed(decimals);
      return;
    }

    var duration = 1400;
    var start = null;

    function frame(now) {
      if (start === null) start = now;
      var p = Math.min((now - start) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * eased).toFixed(decimals);
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = target.toFixed(decimals);
    }
    requestAnimationFrame(frame);
  }

  var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));

  if ('IntersectionObserver' in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        var delay = parseInt(el.getAttribute('data-delay') || '0', 10);
        setTimeout(function () { el.classList.add('is-in'); }, delay);
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });

    revealEls.forEach(function (el) { io.observe(el); });

    /* 히어로 카운트업 */
    var counters = document.querySelectorAll('.count');
    /* HTML에는 최종 수치가 들어 있으므로, 애니메이션을 할 때만 0부터 시작합니다. */
    counters.forEach(function (el) { el.textContent = '0'; });
    if ('IntersectionObserver' in window) {
      var co = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          countUp(entry.target);
          co.unobserve(entry.target);
        });
      }, { threshold: 0.4 });
      counters.forEach(function (el) { co.observe(el); });
    }
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
    document.querySelectorAll('.count').forEach(function (el) {
      var d = parseInt(el.getAttribute('data-decimals') || '0', 10);
      el.textContent = parseFloat(el.getAttribute('data-count')).toFixed(d);
    });
  }

  /* ── 5. FAQ 아코디언 ─────────────────────────────── */
  var faqButtons = Array.prototype.slice.call(document.querySelectorAll('.faq__q'));

  function closePanel(btn) {
    var panel = document.getElementById(btn.getAttribute('aria-controls'));
    if (!panel) return;
    panel.style.maxHeight = panel.scrollHeight + 'px'; // 현재 높이 고정 후
    requestAnimationFrame(function () {           // 0으로 전환
      panel.style.maxHeight = '0px';
      panel.classList.remove('is-open');
    });
    btn.setAttribute('aria-expanded', 'false');
  }

  function openPanel(btn) {
    var panel = document.getElementById(btn.getAttribute('aria-controls'));
    if (!panel) return;
    panel.classList.add('is-open');
    panel.style.maxHeight = panel.scrollHeight + 'px';
    btn.setAttribute('aria-expanded', 'true');
    /* 열린 뒤 높이 고정 해제 (창 크기 변경 대응) */
    window.setTimeout(function () {
      if (btn.getAttribute('aria-expanded') === 'true') panel.style.maxHeight = 'none';
    }, 400);
  }

  faqButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var isOpen = btn.getAttribute('aria-expanded') === 'true';

      faqButtons.forEach(function (other) {
        if (other !== btn && other.getAttribute('aria-expanded') === 'true') {
          closePanel(other);
        }
      });

      if (isOpen) closePanel(btn);
      else openPanel(btn);
    });
  });

  /* 창 크기가 바뀌면 열린 패널 높이 재계산 */
  window.addEventListener('resize', function () {
    faqButtons.forEach(function (btn) {
      var panel = document.getElementById(btn.getAttribute('aria-controls'));
      if (panel && btn.getAttribute('aria-expanded') === 'true') panel.style.maxHeight = 'none';
    });
  });

  /* ── 6. 현재 섹션 메뉴 하이라이트 ──────────────────── */
  var sectionLinks = Array.prototype.slice.call(document.querySelectorAll('.nav > a[href^="#"]'));
  var sections = sectionLinks.map(function (a) {
    var id = a.getAttribute('href').slice(1);
    return { link: a, el: document.getElementById(id) };
  }).filter(function (s) { return s.el; });

  if ('IntersectionObserver' in window && sections.length) {
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var id = entry.target.id;
        sections.forEach(function (s) {
          s.link.classList.toggle('is-active', s.el.id === id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { so.observe(s.el); });
  }

  /* ── 7. 샘플 문의 토스트 ─────────────────────────── */
  var toast = document.getElementById('toast');
  var toastTimer = null;

  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove('is-show');
    }, 3000);
  }

  document.addEventListener('click', function (e) {
    var target = e.target.closest('[data-sample]');
    if (!target) return;
    e.preventDefault();
    showToast('샘플 페이지입니다 · ' + target.getAttribute('data-sample') + ' 기능은 연결되어 있지 않습니다.');
  });

  /* ── 부드러운 앵커 이동 (헤더 높이 보정) ──────────────── */
  document.addEventListener('click', function (e) {
    var link = e.target.closest('a[href^="#"]');
    if (!link || link.hasAttribute('data-sample')) return;
    var id = link.getAttribute('href');
    if (!id || id === '#') return;
    var target = document.querySelector(id);
    if (!target) return;

    e.preventDefault();
    var top = target.getBoundingClientRect().top + window.scrollY - (head ? head.offsetHeight + 12 : 0);
    window.scrollTo({ top: top, behavior: reduceMotion ? 'auto' : 'smooth' });

    /* 주소창에 해시 반영 (뒤로가기 대응) */
    if (history.replaceState) history.replaceState(null, '', id);
    closeNav();
  });
})();
