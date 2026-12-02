// Apply the saved theme before the first paint so there is no light flash.
// Kept as a static file (not inline) so the Content-Security-Policy can use
// script-src 'self' without 'unsafe-inline'.
;(function () {
  try {
    var saved = localStorage.getItem('bluespace-dark-mode')
    var dark =
      saved !== null
        ? saved === 'true'
        : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  } catch (e) {
    /* localStorage unavailable — fall back to the light theme */
  }
})()
