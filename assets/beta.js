// The beta waitlist (beta/index.html and beta/index-fr.html, D-180). Runs in the <head>, before the page draws:
// - ?joined, where Kit sends people after they sign up, shows "You're on the list" instead of the form;
// - ?calm previews the Reduce Motion version, as on the home page.
// The form posts straight to Kit, with no Kit script on the page. Until Kit's form id replaces KIT_FORM_ID in the
// form's address, sending stops at a note on the page instead of opening a broken one.
(function () {
  var root = document.documentElement;
  var params = new URLSearchParams(location.search);
  if (params.has('joined')) root.classList.add('joined');
  if (params.has('calm')) root.classList.add('calm');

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
