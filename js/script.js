/* منصة التميز — Client-side interactivity for Hugo static site */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  let activeCategory = 'all';
  let activeGrade = 'all';
  let selectedProduct = null;
  let galleryIndex = 0;
  const productSlideTimers = new Map();

  // Card Image Cycling
  function initProductCardSlides() {
    for (const timer of productSlideTimers.values()) clearInterval(timer);
    productSlideTimers.clear();

    document.querySelectorAll('.product-card').forEach(card => {
      let images = [];
      try { images = JSON.parse(card.dataset.images || '[]'); } catch {}
      const img = card.querySelector('.product-card-slide');
      if (!img || images.length < 2) return;

      const id = card.dataset.productId || card.dataset.slug;
      let index = 0;
      let isChanging = false;

      const timer = setInterval(() => {
        if (!card.isConnected) { clearInterval(timer); return; }
        if (isChanging || document.hidden || card.matches(':hover') || $('productModal')?.classList.contains('open')) return;

        const rect = card.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;

        const nextIndex = (index + 1) % images.length;
        const next = new Image();
        next.onload = () => {
          isChanging = true;
          img.classList.add('is-fading-out');
          setTimeout(() => {
            if (!img.isConnected) { isChanging = false; return; }
            img.src = images[nextIndex];
            index = nextIndex;
            requestAnimationFrame(() => {
              img.classList.remove('is-fading-out');
              setTimeout(() => { isChanging = false; }, 360);
            });
          }, 300);
        };
        next.onerror = () => { isChanging = false; };
        next.src = images[nextIndex];
      }, 5000);

      productSlideTimers.set(id, timer);
    });
  }

  // Catalogue Filtering & Initial 4-Card Shuffle
  const DEFAULT_VISIBLE_LIMIT = 4;
  let filterHighlightTimer = null;

  function shuffleProductsGrid() {
    const grid = $('productsGrid');
    if (!grid) return;
    const cards = Array.from(grid.children);
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    cards.forEach(card => grid.appendChild(card));
  }

  function filterProducts() {
    const query = ($('bookSearch')?.value || '').trim().toLowerCase();
    const cards = document.querySelectorAll('.product-card');
    const isDefaultView = !query && activeCategory === 'all' && activeGrade === 'all';
    let matchedCount = 0;
    let visibleCount = 0;

    cards.forEach(card => {
      const title = (card.dataset.title || '').toLowerCase();
      const subject = card.dataset.subject || '';
      const grade = card.dataset.grade || '';

      const matchQuery = !query || title.includes(query) || subject.toLowerCase().includes(query);
      const matchCategory = activeCategory === 'all' || subject === activeCategory;
      const matchGrade = activeGrade === 'all' || grade === activeGrade;

      const matches = matchQuery && matchCategory && matchGrade;
      if (matches) matchedCount++;

      const visible = matches && (!isDefaultView || visibleCount < DEFAULT_VISIBLE_LIMIT);
      card.hidden = !visible;
      card.style.display = visible ? '' : 'none';
      if (visible) visibleCount++;
    });

    const empty = $('emptyState');
    if (empty) empty.hidden = visibleCount > 0;

    const moreWrap = $('catalogueMoreWrap');
    if (moreWrap) moreWrap.hidden = !(isDefaultView && matchedCount > DEFAULT_VISIBLE_LIMIT);
  }

  function setCategory(category) {
    activeCategory = category;
    document.querySelectorAll('.filter-chip').forEach(b => {
      const on = b.dataset.category === category;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', String(on));
    });
    filterProducts();
  }

  // Booklet Details Modal
  function setSpecsOverlay(open) {
    const overlay = $('modalSpecsOverlay');
    const trigger = $('modalSpecsTrigger');
    if (!overlay) return;
    overlay.classList.toggle('open', open);
    overlay.setAttribute('aria-hidden', String(!open));
    if (trigger) trigger.setAttribute('aria-expanded', String(open));
  }

  let gallerySwitchToken = 0;

  function renderGallery(images, title, animate = false) {
    const current = images[galleryIndex] || '';
    const mainImg = $('modalImage');
    const ambientBg = $('modalAmbientBg');
    const token = ++gallerySwitchToken;

    const applyImage = () => {
      if (token !== gallerySwitchToken || !mainImg) return;
      mainImg.src = current;
      mainImg.alt = `${title} — صورة ${galleryIndex + 1}`;
      if (ambientBg) ambientBg.src = current;
      requestAnimationFrame(() => {
        mainImg.style.transform = '';
        mainImg.classList.remove('is-switching');
      });
    };

    if (animate && mainImg && mainImg.getAttribute('src')) {
      mainImg.classList.add('is-switching');
      const preloader = new Image();
      let swapped = false;
      const done = () => {
        if (swapped || token !== gallerySwitchToken) return;
        swapped = true;
        applyImage();
      };
      preloader.onload = () => setTimeout(done, 150);
      preloader.onerror = () => setTimeout(done, 150);
      preloader.src = current;
      setTimeout(done, 210);
    } else {
      applyImage();
    }

    $('galleryCount').textContent = `${String(galleryIndex + 1).padStart(2,'0')} / ${String(images.length || 1).padStart(2,'0')}`;
    
    $('modalThumbs').innerHTML = images.map((src, i) =>
      `<button type="button" class="gallery-thumb ${i === galleryIndex ? 'active' : ''}" data-gallery-index="${i}" aria-label="عرض الصورة ${i+1}">
         <img src="${esc(src)}" alt="" loading="lazy">
       </button>`
    ).join('');

    $('galleryPrev').hidden = images.length < 2;
    $('galleryNext').hidden = images.length < 2;
    $('modalThumbs').hidden = images.length < 2;
  }

  function openProductModal(card) {
    if (!card) return;
    let images = [];
    try { images = JSON.parse(card.dataset.images || '[]'); } catch {}

    const title = card.dataset.title || '';
    const pdfPath = card.dataset.pdf || '';
    const pdfPublic = card.dataset.pdfPublic === 'true';
    const descEl = card.querySelector('.product-card-desc');
    let description = descEl ? descEl.innerHTML.trim() : (card.dataset.description || '');

    selectedProduct = { title, images, pdfPath };
    galleryIndex = 0;
    renderGallery(images, title);

    $('modalTitle').textContent = title;
    const descHtml = description || '<p>تعرّف على تفاصيل الملزمة واستعرض نماذج من صفحاتها.</p>';
    $('modalDescription').innerHTML = descHtml;

    const previewParts = Array.from($('modalDescription').querySelectorAll('li, p'))
      .map(el => el.textContent.trim())
      .filter(Boolean);
    const previewText = previewParts.join(' • ') || $('modalDescription').textContent.trim();
    if ($('modalSpecsPreview')) $('modalSpecsPreview').textContent = previewText;
    setSpecsOverlay(false);

    const text = encodeURIComponent(`السلام عليكم، أريد الاستفسار عن ${title}`);
    const whatsappBase = $('modalOrder').href.split('?')[0];
    $('modalOrder').href = `${whatsappBase}?text=${text}`;

    if (pdfPath && pdfPublic) {
      $('modalPreview').href = `/viewer.html?file=${encodeURIComponent(pdfPath)}&title=${encodeURIComponent(title)}`;
      $('modalPreview').hidden = false;
    } else {
      $('modalPreview').hidden = true;
    }

    $('productModal').classList.add('open');
    $('productModal').setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeProductModal() {
    setSpecsOverlay(false);
    $('productModal').classList.remove('open');
    $('productModal').setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    selectedProduct = null;
  }

  function moveGallery(delta) {
    if (!selectedProduct || !selectedProduct.images.length) return;
    const len = selectedProduct.images.length;
    galleryIndex = (galleryIndex + delta + len) % len;
    renderGallery(selectedProduct.images, selectedProduct.title, true);
  }

  function enableGallerySwiping() {
    const wrap = document.querySelector('.modal-image-wrap');
    const mainImg = $('modalImage');
    if (!wrap || !mainImg) return;

    let startX = 0;
    let startY = 0;
    let deltaX = 0;
    let tracking = false;
    let lockedHorizontal = false;

    wrap.addEventListener('touchstart', (e) => {
      if (!selectedProduct || selectedProduct.images.length < 2) return;
      if ($('modalSpecsOverlay')?.classList.contains('open')) return;
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      deltaX = 0;
      tracking = true;
      lockedHorizontal = false;
      mainImg.style.transition = 'none';
    }, { passive: true });

    wrap.addEventListener('touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (!lockedHorizontal) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          tracking = false;
          mainImg.style.transition = '';
          mainImg.style.transform = '';
          return;
        }
        lockedHorizontal = true;
      }
      deltaX = dx;
      mainImg.style.transform = `translateX(${deltaX * 0.38}px)`;
    }, { passive: true });

    const finishSwipe = () => {
      if (!tracking) return;
      tracking = false;
      mainImg.style.transition = '';
      if (lockedHorizontal && Math.abs(deltaX) > 45) {
        moveGallery(deltaX > 0 ? 1 : -1);
      } else {
        mainImg.style.transform = '';
      }
    };

    wrap.addEventListener('touchend', finishSwipe, { passive: true });
    wrap.addEventListener('touchcancel', finishSwipe, { passive: true });
  }

  // Reviews Slider
  let reviewIndex = 0;
  let reviewTimer = null;
  let reviewsExpanded = false;
  let cachedCardWidth = 0;
  let cachedGap = 16;
  let cachedViewportWidth = 0;
  let cachedCardsCount = 0;

  function measureReviewLayout() {
    const track = $('reviewsTrack');
    const viewport = $('reviewsViewport');
    if (!track || !viewport) return;
    const cards = track.children;
    cachedCardsCount = cards.length;
    cachedViewportWidth = viewport.clientWidth;
    if (cards.length > 0) {
      cachedCardWidth = cards[0].offsetWidth || 300;
      const style = getComputedStyle(track);
      cachedGap = parseFloat(style.columnGap || style.gap || '16') || 16;
    }
  }

  function reviewVisible() {
    if (!cachedCardsCount || !cachedViewportWidth || !cachedCardWidth) return 1;
    return Math.max(1, Math.min(cachedCardsCount, Math.floor((cachedViewportWidth + cachedGap + 1) / (cachedCardWidth + cachedGap))));
  }
  function reviewMax() { return Math.max(0, cachedCardsCount - reviewVisible()); }

  function updateReviews() {
    if (!cachedCardsCount) return;
    reviewIndex = Math.max(0, Math.min(reviewIndex, reviewMax()));
    const step = cachedCardWidth + cachedGap;
    const track = $('reviewsTrack');
    if (track) track.style.transform = `translateX(${reviewsExpanded ? 0 : reviewIndex * step}px)`;
    if ($('reviewPosition')) $('reviewPosition').textContent = `${String(reviewIndex + 1).padStart(2,'0')} / ${String(Math.max(1, reviewMax() + 1)).padStart(2,'0')}`;

    document.querySelectorAll('#reviewProgress span').forEach((el, i) => el.classList.toggle('active', i === reviewIndex));
    const disabled = reviewMax() === 0 || reviewsExpanded;
    ['reviewPrev', 'reviewNext'].forEach(id => { const b = $(id); if (b) b.disabled = disabled; });
  }

  function goToReview(i) {
    const max = reviewMax();
    reviewIndex = i < 0 ? max : i > max ? 0 : i;
    updateReviews();
  }

  function startReviewTimer() {
    stopReviewTimer();
    if (reviewsExpanded || reviewMax() < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    reviewTimer = setInterval(() => goToReview(reviewIndex >= reviewMax() ? 0 : reviewIndex + 1), 5000);
  }
  function stopReviewTimer() { if (reviewTimer) clearInterval(reviewTimer); reviewTimer = null; }

  function openReviewFull(card) {
    const modal = $('reviewReadMoreModal');
    if (!modal || !card) return;
    $('reviewReadMoreName').textContent = card.dataset.reviewName || 'رأي أحد عملائنا';
    $('reviewReadMoreRole').textContent = card.dataset.reviewRole || '';
    $('reviewReadMoreBody').textContent = card.dataset.reviewBody || '';
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('review-dialog-open');
    stopReviewTimer();
  }

  function closeReviewFull() {
    const modal = $('reviewReadMoreModal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('review-dialog-open');
    startReviewTimer();
  }

  function enableReviewDragging() {
    const viewport = $('reviewsViewport');
    const track = $('reviewsTrack');
    if (!viewport || !track) return;
    let startX = 0;
    let deltaX = 0;
    let startOffset = 0;
    let dragging = false;

    viewport.addEventListener('pointerdown', (e) => {
      if (reviewsExpanded || e.button !== 0 || e.target.closest('button,a')) return;
      dragging = true;
      startX = e.clientX;
      deltaX = 0;
      const step = cachedCardWidth + cachedGap;
      startOffset = reviewIndex * step;
      track.style.transition = 'none';
      viewport.classList.add('is-dragging');
      viewport.setPointerCapture?.(e.pointerId);
      stopReviewTimer();
    });

    viewport.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      deltaX = e.clientX - startX;
      if (Math.abs(deltaX) > 4) {
        track.style.transform = `translateX(${startOffset + deltaX}px)`;
      }
    });

    const finishDrag = () => {
      if (!dragging) return;
      dragging = false;
      viewport.classList.remove('is-dragging');
      track.style.transition = '';
      if (Math.abs(deltaX) > 48) goToReview(reviewIndex + (deltaX > 0 ? 1 : -1));
      else updateReviews();
      startReviewTimer();
    };

    viewport.addEventListener('pointerup', finishDrag);
    viewport.addEventListener('pointercancel', finishDrag);
    viewport.addEventListener('lostpointercapture', finishDrag);
  }

  // Event Listeners
  $('categoryFilters')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-category]');
    if (b) setCategory(b.dataset.category);
  });

  $('bookSearch')?.addEventListener('input', filterProducts);
  $('gradeFilter')?.addEventListener('change', (e) => {
    activeGrade = e.target.value;
    filterProducts();
  });

  $('resetFilters')?.addEventListener('click', () => {
    if ($('bookSearch')) $('bookSearch').value = '';
    if ($('gradeFilter')) $('gradeFilter').value = 'all';
    activeGrade = 'all';
    setCategory('all');
  });

  $('productsGrid')?.addEventListener('click', (e) => {
    const card = e.target.closest('.product-card');
    if (!card) return;
    if (e.target.closest('.details-btn') || e.target.closest('.product-image') || e.target.closest('h3')) {
      openProductModal(card);
    }
  });

  $('modalClose')?.addEventListener('click', closeProductModal);
  $('modalSpecsTrigger')?.addEventListener('click', () => {
    const isOpen = $('modalSpecsOverlay')?.classList.contains('open');
    setSpecsOverlay(!isOpen);
  });
  $('modalSpecsClose')?.addEventListener('click', () => setSpecsOverlay(false));
  $('modalSpecsOverlay')?.addEventListener('click', (e) => {
    if (e.target === $('modalSpecsOverlay')) setSpecsOverlay(false);
  });
  $('productModal')?.addEventListener('click', (e) => {
    if (e.target.hasAttribute('data-close-modal')) closeProductModal();
  });
  $('galleryPrev')?.addEventListener('click', () => moveGallery(-1));
  $('galleryNext')?.addEventListener('click', () => moveGallery(1));
  $('modalThumbs')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gallery-index]');
    if (b) {
      galleryIndex = Number(b.dataset.galleryIndex);
      renderGallery(selectedProduct.images, selectedProduct.title, true);
    }
  });

  // Reviews events
  $('reviewsTrack')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-review-more]');
    if (btn) openReviewFull(btn.closest('.review-card'));
  });
  $('reviewReadMoreClose')?.addEventListener('click', closeReviewFull);
  $('reviewReadMoreModal')?.addEventListener('click', (e) => {
    if (e.target.hasAttribute('data-close-review-modal')) closeReviewFull();
  });
  $('reviewPrev')?.addEventListener('click', () => { goToReview(reviewIndex - 1); startReviewTimer(); });
  $('reviewNext')?.addEventListener('click', () => { goToReview(reviewIndex + 1); startReviewTimer(); });
  $('reviewExpand')?.addEventListener('click', () => {
    reviewsExpanded = !reviewsExpanded;
    document.querySelector('.reviews-section')?.classList.toggle('expanded', reviewsExpanded);
    $('reviewExpand').setAttribute('aria-expanded', String(reviewsExpanded));
    $('reviewExpand').innerHTML = reviewsExpanded ? 'العودة للعرض المتحرك <span>↻</span>' : 'عرض كل الآراء <span>＋</span>';
    reviewIndex = 0;
    updateReviews();
    reviewsExpanded ? stopReviewTimer() : startReviewTimer();
  });

  $('catalogueMoreBtn')?.addEventListener('click', () => {
    const filters = $('categoryFilters');
    if (!filters) return;
    filters.scrollIntoView({ behavior: 'smooth', block: 'center' });
    filters.classList.remove('is-highlighted');
    void filters.offsetWidth;
    filters.classList.add('is-highlighted');
    clearTimeout(filterHighlightTimer);
    filterHighlightTimer = setTimeout(() => filters.classList.remove('is-highlighted'), 2200);
  });

  // Keyboard navigation
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if ($('mainNav')?.classList.contains('open')) {
      setMobileMenu(false);
      return;
    }
    if ($('modalSpecsOverlay')?.classList.contains('open')) {
      setSpecsOverlay(false);
      return;
    }
    if ($('productModal')?.classList.contains('open')) closeProductModal();
    if ($('reviewReadMoreModal')?.classList.contains('open')) closeReviewFull();
  });

  // Mobile menu
  const menuToggle = $('menuToggle');
  const mainNav = $('mainNav');
  const menuClose = $('menuClose');

  function setMobileMenu(open) {
    if (!mainNav) return;
    mainNav.classList.toggle('open', open);
    menuToggle?.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
  }

  menuToggle?.addEventListener('click', () => setMobileMenu(!mainNav?.classList.contains('open')));
  menuClose?.addEventListener('click', () => setMobileMenu(false));
  mainNav?.addEventListener('click', (e) => {
    if (e.target.closest('a')) setMobileMenu(false);
  });

  // Smooth scroll reveal across sections
  function initScrollReveal() {
    const targets = document.querySelectorAll(
      '.section-heading, .service-card, .showcase-copy, .showcase-mosaic, .product-card, .process-copy, .process-steps .step, .reviews-head, .contact-panel'
    );
    if (!targets.length) return;

    targets.forEach((el, idx) => {
      el.classList.add('reveal-item');
      if (el.matches('.service-card, .product-card, .process-steps .step')) {
        el.style.transitionDelay = `${(idx % 3) * 70}ms`;
      }
    });

    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      targets.forEach(el => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        obs.unobserve(entry.target);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -24px 0px' });

    targets.forEach(el => observer.observe(el));
  }

  // Init
  enableGallerySwiping();
  if (document.querySelector('.product-card')) {
    shuffleProductsGrid();
    filterProducts();
    initProductCardSlides();
  }
  initScrollReveal();

  // Reviews init & events
  const reviewsSection = document.querySelector('.reviews-section');
  if (reviewsSection && $('reviewsTrack')) {
    reviewsSection.addEventListener('mouseenter', stopReviewTimer);
    reviewsSection.addEventListener('mouseleave', startReviewTimer);

    enableReviewDragging();
    measureReviewLayout();

    const progress = $('reviewProgress');
    if (progress && cachedCardsCount > 1) {
      progress.innerHTML = Array.from({length: Math.max(1, cachedCardsCount - reviewVisible() + 1)}, (_, i) => `<span class="${i === 0 ? 'active' : ''}"></span>`).join('');
    }
    updateReviews();
    startReviewTimer();

    window.addEventListener('resize', () => {
      measureReviewLayout();
      reviewIndex = Math.min(reviewIndex, reviewMax());
      updateReviews();
      startReviewTimer();
    });
  }
})();
