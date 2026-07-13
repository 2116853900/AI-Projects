/* ═══════════════════════════════════════════════════════════════
   Trae Design System — Research Report JavaScript
   TOC scroll spy + Mermaid dark theme initialization
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── Mermaid Initialization (dark theme) ─────────────────── */
  function initMermaid() {
    if (typeof mermaid === 'undefined') return;

    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      themeVariables: {
        // Dark theme palette aligned with Trae design tokens
        primaryColor: '#2A2D31',
        primaryTextColor: '#D1D3DB',
        primaryBorderColor: '#32F08C',
        lineColor: '#666B75',
        secondaryColor: '#222427',
        tertiaryColor: '#1A1B1D',
        background: '#222427',
        mainBkg: '#2A2D31',
        secondBkg: '#222427',
        // Sequence diagram
        actorBkg: '#2A2D31',
        actorBorder: '#32F08C',
        actorTextColor: '#D1D3DB',
        actorLineColor: '#666B75',
        signalColor: '#D1D3DB',
        signalTextColor: '#9599A6',
        labelBoxBkgColor: '#2A2D31',
        labelBoxBorderColor: '#666B75',
        labelTextColor: '#D1D3DB',
        loopTextColor: '#D1D3DB',
        noteBkgColor: 'rgba(50, 240, 140, 0.12)',
        noteBorderColor: '#32F08C',
        noteTextColor: '#D1D3DB',
        // Git graph
        gitBranchLabelColor: '#D1D3DB',
        commitLabelColor: '#9599A6',
        commitLabelBackground: '#2A2D31',
        commitLabelFontSize: '12px',
        tagLabelColor: '#D1D3DB',
        tagLabelBackground: '#2A2D31',
        tagLabelBorder: '#32F08C',
        tagLabelFontSize: '12px',
        // Class diagram
        classText: '#D1D3DB',
        nodeBorder: '#666B75',
        nodeTextColor: '#D1D3DB',
        // Flowchart
        edgeLabelBackground: '#222427',
        clusterBkg: 'rgba(224, 226, 242, 0.04)',
        clusterBorder: 'rgba(224, 226, 242, 0.1)',
        // State diagram
        labelColor: '#D1D3DB',
        fillType0: '#32F08C',
        fillType1: '#387BFF',
        fillType2: '#B38CFF',
        fillType3: '#EDAA45',
        fillType4: '#F87454',
        fillType5: '#78F2F2',
        fillType6: '#1DC981',
        fillType7: '#FB9DD7',
        // Font
        fontFamily: '"SF Pro Text", system-ui, -apple-system, sans-serif',
        fontSize: '13px',
      },
      flowchart: {
        curve: 'basis',
        padding: 20,
        nodeSpacing: 40,
        rankSpacing: 40,
        useMaxWidth: true,
        htmlLabels: true,
      },
      sequence: {
        actorMargin: 60,
        boxMargin: 10,
        boxTextMargin: 5,
        noteMargin: 10,
        messageMargin: 35,
        mirrorActors: true,
        useMaxWidth: true,
      },
      gantt: {
        fontSize: 12,
        sectionFontSize: 12,
        numberSectionStyles: 4,
        leftPadding: 75,
        gridLineStartPadding: 35,
      },
    });

    // Find all mermaid blocks and render them
    var mermaidBlocks = document.querySelectorAll('.mermaid');
    if (mermaidBlocks.length > 0) {
      var idCounter = 0;
      mermaidBlocks.forEach(function (block) {
        if (!block.getAttribute('data-processed')) {
          var id = 'mermaid-' + idCounter++;
          block.setAttribute('data-processed', 'true');
          try {
            mermaid.render(id, block.textContent, function (svgCode) {
              block.innerHTML = svgCode;
            });
          } catch (e) {
            console.warn('Mermaid render error:', e);
          }
        }
      });
    }
  }

  /* ── TOC Scroll Spy ─────────────────────────────────────── */
  function initScrollSpy() {
    var navItems = document.querySelectorAll('.report-toc .ds-navlist__item');
    if (navItems.length === 0) return;

    var sections = [];
    navItems.forEach(function (item) {
      var href = item.getAttribute('href');
      if (href && href.startsWith('#')) {
        var section = document.getElementById(href.slice(1));
        if (section) {
          sections.push({ id: href.slice(1), element: section, navItem: item });
        }
      }
    });

    if (sections.length === 0) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            var id = entry.target.id;
            navItems.forEach(function (item) {
              var href = item.getAttribute('href');
              if (href === '#' + id) {
                item.classList.add('is-active');
              } else {
                item.classList.remove('is-active');
              }
            });
          }
        });
      },
      {
        rootMargin: '-80px 0px -70% 0px',
        threshold: 0,
      }
    );

    sections.forEach(function (s) {
      observer.observe(s.element);
    });

    // Smooth scroll for anchor links
    navItems.forEach(function (item) {
      item.addEventListener('click', function (e) {
        e.preventDefault();
        var href = item.getAttribute('href');
        if (href && href.startsWith('#')) {
          var target = document.getElementById(href.slice(1));
          if (target) {
            var offset = 20;
            var top = target.getBoundingClientRect().top + window.pageYOffset - offset;
            window.scrollTo({ top: top, behavior: 'smooth' });
          }
        }
      });
    });
  }

  /* ── Init ────────────────────────────────────────────────── */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initMermaid();
      initScrollSpy();
    });
  } else {
    initMermaid();
    initScrollSpy();
  }
})();
