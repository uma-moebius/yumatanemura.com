start({ "progress-element": "scene-spacer" });

const items = document.querySelectorAll("[data-page]");
const about = document.getElementById("about");

function mark(page) {
  for (const item of items) {
    const current = item.dataset.page === page;
    item.classList.toggle("index__item--current", current);
    item.classList.toggle("index__item--next", !current);
  }
}

new IntersectionObserver(
  ([entry]) => mark(entry.intersectionRatio >= 0.5 ? "about" : "home"),
  { threshold: [0, 0.5] },
).observe(about);
