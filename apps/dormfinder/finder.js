/* Public finder: OpenStreetMap + Leaflet map, filters, results list, and detail dialog. */
(() => {
  const C = App.cfg;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = App.esc;
  const mapsKey = document.currentScript.dataset.googleMapsKey;

  const state = {
    f: { q: '', type: '', gender: '', min_price: '', max_price: '', amenities: [], ids: [], sort: 'newest', available: false, priced: false, near: null, radius: 3, bbox: null },
    listings: [],
    favs: new Set(),
    savedOnly: false,
    compare: new Map(), // id -> listing, so a place stays comparable even after filters hide it
  };

  let map, clusterer, meMarker;
  let loadSeq = 0;
  let currentId = null;
  let selectedId = null;
  let listScroll = 0;
  let page = 1;
  let lastProgrammatic = 0;
  const pins = new Map();

  /* ---------- map bootstrap ---------- */
  document.addEventListener('DOMContentLoaded', async () => {
    initMap();
    C.schools.forEach((s, i) => $('#school').add(new Option(s.name, i)));
    restoreSearch();
    if (state.f.ids.length) $('#idsChip').hidden = false;
    try { await loadMeta(); } catch { $('#amenList').textContent = 'Amenities unavailable. Reload to try again.'; }
    bind();
    await App.loadUser();
    await load({ fit: true });
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
    $('#detail').addEventListener('close', onDetailClose);
  });

  function initMap() {
    $('#retryMap').onclick = () => location.reload();
    if (!window.L?.markerClusterGroup) {
      $('#mapError').hidden = false;
      $('#togglePanel').disabled = $('#recenter').disabled = true;
      return;
    }
    map = L.map($('#map')).setView([C.center.lat, C.center.lng], C.zoom);
    let loaded = false;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).on('loading', () => { loaded = false; })
      .on('tileload', () => { loaded = true; })
      .on('load', () => { $('#mapError').hidden = loaded; }).addTo(map);
    clusterer = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 42 });
    map.addLayer(clusterer);

    const maybeShowArea = () => {
      if (Date.now() - lastProgrammatic > 1200) $('#areaBtn').hidden = false;
    };
    map.on('dragend zoomend', maybeShowArea);

    new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      if (pendingFit && $('#map').clientHeight) recenter();
    }).observe($('#map'));
  }

  /* ---------- deep link: /#place-12 opens that place ---------- */
  function openFromHash() {
    const m = location.hash.match(/^#place-(\d+)$/);
    const dlg = $('#detail');
    if (m) { if (!dlg.open || currentId !== +m[1]) openDetail(+m[1], { fromHash: true }); }
    else if (dlg.open) dlg.close();
  }

  function onDetailClose() {
    currentId = null;
    pins.forEach((p) => p.el?.classList.remove('active'));
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  /* ---------- data ---------- */
  async function loadMeta() {
    if (!$('#amenList').children.length) {
      const { data } = await App.api('/amenities');
      $('#amenList').innerHTML = data
        .map((a) => `<label class="check"><input type="checkbox" value="${esc(a.slug)}"> ${esc(a.name)}</label>`)
        .join('');
      $('#amenList').querySelectorAll('input').forEach((input) => (input.checked = state.f.amenities.includes(input.value)));
      $('#amenCount').textContent = state.f.amenities.length ? `(${state.f.amenities.length})` : '';
    }
  }

  function query() {
    const f = state.f;
    const p = new URLSearchParams({ per_page: 100, page, sort: f.sort });
    if (state.savedOnly) p.set('saved', '1');
    ['q', 'type', 'gender', 'min_price', 'max_price'].forEach((k) => f[k] !== '' && p.set(k, f[k]));
    f.amenities.forEach((a) => p.append('amenities[]', a));
    if (f.available) p.set('available', 1);
    if (f.priced) p.set('priced', 1);
    if (f.withPhotos) p.set('with_photos', 1);
    f.ids.forEach((id) => p.append('ids[]', id));
    if (f.near) {
      p.set('lat', f.near.lat);
      p.set('lng', f.near.lng);
      p.set('radius', f.radius);
    }
    if (f.bbox) Object.entries(f.bbox).forEach(([k, v]) => p.set(k, v));
    return p.toString();
  }

  async function load({ fit = false, more = false } = {}) {
    const seq = ++loadSeq;
    if (!more) page = 1;
    $('#loadMore').disabled = true;
    $('#list').setAttribute('aria-busy', 'true');
    updateFilters();
    $('#count').textContent = 'Searching…';
    try {
      const res = await App.api('/listings?' + query());
      if (seq !== loadSeq) return; // a newer search already started
      if (!Array.isArray(res.data)) throw new Error('Unexpected search response. Please try again.');
      state.listings = more ? [...state.listings, ...res.data] : res.data;
      state.total = res.meta?.total ?? res.data.length;
      render(fit);
    } catch (ex) {
      if (seq !== loadSeq) return;
      if (more) {
        page--;
        App.toast('Could not load more places. Try again.');
        return render(false);
      }
      state.listings = [];
      state.total = 0;
      render(false);
      $('#count').textContent = 'Could not load places';
      $('#list').innerHTML = `<p class="empty">${esc(ex.message)} <button class="link" id="retrySearch">Try again</button></p>`;
      $('#retrySearch').onclick = () => load({ fit });
    } finally {
      if (seq === loadSeq) {
        $('#loadMore').disabled = false;
        $('#list').removeAttribute('aria-busy');
      }
    }
  }

  function render(fit) {
    clearWalk();
    const items = state.listings;
    const n = items.length;
    $('#loadMore').hidden = n >= state.total;
    $('#count').textContent = !n ? 'No places match' : `${n < state.total ? n + ' of ' : ''}${state.total} place${state.total === 1 ? '' : 's'}`;
    const picker = $('#placePicker');
    picker.replaceChildren(new Option('Choose a place', ''), ...items.map(l => new Option(l.name, l.id)));
    picker.disabled = !n;
    if (selectedId && !items.some(l => l.id === selectedId)) backToList();
    picker.value = selectedId ?? '';
    renderList(items);
    if (map) {
      renderPins(items);
      if (fit && !selectedId) fitTo(items);
    }
    // A filter response can arrive after a pin was opened from the prior results.
    if (selectedId) renderPreview(selectedId);
    $('#areaBtn').hidden = true;
  }

  /* ---------- list ---------- */
  function renderList(items) {
    if (!items.length) {
      const hint = state.f.withPhotos ? 'No matching places have photos. Turn off “With photos” to see other places.'
        : state.savedOnly ? 'No saved places match these filters.' : 'Try a wider radius, a higher max price, or fewer amenities.';
      $('#list').innerHTML = `<p class="empty">${hint}<br><button type="button" class="link" id="emptyReset">Reset all filters</button></p>`;
      $('#emptyReset').onclick = resetFilters;
      return;
    }
    $('#list').innerHTML = items.map(cardHtml).join('');
    $('#list').querySelectorAll('.card').forEach((el) => {
      const id = +el.dataset.id;
      el.onclick = (e) => { if (!e.target.closest('.cmp, a')) previewPlace(id); };
      el.onmouseenter = () => pinElement(id)?.classList.add('active');
      el.onmouseleave = () => pinElement(id)?.classList.remove('active');
    });
  }

  function listingPhotos(l) {
    return [...l.photos, ...(l.photo_previews || [])].filter(p => p.url)
      .map((p, i) => ({ ...p, alt: p.alt || `${l.name}, photo ${i + 1}` }));
  }

  function photoCredit(photo) {
    return photo.source
      ? `<a href="${esc(photo.source)}" target="_blank" rel="noopener noreferrer">Photo from ${esc(photo.credit)}</a>
        ${photo.notice ? `<span class="trust warn">${esc(photo.notice)}</span>` : ''}`
      : esc(photo.credit);
  }

  function galleryNotice(l) {
    const notice = l.photo_gallery?.notice || l.nearby_street?.note;
    return notice ? `<p class="trust warn">${esc(notice)}</p>` : '';
  }

  function galleryLink(l, inList = false) {
    const gallery = l.photo_gallery;
    if (!gallery) return '';
    const placePhotos = mapsKey && gallery.place_id;
    const hasPhotos = gallery.facebook_photo || gallery.facebook_rooms || gallery.thumbnail || placePhotos;
    if (inList && (gallery.street_view || hasPhotos)) {
      return `<button type="button" class="link photo-link">${cameraIcon}${hasPhotos ? 'Preview photos' : 'Preview Street View'}</button>`;
    }
    // Keep the original credit and link usable even when the publisher removes a thumbnail.
    const thumb = gallery.thumbnail;
    if (thumb) {
      return `<a class="photo-link" href="${esc(gallery.url)}" target="_blank" rel="noopener noreferrer">
        <img loading="lazy" src="${esc(thumb.url)}" alt="${esc(thumb.alt)}">
        <span>View full photo<br><small>${esc(thumb.credit)}</small></span></a>`;
    }
    return `<a class="photo-link" href="${esc(gallery.url)}" target="_blank" rel="noopener noreferrer">${cameraIcon}${esc(gallery.label)}</a>`;
  }

  function facebookPhotoUrl(id) {
    const post = encodeURIComponent(`https://www.facebook.com/photo/?fbid=${id}`);
    return `https://www.facebook.com/plugins/post.php?href=${post}&show_text=false&width=350`;
  }

  function nearbyStreet(l, coords) {
    const link = `<a class="link" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${coords}" target="_blank" rel="noopener noreferrer">Explore nearby Street View on Google Maps</a>`;
    if (!l.nearby_street) return `${link}<p class="hint">Google Maps may show a nearby street. Coverage varies.</p>`;
    return `<details class="more-photos" id="nearbyStreet">
      <summary>Explore the street near this pin</summary>
      <p class="hint">This panorama may show other buildings. The dorm entrance is unconfirmed.</p>
      <iframe title="Street near ${esc(l.name)}" class="street-photo" data-src="${esc(l.nearby_street.embed)}" allowfullscreen></iframe>
      ${link}
    </details>`;
  }

  // Load third-party media only for the selected pin. Keep the source link if embeds are blocked.
  function galleryPreview(l, hasPhotos) {
    const gallery = l.photo_gallery;
    if (!gallery) return '';
    const link = galleryLink(l);
    const rooms = Object.entries(gallery.facebook_rooms || {});
    const mixed = gallery.facebook_photo && rooms.length;
    if (mixed) rooms.unshift(['Building exterior', gallery.facebook_photo]);
    const first = rooms[0]?.[1] || gallery.facebook_photo;
    if (/^\d+$/.test(first)) {
      const picker = rooms.length ? `<label>${mixed ? 'Photo' : 'Room type'}<select id="roomPhoto">
        ${rooms.map(([room, id]) => `<option value="${esc(id)}">${esc(room)}</option>`).join('')}
      </select></label>` : '';
      const frame = `${picker}<iframe class="facebook-photo" title="${esc(l.name)} photos on Facebook" loading="lazy"
        width="350" height="${Number(gallery.height)}"
        src="${esc(facebookPhotoUrl(first))}"></iframe>
        <p class="hint">Confirm current rates and availability with the property.</p>`;
      return (hasPhotos ? `<details class="more-photos"><summary>Photos from Facebook</summary>${frame}</details>` : frame) + link;
    }
    const street = gallery.street_view ? `<iframe class="street-photo" title="Google Street View near ${esc(l.name)}" loading="lazy"
      src="${esc(gallery.street_view)}" allowfullscreen></iframe>` : '';
    if (!mapsKey || !gallery.place_id) return street + link;
    return `<gmp-place-details-compact orientation="vertical">
      <gmp-place-details-place-request place="${esc(gallery.place_id)}"></gmp-place-details-place-request>
      <gmp-place-name></gmp-place-name>
      <gmp-place-media lightbox-preferred></gmp-place-media>
      <gmp-place-attribution light-scheme-color="gray" dark-scheme-color="white"></gmp-place-attribution>
    </gmp-place-details-compact>
    ${street ? `<details class="more-photos"><summary>Explore Street View</summary>${street}</details>` : ''}${link}`;
  }

  function loadPlaceMedia(widget) {
    if (!widget) return;
    widget.addEventListener('gmp-error', () => widget.remove(), { once: true });
    if ($('#placesSdk')) return;
    const script = document.createElement('script');
    script.id = 'placesSdk';
    script.async = true;
    window.initDormPlaces = () => google.maps.importLibrary('places');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(mapsKey)}&v=weekly&loading=async&callback=initDormPlaces`;
    script.onerror = () => script.remove();
    document.head.append(script);
  }

  function cardHtml(l) {
    const photo = listingPhotos(l)[0];
    const thumb = photo
      ? `<div class="thumb"><img src="${esc(photo.url)}" alt="" loading="lazy" referrerpolicy="no-referrer"></div>`
      : l.photo_gallery ? '' : `<div class="thumb" aria-hidden="true">${pinIcon}</div>`;
    const price = priceText(l);
    const rating = l.rating ? `<span class="stars">★</span> ${l.rating} (${l.reviews_count})` : 'No reviews yet';
    return `
      <article class="card" data-id="${l.id}">
        ${thumb}
        <div>
          <h2><button class="place-title">${esc(l.name)}</button>${state.favs.has(l.id) ? ' <small>Saved</small>' : ''}</h2>
          <div class="facts">${esc(l.address)}</div>
          ${photo?.source ? `<small>${photoCredit(photo)}</small>` : ''}
          ${galleryNotice(l)}
          ${!photo ? galleryLink(l, true) : ''}
          <p class="price">${price}${l.price_min != null ? ' <small>per month</small>' : ''}</p>
          <div class="facts">
            <span>${esc(l.type_label)}</span><span>${esc(l.gender_label)}</span>
            ${l.barangay ? `<span>${esc(l.barangay)}</span>` : ''}
            ${l.distance_km != null ? `<span>${l.distance_km} km straight-line</span>` : ''}
          </div>
          <div class="facts">
            ${l.verified ? '<span class="badge approved">Verified owner</span>' : ''}
            ${!l.claimed ? '<span class="badge unclaimed">Owner hasn’t confirmed details</span>' : ''}
            ${l.price_stale ? '<span class="badge stale">Price may be outdated</span>' : ''}
            ${l.rating ? `<span>${rating}</span>` : ''}
            ${l.claimed || l.rooms_available != null ? roomsBadge(l, ' open') : ''}
            <label class="check cmp"><input type="checkbox" data-cmp="${l.id}" aria-label="Compare ${esc(l.name)}" ${state.compare.has(l.id) ? 'checked' : ''}> Compare</label>
          </div>
        </div>
      </article>`;
  }

  function priceText(l) {
    if (l.price_min == null) return '<span class="muted">Price not listed</span>';
    return l.price_max && l.price_max > l.price_min ? `${App.peso(l.price_min)}–${App.peso(l.price_max)}` : App.peso(l.price_min);
  }

  function roomsBadge(l, suffix) {
    if (l.rooms_available == null) return '<span class="badge">Ask about rooms</span>';
    return `<span class="badge ${l.rooms_available > 0 ? 'open' : 'full'}">${l.rooms_available > 0 ? l.rooms_available + suffix : 'Full'}</span>`;
  }

  // Remote photos can break (deleted post, hotlink blocked). Fall back to the letter tile or hide the image.
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img.tagName !== 'IMG') return;
    if (img.closest('.photo-link')) return img.remove();
    if (!img.closest('.thumb, .gallery')) return;
    const thumb = img.closest('.thumb');
    if (thumb) { thumb.innerHTML = pinIcon; thumb.setAttribute('aria-hidden', 'true'); }
    else {
      const gallery = img.closest('.gallery');
      img.closest('figure')?.remove();
      if (!gallery.querySelector('figure')) gallery.textContent = 'Photos unavailable.';
    }
  }, true);

  /* ---------- map pins ---------- */
  const pinLabel = (n) => n == null ? 'Ask' : '₱' + (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : n);

  function renderPins(items) {
    clusterer.clearLayers();
    pins.clear();
    const markers = items.map((l) => {
      const hasPhoto = l.photos.length || l.photo_previews?.length || l.photo_gallery;
      const icon = hasPhoto ? cameraIcon : pinIcon;
      const m = L.marker([l.lat, l.lng], {
        title: l.name, keyboard: false,
        icon: L.divIcon({
          className: 'leaflet-pin-wrap',
          html: `<button class="pin${l.rooms_available === 0 ? ' full' : ''}${l.price_min == null ? ' unpriced' : ''}" aria-label="Preview ${esc(l.name)}${hasPhoto ? ' with photos' : ''}">${l.price_min == null ? icon : (hasPhoto ? '' : pinIcon) + pinLabel(l.price_min)}</button>`,
          iconSize: [36, 36],
        }),
      });
      m.on('click', () => previewPlace(l.id));
      m.on('add', () => {
        const el = m.getElement()?.querySelector('.pin');
        if (el) el.dataset.name = l.name;
        el?.classList.toggle('selected', selectedId === l.id);
        pins.set(l.id, { m, el });
      });
      pins.set(l.id, { m, el: null });
      return m;
    });
    clusterer.addLayers(markers);
  }

  function pinElement(id) {
    const pin = pins.get(id);
    return pin?.el || pin?.m.getElement()?.querySelector('.pin');
  }

  // Mobile filters temporarily take the whole screen. Fit once the map has a height.
  let pendingFit = false;
  function fitTo(items) {
    pendingFit = !$('#map').clientHeight;
    if (pendingFit) return;
    lastProgrammatic = Date.now();
    if (!items.length) {
      if (state.f.near) map.setView([state.f.near.lat, state.f.near.lng], 14);
      return;
    }
    if (items.length === 1) { map.setView([items[0].lat, items[0].lng], 16); return; }
    const points = items.map((l) => [l.lat, l.lng]);
    if (state.f.near) points.push([state.f.near.lat, state.f.near.lng]);
    map.fitBounds(points, { padding: [32, 32], maxZoom: 16, animate: false });
  }

  const pinIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';

  const cameraIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>';

  function showPanel(show) {
    $('#placesPanel').hidden = !show;
    $('.finder').classList.toggle('map-only', !show);
    $('#togglePanel').setAttribute('aria-expanded', String(show));
    $('#togglePanel').textContent = (show ? 'Hide ' : 'Show ') + (selectedId ? 'preview' : 'list');
    map?.invalidateSize({ animate: false });
  }

  function recenter() {
    if (!map) return;
    pendingFit = false;
    lastProgrammatic = Date.now();
    $('#areaBtn').hidden = true;
    const marker = pins.get(selectedId)?.m;
    if (walkLayers) {
      map.fitBounds(walkLayers.getBounds(), { padding: [36, Math.min(64, map.getSize().y / 4)], maxZoom: 17, animate: false });
      return;
    }
    if (marker) {
      map.setView(marker.getLatLng(), 16, { animate: false });
      const id = selectedId;
      clusterer.zoomToShowLayer(marker, () => {
        if (selectedId === id) pinElement(id)?.classList.add('selected');
      });
    } else if (state.listings.length || state.f.near) fitTo(state.listings);
    else map.setView([C.center.lat, C.center.lng], C.zoom);
  }

  function backToList() {
    clearWalk();
    const id = selectedId;
    selectedId = null;
    $('#placePicker').value = '';
    $('#preview').hidden = true;
    $('#preview').replaceChildren();
    $('#results').hidden = false;
    showPanel(true);
    pinElement(id)?.classList.remove('selected');
    $('#placesPanel').scrollTop = listScroll;
    const title = $(`[data-id="${id}"] .place-title`);
    (title || $('#q')).focus({ preventScroll: true });
    title?.scrollIntoView({ block: 'nearest' });
  }

  function previewPlace(id) {
    if (!id) return backToList();
    clearWalk();
    if (!selectedId) listScroll = $('#placesPanel').scrollTop;
    pinElement(selectedId)?.classList.remove('selected');
    selectedId = id;
    $('#placePicker').value = String(id);
    $('#results').hidden = true;
    const panel = $('#preview');
    panel.hidden = false;
    showPanel(true);
    pinElement(id)?.classList.add('selected');
    recenter();
    renderPreview(id);
    $('#placesPanel').scrollTop = 0;
    panel.focus({ preventScroll: true });
  }

  function renderPreview(id) {
    const panel = $('#preview');
    const items = state.listings;
    const index = items.findIndex(l => l.id === id);
    if (index < 0) return backToList();
    const l = items[index];
    const campus = C.schools[$('#school').value] || nearestSchool(l);
    const coords = encodeURIComponent(`${l.lat},${l.lng}`);
    const photos = listingPhotos(l);
    panel.innerHTML = `
      <div class="preview-nav">
        <button class="link" id="backToList">All results</button>
        <span>${index + 1} of ${items.length}</span>
        <button class="btn btn-ghost" id="prevPlace" ${index === 0 ? 'disabled' : ''}>Previous</button>
        <button class="btn btn-ghost" id="nextPlace" ${index === items.length - 1 ? 'disabled' : ''}>Next</button>
      </div>
      <h2>${esc(l.name)}</h2>
      <p class="muted">${esc(l.address)}</p>
      ${galleryNotice(l)}
      <figure class="preview-photo"></figure>
      ${galleryPreview(l, photos.length)}
      ${l.nearby_street ? nearbyStreet(l, coords) : ''}
      <div class="tags"><span>${esc(l.type_label)}</span><span>${esc(l.gender_label)}</span>
        ${l.verified ? '<span class="badge approved">Verified owner</span>' : ''}
        ${l.claimed ? roomsBadge(l, ' open') : '<span class="badge unclaimed">Owner hasn’t confirmed details</span>'}
      </div>
      <div class="d-price">${priceText(l)}${l.price_min != null ? ' / month' : ''}</div>
      <div class="d-actions">
        <button class="btn" id="fullDetails">View full details</button>
        <a class="btn btn-ghost" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=${coords}">Directions</a>
      </div>
      <div class="walk">
        <button class="link" id="walkFromMe" aria-describedby="walkPrivacy">Walk from selected campus</button>
        <p role="status" id="walkStatus"></p>
        <p class="hint" id="walkPrivacy">Uses the selected campus or Ateneo de Davao by default. The <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener noreferrer">FOSSGIS route service</a> receives and logs both points.</p>
        <p class="hint" id="walkCredit" hidden>OSRM · © OpenStreetMap contributors · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Fix the map</a></p>
      </div>
      ${campus ? `<p class="campus">${esc(campus.name)}<br>Estimated walk of ${trip(l, campus).walk} minutes</p>` : ''}
      ${l.photo_gallery?.street_view || l.nearby_street ? '' : nearbyStreet(l, coords)}
      ${trustHtml(l)}
      ${l.claimed && l.description ? `<p>${esc(l.description)}</p>` : ''}
      ${l.amenities.length ? `<p>${l.amenities.map(a => esc(a.name)).join(', ')}</p>` : ''}`;
    loadPlaceMedia($('gmp-place-details-compact', panel));
    const nearby = $('#nearbyStreet', panel);
    if (nearby) nearby.ontoggle = () => {
      if (!nearby.open) return;
      const frame = $('iframe', nearby);
      frame.src = frame.dataset.src;
      nearby.ontoggle = null;
    };
    const roomPhoto = $('#roomPhoto', panel);
    if (roomPhoto) roomPhoto.onchange = () => {
      const frame = $('.facebook-photo', panel);
      frame.title = `${l.name} on Facebook, ${roomPhoto.selectedOptions[0].text}`;
      frame.src = facebookPhotoUrl(roomPhoto.value);
    };
    $('#backToList').onclick = backToList;
    $('#prevPlace').onclick = () => previewPlace(items[index - 1].id);
    $('#nextPlace').onclick = () => previewPlace(items[index + 1].id);
    $('#fullDetails').onclick = () => openDetail(id);
    $('#walkFromMe').onclick = () => traceWalk(l);
    const figure = $('.preview-photo', panel);
    function showPhoto(n) {
      if (!photos.length) {
        $('.d-actions', panel).after(figure);
        figure.innerHTML = (l.photo_gallery ? '' : pinIcon + '<span>No listing photos available</span>') +
          (l.claimed ? '' : '<button class="link" id="suggestPhoto">Suggest a photo</button>');
        const suggest = $('#suggestPhoto', figure);
        if (suggest) suggest.onclick = async () => {
          await openDetail(id);
          const section = $('#suggestSec');
          if (!section || currentId !== id) return;
          section.open = true;
          $('input[name=photo_url]', section).focus();
        };
        return;
      }
      const photo = photos[n];
      figure.innerHTML = `<img alt="${esc(photo.alt)}" referrerpolicy="no-referrer">
        <figcaption>${photoCredit(photo)}${photos.length > 1 ? `
          <button class="link" data-photo="-1">Previous photo</button> ${n + 1}/${photos.length}
          <button class="link" data-photo="1">Next photo</button>` : ''}</figcaption>`;
      const img = $('img', figure);
      img.onerror = () => {
        if (!figure.contains(img)) return;
        photos.splice(n, 1);
        showPhoto(n % photos.length || 0);
      };
      img.src = photo.url;
      figure.querySelectorAll('button').forEach(b => {
        b.onclick = () => {
          showPhoto((n + Number(b.dataset.photo) + photos.length) % photos.length);
          $(`[data-photo="${b.dataset.photo}"]`, figure)?.focus();
        };
      });
    }
    showPhoto(0);
  }

  function updateFilters() {
    const f = state.f;
    const count = [f.type, f.min_price, f.max_price, f.gender, f.available, f.priced, state.savedOnly].filter(Boolean).length + f.amenities.length;
    $('#toggleFilters').textContent = count ? `Filters (${count})` : 'Filters';
    $('#typeSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === f.type)));
    $('#radius').disabled = !f.near;
  }

  /* ---------- filters ---------- */
  const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  function refresh(fit = true) {
    state.f.bbox = null;
    $('#areaChip').hidden = true;
    persistSearch();
    load({ fit });
  }

  // Searches are decisions users often revisit or send to someone else. Keep shareable filters in the URL.
  function restoreSearch() {
    const p = new URLSearchParams(location.search);
    const f = state.f;
    ['q', 'type', 'gender', 'min_price', 'max_price', 'sort'].forEach((key) => {
      if (p.has(key)) f[key] = p.get(key);
    });
    f.amenities = p.getAll('amenities[]').slice(0, 30);
    const legacyIds = (p.get('ids') || '').split(',').map(Number);
    f.ids = [...new Set([...p.getAll('ids[]').map(Number), ...legacyIds])].filter(id => Number.isSafeInteger(id) && id > 0).slice(0, 50);
    const school = C.schools.findIndex(s => s.name === p.get('school'));
    if (school >= 0) {
      $('#radius').value = p.get('radius') || '3';
      f.radius = Number($('#radius').value) || 3;
      $('#radius').value = f.radius;
      const s = C.schools[school];
      setNear(s, s.name, false);
      f.sort = p.get('sort') || 'newest';
    }
    if (![...$('#sort').options].some(o => !o.disabled && o.value === f.sort)) f.sort = 'newest';
    if (!Object.hasOwn(C.types, f.type)) f.type = '';
    f.available = p.get('available') === '1';
    f.priced = p.get('priced') === '1';
    f.withPhotos = p.get('with_photos') === '1';
    $('#withPhotos').checked = f.withPhotos;

    $('#q').value = f.q;
    $('#minPrice').value = f.min_price;
    $('#maxPrice').value = f.max_price;
    $('#gender').value = f.gender;
    $('#sort').value = f.sort;
    $('#available').checked = f.available;
    $('#priced').checked = f.priced;
    $('#typeSeg .on').classList.remove('on');
    ($(`#typeSeg [data-type="${CSS.escape(f.type)}"]`) || $('#typeSeg [data-type=""]')).classList.add('on');
  }

  function persistSearch() {
    const f = state.f;
    const p = new URLSearchParams();
    ['q', 'type', 'gender', 'min_price', 'max_price'].forEach((key) => {
      if (f[key] !== '') p.set(key, f[key]);
    });
    const school = C.schools[$('#school').value];
    if (school) {
      p.set('school', school.name);
      p.set('radius', f.radius);
    }
    if (f.sort !== 'newest' && (school || f.sort !== 'nearest')) p.set('sort', f.sort);
    f.amenities.forEach((amenity) => p.append('amenities[]', amenity));
    if (f.ids.length) p.set('ids', f.ids.join(','));
    if (f.available) p.set('available', '1');
    if (f.priced) p.set('priced', '1');
    if (f.withPhotos) p.set('with_photos', '1');
    const next = p.toString();
    history.replaceState(null, '', location.pathname + (next ? `?${next}` : '') + location.hash);
  }

  function setNear(point, label, search = true) {
    state.f.near = point;
    $('#school').value = point.name ? String(C.schools.indexOf(point)) : '';
    state.f.sort = 'nearest';
    $('#sort').querySelector('[value=nearest]').disabled = false;
    $('#sort').value = 'nearest';
    $('#nearChip').hidden = false;
    $('#nearChip').innerHTML = `Showing places near ${esc(label)} <button class="link" id="clearNear">Clear</button>`;
    $('#clearNear').onclick = clearNear;

    if (map) {
      if (meMarker) meMarker.remove();
      meMarker = L.marker([point.lat, point.lng], {
        title: label,
        icon: L.divIcon({ className: 'me-dot-wrap', html: '<div class="me-dot"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }),
      }).addTo(map);
    }
    if (search) refresh();
  }

  function resetFilters() {
    state.f.sort = $('#sort').value = 'newest';
    state.f.radius = 3;
    $('#radius').value = '3';
    state.f = { ...state.f, q: '', type: '', gender: '', min_price: '', max_price: '', amenities: [], ids: [], available: false, priced: false, bbox: null };
    $('#idsChip').hidden = true;
    state.savedOnly = false;
    state.f.withPhotos = $('#withPhotos').checked = false;
    ['#q', '#minPrice', '#maxPrice', '#gender'].forEach((s) => ($(s).value = ''));
    ['#available', '#priced', '#savedOnly'].forEach((s) => ($(s).checked = false));
    $('#amenList').querySelectorAll('input').forEach((i) => (i.checked = false));
    $('#amenCount').textContent = '';
    $('#typeSeg .on').classList.remove('on');
    $('#typeSeg [data-type=""]').classList.add('on');
    clearNear();
  }

  function clearNear() {
    state.f.near = null;
    if (state.f.sort === 'nearest') state.f.sort = 'newest';
    $('#sort').value = state.f.sort;
    $('#sort').querySelector('[value=nearest]').disabled = true;
    $('#school').value = '';
    $('#nearChip').hidden = true;
    if (meMarker) meMarker.remove();
    refresh();
  }

  let bound = false;
  function bind() {
    if (bound) return;
    bound = true;
    $('#placePicker').onchange = e => previewPlace(Number(e.target.value));
    $('#recenter').onclick = recenter;
    $('#togglePanel').onclick = () => showPanel($('#placesPanel').hidden);
    $('#resetFilters').onclick = resetFilters;
    $('#loadMore').onclick = () => { page++; load({ more: true, fit: !state.f.bbox }); };
    $('#toggleFilters').onclick = () => {
      $('#moreFilters').hidden = !$('#moreFilters').hidden;
      $('#toggleFilters').setAttribute('aria-expanded', String(!$('#moreFilters').hidden));
    };
    $('#showResults').onclick = () => {
      $('#toggleFilters').click();
      $('#toggleFilters').focus();
      $('#placesPanel').scrollTop = 0;
    };
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || $('dialog[open]')) return;
      if ($('#placesPanel').hidden) showPanel(true);
      else if (selectedId) backToList();
      else if (!$('#moreFilters').hidden) $('#showResults').click();
    });

    const reload = debounce(() => refresh());
    $('#q').oninput = (e) => { state.f.q = e.target.value.trim(); reload(); };
    $('#minPrice').oninput = (e) => { state.f.min_price = e.target.value; reload(); };
    $('#maxPrice').oninput = (e) => { state.f.max_price = e.target.value; reload(); };
    $('#gender').onchange = (e) => { state.f.gender = e.target.value; refresh(); };
    $('#sort').onchange = (e) => { state.f.sort = e.target.value; refresh(false); };
    $('#available').onchange = (e) => { state.f.available = e.target.checked; refresh(); };
    $('#priced').onchange = (e) => { state.f.priced = e.target.checked; refresh(); };
    $('#withPhotos').onchange = (e) => { state.f.withPhotos = e.target.checked; refresh(); };
    $('#clearArea').onclick = () => refresh(true);
    $('#clearIds').onclick = () => { state.f.ids = []; $('#idsChip').hidden = true; history.replaceState(null, '', location.pathname); refresh(true); };

    $('#list').addEventListener('change', (e) => {
      const box = e.target.closest('[data-cmp]');
      if (!box) return;
      const id = +box.dataset.cmp;
      if (!box.checked) state.compare.delete(id);
      else if (state.compare.size >= 3) { box.checked = false; App.toast('You can compare up to 3 places at a time.'); }
      else state.compare.set(id, state.listings.find((x) => x.id === id));
      updateCompareBar();
    });
    $('#compareClear').onclick = () => { state.compare.clear(); updateCompareBar(); $('#list').querySelectorAll('[data-cmp]').forEach((b) => (b.checked = false)); };
    $('#compareOpen').onclick = () => { $('#compareBody').innerHTML = compareHtml([...state.compare.values()]); $('#compareDlg').showModal(); };
    $('#compareShare').onclick = () => copyLink([...state.compare.keys()]);
    $('#shareSaved').onclick = () => copyLink([...state.favs]);
    $('#radius').onchange = (e) => { state.f.radius = +e.target.value; if (state.f.near) refresh(); };
    $('#savedOnly').onchange = async (e) => {
      if (e.target.checked && !App.user) {
        e.target.checked = false;
        const u = await App.openAuth('login');
        if (!u) return;
        e.target.checked = true;
      }
      state.savedOnly = e.target.checked;
      load({ fit: true });
    };

    $('#typeSeg').onclick = (e) => {
      const b = e.target.closest('button[data-type]');
      if (!b) return;
      $('#typeSeg .on').classList.remove('on');
      b.classList.add('on');
      state.f.type = b.dataset.type;
      refresh();
    };

    $('#amenList').onchange = () => {
      state.f.amenities = [...$('#amenList').querySelectorAll('input:checked')].map((i) => i.value);
      $('#amenCount').textContent = state.f.amenities.length ? `(${state.f.amenities.length})` : '';
      refresh();
    };

    $('#school').onchange = (e) => {
      if (e.target.value === '') return clearNear();
      const s = C.schools[+e.target.value];
      setNear(s, s.name);
    };

    $('#nearMe').onclick = async () => {
      try {
        App.toast('Location is disabled here. Select a school instead.'); return; const point = null;
        $('#school').value = '';
        setNear(point, 'you');
      } catch (err) { App.toast(err.message, 5000); }
    };

    $('#areaBtn').onclick = () => {
      const b = map.getBounds();
      if (selectedId) backToList();
      showPanel(true);
      state.f.bbox = { south: b.getSouth(), north: b.getNorth(), west: b.getWest(), east: b.getEast() };
      $('#areaChip').hidden = false;
      load({ fit: false });
    };

    App.onAuth(async (u) => {
      state.favs = new Set();
      if (u) {
        try { state.favs = new Set((await App.api('/favorites')).ids); } catch {}
      } else if (state.savedOnly) {
        state.savedOnly = false;
        $('#savedOnly').checked = false;
        $('#shareSaved').hidden = true;
        return load({ fit: true });
      }
      $('#shareSaved').hidden = !state.favs.size;
      if (state.listings.length) renderList(state.listings);
    });
  }

  /* ---------- detail dialog ---------- */
  async function openDetail(id, { fromHash = false } = {}) {
    currentId = id;
    if (!fromHash && location.hash !== '#place-' + id) history.pushState(null, '', '#place-' + id);
    pins.forEach((p) => p.el?.classList.remove('active'));
    pinElement(id)?.classList.add('active');
    const dlg = $('#detail');
    $('#detailBody').innerHTML = '<p class="muted">Loading…</p>';
    if (!dlg.open) dlg.showModal();

    try {
      const { data: l } = await App.api('/listings/' + id);
      if (currentId !== id) return; // the dialog moved on while this was loading
      $('#detailBody').innerHTML = detailHtml(l);
      wireDetail(l);
      if (map) {
        lastProgrammatic = Date.now();
        const marker = pins.get(id)?.m;
        if (marker && clusterer.hasLayer(marker)) clusterer.zoomToShowLayer(marker, () => pinElement(id)?.classList.add('active'));
        else map.panTo([l.lat, l.lng]);
      }
    } catch (ex) {
      $('#detailBody').innerHTML = `<p class="error">${esc(ex.message)}</p>`;
    }
  }

  /* ---------- compare + share ---------- */
  function updateCompareBar() {
    const n = state.compare.size;
    $('#compareBar').hidden = n === 0;
    $('#compareText').textContent = `${n} selected`;
    $('#compareOpen').disabled = n < 2;
  }

  function compareHtml(items) {
    const nearest = (l) => {
      const s = nearestSchool(l);
      return s ? `${s.km} km from ${esc(s.name)}` : '—';
    };
    const rows = [
      ['Price per month', (l) => priceText(l)],
      ['Type', (l) => esc(l.type_label)],
      ['Who can stay', (l) => esc(l.gender_label)],
      ['Rooms open', (l) => (l.rooms_available == null ? 'Ask' : l.rooms_available)],
      ['Nearest campus', nearest],
      ['Rating', (l) => (l.rating ? `${l.rating} ★ (${l.reviews_count})` : 'No reviews yet')],
      ['Listing status', (l) => (l.claimed ? (l.verified ? 'Verified owner' : 'Listed by owner') : 'Owner hasn’t confirmed details')],
      ['Amenities', (l) => (l.amenities?.length ? l.amenities.map((a) => esc(a.name)).join(', ') : '—')],
    ];
    return `<table class="cmp-table"><thead><tr><th></th>${items.map((l) => `<th><a href="#place-${l.id}" data-open="${l.id}">${esc(l.name)}</a></th>`).join('')}</tr></thead><tbody>
      ${rows.map(([label, fn]) => `<tr><th scope="row">${label}</th>${items.map((l) => `<td>${fn(l)}</td>`).join('')}</tr>`).join('')}
    </tbody></table>`;
  }

  async function copyLink(ids) {
    if (!ids.length) return App.toast('Nothing to share yet.');
    const url = `${location.origin}/?ids=${ids.join(',')}`;
    try { await navigator.clipboard.writeText(url); App.toast('Link copied. Anyone can open it to see this shortlist.', 4500); }
    catch { window.prompt('Copy this link:', url); }
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-open]');
    if (!a) return;
    e.preventDefault();
    $('#compareDlg').close();
    openDetail(+a.dataset.open);
  });

  /* ---------- optional walking directions ---------- */
  function userLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('Location requires HTTPS or localhost and a supported browser.'));
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        const { latitude: lat, longitude: lng } = coords;
        const b = C.bounds;
        if (lat < b.south || lat > b.north || lng < b.west || lng > b.east) {
          return reject(new Error('Your location is outside the Davao Region. Try searching near a school.'));
        }
        resolve({ lat, lng });
      }, err => reject(new Error(err.code === 1
        ? 'Location blocked. Allow location access in your browser to try again.'
        : 'Could not find your location. Check your GPS and try again.')),
      { enableHighAccuracy: true, timeout: 8000 });
    });
  }

  let walkRequest, walkLayers, walkDestination, lastWalkAt = 0;
  function clearWalk() {
    if (!walkRequest) return;
    walkRequest.abort();
    walkLayers?.remove();
    if (walkDestination) clusterer.addLayer(walkDestination);
    $('#walkSummary').textContent = '';
    walkRequest = walkLayers = walkDestination = null;
  }

  const distanceLabel = metres => metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(2)} km`;
  async function traceWalk(place) {
    const button = $('#walkFromMe');
    const status = $('#walkStatus');
    if (walkRequest) {
      clearWalk();
      button.textContent = 'Walking route from me';
      status.textContent = '';
      $('#walkCredit').hidden = true;
      recenter();
      return;
    }
    if (Date.now() - lastWalkAt < 1000) {
      status.textContent = 'Please wait a second before trying again.';
      return;
    }
    const request = walkRequest = new AbortController();
    button.textContent = 'Cancel route';
    status.textContent = 'Locating campus…';
    let start, timer;
    try {
      start = state.f.near || C.schools[0];
      if (request !== walkRequest) return;
      status.textContent = 'Finding a walking route…';
      const points = [start, place].map(p => `${Number(p.lng).toFixed(5)},${Number(p.lat).toFixed(5)}`).join(';');
      timer = setTimeout(() => request.abort(), 12000);
      lastWalkAt = Date.now();
      const response = await fetch(`https://routing.openstreetmap.de/routed-foot/route/v1/foot/${points}?overview=full&geometries=geojson&radiuses=100;100`,
        { signal: request.signal, cache: 'no-store', credentials: 'omit' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (request !== walkRequest) return;
      const route = data.routes?.[0];
      if (!route?.geometry?.coordinates?.length || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) throw new Error();
      if (map) {
        const line = L.polyline(route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
          { color: '#005abc', weight: 5, interactive: false });
        const origin = L.marker(start, {
          title: 'Your location', zIndexOffset: 9000,
          icon: L.divIcon({ className: 'me-dot-wrap', html: '<div class="me-dot"></div>', iconSize: [16, 16] }),
        });
        // Keep the destination visible when fitting the route zooms out to a cluster.
        walkDestination = pins.get(place.id).m;
        clusterer.removeLayer(walkDestination);
        walkLayers = L.featureGroup([line, origin, walkDestination]).addTo(map);
        recenter();
      }
      status.textContent = `${distanceLabel(route.distance)} on foot · about ${Math.max(1, Math.round(route.duration / 60))} min`;
      $('#walkSummary').textContent = status.textContent;
      if (data.waypoints?.some(w => w.distance > 20)) status.textContent += '. Distance covers mapped paths only.';
      $('#walkCredit').hidden = false;
      button.textContent = 'Clear walking route';
    } catch (err) {
      if (request !== walkRequest) return;
      clearWalk();
      status.textContent = start ? `Walking route unavailable. ${distanceLabel(km(start, place) * 1000)} in a straight line.` : err.message;
      button.textContent = 'Retry walking route';
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- getting to campus + move-in cost ---------- */
  const rad = (d) => (d * Math.PI) / 180;
  function km(a, b) {
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
  }
  // Straight-line distance understates real travel, so scale it by a typical road factor.
  const ROAD = 1.3;
  function trip(l, s) {
    const road = km(l, s) * ROAD;
    return { km: Math.round(road * 10) / 10, walk: Math.round((road / 4.8) * 60), ride: Math.round((road / 15) * 60) + 5 };
  }
  function nearestSchool(l) {
    let best = null;
    C.schools.forEach((s) => { const d = km(l, s); if (d <= 3 && (!best || d < best.d)) best = { ...s, d, km: Math.round(d * 10) / 10 }; });
    return best;
  }

  function commuteHtml(l) {
    const near = nearestSchool(l);
    const pick = state.f.near ? C.schools.findIndex((s) => s.lat === state.f.near.lat && s.lng === state.f.near.lng) : -1;
    const chosen = pick >= 0 ? pick : near ? C.schools.findIndex((s) => s.name === near.name) : 0;
    return `
      <div class="d-sec" id="commuteSec">
        <h3>Getting to campus</h3>
        <label>Which campus? <select id="commuteSchool">${C.schools.map((s, i) => `<option value="${i}" ${i === chosen ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
        <p id="commuteOut" style="margin-top:6px"></p>
        <p class="hint">Estimates from the map, not live traffic. By jeepney or tricycle includes a few minutes of waiting.</p>
      </div>`;
  }

  function wireCommute(l) {
    const out = () => {
      const s = C.schools[+$('#commuteSchool').value];
      const t = trip(l, s);
      $('#commuteOut').innerHTML = `About <strong>${t.km} km</strong> by road · <strong>~${t.walk} min</strong> walking · <strong>~${t.ride} min</strong> by jeepney or tricycle`;
    };
    $('#commuteSchool').onchange = out;
    out();
  }

  function costHtml(l) {
    if (l.price_min == null) return '';
    return `
      <div class="d-sec" id="costSec">
        <h3>Cost to move in</h3>
        <div class="row3">
          <label>Months in advance <input type="number" id="advMonths" min="0" max="6" value="1"></label>
          <label>Months of deposit <input type="number" id="depMonths" min="0" max="6" value="1"></label>
          <label>Monthly price (₱) <input type="number" id="costPrice" min="0" step="50" value="${l.price_min}"></label>
        </div>
        <p id="costOut" style="margin-top:6px"></p>
        <p class="hint">Typical terms are one month advance and one month deposit. Ask the owner what they really require, and get a receipt.</p>
      </div>`;
  }

  function wireCost(l) {
    if (!$('#costSec')) return;
    const out = () => {
      const price = +$('#costPrice').value || 0;
      const adv = +$('#advMonths').value || 0;
      const dep = +$('#depMonths').value || 0;
      $('#costOut').innerHTML = `Pay at move-in: <strong>${App.peso(price * (adv + dep))}</strong> <span class="muted">(${App.peso(price)} × ${adv + dep}), then ${App.peso(price)} each month.</span>`;
    };
    ['#advMonths', '#depMonths', '#costPrice'].forEach((s) => ($(s).oninput = out));
    out();
  }

  function trustHtml(l) {
    if (!l.claimed && l.price_min != null) {
      const d = l.price_age_days;
      return `<p class="trust warn">Price reported by the community${d == null ? '' : ' ' + (d === 0 ? 'today' : d + ' day(s) ago')}, not confirmed by an owner. Ask before you visit.</p>`;
    }
    if (!l.claimed) return '<p class="trust warn">Not yet claimed by an owner. Rates, rooms and rules are unconfirmed, so call or message first.</p>';
    if (l.price_age_days == null) return '<p class="trust warn">The owner has not confirmed this price yet. Ask before you visit.</p>';
    const d = l.price_age_days;
    const when = d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
    return l.price_stale
      ? `<p class="trust warn">Price last confirmed ${when}. It may have changed, so ask the owner to confirm.</p>`
      : `<p class="trust ok">Price confirmed by the owner ${when}.</p>`;
  }

  function inquiryHtml(l) {
    const today = new Date().toISOString().slice(0, 10);
    const u = App.user || {};
    return `
      <div class="d-sec" id="inquirySec">
        <h3>Ask the owner</h3>
        <form id="inqForm" class="inq" novalidate>
          <div class="row2">
            <label>Your name <input name="name" required maxlength="100" value="${esc(u.name || '')}"></label>
            <label>Mobile number <input name="phone" required inputmode="tel" maxlength="30" placeholder="09XX XXX XXXX" value="${esc(u.phone || '')}"></label>
          </div>
          <label>Email (optional) <input name="email" type="email" maxlength="150" value="${esc(u.email || '')}"></label>
          <div class="row2">
            <label>I want to visit on <input type="date" name="visit_date" min="${today}"></label>
            <label>Planned move-in <input type="date" name="move_in_date" min="${today}"></label>
          </div>
          <label>Message <textarea name="message" required minlength="5" maxlength="1000">Hi, is a room still available at ${esc(l.name)}?</textarea></label>
          <div class="hp" aria-hidden="true"><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
          <p class="error" id="inqErr" role="alert"></p>
          <button class="btn">Send inquiry</button>
        </form>
      </div>`;
  }

  function unclaimedContactHtml(l) {
    return `
      <div class="d-sec" id="inquirySec">
        <h3>Contact this place</h3>
        <p>This place has no owner on Dorm Finder yet, so online inquiries are off. ${l.contact_phone ? 'Call the number above' : 'Check its Facebook page or visit in person'}, and confirm the rate and room before you pay anything.</p>
        <p style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" id="claimBtn">I own this place — claim it</button></p>
      </div>
      <details class="d-sec report" id="suggestSec">
        <summary>Know the price or have a photo? Help other students</summary>
        <form id="suggestForm" novalidate>
          <div class="row2">
            <label>Monthly price (₱) <input type="number" name="price_min" min="0" step="50" inputmode="numeric"></label>
            <label>Highest price (₱, optional) <input type="number" name="price_max" min="0" step="50" inputmode="numeric"></label>
          </div>
          <div class="row2">
            <label>Rooms or beds open <input type="number" name="rooms_available" min="0"></label>
            <label>Phone number <input name="contact_phone" inputmode="tel" maxlength="30" placeholder="09XX XXX XXXX"></label>
          </div>
          <label>Photo link (https, optional) <input type="url" name="photo_url" maxlength="500" placeholder="https://..."></label>
          <label>Photo credit (optional) <input name="photo_credit" maxlength="120" placeholder="Photo: your name"></label>
          <label>How do you know? (optional) <textarea name="note" maxlength="500" placeholder="I stayed here in 2026 / I called the owner on…"></textarea></label>
          <p class="hint">Only share photos you took or have permission to use. An admin reviews every suggestion before it appears.</p>
          <p class="error" id="suggestErr" role="alert"></p>
          <button class="btn btn-sm">Send suggestion</button>
        </form>
      </details>`;
  }

  function reportHtml(l) {
    return `
      <details class="report d-sec">
        <summary>Report a problem with this listing</summary>
        <form id="reportForm">
          <label>What is wrong?
            <select name="reason">
              <option value="wrong_price">The price is wrong</option>
              <option value="not_available">It is full or no longer available</option>
              <option value="wrong_location">The location pin is wrong</option>
              <option value="scam">Looks like a scam</option>
              ${l.claimed ? '' : '<option value="claim">I am the owner and want to claim this place</option>'}
              <option value="other">Something else</option>
            </select>
          </label>
          <label>Details (optional) <textarea name="message" maxlength="1000" placeholder="For example: the owner quoted ₱3,500, not ₱2,800"></textarea></label>
          <p class="error" id="reportErr" role="alert"></p>
          <button class="btn btn-ghost btn-sm">Send report</button>
        </form>
      </details>`;
  }

  function detailHtml(l) {
    const price = priceText(l);
    const photos = listingPhotos(l);
    const gallery = photos.length
      ? photos.map(p => `<figure><img src="${esc(p.url)}" alt="${esc(p.alt)}" loading="lazy" referrerpolicy="no-referrer">${p.credit ? `<figcaption>${photoCredit(p)}</figcaption>` : ''}</figure>`).join('')
      : l.photo_gallery ? '' : `<div class="ph">No photos yet</div>`;
    // No fixed origin: Google Maps starts from the viewer's own location.
    const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lng}`;
    const osm = `https://www.openstreetmap.org/?mlat=${l.lat}&mlon=${l.lng}#map=18/${l.lat}/${l.lng}`;
    const tel = String(l.contact_phone || '').replace(/[^\d+]/g, '');
    const web = (u) => (u && /^https?:\/\//.test(u) ? u : null);
    const fb = web(l.facebook_url);
    const site = web(l.website_url);

    const reviews = l.reviews.length
      ? l.reviews.map((r) => `<div class="review"><span class="stars">${App.stars(r.rating)}</span> <strong>${esc(r.user)}</strong>${r.verified ? ' <span class="badge approved" title="They messaged this place through Dorm Finder before reviewing">Verified contact</span>' : ''} <span class="muted">${esc(r.created_at)}</span>${r.comment ? `<p>${esc(r.comment)}</p>` : ''}</div>`).join('')
      : `<p class="muted">No reviews yet. Stayed here? Be the first to leave one.</p>`;

    return `
      <h2>${esc(l.name)}</h2>
      <p class="muted" style="margin:0 0 12px">${esc(l.address)}</p>
      ${galleryNotice(l)}
      ${gallery ? `<div class="gallery">${gallery}</div>` : ''}
      ${galleryLink(l)}
      <div class="d-price">${price}${l.price_min != null ? ' <small class="muted" style="font-weight:500;font-size:14px">per month</small>' : ''}</div>
      ${trustHtml(l)}
      ${costHtml(l)}
      ${commuteHtml(l)}
      <div class="tags">
        <span class="badge">${esc(l.type_label)}</span>
        <span class="badge">${esc(l.gender_label)}</span>
        ${l.claimed ? roomsBadge(l, ' room(s) open') : '<span class="badge unclaimed">Owner hasn’t confirmed details</span>'}
        ${l.verified ? '<span class="badge approved" title="An admin confirmed this owner by phone">Verified owner</span>' : ''}
        ${l.rating ? `<span class="badge"><span class="stars">★</span> ${l.rating} (${l.reviews_count})</span>` : ''}
      </div>
      <div class="d-actions">
        ${tel ? `<a class="btn" href="tel:${esc(tel)}">Call ${esc(l.contact_phone)}</a>` : ''}
        ${fb ? `<a class="btn btn-ghost" href="${esc(fb)}" target="_blank" rel="noopener noreferrer">Facebook page</a>` : ''}
        ${site ? `<a class="btn btn-ghost" href="${esc(site)}" target="_blank" rel="noopener noreferrer">Website</a>` : ''}
        <a class="btn btn-ghost" href="${gmaps}" target="_blank" rel="noopener noreferrer">Directions</a>
        <button class="btn btn-ghost" id="favBtn">${state.favs.has(l.id) ? '♥ Saved' : '♡ Save'}</button>
      </div>
      ${l.contact_name ? `<p class="muted">Contact: ${esc(l.contact_name)}</p>` : ''}
      ${l.claimed ? inquiryHtml(l) : unclaimedContactHtml(l)}
      ${l.description ? `<div class="d-sec"><h3>About this place</h3><p>${esc(l.description)}</p></div>` : ''}
      ${l.amenities.length ? `<div class="d-sec"><h3>Amenities</h3><div class="tags">${l.amenities.map((a) => `<span class="badge">${esc(a.name)}</span>`).join('')}</div></div>` : ''}
      ${l.house_rules ? `<div class="d-sec"><h3>House rules</h3><p>${esc(l.house_rules)}</p></div>` : ''}
      <div class="d-sec">
        <h3>Reviews</h3>
        ${reviews}
        <form id="reviewForm" style="margin-top:12px">
          <div class="rate-pick" role="radiogroup" aria-label="Your rating">
            ${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="rating" value="${n}" ${n === 5 ? 'checked' : ''}> ${n} ★</label>`).join('')}
          </div>
          <label class="check"><input type="checkbox" name="stayed" required> I stayed at or visited this place</label>
          <label>Your review <textarea name="comment" maxlength="1000" placeholder="Noise, water pressure, owner, curfew…"></textarea></label>
          <p class="error" id="reviewErr"></p>
          <button class="btn btn-sm">${l.reviews.length?'Update review':'Post review'}</button>
        </form>
      </div>
      ${reportHtml(l)}
      <p class="muted" style="font-size:12px;margin-top:14px"><a href="${osm}" target="_blank" rel="noopener noreferrer">View on OpenStreetMap</a>${l.claimed ? '' : ' · Location data © OpenStreetMap contributors'}</p>`;
  }

  function wireDetail(l) {
    wireCommute(l);
    wireCost(l);
    $('#favBtn').onclick = async () => {
      if (!App.user && !(await App.openAuth('login'))) return;
      try {
        const { favorited } = await App.api(`/listings/${l.id}/favorite`, { method: 'POST' });
        favorited ? state.favs.add(l.id) : state.favs.delete(l.id);
        $('#favBtn').textContent = favorited ? '♥ Saved' : '♡ Save';
        $('#shareSaved').hidden = !state.favs.size;
        if (state.savedOnly) load();
        else renderList(state.listings);
      } catch (ex) { App.toast(ex.message); }
    };

    $('#claimBtn')?.addEventListener('click', () => {
      const d = $('#detailBody details.report');
      d.open = true;
      d.querySelector('[name=reason]').value = 'claim';
      d.querySelector('[name=message]').placeholder = 'Your name, phone number and how we can verify you own this place';
      d.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    if ($('#suggestForm')) $('#suggestForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!App.user && !(await App.openAuth('login'))) return;
      const f = e.target;
      const body = {};
      ['price_min', 'price_max', 'rooms_available'].forEach((k) => { if (f[k].value !== '') body[k] = +f[k].value; });
      ['contact_phone', 'photo_url', 'photo_credit', 'note'].forEach((k) => { if (f[k].value.trim()) body[k] = f[k].value.trim(); });
      try {
        await App.api(`/listings/${l.id}/suggestions`, { method: 'POST', body });
        $('#suggestSec').outerHTML = '<p class="ok-note">Thank you! An admin will review your suggestion before it goes live.</p>';
      } catch (ex) {
        $('#suggestErr').textContent = Object.values(ex.errors || {}).flat()[0] || ex.message;
      }
    };

    if ($('#inqForm')) $('#inqForm').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const err = $('#inqErr');
      const btn = f.querySelector('button');
      err.textContent = '';
      const body = { name: f.name.value.trim(), phone: f.phone.value.trim(), message: f.message.value.trim(), website: f.website.value };
      ['email', 'visit_date', 'move_in_date'].forEach((k) => { if (f[k].value) body[k] = f[k].value.trim(); });
      btn.disabled = true;
      try {
        await App.api(`/listings/${l.id}/inquiries`, { method: 'POST', body });
        $('#inquirySec').innerHTML = `<h3>Inquiry sent</h3><p class="ok-note">The owner has your message and will contact you at ${esc(body.phone)}. You can also call ${esc(l.contact_phone)} directly.</p>`;
      } catch (ex) {
        err.textContent = Object.values(ex.errors || {}).flat()[0] || ex.message;
      } finally { btn.disabled = false; }
    };

    $('#reportForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!App.user && !(await App.openAuth('login'))) return;
      const f = e.target;
      try {
        await App.api(`/listings/${l.id}/reports`, { method: 'POST', body: { reason: f.reason.value, message: f.message.value.trim() || null } });
        App.toast(f.reason.value === 'claim' ? 'Thanks. An admin will contact you to verify ownership.' : 'Thanks. An admin will look into this.', 4500);
        f.closest('details').open = false;
        f.reset();
      } catch (ex) {
        $('#reportErr').textContent = Object.values(ex.errors || {}).flat()[0] || ex.message;
      }
    };

    if(l.reviews.length){
      const form=$('#reviewForm')
      form.elements.rating.value=String(l.reviews[0].rating)
      form.elements.comment.value=l.reviews[0].comment||''
    }
    $('#reviewForm').onsubmit = async (e) => {
      e.preventDefault();
      if (!App.user && !(await App.openAuth('login'))) return;
      const f = e.target;
      try {
        await App.api(`/listings/${l.id}/reviews`, { method: 'POST', body: { rating: +f.rating.value, comment: f.comment.value.trim() || null, stayed: f.stayed.checked } });
        App.toast('Review saved in this preview.');
        openDetail(l.id);
        load();
      } catch (ex) {
        $('#reviewErr').textContent = Object.values(ex.errors).flat()[0] || ex.message;
      }
    };
  }
})();
