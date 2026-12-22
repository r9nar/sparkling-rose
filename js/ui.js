/* ============================================================================
   Rose & Bouquet - mode switch beside Replay
   (c) 2026 r9nar. All rights reserved.
   ========================================================================== */
(function () {
  'use strict';
  var btnRose = document.getElementById('modeRose');
  var btnBouquet = document.getElementById('modeBouquet');

  function select(mode) {
    btnRose.classList.toggle('active', mode === 'rose');
    btnBouquet.classList.toggle('active', mode === 'bouquet');
    btnRose.setAttribute('aria-pressed', String(mode === 'rose'));
    btnBouquet.setAttribute('aria-pressed', String(mode === 'bouquet'));
    if (window.setSceneMode) window.setSceneMode(mode);
    try {
      var u = new URL(location.href);
      u.searchParams.set('view', mode);
      history.replaceState(null, '', u.pathname + u.search);
    } catch (_) {}
  }

  btnRose.addEventListener('click', function () { select('rose'); });
  btnBouquet.addEventListener('click', function () { select('bouquet'); });

  /* keyboard shortcut: Tab or B toggles between rose and bouquet */
  window.addEventListener('keydown', function (e) {
    if (e.key === 'b' || e.key === 'B') {
      var next = document.body.dataset.mode === 'bouquet' ? 'rose' : 'bouquet';
      select(next);
    }
  });

  /* reflect engine's initial mode on the buttons */
  window.addEventListener('load', function () {
    setTimeout(function () {
      var m = document.body.dataset.mode || 'rose';
      btnRose.classList.toggle('active', m === 'rose');
      btnBouquet.classList.toggle('active', m === 'bouquet');
      btnRose.setAttribute('aria-pressed', String(m === 'rose'));
      btnBouquet.setAttribute('aria-pressed', String(m === 'bouquet'));
    }, 100);
  });
})();
