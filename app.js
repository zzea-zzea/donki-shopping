/* 돈키호테 쇼핑 리스트 — 화면 로직 (검색·필터·장바구니·사진 첨부·저장)
   데이터는 data.js (PRODUCTS · STORES · CATS 등), 스타일은 style.css 에 있다. */
(function(){
  "use strict";

  /* ========================================================
     저장소 (키 하나에 값 하나)
     ======================================================== */
  var KEY_CUSTOM = 'donki_custom_items';
  function LS_get(k){ try { return window.localStorage.getItem(k); } catch(e){ return null; } }
  function LS_set(k,v){ try { window.localStorage.setItem(k, String(v)); } catch(e){} }
  function LS_del(k){ try { window.localStorage.removeItem(k); } catch(e){} }
  function qtyKey(id){ return 'donki_qty_' + id; }
  function chkKey(id){ return 'donki_chk_' + id; }
  function wishKey(id){ return 'donki_wish_' + id; }   // '1' = 위시, '0' = 위시 아님 (값이 없으면 data.js 의 wish 값을 따른다)

  /* ========================================================
     상태
     ======================================================== */
  var customs = [];      // 직접 추가한 상품
  var qty = {};          // id -> 수량
  var chk = {};          // id -> 매장 담음 여부
  var wish = {};         // id -> 내 위시 여부 (⭐ 버튼으로 직접 바꾼 값)
  var activeChip = 'all';   // 지금 탭 안에서 고른 칩 (매장·편의점 체인·돈키 카테고리)
  var activeStore = 'all';
  var keyword = '';
  var addCat = 'snack';
  var addStore = 'donki';
  var addConvStore = 'seven';
  var addWish = true;
  var addDataUrl = null;   // 직접 추가할 때 첨부한 사진 (data:image/jpeg;base64,...)
  var detailId = null;
  var resetArmed = false;
  var sheetOpen = false;
  var searchTimer = null;

  var els = {
    grid: document.getElementById('grid'),
    chips: document.getElementById('chips'),
    storeTabs: document.getElementById('storeTabs'),
    wishBar: document.getElementById('wishBar'),
    wishAddAll: document.getElementById('wishAddAll'),
    count: document.getElementById('countTxt'),
    search: document.getElementById('searchInput'),
    searchWrap: document.getElementById('searchWrap'),
    clearBtn: document.getElementById('clearBtn'),
    cartbar: document.getElementById('cartbar'),
    barCount: document.getElementById('barCount'),
    barYen: document.getElementById('barYen'),
    barWon: document.getElementById('barWon'),
    cartFill: document.getElementById('cartFill'),
    listOverlay: document.getElementById('listOverlay'),
    listPanel: document.getElementById('listPanel'),
    sheetBody: document.getElementById('sheetBody'),
    sheetHead: document.getElementById('listHead'),
    sheetFoot: document.getElementById('sheetFoot'),
    sheetMeta: document.getElementById('sheetMeta'),
    detailOverlay: document.getElementById('detailOverlay'),
    detailBody: document.getElementById('detailBody'),
    detailAct: document.getElementById('detailAct'),
    addOverlay: document.getElementById('addOverlay'),
    addCats: document.getElementById('addCats'),
    addStores: document.getElementById('addStores'),
    addImg: document.getElementById('addImg'),
    addImgPrev: document.getElementById('addImgPrev'),
    addImgThumb: document.getElementById('addImgThumb'),
    addImgDel: document.getElementById('addImgDel'),
    addImgHint: document.getElementById('addImgHint'),
    addCatField: document.getElementById('addCatField'),
    addConvField: document.getElementById('addConvField'),
    addConvStores: document.getElementById('addConvStores'),
    addWish: document.getElementById('addWish'),
    addName: document.getElementById('addName'),
    addPrice: document.getElementById('addPrice'),
    addMemo: document.getElementById('addMemo'),
    addError: document.getElementById('addError'),
    addSubmit: document.getElementById('addSubmit'),
    couponOverlay: document.getElementById('couponOverlay')
  };

  /* ========================================================
     유틸
     ======================================================== */
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
    });
  }
  function num(n){ return Number(n).toLocaleString('en-US'); }
  function yenText(n){ if (!n) return '가격 확인'; return '¥' + num(Math.round(n)); }
  function won(yen){ return Math.round(yen * FX / 10) * 10; }
  function wonText(w){ if (!w) return '현지 확인'; return num(Math.round(w)) + '원'; }

  /* 화면 순서 = 최근 등록한 상품이 맨 위.
     · data.js PRODUCTS 는 등록한 순서대로(오래된 것 먼저) 쌓여 있으니 뒤집어서 쓴다.
     · 앱에서 직접 추가한 상품(customs)은 저장된 순서대로 쌓이니 뒤집으면 가장 최근 것이 맨 앞.
     새 상품을 data.js 맨 아래에 덧붙이면 자동으로 맨 위에 보인다. */
  var dataNewestFirst = null;
  function allProducts(){
    if (!dataNewestFirst) dataNewestFirst = PRODUCTS.slice().reverse();
    return customs.slice().reverse().concat(dataNewestFirst);
  }
  function productById(id){
    var list = allProducts();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ========================================================
     초기 불러오기 — 값을 덮어쓰지 않는다
     ======================================================== */
  function loadState(){
    var raw = LS_get(KEY_CUSTOM);
    customs = [];
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          customs = parsed.filter(function(x){ return x && typeof x.id === 'string' && x.id; });
        }
      } catch(e) { customs = []; }
    }
    qty = {}; chk = {}; wish = {};
    allProducts().forEach(function(p){
      var q = parseInt(LS_get(qtyKey(p.id)) || '0', 10);
      qty[p.id] = (isNaN(q) || q < 0) ? 0 : Math.min(99, q);
      chk[p.id] = LS_get(chkKey(p.id)) === '1';
      var w = LS_get(wishKey(p.id));
      wish[p.id] = (w === '1') ? true : ((w === '0') ? false : !!p.wish);
    });
  }

  /* 이 상품이 지금 내 위시인가 — ⭐ 버튼으로 바꾼 값이 먼저 */
  function isWish(p){
    if (!p) return false;
    return Object.prototype.hasOwnProperty.call(wish, p.id) ? !!wish[p.id] : !!p.wish;
  }
  function wishCount(){
    return allProducts().filter(isWish).length;
  }

  /* ========================================================
     합계·계산
     ======================================================== */
  function totals(){
    var sum = 0, count = 0, kinds = 0;
    allProducts().forEach(function(p){
      var q = qty[p.id] || 0;
      if (q > 0) { sum += p.yen * q; count += q; kinds += 1; }
    });
    return { sum: sum, count: count, kinds: kinds };
  }
  function calc(sum){
    var rate = sum >= TH.c7 ? 0.07 : (sum >= TH.c5 ? 0.05 : 0);
    var coupon = Math.floor(sum * rate);
    var taxed = sum >= TH.tax;
    var refund = taxed ? Math.floor(sum * 10 / 110) : 0;
    var finalYen = Math.max(0, sum - coupon - refund);
    return { rate: rate, coupon: coupon, refund: refund, taxed: taxed, finalYen: finalYen };
  }

  /* ========================================================
     매장·칩으로 걸러내기
     ======================================================== */
  function inStoreScope(p){
    if (activeStore === 'wish') return isWish(p);
    if (activeStore === 'all') return true;
    return p.store === activeStore;
  }
  /* 전체·내 위시 탭의 칩은 매장, 편의점 탭의 칩은 체인, 돈키 탭의 칩은 카테고리 */
  function inChipScope(p){
    if (activeChip === 'all') return true;
    if (activeStore === 'all' || activeStore === 'wish') return p.store === activeChip;
    if (activeStore === 'conv') return p.convStore === activeChip;
    return p.cat === activeChip;
  }
  function filteredProducts(){
    var kw = keyword.trim().toLowerCase();
    return allProducts().filter(function(p){
      if (!inStoreScope(p)) return false;
      if (!inChipScope(p)) return false;
      if (!kw) return true;
      var hay = [p.ko, p.ja, p.desc, p.memo, p.place, p.brand].filter(Boolean).join(' ').toLowerCase();
      return hay.indexOf(kw) !== -1;
    });
  }

  /* ========================================================
     상품 사진 (cosmik.jp 스프라이트 시트의 한 칸) — 없으면 이모지
     ======================================================== */
  function phStyle(p){
    var x = (p.bx || 0) * 100 / 7;
    var y = (p.by || 0) * 100 / 7;
    return 'background-image:url(' + p.img + ');background-position:' + x.toFixed(2) + '% ' + y.toFixed(2) + '%';
  }
  function hasShot(p){ return !!p && !!(p.dataUrl || p.src || p.img); }
  function phHTML(p){
    if (p.dataUrl) {
      return '<span class="ph ph-shot"><img src="' + esc(p.dataUrl) + '" alt="" loading="lazy"></span>';
    }
    if (p.src) {
      return '<span class="ph ph-prod"><img src="' + esc(p.src) + '" alt="" loading="lazy"></span>';
    }
    if (!p.img) return '';
    return '<span class="ph" aria-hidden="true" style="' + phStyle(p) + '"></span>';
  }

  function storeChipHTML(p){
    if (p.store === 'conv') {
      return '<span class="store-chip conv">' + esc(p.place || CONV_LABEL[p.convStore] || '편의점') + '</span>';
    }
    if (p.store === 'montbell') return '<span class="store-chip montbell">몽벨</span>';
    if (p.store === 'starbucks') return '<span class="store-chip starbucks">스타벅스</span>';
    if (p.store === 'etc') return '<span class="store-chip etc">기타</span>';
    if (p.store === 'donki') return '<span class="store-chip donki">' + esc(p.place && p.place !== '돈키호테' ? p.place : '돈키') + '</span>';
    return '';
  }

  function wishBtnHTML(p, extra){
    var on = isWish(p);
    return '<button type="button" class="wish-toggle' + (on ? ' on' : '') + (extra ? ' ' + extra : '') + '"'
      + ' data-wish="' + esc(p.id) + '" aria-pressed="' + on + '"'
      + ' aria-label="' + esc(p.ko) + (on ? ' 내 위시에서 빼기' : ' 내 위시에 담기') + '"'
      + ' title="' + (on ? '내 위시에서 빼기' : '내 위시에 담기') + '">'
      + '<span aria-hidden="true">' + (on ? '⭐' : '☆') + '</span>'
    + '</button>';
  }

  function cardHTML(p){
    var q = qty[p.id] || 0;
    return '<article class="card" data-id="' + esc(p.id) + '">'
      + '<button type="button" class="card-open" data-open="' + esc(p.id) + '" aria-label="' + esc(p.ko) + ' 상세정보 보기">'
        + '<div class="thumb t-' + esc(p.cat || 'etc') + (hasShot(p) ? ' has-img' : '') + '">'
          + phHTML(p)
          + '<span class="emoji" aria-hidden="true">' + (p.emoji || CAT_EMOJI[p.cat] || '🛍️') + '</span>'
          + (p.tag ? '<span class="tag">' + esc(p.tag) + '</span>' : '')
          + '<span class="qty-badge' + (q > 0 ? ' on' : '') + '" aria-hidden="true">' + q + '</span>'
        + '</div>'
        + '<div class="card-body">'
          + '<span class="card-cat">' + esc(CAT_LABEL[p.cat] || '기타') + storeChipHTML(p) + '</span>'
          + '<h3 class="card-ko">' + esc(p.ko) + '</h3>'
          + '<p class="card-ja">' + esc(p.ja || (p.custom ? '직접 추가한 상품' : (p.brand || 'cosmik.jp'))) + '</p>'
          + '<div class="card-price"><b>' + yenText(p.yen) + '</b>' + (p.yen ? '<span>약 ' + wonText(won(p.yen)) + '</span>' : '<span>매장에서 확인</span>') + '</div>'
        + '</div>'
      + '</button>'
      + '<div class="card-act">' + cardActHTML(p, q) + '</div>'
    + '</article>';
  }
  function cardActHTML(p, q){
    if (q > 0) {
      return '<div class="stepper">'
        + '<button type="button" data-step="-1" data-id="' + esc(p.id) + '" aria-label="수량 줄이기">−</button>'
        + '<span class="st-qty">' + q + '</span>'
        + '<button type="button" data-step="1" data-id="' + esc(p.id) + '" aria-label="수량 늘리기">+</button>'
      + '</div>'
      + wishBtnHTML(p);
    }
    return '<button type="button" class="add-btn" data-add="' + esc(p.id) + '">리스트에 담기</button>'
      + wishBtnHTML(p);
  }

  function storeScopedProducts(){
    return allProducts().filter(inStoreScope);
  }

  function countInStore(key){
    var all = allProducts();
    if (key === 'all') return all.length;
    if (key === 'wish') return wishCount();
    return all.filter(function(p){ return p.store === key; }).length;
  }

  function renderStoreTabs(){
    if (!els.storeTabs) return;
    els.storeTabs.innerHTML = STORES.map(function(s){
      var n = countInStore(s.key);
      var on = activeStore === s.key;
      return '<button type="button" class="tab' + (on ? ' on' : '') + '" role="tab" data-store="' + s.key + '" aria-selected="' + on + '">'
        + s.label + '<span>' + n + '</span></button>';
    }).join('');
  }

  /* 지금 탭에서 보여줄 칩 목록 */
  function chipDefs(){
    if (activeStore === 'conv') return CONV_STORES;
    if (activeStore === 'donki') return DONKI_CATS;
    if (activeStore === 'montbell' || activeStore === 'starbucks' || activeStore === 'etc') return DONKI_CATS.slice(0, 1);
    return STORE_CHIPS;   // 전체 · ⭐ 내 위시 — 칩은 매장
  }

  function renderChips(){
    var all = storeScopedProducts();
    var chips = chipDefs();
    if (!chips.some(function(c){ return c.key === activeChip; })) activeChip = 'all';
    function cnt(key){
      if (key === 'all') return all.length;
      if (activeStore === 'conv') return all.filter(function(p){ return p.convStore === key; }).length;
      if (activeStore === 'donki') return all.filter(function(p){ return p.cat === key; }).length;
      return all.filter(function(p){ return p.store === key; }).length;
    }
    els.chips.innerHTML = chips.map(function(c){
      var n = cnt(c.key);
      return { c: c, n: n };
    }).filter(function(x){
      return x.c.key === 'all' || x.n > 0 || x.c.key === activeChip;
    }).map(function(x){
      var c = x.c, n = x.n;
      return '<button type="button" class="chip' + (activeChip === c.key ? ' on' : '') + '" data-cat="' + c.key + '" aria-pressed="' + (activeChip === c.key) + '">'
        + c.label + '<span>' + n + '</span></button>';
    }).join('');
  }

  function renderGrid(){
    var list = filteredProducts();
    if (els.wishBar) els.wishBar.hidden = activeStore !== 'wish';
    if (!list.length) {
      els.count.textContent = '검색 결과 없음';
      els.grid.innerHTML = '<div class="empty-grid">'
        + '<p>' + (keyword ? ('‘' + esc(keyword) + '’에 맞는 상품이 없어요.') : ((activeStore !== 'all' && activeStore !== 'wish') ? '이 매장에 아직 상품이 없어요.' : '이 카테고리에 상품이 없어요.')) + '</p>'
        + '<button type="button" class="btn dark sm" data-open-add>직접 추가하기</button>'
      + '</div>';
      return;
    }
    els.count.textContent = list.length + '개 상품';
    els.grid.innerHTML = list.map(cardHTML).join('')
      + '<button type="button" class="add-tile" data-open-add>'
        + '<span class="plus" aria-hidden="true">＋</span>'
        + '<span>직접 추가</span>'
        + '<small>내가 찾는 상품이 없나요?</small>'
      + '</button>';
  }

  function syncCard(id){
    var card = els.grid.querySelector('.card[data-id="' + id + '"]');
    if (!card) return;
    var p = productById(id);
    if (!p) return;
    var q = qty[id] || 0;
    var act = card.querySelector('.card-act');
    if (act) act.innerHTML = cardActHTML(p, q);
    var badge = card.querySelector('.qty-badge');
    if (badge) {
      badge.textContent = q;
      badge.classList.toggle('on', q > 0);
    }
  }

  /* ========================================================
     수량·체크 변경
     ======================================================== */
  function changeQty(id, next){
    var p = productById(id);
    if (!p) return;
    var v = Math.max(0, Math.min(99, Math.round(next) || 0));
    qty[id] = v;
    LS_set(qtyKey(id), v);
    syncCard(id);
    if (sheetOpen) renderSheet();
    updateBar();
    if (detailId === id && !els.detailOverlay.hidden) els.detailAct.innerHTML = detailActHTML(p);
  }

  function toggleChk(id){
    chk[id] = !chk[id];
    LS_set(chkKey(id), chk[id] ? '1' : '0');
    if (sheetOpen) renderSheet();
  }

  /* ⭐ 내 위시 직접 설정 — data.js 의 wish 값을 덮어쓰고 저장한다 */
  function toggleWish(id){
    var p = productById(id);
    if (!p) return;
    var next = !isWish(p);
    wish[id] = next;
    LS_set(wishKey(id), next ? '1' : '0');
    if (p.custom) {          // 직접 추가한 상품은 상품 정보에도 같이 남긴다
      p.wish = next;
      LS_set(KEY_CUSTOM, JSON.stringify(customs));
    }
    renderStoreTabs();
    renderChips();
    if (activeStore === 'wish') {
      renderGrid();          // 위시 탭에서는 빼는 순간 목록에서도 사라져야 한다
    } else {
      syncWishBtn(id);
    }
    if (detailId === id && !els.detailOverlay.hidden) els.detailAct.innerHTML = detailActHTML(productById(id));
  }

  function syncWishBtn(id){
    var p = productById(id);
    if (!p) return;
    var card = els.grid.querySelector('.card[data-id="' + id + '"]');
    if (!card) return;
    var old = card.querySelector('[data-wish]');
    if (old) old.outerHTML = wishBtnHTML(p);
  }

  /* ========================================================
     하단 바
     ======================================================== */
  function updateBar(){
    var t = totals();
    els.barCount.textContent = t.count + '개';
    els.barYen.textContent = '약 ' + yenText(t.sum);
    els.barWon.textContent = '약 ' + wonText(won(t.sum));
    var pct = Math.min(100, (t.sum / TH.c7) * 100);
    els.cartFill.style.width = pct.toFixed(1) + '%';
  }

  /* ========================================================
     쇼핑 리스트 시트
     ======================================================== */
  function progressHTML(sum){
    var rows = [
      { label: '면세 기준', target: TH.tax, note: '세금 포함 ¥5,500 (세전 ¥5,000) 이상' },
      { label: '5% 쿠폰',  target: TH.c5,  note: '쿠폰 적용 대상 ¥11,000 이상' },
      { label: '7% 쿠폰',  target: TH.c7,  note: '쿠폰 적용 대상 ¥33,000 이상' }
    ];
    return rows.map(function(r){
      var done = sum >= r.target;
      var pct = Math.min(100, (sum / r.target) * 100);
      var left = Math.max(0, r.target - sum);
      return '<div class="prog' + (done ? ' done' : '') + '">'
        + '<div class="prog-head">'
          + '<span class="prog-label">' + r.label + '<em>' + yenText(r.target) + '</em></span>'
          + '<span class="prog-state">' + (done ? '달성 ✓' : yenText(left) + ' 남음') + '</span>'
        + '</div>'
        + '<div class="pbar"><i style="width:' + pct.toFixed(1) + '%"></i></div>'
        + '<p class="prog-note">' + r.note + '</p>'
      + '</div>';
    }).join('');
  }

  function calcHTML(sum, c){
    var ratePct = Math.round(c.rate * 100);
    return '<div class="calc">'
      + '<div class="calc-row"><span>합계 (세금 포함)</span><b>' + yenText(sum) + '<em>약 ' + wonText(won(sum)) + '</em></b></div>'
      + '<div class="calc-row"><span>예상 쿠폰 할인' + (ratePct ? '<i class="pill">' + ratePct + '%</i>' : '') + '</span>'
        + '<b class="minus">−' + yenText(c.coupon) + '<em>'
        + (ratePct ? ratePct + '% 적용' : yenText(TH.c5 - sum) + ' 더 담으면 5%')
        + '</em></b></div>'
      + '<div class="calc-row"><span>예상 세금 환급<i class="hint-dot">약 10%</i></span>'
        + '<b class="minus">−' + yenText(c.refund) + '<em>'
        + (c.taxed ? '출국 세관 확인 후' : '면세 기준 ' + yenText(TH.tax) + ' 미달')
        + '</em></b></div>'
      + '<div class="calc-final"><span>최종 체감가</span><b>' + yenText(c.finalYen)
        + '<em>약 ' + wonText(won(c.finalYen)) + '</em></b></div>'
      + '<p class="calc-note">* 일부 식품(8%)은 환급액이 조금 적어요. 할인·환급은 매장과 세관 안내가 우선.</p>'
    + '</div>';
  }

  function rowHTML(p){
    var q = qty[p.id] || 0;
    var on = !!chk[p.id];
    return '<li class="row' + (on ? ' on' : '') + '" data-row="' + esc(p.id) + '">'
      + '<button type="button" class="chk" data-chk="' + esc(p.id) + '" aria-pressed="' + on + '" aria-label="' + esc(p.ko) + ' 매장에서 담음 체크">'
        + (on ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"></path></svg>' : '')
      + '</button>'
      + '<div class="row-thumb' + (hasShot(p) ? ' has-img' : '') + '">'
        + (hasShot(p) ? phHTML(p) : '<span class="emoji" aria-hidden="true">' + (p.emoji || '📝') + '</span>')
      + '</div>'
      + '<div class="row-main">'
        + '<p class="row-ko">' + esc(p.ko) + '</p>'
        + '<p class="row-sub">' + esc(p.ja || p.brand || p.memo || '코스믹 상품') + '</p>'
        + '<div class="row-line">'
          + '<div class="stepper sm">'
            + '<button type="button" data-step="-1" data-id="' + esc(p.id) + '" aria-label="수량 줄이기">−</button>'
            + '<span class="st-qty">' + q + '</span>'
            + '<button type="button" data-step="1" data-id="' + esc(p.id) + '" aria-label="수량 늘리기">+</button>'
          + '</div>'
          + '<span class="row-price">' + yenText(p.yen * q) + '</span>'
        + '</div>'
      + '</div>'
      + '<button type="button" class="row-del" data-del="' + esc(p.id) + '" aria-label="' + esc(p.ko) + ' 리스트에서 빼기">×</button>'
    + '</li>';
  }

  function renderSheet(){
    var list = allProducts().filter(function(p){ return (qty[p.id] || 0) > 0; });
    var sum = list.reduce(function(a, p){ return a + p.yen * qty[p.id]; }, 0);
    var count = list.reduce(function(a, p){ return a + qty[p.id]; }, 0);
    var doneCount = list.filter(function(p){ return chk[p.id]; }).length;

    els.sheetMeta.textContent = list.length
      ? (list.length + '종 · ' + count + '개 · 담음 ' + doneCount + '/' + list.length)
      : '아직 비어 있어요';

    if (!list.length) {
      els.sheetBody.innerHTML = '<div class="empty">'
        + '<div class="big" aria-hidden="true">🛒</div>'
        + '<p>아직 담은 상품이 없어요.<br>마음에 드는 상품을 담거나 직접 추가해 보세요.</p>'
        + '<button type="button" class="btn dark sm" data-close-sheet>상품 둘러보기</button>'
      + '</div>';
      renderFoot(false);
      return;
    }

    var c = calc(sum);
    els.sheetBody.innerHTML =
      '<section class="sec">'
        + '<h3 class="sec-t">면세·쿠폰 진행률</h3>'
        + progressHTML(sum)
      + '</section>'
      + '<section class="sec">'
        + '<h3 class="sec-t">예상 계산</h3>'
        + calcHTML(sum, c)
      + '</section>'
      + '<section class="sec">'
        + '<div class="sec-head">'
          + '<h3 class="sec-t">담은 상품 <span>' + list.length + '종</span></h3>'
          + '<p class="sec-hint">매장에서 담았으면 체크</p>'
        + '</div>'
        + '<ul class="rows">' + list.map(rowHTML).join('') + '</ul>'
      + '</section>';
    renderFoot(true);
  }

  function renderFoot(hasItems){
    if (resetArmed) {
      els.sheetFoot.innerHTML = '<p class="confirm-txt">담은 수량과 체크를 모두 지울까요?</p>'
        + '<div class="confirm-row">'
          + '<button type="button" class="btn ghost" data-reset-cancel>취소</button>'
          + '<button type="button" class="btn danger" data-reset-go>초기화</button>'
        + '</div>';
      return;
    }
    els.sheetFoot.innerHTML = (hasItems
        ? '<button type="button" class="reset-btn" data-reset-arm>리스트 전체 초기화</button>'
        : '')
      + '<p class="foot-note">돈키 1·3일차 난바센니치마에점 · 2일차 도톤보리점<br>몽벨은 2일차 15:00 우메키타점(그랑프론트 5F · 면세) · 쿠폰은 결제 전에 제시!</p>';
  }

  function resetList(){
    Object.keys(qty).forEach(function(id){
      if (qty[id] > 0) { qty[id] = 0; LS_set(qtyKey(id), '0'); }
      if (chk[id]) { chk[id] = false; LS_set(chkKey(id), '0'); }
    });
    resetArmed = false;
    renderGrid();
    renderSheet();
    updateBar();
  }

  /* ========================================================
     상세 모달
     ======================================================== */
  function detailActHTML(p){
    var q = qty[p.id] || 0;
    if (q > 0) {
      return '<div class="stepper lg">'
          + '<button type="button" data-step="-1" data-id="' + esc(p.id) + '" aria-label="수량 줄이기">−</button>'
          + '<span class="st-qty">' + q + '</span>'
          + '<button type="button" data-step="1" data-id="' + esc(p.id) + '" aria-label="수량 늘리기">+</button>'
        + '</div>'
        + wishBtnHTML(p, 'lg')
        + '<button type="button" class="btn dark" style="flex:1 1 auto" data-close-detail>확인</button>';
    }
    return '<button type="button" class="btn dark wide" data-add="' + esc(p.id) + '">리스트에 담기</button>'
      + wishBtnHTML(p, 'lg');
  }

  function openDetail(id){
    var p = productById(id);
    if (!p) return;
    detailId = id;
    var hasImg = hasShot(p);
    var krwLine = p.krw
      ? '<div class="dt-price"><b>' + yenText(p.yen) + '</b>' + (p.yen ? '<span>약 ' + wonText(won(p.yen)) + '</span>' : '<span>매장에서 확인</span>')
        + '<span style="margin-left:auto;font-size:10.5px">코스믹 ' + num(p.krw) + '원</span></div>'
      : '<div class="dt-price"><b>' + yenText(p.yen) + '</b>' + (p.yen ? '<span>약 ' + wonText(won(p.yen)) + '</span>' : '<span>매장에서 확인</span>') + '</div>';
    els.detailBody.innerHTML =
      (hasImg
        ? '<div class="dt-img">' + phHTML(p) + '</div>'
        : '')
      + '<div class="dt-top">'
        + (hasImg
            ? ''
            : '<div class="thumb t-' + esc(p.cat || 'etc') + '"><span class="emoji" aria-hidden="true">' + (p.emoji || CAT_EMOJI[p.cat] || '🛍️') + '</span></div>')
        + '<div style="min-width:0">'
          + '<span class="card-cat">' + esc(CAT_LABEL[p.cat] || '기타') + (p.tag ? ' · ' + esc(p.tag) : '') + storeChipHTML(p) + '</span>'
          + '<h3>' + esc(p.ko) + '</h3>'
          + (p.ja ? '<p class="dt-ja-line">' + esc(p.ja) + '</p>' : (p.brand ? '<p class="dt-brand">' + esc(p.brand) + '</p>' : ''))
        + '</div>'
      + '</div>'
      + (p.ja
          ? '<div class="ja-card">'
              + '<p class="ja-label">점원에게 보여주세요 · 店員さんに見せてください</p>'
              + '<p class="ja-big">' + esc(p.ja) + '</p>'
              + '<p class="ja-sub">이 화면을 그대로 보여주면 찾기 쉬워요</p>'
            + '</div>'
          : '<div class="ja-card">'
              + '<p class="ja-label">매장에서 찾기 · 店員さんに見せてください</p>'
              + '<p class="ja-big" style="font-size:16px">' + esc(p.ko) + '</p>'
              + '<p class="ja-sub">' + (hasImg ? '일본어 이름이 없으니 위 사진을 점원에게 보여주세요' : '일본어 이름·상품 사진이 없어요 · 매장에서 찾기 어려울 수 있어요') + '</p>'
            + '</div>')
      + '<p class="dt-desc">' + esc(p.desc || '') + '</p>'
      + (p.memo ? '<p class="dt-memo">메모 · ' + esc(p.memo) + '</p>' : '')
      + krwLine
      + (p.pno
          ? '<a class="dt-src" href="https://www.cosmik.jp/shop/detail.php?pno=' + esc(p.pno) + '" target="_blank" rel="noopener">'
              + '<span>코스믹 상품 페이지 <b>가격·구성 확인</b></span><span aria-hidden="true">↗</span>'
            + '</a>'
          : '')
      + (p.custom ? '<button type="button" class="dt-del" data-del-product="' + esc(p.id) + '">이 직접 추가 상품 삭제</button>' : '');
    els.detailAct.innerHTML = detailActHTML(p);
    openOverlay(els.detailOverlay);
  }

  function deleteCustom(id){
    customs = customs.filter(function(p){ return p.id !== id; });
    LS_set(KEY_CUSTOM, JSON.stringify(customs));
    LS_del(qtyKey(id));
    LS_del(chkKey(id));
    LS_del(wishKey(id));
    delete qty[id];
    delete chk[id];
    delete wish[id];
    closeOverlay(els.detailOverlay);
    renderStoreTabs();
    renderChips();
    renderGrid();
    updateBar();
    if (sheetOpen) renderSheet();
  }

  /* ========================================================
     직접 추가 모달
     ======================================================== */
  function renderAddCats(){
    els.addCats.innerHTML = DONKI_CATS.filter(function(c){ return c.key !== 'all'; }).map(function(c){
      return '<button type="button" data-addcat="' + c.key + '" class="' + (addCat === c.key ? 'on' : '') + '" aria-pressed="' + (addCat === c.key) + '">'
        + c.label + '</button>';
    }).join('');
  }

  var ADD_STORES = [
    { key: 'conv',      label: '🏪 편의점',   cat: 'food' },
    { key: 'donki',     label: '🛒 돈키호테', cat: 'snack' },
    { key: 'montbell',  label: '🏔️ 몽벨',    cat: 'outdoor' },
    { key: 'starbucks', label: '☕ 스타벅스', cat: 'etc' },
    { key: 'etc',       label: '📦 기타',     cat: 'etc' }
  ];
  function addStoreDef(key){
    for (var i = 0; i < ADD_STORES.length; i++) if (ADD_STORES[i].key === key) return ADD_STORES[i];
    return ADD_STORES[1];
  }
  function renderAddStores(){
    els.addStores.innerHTML = ADD_STORES.map(function(s){
      return '<button type="button" data-addstore="' + s.key + '" class="' + (addStore === s.key ? 'on' : '') + '" aria-pressed="' + (addStore === s.key) + '">'
        + s.label + '</button>';
    }).join('');
    if (els.addConvField) els.addConvField.hidden = addStore !== 'conv';
    if (els.addCatField) els.addCatField.hidden = addStore !== 'donki';
    if (els.addConvStores) {
      els.addConvStores.innerHTML = CONV_STORES.filter(function(c){ return c.key !== 'all'; }).map(function(c){
        return '<button type="button" data-addconv="' + c.key + '" class="' + (addConvStore === c.key ? 'on' : '') + '" aria-pressed="' + (addConvStore === c.key) + '">'
          + c.label + '</button>';
      }).join('');
    }
  }

  /* ---------- 사진 첨부: 정사각 320px · JPEG 0.78 → dataURL ---------- */
  var SHOT_SIDE = 320, SHOT_Q = 0.78, SHOT_MAX_CHARS = 150000;
  function squareShot(img, side, q){
    var w = img.naturalWidth || img.width || 0;
    var h = img.naturalHeight || img.height || 0;
    if (!w || !h) return '';
    var s = Math.min(w, h);
    var c = document.createElement('canvas');
    c.width = side; c.height = side;
    var ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, side, side);
    ctx.drawImage(img, Math.max(0, (w - s) / 2), Math.max(0, (h - s) / 2), s, s, 0, 0, side, side);
    return c.toDataURL('image/jpeg', q);
  }
  function compressShot(file, cb){
    var reader = new FileReader();
    reader.onload = function(){
      var img = new Image();
      img.onload = function(){
        var out = '';
        try {
          out = squareShot(img, SHOT_SIDE, SHOT_Q);
          if (out.length > SHOT_MAX_CHARS) out = squareShot(img, 260, 0.62);
        } catch(e) { out = ''; }
        cb(out || '');
      };
      img.onerror = function(){ cb(''); };
      img.src = String(reader.result || '');
    };
    reader.onerror = function(){ cb(''); };
    try { reader.readAsDataURL(file); } catch(e) { cb(''); }
  }
  function setAddPhoto(file){
    if (!file) return;
    var nm = file.name || '';
    if (!/^image\//i.test(file.type || '') && !/\.(jpe?g|png|gif|webp|hei[cf])$/i.test(nm)) {
      showAddError('사진 파일만 첨부할 수 있어요.');
      return;
    }
    if (file.size && file.size > 20 * 1024 * 1024) {
      showAddError('사진이 너무 커요. 20MB 이하 사진을 골라 주세요.');
      return;
    }
    els.addError.hidden = true;
    els.addError.textContent = '';
    compressShot(file, function(url){
      els.addImg.value = '';
      if (!url) { showAddError('사진을 읽지 못했어요. 다른 사진으로 다시 시도해 주세요.'); return; }
      addDataUrl = url;
      els.addImgThumb.src = url;
      els.addImgPrev.hidden = false;
      els.addImgHint.textContent = '사진 바꾸기';
    });
  }
  function clearAddPhoto(){
    addDataUrl = null;
    els.addImg.value = '';
    els.addImgThumb.removeAttribute('src');
    els.addImgPrev.hidden = true;
    els.addImgHint.innerHTML = '사진 찍기 /<br>앨범에서';
  }

  function openAdd(){
    addCat = 'snack';
    addStore = 'donki';
    addConvStore = 'seven';
    addWish = true;
    els.addName.value = '';
    els.addPrice.value = '';
    els.addMemo.value = '';
    if (els.addWish) els.addWish.checked = true;
    els.addError.hidden = true;
    els.addError.textContent = '';
    clearAddPhoto();
    renderAddStores();
    renderAddCats();
    openOverlay(els.addOverlay, els.addName);
  }

  function showAddError(msg){
    els.addError.textContent = msg;
    els.addError.hidden = false;
  }

  function submitAdd(){
    var name = (els.addName.value || '').trim();
    var priceRaw = (els.addPrice.value || '').replace(/[^0-9]/g, '');
    var yenVal = parseInt(priceRaw, 10);
    if (!name) { showAddError('상품 이름을 입력해 주세요.'); els.addName.focus(); return; }
    if (!yenVal || yenVal <= 0) { showAddError('예상 가격을 엔화로 입력해 주세요. (예: 1000)'); els.addPrice.focus(); return; }
    if (yenVal > 999999) { showAddError('가격이 너무 커요. 엔화 기준으로 입력해 주세요.'); return; }

    var item = {
      id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 90 + 10),
      cat: addCat,
      store: addStore,
      ko: name,
      ja: '',
      desc: (els.addMemo.value || '').trim() || '직접 추가한 상품',
      memo: (els.addMemo.value || '').trim(),
      yen: yenVal,
      emoji: CAT_EMOJI[addCat] || '📝',
      wish: !!addWish,
      custom: true
    };
    if (addStore === 'conv') {
      item.convStore = addConvStore;
      item.place = CONV_LABEL[addConvStore] || '편의점';
    } else if (addStore === 'montbell') {
      item.place = '몽벨';
    } else if (addStore === 'starbucks') {
      item.place = '스타벅스';
    } else if (addStore === 'donki') {
      item.place = '돈키호테';
    }
    if (addDataUrl) item.dataUrl = addDataUrl;
    try {
      if (JSON.stringify(customs.concat([item])).length > 4500000) {
        showAddError('사진이 많은 상품을 저장할 공간이 부족해요. 예전에 직접 추가한 상품을 정리해 주세요.');
        return;
      }
    } catch(e){}
    customs.push(item);
    LS_set(KEY_CUSTOM, JSON.stringify(customs));
    qty[item.id] = 1;
    LS_set(qtyKey(item.id), 1);
    chk[item.id] = false;
    wish[item.id] = item.wish;

    closeOverlay(els.addOverlay);
    activeStore = 'all';
    activeChip = 'all';
    keyword = '';
    els.search.value = '';
    els.searchWrap.classList.remove('has-text');
    renderStoreTabs();
    renderChips();
    renderGrid();
    updateBar();
    if (sheetOpen) renderSheet();
  }

  /* ========================================================
     오버레이 열고 닫기
     ======================================================== */
  var OPEN_CLASS = 'open';

  function openOverlay(el, focusEl){
    el.hidden = false;
    document.body.classList.add('locked');
    window.requestAnimationFrame(function(){ el.classList.add(OPEN_CLASS); });
    if (focusEl) {
      window.setTimeout(function(){
        try { focusEl.focus({ preventScroll: true }); } catch(e){}
      }, 90);
    } else {
      var panel = el.querySelector('.sheet, .panel');
      if (panel) { try { panel.focus({ preventScroll: true }); } catch(e){} }
    }
  }

  function closeOverlay(el){
    el.classList.remove(OPEN_CLASS);
    window.setTimeout(function(){
      el.hidden = true;
      var anyOpen = Array.prototype.some.call(document.querySelectorAll('.overlay'), function(o){
        return o.classList.contains(OPEN_CLASS);
      });
      if (!anyOpen) document.body.classList.remove('locked');
    }, 200);
    if (el === els.listOverlay) { sheetOpen = false; resetArmed = false; }
  }

  function openSheet(){
    sheetOpen = true;
    resetArmed = false;
    renderSheet();
    openOverlay(els.listOverlay);
  }

  function closeSheet(){ closeOverlay(els.listOverlay); }

  /* ========================================================
     이벤트
     ======================================================== */
  // 검색
  els.search.addEventListener('input', function(){
    keyword = els.search.value;
    els.searchWrap.classList.toggle('has-text', !!keyword);
    if (searchTimer) window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(renderGrid, 110);
  });
  els.clearBtn.addEventListener('click', function(){
    els.search.value = '';
    keyword = '';
    els.searchWrap.classList.remove('has-text');
    renderGrid();
    els.search.focus();
  });

  // 매장 탭
  if (els.storeTabs) els.storeTabs.addEventListener('click', function(e){
    var tb = e.target.closest('[data-store]');
    if (!tb) return;
    activeStore = tb.getAttribute('data-store');
    activeChip = 'all';
    renderStoreTabs();
    renderChips();
    renderGrid();
  });

  // 위시 상품 한 번에 담기
  function addAllWish(){
    var added = 0;
    allProducts().forEach(function(p){
      if (!isWish(p)) return;
      if ((qty[p.id] || 0) === 0) { qty[p.id] = 1; LS_set(qtyKey(p.id), 1); added += 1; }
    });
    renderGrid();
    updateBar();
    if (sheetOpen) renderSheet();
    if (els.wishAddAll) {
      var old = els.wishAddAll.textContent;
      els.wishAddAll.textContent = added ? (added + '개 담았어요 ✓') : '이미 다 담겨 있어요 ✓';
      window.setTimeout(function(){ els.wishAddAll.textContent = old; }, 1800);
    }
  }
  if (els.wishAddAll) els.wishAddAll.addEventListener('click', addAllWish);

  // 카테고리 칩
  els.chips.addEventListener('click', function(e){
    var chip = e.target.closest('[data-cat]');
    if (!chip) return;
    activeChip = chip.getAttribute('data-cat');
    renderChips();
    renderGrid();
  });

  // 상품 그리드
  els.grid.addEventListener('click', function(e){
    var t = e.target;
    if (t.closest('[data-open-add]')) { openAdd(); return; }
    var wb = t.closest('[data-wish]');
    if (wb) { toggleWish(wb.getAttribute('data-wish')); return; }
    var step = t.closest('[data-step]');
    if (step) {
      var sid = step.getAttribute('data-id');
      changeQty(sid, (qty[sid] || 0) + Number(step.getAttribute('data-step')));
      return;
    }
    var add = t.closest('[data-add]');
    if (add) { changeQty(add.getAttribute('data-add'), (qty[add.getAttribute('data-add')] || 0) + 1); return; }
    var open = t.closest('[data-open]');
    if (open) { openDetail(open.getAttribute('data-open')); }
  });

  // 하단 바
  els.cartbar.addEventListener('click', openSheet);

  // 리스트 시트
  els.listOverlay.addEventListener('click', function(e){
    if (e.target === els.listOverlay) { closeSheet(); return; }
  });
  els.sheetHead.addEventListener('click', function(e){
    if (e.target.closest('[data-close-sheet]')) closeSheet();
  });
  els.sheetBody.addEventListener('click', function(e){
    var t = e.target;
    if (t.closest('[data-close-sheet]')) { closeSheet(); return; }
    var chkBtn = t.closest('[data-chk]');
    if (chkBtn) { toggleChk(chkBtn.getAttribute('data-chk')); return; }
    var step = t.closest('[data-step]');
    if (step) {
      var sid = step.getAttribute('data-id');
      changeQty(sid, (qty[sid] || 0) + Number(step.getAttribute('data-step')));
      return;
    }
    var del = t.closest('[data-del]');
    if (del) { changeQty(del.getAttribute('data-del'), 0); }
  });
  els.sheetFoot.addEventListener('click', function(e){
    var t = e.target;
    if (t.closest('[data-reset-arm]')) { resetArmed = true; renderFoot(true); return; }
    if (t.closest('[data-reset-cancel]')) { resetArmed = false; renderFoot(true); return; }
    if (t.closest('[data-reset-go]')) { resetList(); }
  });

  // 상세 모달
  els.detailOverlay.addEventListener('click', function(e){
    var t = e.target;
    if (t === els.detailOverlay) { closeOverlay(els.detailOverlay); return; }
    if (t.closest('[data-close-detail]')) { closeOverlay(els.detailOverlay); return; }
    var wb = t.closest('[data-wish]');
    if (wb) { toggleWish(wb.getAttribute('data-wish')); return; }
    var step = t.closest('[data-step]');
    if (step) {
      var sid = step.getAttribute('data-id');
      changeQty(sid, (qty[sid] || 0) + Number(step.getAttribute('data-step')));
      return;
    }
    var add = t.closest('[data-add]');
    if (add) { changeQty(add.getAttribute('data-add'), (qty[add.getAttribute('data-add')] || 0) + 1); return; }
    var delBtn = t.closest('[data-del-product]');
    if (delBtn) {
      if (delBtn.getAttribute('data-armed') === '1') {
        deleteCustom(delBtn.getAttribute('data-del-product'));
      } else {
        delBtn.setAttribute('data-armed', '1');
        delBtn.textContent = '정말 삭제할까요? 한 번 더 눌러주세요';
        delBtn.classList.add('armed');
      }
    }
  });

  // 직접 추가
  document.getElementById('addBtn').addEventListener('click', openAdd);
  els.addCats.addEventListener('click', function(e){
    var b = e.target.closest('[data-addcat]');
    if (!b) return;
    addCat = b.getAttribute('data-addcat');
    renderAddCats();
  });
  els.addStores.addEventListener('click', function(e){
    var b = e.target.closest('[data-addstore]');
    if (!b) return;
    addStore = b.getAttribute('data-addstore');
    addCat = addStoreDef(addStore).cat;
    renderAddStores();
    renderAddCats();
  });
  if (els.addConvStores) els.addConvStores.addEventListener('click', function(e){
    var b = e.target.closest('[data-addconv]');
    if (!b) return;
    addConvStore = b.getAttribute('data-addconv');
    renderAddStores();
  });
  if (els.addWish) els.addWish.addEventListener('change', function(){
    addWish = !!els.addWish.checked;
  });
  els.addImg.addEventListener('change', function(){
    var f = els.addImg.files && els.addImg.files[0];
    if (f) setAddPhoto(f);
  });
  els.addImgDel.addEventListener('click', function(e){
    e.preventDefault();
    e.stopPropagation();
    clearAddPhoto();
  });
  els.addOverlay.addEventListener('click', function(e){
    if (e.target === els.addOverlay || e.target.closest('[data-close-add]')) {
      closeOverlay(els.addOverlay);
    }
  });
  els.addSubmit.addEventListener('click', submitAdd);
  els.addPrice.addEventListener('input', function(){
    var v = (els.addPrice.value || '').replace(/[^0-9]/g, '');
    if (els.addPrice.value !== v) els.addPrice.value = v;
  });
  [els.addName, els.addPrice].forEach(function(f){
    f.addEventListener('keydown', function(e){
      if (e.key === 'Enter') { e.preventDefault(); submitAdd(); }
    });
  });

  // 쿠폰 가이드
  var bBtn = document.getElementById('bannerBtn');
  if (bBtn) bBtn.addEventListener('click', function(){
    openOverlay(els.couponOverlay);
  });
  els.couponOverlay.addEventListener('click', function(e){
    if (e.target === els.couponOverlay || e.target.closest('[data-close-coupon]')) {
      closeOverlay(els.couponOverlay);
    }
  });

  // ESC
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Escape') return;
    var order = [els.addOverlay, els.detailOverlay, els.couponOverlay, els.listOverlay];
    for (var i = 0; i < order.length; i++) {
      if (!order[i].hidden) { closeOverlay(order[i]); return; }
    }
  });

  /* ========================================================
     시작
     ======================================================== */
  loadState();
  renderStoreTabs();
  renderChips();
  renderGrid();
  updateBar();
})();
