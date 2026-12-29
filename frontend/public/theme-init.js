// Applies the saved light/dark choice before the page paints, to avoid a flash.
// Kept as a separate file (not an inline <script>) so the Content-Security-Policy doesn't need 'unsafe-inline'.
try {
  var t = localStorage.getItem("fb-theme");
  if (t === "dark" || (!t && matchMedia("(prefers-color-scheme: dark)").matches)) document.documentElement.classList.add("dark");
} catch (e) {}
