// Applies the saved theme before first paint so there's no light/dark flash.
try {
  var t = localStorage.getItem('wb-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch (e) {}
