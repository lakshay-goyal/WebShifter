(function () {
  var trigger = document.querySelector('[data-toast-trigger]');
  var root = document.querySelector('[data-toast]');
  if (!trigger || !root || root.dataset.ssReady) return;
  root.dataset.ssReady = 'true';
  var message = root.querySelector('[data-toast-message]');
  var close = root.querySelector('[data-toast-close]');
  var copy = 'Draft saved in this preview.';
  function announce() {
    if (!message || root.hidden || message.textContent) return;
    message.textContent = copy;
  }
  trigger.addEventListener('click', function () {
    root.hidden = false;
    if (message) message.textContent = '';
    requestAnimationFrame(announce);
    window.setTimeout(announce, 80);
  });
  if (close) close.addEventListener('click', function () {
    root.hidden = true;
    if (message) message.textContent = '';
    trigger.focus();
  });
})();
