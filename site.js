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
    document.querySelectorAll(".twitter-timeline, .twitter-tweet").forEach((embed) => {
      embed.dataset.theme = theme;
    });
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

  const musicDate = "2026-12-20";
  const musicDateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Khartoum",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  let musicPlayer = null;

  const getKhartoumDate = () => {
    const dateParts = new Map(musicDateFormatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    return `${dateParts.get("year")}-${dateParts.get("month")}-${dateParts.get("day")}`;
  };

  const updateMusicPlayer = () => {
    const currentDate = getKhartoumDate();

    if (currentDate !== musicDate) {
      musicPlayer?.remove();
      musicPlayer = null;
      return currentDate;
    }

    if (musicPlayer) return currentDate;

    musicPlayer = document.createElement("aside");
    musicPlayer.className = "site-music-player";
    musicPlayer.setAttribute("aria-label", root.lang === "ar" ? "الموسيقى المميزة" : "Featured music");

    const frame = document.createElement("iframe");
    const spotifyTrackUri = "spotify:track:1leHiCMA4xCTrX7JRtLASf";
    frame.src = "https://open.spotify.com/embed/track/1leHiCMA4xCTrX7JRtLASf?utm_source=generator&si=c357685865654b0a";
    frame.title = root.lang === "ar" ? "مشغل موسيقى Spotify" : "Spotify music player";
    frame.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
    frame.allowFullscreen = true;
    frame.loading = "eager";

    const fallback = document.createElement("p");
    fallback.textContent = root.lang === "ar"
      ? "إذا لم يبدأ التشغيل تلقائيًا، اضغط تشغيل في مشغل Spotify."
      : "If playback does not start automatically, press Play in the Spotify player.";

    musicPlayer.append(frame, fallback);
    document.body.append(musicPlayer);

    const previousSpotifyReady = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (iframeApi) => {
      window.onSpotifyIframeApiReady = previousSpotifyReady;
      if (musicPlayer && getKhartoumDate() === musicDate && frame.isConnected) {
        const embed = document.createElement("div");
        musicPlayer.replaceChild(embed, frame);
        iframeApi.createController(embed, {
          uri: spotifyTrackUri,
          width: "100%",
          height: "152",
        }, (controller) => controller.play());
      }
      previousSpotifyReady?.(iframeApi);
    };

    const spotifyApi = document.createElement("script");
    spotifyApi.src = "https://open.spotify.com/embed/iframe-api/v1";
    spotifyApi.async = true;
    spotifyApi.addEventListener("error", (error) => {
      console.error("Spotify iFrame API failed to load; use the embedded player controls.", error);
    });
    document.body.append(spotifyApi);
    return currentDate;
  };

  updateMusicPlayer();
  const musicPlayerTimer = window.setInterval(() => {
    if (updateMusicPlayer() > musicDate) window.clearInterval(musicPlayerTimer);
  }, 60_000);

  const imageViewer = document.querySelector(".media-lightbox");
  if (imageViewer) {
    const viewerImage = imageViewer.querySelector("img");
    const viewerCaption = imageViewer.querySelector(".media-lightbox-caption");
    const viewerCount = imageViewer.querySelector(".media-lightbox-count");
    const closeButton = imageViewer.querySelector(".media-lightbox-close");
    const previousButton = imageViewer.querySelector(".media-lightbox-previous");
    const nextButton = imageViewer.querySelector(".media-lightbox-next");
    const imageButtons = [...document.querySelectorAll(".media-gallery-grid .media-gallery-open")];
    let activeImageIndex = -1;

    const showImage = (index) => {
      activeImageIndex = (index + imageButtons.length) % imageButtons.length;
      const button = imageButtons[activeImageIndex];
      const image = button?.querySelector("img");
      if (!image) return;
      viewerImage.src = image.currentSrc || image.src;
      viewerImage.alt = image.alt;
      viewerCaption.textContent = button.closest("figure")?.querySelector("figcaption")?.textContent.trim() || image.alt;
      viewerCount.textContent = `${activeImageIndex + 1} / ${imageButtons.length}`;
    };

    imageButtons.forEach((button, index) => {
      button.addEventListener("click", () => {
        showImage(index);
        if (!imageViewer.open) imageViewer.showModal();
      });
    });

    previousButton.addEventListener("click", () => showImage(activeImageIndex - 1));
    nextButton.addEventListener("click", () => showImage(activeImageIndex + 1));
    imageViewer.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        showImage(activeImageIndex - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        showImage(activeImageIndex + 1);
      }
    });

    closeButton.addEventListener("click", () => imageViewer.close());
    imageViewer.addEventListener("click", (event) => {
      if (event.target === imageViewer) imageViewer.close();
    });
  }

  document.querySelectorAll(".media-gallery-grid").forEach((gallery) => {
    const items = [...gallery.querySelectorAll(":scope > figure")];
    const actions = gallery.nextElementSibling?.matches(".media-gallery-actions")
      ? gallery.nextElementSibling
      : null;
    const loadMore = actions?.querySelector(".media-gallery-load-more");
    const status = actions?.querySelector(".media-gallery-status");
    const pageSize = 96;
    let visibleCount = Math.min(pageSize, items.length);

    const updateGallery = () => {
      items.forEach((item, index) => {
        item.hidden = index >= visibleCount;
      });
      if (status) {
        status.textContent = `${visibleCount} / ${items.length}`;
      }
      if (loadMore) {
        loadMore.hidden = visibleCount >= items.length;
      }
    };

    updateGallery();
    loadMore?.addEventListener("click", () => {
      visibleCount = Math.min(visibleCount + pageSize, items.length);
      updateGallery();
    });
  });

  const facebookFeedCards = document.querySelectorAll(".media-feed-facebook");
  if ("ResizeObserver" in window && CSS.supports("zoom", "1.5")) {
    const fitFacebookFeed = (card) => {
      const iframe = card.querySelector("iframe");
      if (!iframe) return;

      const styles = getComputedStyle(card);
      const availableWidth = card.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
      if (availableWidth > 500) {
        iframe.style.width = "500px";
        iframe.style.height = "700px";
        iframe.style.zoom = String(availableWidth / 500);
      } else {
        iframe.style.removeProperty("width");
        iframe.style.removeProperty("height");
        iframe.style.removeProperty("zoom");
      }
    };

    const facebookFeedObserver = new ResizeObserver((entries) => {
      entries.forEach(({ target }) => fitFacebookFeed(target));
    });
    facebookFeedCards.forEach((card) => facebookFeedObserver.observe(card));
  }

  const xPostFeeds = document.querySelectorAll(".media-feed-x .x-posts");
  if ("ResizeObserver" in window && "MutationObserver" in window && CSS.supports("zoom", "1.5")) {
    const fitXPosts = (feed) => {
      const availableWidth = feed.clientWidth;
      feed.querySelectorAll(".twitter-tweet-rendered").forEach((post) => {
        if (availableWidth > 550) {
          post.style.zoom = String(availableWidth / 550);
        } else {
          post.style.removeProperty("zoom");
        }
      });
    };

    const xPostResizeObserver = new ResizeObserver((entries) => {
      entries.forEach(({ target }) => fitXPosts(target));
    });
    const xPostMutationObserver = new MutationObserver((entries) => {
      entries.forEach(({ target }) => fitXPosts(target));
    });
    xPostFeeds.forEach((feed) => {
      xPostResizeObserver.observe(feed);
      xPostMutationObserver.observe(feed, { childList: true });
      fitXPosts(feed);
    });
  }

  document.querySelectorAll("nav a[href]").forEach((link) => {
    const url = new URL(link.href, location.href);
    if (!url.hash && url.pathname === location.pathname) {
      link.setAttribute("aria-current", "page");
    }
  });

  document.querySelectorAll("nav .menu-group").forEach((group) => {
    group.addEventListener("toggle", () => {
      if (!group.open) return;
      group.closest(".menu-groups").querySelectorAll(".menu-group[open]").forEach((sibling) => {
        if (sibling !== group) sibling.open = false;
      });
    });
  });

  document.querySelectorAll("nav .site-menu").forEach((menu) => {
    menu.addEventListener("toggle", () => {
      if (menu.open) return;
      menu.querySelectorAll(".menu-group[open]").forEach((group) => {
        group.open = false;
      });
    });
  });

  document.addEventListener("click", (event) => {
    document.querySelectorAll("nav details[open]").forEach((dropdown) => {
      if (!dropdown.contains(event.target)) dropdown.open = false;
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const openGroup = document.querySelector("nav .site-menu .menu-group[open]");
      if (openGroup) {
        openGroup.open = false;
        openGroup.querySelector("summary").focus();
        return;
      }

      const openMenu = document.querySelector("nav .site-menu[open]");
      if (openMenu) {
        openMenu.open = false;
        openMenu.querySelector("summary").focus();
      }
    }
  });

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const revealTargets = document.querySelectorAll(
    "main > section, main .grid article, main .text > h1, main .text > h2, main .text > p, main .text > ul, main .text > form, main .text > .embed"
  );
  if ("IntersectionObserver" in window && !reducedMotion.matches) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -5% 0px" });

    revealTargets.forEach((element, index) => {
      element.classList.add("scroll-reveal");
      element.style.setProperty("--reveal-delay", `${(index % 4) * 65}ms`);
      revealObserver.observe(element);
    });
  }

  const progress = document.createElement("div");
  progress.className = "scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.append(progress);

  const backToTop = document.createElement("button");
  backToTop.className = "back-to-top";
  backToTop.type = "button";
  backToTop.setAttribute("aria-label", root.lang === "ar" ? "العودة إلى الأعلى" : "Back to top");
  backToTop.title = backToTop.getAttribute("aria-label");
  backToTop.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 14 7-7 7 7M12 7v12"/></svg>';
  document.body.append(backToTop);
  const socialIcons = document.querySelector("footer .social-icons");

  let scrollFrame = 0;
  const updateScrollControls = () => {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0;
    progress.style.transform = `scaleX(${ratio})`;
    backToTop.classList.toggle("is-visible", window.scrollY > 560);
    if (socialIcons) {
      const buttonRect = backToTop.getBoundingClientRect();
      const socialRect = socialIcons.getBoundingClientRect();
      const overlapsSocialIcons = buttonRect.right > socialRect.left
        && buttonRect.left < socialRect.right
        && buttonRect.bottom > socialRect.top
        && buttonRect.top < socialRect.bottom;
      backToTop.classList.toggle("overlaps-social-icons", overlapsSocialIcons);
    }
    scrollFrame = 0;
  };
  window.addEventListener("scroll", () => {
    if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateScrollControls);
  }, { passive: true });
  window.addEventListener("resize", updateScrollControls);
  updateScrollControls();

  backToTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
  });
})();
