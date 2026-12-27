// Paste each product's Payhip link between the quotes, for example "https://payhip.com/b/AbCdE".
// While a link is empty, its buttons say "soon" and open the shop page.
const SHOP_LINKS = {
  pencilpath: "https://payhip.com/b/xFJ6q",
  dealbench: "https://payhip.com/b/yQCS7",
  kinfolder: "https://payhip.com/b/Mz7i6"
};

(() => {
  const live = Object.keys(SHOP_LINKS).filter(k => /^https:\/\/payhip\.com\/b\/[A-Za-z0-9]+$/.test(SHOP_LINKS[k].trim()));
  document.querySelectorAll("a[data-shop]").forEach(a => {
    if (live.includes(a.dataset.shop)) { a.href = SHOP_LINKS[a.dataset.shop].trim(); a.textContent = a.dataset.label; }
  });
  // Keep the pack count and price range on the home page in step with what is on sale.
  const n = document.querySelector('.metric-num[data-target="34"]');
  if (n && live.length) {
    n.dataset.target = n.textContent = String(34 + live.length);
    if (live.includes("dealbench")) n.nextElementSibling.textContent = "One-time Payhip Pro packs (\u00a34\u2013\u00a399)";
  }
})();
