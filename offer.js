/* Christmas launch offer: -50% on the first year for orders until 31.12.2026.
   Pages hold the regular price; this script shows the offer price until the end date. */
(function () {
  var END = new Date('2027-01-01T00:00:00+01:00');
  if (new Date() >= END) return;
  var T = {
    de: ['Weihnachtsangebot: 50% Rabatt auf das erste Jahr', 'Gilt für Bestellungen bis 31.12.2026. Danach gilt der reguläre Preis.', 'regulär CHF '],
    en: ['Christmas offer: 50% off the first year', 'For orders placed by 31 Dec 2026. After that the regular price applies.', 'regular CHF '],
    fr: ['Offre de Noël : 50% de rabais sur la première année', 'Valable pour les commandes jusqu’au 31.12.2026. Ensuite, le prix normal s’applique.', 'prix normal CHF '],
    it: ['Offerta di Natale: 50% di sconto sul primo anno', 'Valida per ordini entro il 31.12.2026. In seguito vale il prezzo normale.', 'prezzo normale CHF ']
  };
  var fmt = function (n) { return String(n).replace(/\B(?=(\d{3})+$)/g, '’'); };
  var css = document.createElement('style');
  css.textContent = '.offer-was{display:block;font-size:.8rem;opacity:.7;font-weight:400;margin:.25rem 0 0;letter-spacing:0}' +
    'td .offer-was{display:inline;margin:0 0 0 .35em}.offer-was.in{display:inline;margin:0;font-size:inherit;opacity:1}' +
    '.offer-banner{display:block;margin:1.2rem auto;padding:.8rem 1.1rem;max-width:44rem;width:calc(100% - 2rem);box-sizing:border-box;border-radius:12px;background:#b3261e;color:#fff;font-size:.95rem;line-height:1.45;text-align:center}' +
    '.offer-banner b{display:block;font-size:1.05rem}';
  document.head.appendChild(css);
  var notes = [];
  document.querySelectorAll('[data-offer]').forEach(function (el) {
    var reg = el.hasAttribute('data-count') ? el.getAttribute('data-count') : el.getAttribute('data-reg');
    var off = el.getAttribute('data-offer');
    if (el.hasAttribute('data-count')) el.setAttribute('data-count', off); else el.textContent = fmt(off);
    var s = document.createElement('span'); s.className = 'offer-was' + (el.hasAttribute('data-inline') ? ' in' : ''); s.setAttribute('data-reg', reg);
    (el.closest('.price,.pr') || el).insertAdjacentElement('afterend', s); notes.push(s);
  });
  var banners = document.querySelectorAll('.offer-banner');
  function render() {
    var t = T[(document.documentElement.lang || 'de').slice(0, 2)] || T.de;
    notes.forEach(function (s) { s.textContent = (s.classList.contains('in') ? ', ' : '') + t[2] + fmt(s.getAttribute('data-reg')); });
    banners.forEach(function (b) { b.hidden = false; b.innerHTML = '<b>' + t[0] + '</b>' + t[1]; });
  }
  render();
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();
