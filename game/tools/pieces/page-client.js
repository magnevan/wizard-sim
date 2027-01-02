// What runs in the page page.mjs makes. P, its pictures, comes from there.
for (const i of document.querySelectorAll('img[data-p]')) { if (P[i.dataset.p]) i.src = P[i.dataset.p]; }

// a link to a card opens it
const reach = () => { const d = document.getElementById(location.hash.slice(1)); if (d?.matches('details')) { d.open = true; d.scrollIntoView(); } };
addEventListener('hashchange', reach); reach();

// ---- where you are ----
const links = [...document.querySelectorAll('nav a')], parts = links.map((a) => document.querySelector(a.getAttribute('href')));
const here = new IntersectionObserver(() => { const k = Math.max(0, parts.findLastIndex((p) => p.getBoundingClientRect().top < innerHeight * 0.4)); links.forEach((a, i) => { if (i === k && parts[0].getBoundingClientRect().top < innerHeight * 0.4) { if (!a.hasAttribute('aria-current')) { a.setAttribute('aria-current', 'true'); a.parentNode.scrollTo({ left: a.offsetLeft - 40 }); } } else a.removeAttribute('aria-current'); }); }, { threshold: [0, 0.01, 0.05, 0.1, 0.2, 0.3, 0.5] });
for (const p of parts) here.observe(p);
