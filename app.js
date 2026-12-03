(() => {
  'use strict';

  // --- 1. Color-scheme toggle (2-state: System vs Opposite override) ---
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const themeToggle = document.getElementById('theme-toggle');
  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

  function getStoredScheme() {
    try {
      const value = localStorage.getItem('color-scheme');
      return value === 'light' || value === 'dark' ? value : null;
    } catch (_) {
      return null;
    }
  }

  function applyScheme(value) {
    if (metaScheme) {
      metaScheme.content = value ?? 'light dark';
    }
    window.PORTFOLIO_3D?.applyThemePalette();
  }

  function getRenderedScheme() {
    return getStoredScheme() ?? (darkMedia.matches ? 'dark' : 'light');
  }

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const target = getRenderedScheme() === 'dark' ? 'light' : 'dark';
      const systemScheme = darkMedia.matches ? 'dark' : 'light';
      try {
        if (target === systemScheme) {
          localStorage.removeItem('color-scheme');
          applyScheme(null);
        } else {
          localStorage.setItem('color-scheme', target);
          applyScheme(target);
        }
      } catch (_) {
        applyScheme(target === systemScheme ? null : target);
      }
    });
  }

  darkMedia.addEventListener('change', () => {
    window.PORTFOLIO_3D?.applyThemePalette();
  });

  window.addEventListener('storage', (event) => {
    if (event.key === 'color-scheme') {
      applyScheme(getStoredScheme());
    }
  });

  // --- 2. 3D Cockpit Controls (Orbit Mode, Presets, WCAG Pause/Play) ---
  const exploreToggle = document.getElementById('explore-toggle');
  const heroExploreBtn = document.getElementById('hero-explore-btn');
  const exitExploreBtn = document.getElementById('exit-explore-btn');
  const motionToggle = document.getElementById('motion-toggle');
  const presetButtons = document.querySelectorAll('.cockpit-pill[data-focus]');

  function syncExploreButtons(active) {
    if (exploreToggle) {
      exploreToggle.setAttribute('aria-pressed', String(active));
    }
    if (heroExploreBtn) {
      heroExploreBtn.textContent = active ? 'Exit 3D Universe' : 'Enter 3D Universe';
    }
  }

  function toggleExplore(forceState) {
    if (!window.PORTFOLIO_3D) return;
    const next = typeof forceState === 'boolean'
      ? forceState
      : !window.PORTFOLIO_3D.getState().isExplore;
    if (!next) {
      setFocusPresetUI('core');
      window.PORTFOLIO_3D.focusPreset('core');
    }
    window.PORTFOLIO_3D.setExploreMode(next);
    syncExploreButtons(next);
  }

  exploreToggle?.addEventListener('click', () => toggleExplore());
  heroExploreBtn?.addEventListener('click', () => toggleExplore(true));
  exitExploreBtn?.addEventListener('click', () => toggleExplore(false));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && window.PORTFOLIO_3D?.getState().isExplore) {
      const openDialog = document.querySelector('dialog[open]');
      if (!openDialog) {
        toggleExplore(false);
      }
    }
  });

  function setFocusPresetUI(focusKey) {
    presetButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.focus === focusKey));
    });
  }

  presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.focus;
      setFocusPresetUI(target);
      window.PORTFOLIO_3D?.focusPreset(target);
      if (!window.PORTFOLIO_3D?.getState().isExplore) {
        toggleExplore(true);
      }
    });
  });

  document.querySelectorAll('.inspect-3d-btn[data-focus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.focus;
      setFocusPresetUI(target);
      toggleExplore(true);
      window.PORTFOLIO_3D?.focusPreset(target);
    });
  });

  // Hovering project cards highlights corresponding 3D artifact in background
  document.querySelectorAll('[data-artifact]').forEach((card) => {
    card.addEventListener('pointerenter', () => {
      window.PORTFOLIO_3D?.hoverArtifact(card.dataset.artifact);
    });
    card.addEventListener('pointerleave', () => {
      window.PORTFOLIO_3D?.hoverArtifact(null);
    });
  });

  // WCAG 2.2.2 Pause / Play 3D Motion button (label changes, no aria-pressed)
  if (motionToggle) {
    const syncMotionLabel = () => {
      const paused = window.PORTFOLIO_3D?.getState().isPaused;
      motionToggle.textContent = paused ? 'Play 3D' : 'Pause 3D';
    };
    syncMotionLabel();
    motionToggle.addEventListener('click', () => {
      if (!window.PORTFOLIO_3D) return;
      const next = !window.PORTFOLIO_3D.getState().isPaused;
      window.PORTFOLIO_3D.setPaused(next);
      syncMotionLabel();
    });
  }

  // Subtle 3D tilt on portrait dossier card (pointer + no reduced-motion)
  const dossierCard = document.getElementById('dossier-card');
  if (
    dossierCard &&
    window.matchMedia('(hover: hover)').matches &&
    window.matchMedia('(prefers-reduced-motion: no-preference)').matches
  ) {
    dossierCard.addEventListener('pointermove', (event) => {
      const rect = dossierCard.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      dossierCard.style.transform = `perspective(900px) rotateX(${(-ny * 6).toFixed(2)}deg) rotateY(${(nx * 6).toFixed(2)}deg)`;
    });
    dossierCard.addEventListener('pointerleave', () => {
      dossierCard.style.transform = '';
    });
  }

  // --- 3. Native <dialog> progressive fallbacks ---
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      supportsDisplayTransition = false;
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
  }

  async function closeTopLayer(dialog) {
    if (!supportsTopLayerExit()) {
      dialog.setAttribute('data-closing', '');
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((resolve) => setTimeout(resolve, 600))
        ]);
      }
      if (!dialog.hasAttribute('data-closing')) return;
      dialog.removeAttribute('data-closing');
    }
    dialog.close();
  }

  const dialogs = document.querySelectorAll('dialog.case-dialog');
  const supportsClosedBy = 'closedBy' in HTMLDialogElement.prototype;

  dialogs.forEach((dialog) => {
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });

    dialog.addEventListener('cancel', (event) => {
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        closeTopLayer(dialog);
      }
    });

    const closeForm = dialog.querySelector('form[method="dialog"]');
    if (closeForm) {
      closeForm.addEventListener('submit', (event) => {
        if (!supportsTopLayerExit()) {
          event.preventDefault();
          closeTopLayer(dialog);
        }
      });
    }

    if (!supportsClosedBy) {
      const isOutside = (event) => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };

      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (event) => {
        pressedOutside = isOutside(event);
      });
      dialog.addEventListener('pointerup', (event) => {
        if (pressedOutside && isOutside(event)) {
          closeTopLayer(dialog);
        }
      });
    }
  });

  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    document.querySelectorAll('button[commandfor][command="show-modal"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.getAttribute('commandfor'));
        if (target && !target.open && typeof target.showModal === 'function') {
          target.showModal();
        }
      });
    });
  }

  // --- 4. Skill Domain Filter + 3D Particle Re-theming ---
  const filterButtons = document.querySelectorAll('.filter-chip[data-filter]');
  const skillCards = document.querySelectorAll('.skill-card[data-category]');

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const selected = button.dataset.filter;
      filterButtons.forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn === button));
      });
      skillCards.forEach((card) => {
        const match = selected === 'all' || card.dataset.category === selected;
        card.hidden = !match;
      });
      window.PORTFOLIO_3D?.applySkillSignature(selected);
    });
  });

  // --- 5. Copy-to-Clipboard with single accessible live region ---
  const toastRegion = document.getElementById('toast-status');
  let toastTimer;

  function showToast(message) {
    if (!toastRegion) return;
    clearTimeout(toastTimer);
    toastRegion.innerHTML = '';
    const pill = document.createElement('div');
    pill.className = 'toast-pill';
    pill.textContent = message;
    toastRegion.appendChild(pill);
    toastTimer = setTimeout(() => {
      toastRegion.innerHTML = '';
    }, 2600);
  }

  document.querySelectorAll('.copy-btn[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const text = button.dataset.copy;
      const label = button.dataset.copyLabel || 'Value';
      try {
        await navigator.clipboard.writeText(text);
        showToast(`${label} copied to clipboard`);
      } catch (_) {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        temp.remove();
        showToast(`${label} copied`);
      }
    });
  });

  // --- 6. Scroll reveal fallback ---
  if (
    !CSS.supports('(animation-timeline: view()) and (animation-range: entry)') &&
    window.matchMedia('(prefers-reduced-motion: no-preference)').matches
  ) {
    const revealTargets = document.querySelectorAll('.reveal');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.animate(
              [
                { opacity: 0.15, transform: 'translateY(14px)' },
                { opacity: 1, transform: 'translateY(0)' }
              ],
              { duration: 360, easing: 'ease-out', fill: 'forwards' }
            );
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );

    revealTargets.forEach((el) => observer.observe(el));
  }

  // --- 7. Motion Graphics: Scroll Progress Bar, Active Nav & Card Spotlight ---
  const progressBar = document.createElement('div');
  progressBar.className = 'scroll-progress';
  progressBar.setAttribute('aria-hidden', 'true');
  document.body.prepend(progressBar);

  const navLinks = Array.from(document.querySelectorAll('.nav-list a[href^="#"]'));
  const navSections = navLinks
    .map((link) => ({ link, section: document.querySelector(link.getAttribute('href')) }))
    .filter((item) => item.section);

  const updateScrollState = () => {
    const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    const progress = Math.min(Math.max(window.scrollY / maxScroll, 0), 1);
    progressBar.style.setProperty('--scroll-progress', progress.toFixed(4));

    const marker = window.scrollY + window.innerHeight * 0.32;
    let current = null;
    for (const item of navSections) {
      if (item.section.offsetTop <= marker) current = item;
    }
    navLinks.forEach((l) => l.classList.remove('is-active'));
    if (current) current.link.classList.add('is-active');
  };

  window.addEventListener('scroll', updateScrollState, { passive: true });
  updateScrollState();

  if (window.matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('.card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        card.style.setProperty('--my', `${e.clientY - rect.top}px`);
      });
    });
  }
})();
