// The beta waitlist (beta/index.html and beta/index-fr.html, D-180). Runs in the <head>, before the page draws:
// - ?joined, where Kit sends people after they sign up, shows "You're on the list" instead of the form;
// - ?calm previews the Reduce Motion version, as on the home page.
// The form posts straight to Kit, with no Kit script on the page. Until Kit's form id replaces KIT_FORM_ID in the
// form's address, sending stops at a note on the page instead of opening a broken one.
(function () {
  var root = document.documentElement;
  var here = document.currentScript.src; // this file's address, to find beta3d.js beside it
  var params = new URLSearchParams(location.search);
  if (params.has('joined')) root.classList.add('joined');
  if (params.has('calm')) root.classList.add('calm');

  // The plates and badges around the words are still pictures at first. Once the page has drawn, the live 3D
  // ones (beta3d.js, which brings three.js) take their place, but only where they will run and are wanted: not
  // with Reduce Motion or ?calm, nor with Data Saver, nor without WebGL 2. There, and if anything fails, the
  // pictures stay. "You're on the list" shows no pieces, so it loads none.
  window.addEventListener('load', function () {
    var still = root.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    var saving = navigator.connection && navigator.connection.saveData;
    if (still || saving || root.classList.contains('joined') || !window.WebGL2RenderingContext) return;
    var go = function () {
      import(new URL('beta3d.js?v=20261208b', here).href)
        .then(function (live) { return live.start(); })
        .catch(function (err) { console.warn('Stedy: the 3D pieces could not start, so their pictures stay.', err); });
    };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1200 });
    else setTimeout(go, 200);
  });

  document.addEventListener('DOMContentLoaded', function () {
    if (root.classList.contains('joined')) {
      var done = document.getElementById('done-title');
      document.title = done.textContent + ' · Stedy';
      done.focus(); // VoiceOver starts at the news, not at the header
      return;
    }

    var form = document.querySelector('.beta-form');
    var button = form.querySelector('button[type="submit"]');
    var note = form.querySelector('.beta-note');

    // The browser has already checked the address (type="email", required) when this runs.
    form.addEventListener('submit', function (event) {
      if (form.getAttribute('action').indexOf('KIT_FORM_ID') !== -1) {
        event.preventDefault();
        note.textContent = form.getAttribute('data-not-ready');
        return;
      }
      button.disabled = true; // a second tap while Kit answers doesn't sign up twice
    });

    // Back from Kit's page, the browser can show this page as it was left: let the button work again.
    window.addEventListener('pageshow', function () {
      button.disabled = false;
    });
  });
})();
