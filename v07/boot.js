// Anti-FOUC: hide the page until Vortex07 applies the shell.
(function () {
  const html = document.documentElement;
  if (!html) return;

  html.style.visibility = "hidden";
  html.style.opacity = "0";
  html.classList.add("vortex07-loading");

  const style = document.createElement("style");
  style.id = "vortex07-anti-fouc";
  style.textContent =
    "html.vortex07-loading { visibility: hidden !important; opacity: 0 !important; }" +
    "html.vortex07-loading body { visibility: hidden !important; opacity: 0 !important; }";
  (document.head || html).appendChild(style);

  setTimeout(() => {
    html.classList.remove("vortex07-loading");
    html.style.visibility = "";
    html.style.opacity = "";
  }, 6000);
})();
