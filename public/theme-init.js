(() => {
  const system = matchMedia("(prefers-color-scheme: dark)");
  function paint(mode) {
    const dark = mode === "dark" || (mode !== "light" && system.matches);
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.style.colorScheme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#050505" : "#fafafa";
  }
  function sync() {
    let mode;
    try { mode = localStorage.getItem("theme"); } catch {}
    paint(mode);
    // The tab belongs to the browser chrome and follows the OS.
    document.querySelector("[data-brand-favicon]").href =
      system.matches ? "/favicon-dark.svg" : "/favicon-light.svg";
  }
  system.addEventListener("change", sync);
  window.addEventListener("storage", sync);
  window.addEventListener("auth-theme", (event) => paint(event.detail));
  sync();
})();
