(() => {
  const root = document.documentElement;
  const storageKey = "syn-theme";
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  let savedTheme = null;
  try {
    const storedTheme = localStorage.getItem(storageKey);
    if (storedTheme === "light" || storedTheme === "dark") savedTheme = storedTheme;
  } catch (error) {
    console.warn("Could not read the saved theme preference.", error);
  }

  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      const dark = theme === "dark";
      button.setAttribute("aria-pressed", String(dark));
      const label = dark ? button.dataset.labelLight : button.dataset.labelDark;
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
    });
  };

  applyTheme(savedTheme || (media.matches ? "dark" : "light"));

  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      savedTheme = root.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(storageKey, savedTheme);
      } catch (error) {
        console.warn("Could not save the theme preference.", error);
      }
      applyTheme(savedTheme);
    });
  });

  media.addEventListener("change", (event) => {
    if (!savedTheme) applyTheme(event.matches ? "dark" : "light");
  });

  document.querySelectorAll("nav a[href]").forEach((link) => {
    const url = new URL(link.href, location.href);
    if (!url.hash && url.pathname === location.pathname) {
      link.setAttribute("aria-current", "page");
      link.closest("details")?.querySelector("summary")?.setAttribute("aria-current", "page");
    }
  });

  document.addEventListener("click", (event) => {
    document.querySelectorAll("nav details[open]").forEach((dropdown) => {
      if (!dropdown.contains(event.target)) dropdown.open = false;
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      document.querySelectorAll("nav details[open]").forEach((dropdown) => {
        dropdown.open = false;
        dropdown.querySelector("summary").focus();
      });
    }
  });
})();
