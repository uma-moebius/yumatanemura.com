if (typeof start === "function") {
  start("progress-element", "scene-spacer");
}

const items = document.querySelectorAll("[data-page]");
const about = document.getElementById("about");

function mark(page) {
  for (const item of items) {
    const current = item.dataset.page === page;
    item.classList.toggle("index__item--current", current);
    item.classList.toggle("index__item--next", !current);
  }
}

if (about && typeof IntersectionObserver === "function") {
  new IntersectionObserver(
    ([entry]) => mark(entry.isIntersecting ? "about" : "home"),
    { rootMargin: "-50% 0px -50% 0px" },
  ).observe(about);
}
