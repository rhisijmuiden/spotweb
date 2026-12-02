/*
 * Table view: "Load more" button (and loading on scroll) for the spot list.
 *
 * The next page is requested with exactly the sort and filter of the current
 * list (#getURL, rendered by the server). Search filters repeat the same key
 * (search[value][]=...&search[value][]=...), so they must never be merged
 * through URLSearchParams.set(): that kept only the last value and loaded
 * other spots than the search results.
 */
(function(){
  function qs(sel, root){ return (root||document).querySelector(sel); }
  function qsa(sel, root){ return Array.prototype.slice.call((root||document).querySelectorAll(sel)); }

  function isTableView(){
    // the table view renders table.spots without the cards grid (also when the admin locked it)
    return !!qs('table.spots') && !qs('.cardsGrid');
  }

  function nextPage(){ var el = qs('#nextPage'); return el ? parseInt(el.value, 10) : -1; }
  function getURLParams(){ var el = qs('#getURL'); return el ? el.value : ''; }

  var busy = false;
  var failed = false;

  function buildNextUrl(){
    var np = nextPage();
    if (!(np > 0)) return null;
    // only the rows are needed: data[spotsonly] skips the header, menus and footer
    return window.location.pathname + '?direction=next&pagenr=' + np +
      '&view=table&data[spotsonly]=1' + getURLParams();
  }

  function rowKey(tr){
    var a = tr.querySelector('a.spotlink');
    return a ? a.getAttribute('href') : null;
  }

  function appendTable(html){
    var tmp = document.createElement('div'); tmp.innerHTML = html;
    var tbody = qs('table.spots tbody#spots');
    if (!tbody) return 0;

    var seen = {};
    qsa('tr', tbody).forEach(function(r){ var k = rowKey(r); if (k) seen[k] = true; });

    var added = [];
    qsa('table.spots tbody#spots tr', tmp).forEach(function(r){
      var k = rowKey(r);
      if (k && seen[k]) return;
      if (k) seen[k] = true;
      tbody.appendChild(r);
      added.push(r);
    });

    // the next page number comes from the loaded page; no #nextPage there means this was the last page
    var npEl = tmp.querySelector('#nextPage');
    var cur = qs('#nextPage');
    if (cur) cur.value = npEl ? npEl.value : '-1';

    if (added.length && window.jQuery) {
      var $rows = window.jQuery(added);
      $rows.find('a.spotlink').click(function(e){ e.preventDefault(); });
      if (typeof window.applyTipTip === 'function') { $rows.find('.showTipTip a.spotlink').each(window.applyTipTip); }
      $rows.find("a[href^='http']").attr('target', '_blank');
    }
    try { document.dispatchEvent(new CustomEvent('spotweb:rowsadded', { detail: { rows: added } })); } catch (e) {}
    return added.length;
  }

  function pagerEl(){ return qs('.tablePager'); }

  function updatePager(){
    var pager = pagerEl();
    if (!pager) return;
    var btn = pager.querySelector('.loadMore');
    pager.style.display = nextPage() > 0 ? '' : 'none';
    if (!btn) return;
    var label = busy ? (btn.getAttribute('data-loading') || 'Loading...')
      : failed ? (btn.getAttribute('data-retry') || 'Could not load more spots, try again')
      : (btn.getAttribute('data-label') || 'Load more');
    btn.textContent = label;
    btn.classList.toggle('is-busy', busy);
    btn.classList.toggle('is-failed', failed);
    if (busy) { btn.setAttribute('aria-busy', 'true'); } else { btn.removeAttribute('aria-busy'); }
    var u = buildNextUrl();
    // a real link: works without JavaScript and with "open in new tab"
    if (u) btn.setAttribute('href', u.replace('&data[spotsonly]=1', ''));
  }

  function loadMore(){
    if (busy) return;
    var url = buildNextUrl();
    if (!url) return;
    busy = true; failed = false; updatePager();
    fetch(url, { credentials: 'same-origin', cache: 'no-store', headers: { 'X-Requested-With': 'XMLHttpRequest' } })
      .then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function(html){
        var added = appendTable(html);
        // nothing new while the server says there is more: stop, rather than loop on scroll
        if (added === 0 && nextPage() > 0) { failed = true; }
      })
      .catch(function(){ failed = true; })
      .then(function(){ busy = false; updatePager(); });
  }

  function ensurePager(){
    var pager = pagerEl();
    if (!pager) {
      // older cached markup: build the pager ourselves
      pager = document.createElement('div');
      pager.className = 'tablePager';
      var a = document.createElement('a');
      a.className = 'loadMore'; a.href = '#';
      pager.appendChild(a);
      var spots = qs('div.spots');
      if (!spots) return;
      spots.appendChild(pager);
    }
    // the old << >> page links next to it only confused (a grey bar with >> on phones)
    qsa('div.spots table.footer').forEach(function(t){ t.style.display = 'none'; });
    var btn = pager.querySelector('.loadMore');
    if (btn && !btn._swBound) {
      btn._swBound = true;
      btn.addEventListener('click', function(ev){ ev.preventDefault(); loadMore(); });
    }
    updatePager();
  }

  function onScroll(){
    if (busy || failed || !(nextPage() > 0)) return;
    // not while a spot is open on top of the list
    var overlay = qs('#overlay');
    if (overlay && overlay.offsetParent !== null && !document.body.classList.contains('sw-split')) return;
    var scrolled = window.scrollY + window.innerHeight;
    var full = document.documentElement.scrollHeight;
    if (full - scrolled < 600) loadMore();
  }

  function init(){
    if (!isTableView()) return;
    // tell the old jQuery infinite scroll in scripts.js to stay out: it loaded the same pages a second time
    window.swTableLoadMore = true;
    ensurePager();
    document.addEventListener('scroll', onScroll, { passive: true });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
