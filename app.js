/* ═══════════════════════════════════════════════════════════════
   WebGIS LCPA Jalan Tol Bali — app.js
   Teknik Geomatika ITS 2026
   ═══════════════════════════════════════════════════════════════ */

'use strict';

// ────────────────────────────────────────────────────────────────
// 1. NAVBAR — scroll effect & mobile toggle
// ────────────────────────────────────────────────────────────────
(function initNavbar() {
    const navbar   = document.getElementById('navbar');
    const toggle   = document.getElementById('navToggle');
    const navLinks = document.getElementById('navLinks');

    // Scroll → solid navbar
    window.addEventListener('scroll', () => {
        if (window.scrollY > 60) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
    }, { passive: true });

    // Mobile menu toggle
    toggle.addEventListener('click', () => {
        toggle.classList.toggle('open');
        navLinks.classList.toggle('open');
        document.body.style.overflow = navLinks.classList.contains('open') ? 'hidden' : '';
    });

    // Close menu when a link is clicked
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', () => {
            toggle.classList.remove('open');
            navLinks.classList.remove('open');
            document.body.style.overflow = '';
        });
    });

    // Active link on scroll
    const sections = document.querySelectorAll('section[id]');
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const id = entry.target.id;
                document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
                const activeLink = document.querySelector(`.nav-link[href="#${id}"]`);
                if (activeLink) activeLink.classList.add('active');
            }
        });
    }, { rootMargin: '-40% 0px -55% 0px' });

    sections.forEach(s => observer.observe(s));
})();

// ────────────────────────────────────────────────────────────────
// 2. MAIN INTERACTIVE MAP (Leaflet)
// ────────────────────────────────────────────────────────────────
let mainMap, compMap;
let lcpa1Layer, lcpa2Layer, adminLayer, landuseLayer, soilLayer, slopeOverlay, hazardOverlay;
let compLcpa1, compLcpa2;

// Bali approximate bounds
const BALI_BOUNDS = [[-8.85, 114.40], [-8.05, 115.73]];
const GILIMANUK   = [-8.1665, 114.4430];
const DENPASAR    = [-8.6705, 115.2126];

// Basemap tile layers
const basemaps = {
    osm: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org">OpenStreetMap</a>',
        maxZoom: 19
    }),
    satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: '© Esri World Imagery',
        maxZoom: 19
    }),
    topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenTopoMap',
        maxZoom: 17
    })
};

// Simulated LCPA path coordinates (Gilimanuk → Denpasar, approximated along SW Bali)
const lcpa1Coords = [
    [-8.1665, 114.4430], [-8.1902, 114.4870], [-8.2210, 114.5280],
    [-8.2580, 114.5620], [-8.2960, 114.5890], [-8.3240, 114.6270],
    [-8.3490, 114.6640], [-8.3750, 114.7020], [-8.4100, 114.7350],
    [-8.4490, 114.7620], [-8.4830, 114.7960], [-8.5180, 114.8320],
    [-8.5570, 114.8720], [-8.5860, 114.9180], [-8.6100, 114.9680],
    [-8.6310, 115.0210], [-8.6480, 115.0790], [-8.6570, 115.1380],
    [-8.6620, 115.1920], [-8.6705, 115.2126]
];

const lcpa2Coords = [
    [-8.1665, 114.4430], [-8.1820, 114.4780], [-8.2050, 114.5140],
    [-8.2320, 114.5440], [-8.2640, 114.5730], [-8.2960, 114.6020],
    [-8.3210, 114.6390], [-8.3450, 114.6780], [-8.3780, 114.7120],
    [-8.4180, 114.7440], [-8.4560, 114.7790], [-8.4920, 114.8160],
    [-8.5310, 114.8570], [-8.5640, 114.9040], [-8.5890, 114.9520],
    [-8.6110, 115.0060], [-8.6300, 115.0620], [-8.6480, 115.1210],
    [-8.6600, 115.1760], [-8.6705, 115.2126]
];

// Kabupaten/Kota Bali approximate polygon centers (for label markers)
const kabupatenData = [
    { name: 'Jembrana',   latlng: [-8.36, 114.62], color: '#6b7280' },
    { name: 'Tabanan',    latlng: [-8.47, 115.10], color: '#374151' },
    { name: 'Badung',     latlng: [-8.57, 115.17], color: '#4b5563' },
    { name: 'Gianyar',    latlng: [-8.53, 115.33], color: '#9ca3af' },
    { name: 'Klungkung',  latlng: [-8.54, 115.42], color: '#6b7280' },
    { name: 'Bangli',     latlng: [-8.45, 115.35], color: '#d1d5db' },
    { name: 'Karangasem', latlng: [-8.45, 115.57], color: '#9ca3af' },
    { name: 'Buleleng',   latlng: [-8.16, 115.09], color: '#f3f4f6' },
    { name: 'Denpasar',   latlng: [-8.67, 115.21], color: '#1f2937' },
];

function initMainMap() {
    mainMap = L.map('mainMap', {
        center: [-8.42, 115.09],
        zoom: 10,
        zoomControl: false
    });

    basemaps.osm.addTo(mainMap);

    // Zoom control bottom right
    L.control.zoom({ position: 'bottomright' }).addTo(mainMap);

    // Scale bar
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(mainMap);

    // Admin layer (simplified Bali kabupaten polygons via approximate bounding boxes)
    adminLayer = L.layerGroup();
    kabupatenData.forEach(k => {
        const marker = L.circleMarker(k.latlng, {
            radius: 6, color: '#fff', weight: 2,
            fillColor: '#3B82F6', fillOpacity: 0.7
        }).bindPopup(`
            <div class="popup-title"><i class="fa-solid fa-map-pin"></i> ${k.name}</div>
            <div class="popup-row"><span class="popup-label">Wilayah</span><span class="popup-value">Kabupaten/Kota Bali</span></div>
            <div class="popup-row"><span class="popup-label">Provinsi</span><span class="popup-value">Bali</span></div>
        `);
        adminLayer.addLayer(marker);

        // Label
        const label = L.divIcon({
            html: `<div style="background:rgba(15,23,42,.85);color:#fff;padding:3px 8px;border-radius:6px;font-size:11px;font-weight:600;white-space:nowrap;font-family:Inter,sans-serif;">${k.name}</div>`,
            className: '', iconAnchor: [0, 0]
        });
        adminLayer.addLayer(L.marker([k.latlng[0] + 0.04, k.latlng[1]], { icon: label, interactive: false }));
    });
    adminLayer.addTo(mainMap);

    // LCPA paths
    lcpa1Layer = L.polyline(lcpa1Coords, {
        color: '#22C55E', weight: 4, opacity: .9,
        dashArray: null
    }).bindPopup(`
        <div class="popup-title"><i class="fa-solid fa-road"></i> LCPA Simulasi 1</div>
        <div class="popup-row"><span class="popup-label">Panjang</span><span class="popup-value">110,1 km</span></div>
        <div class="popup-row"><span class="popup-label">Bobot Slope</span><span class="popup-value">25%</span></div>
        <div class="popup-row"><span class="popup-label">Bobot Landuse</span><span class="popup-value">25%</span></div>
        <div class="popup-row"><span class="popup-label">Keterangan</span><span class="popup-value">Bobot merata</span></div>
    `);

    lcpa2Layer = L.polyline(lcpa2Coords, {
        color: '#EF4444', weight: 4, opacity: .9,
        dashArray: '8 4'
    }).bindPopup(`
        <div class="popup-title"><i class="fa-solid fa-route"></i> LCPA Simulasi 2</div>
        <div class="popup-row"><span class="popup-label">Panjang</span><span class="popup-value">110,2 km</span></div>
        <div class="popup-row"><span class="popup-label">Bobot Slope</span><span class="popup-value">20%</span></div>
        <div class="popup-row"><span class="popup-label">Bobot Landuse</span><span class="popup-value">40%</span></div>
        <div class="popup-row"><span class="popup-label">Keterangan</span><span class="popup-value">Prioritas lahan</span></div>
    `);

    lcpa1Layer.addTo(mainMap);
    lcpa2Layer.addTo(mainMap);

    // Pelabuhan Gilimanuk
    const portIcon = L.divIcon({
        html: `<div style="background:#0F172A;border:3px solid #3B82F6;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;"><i class="fa-solid fa-anchor" style="color:#3B82F6;font-size:9px;"></i></div>`,
        className: '', iconSize: [20,20], iconAnchor: [10,10]
    });
    L.marker(GILIMANUK, { icon: portIcon })
        .bindPopup(`
            <div class="popup-title"><i class="fa-solid fa-anchor"></i> Pelabuhan Gilimanuk</div>
            <div class="popup-row"><span class="popup-label">Fungsi</span><span class="popup-value">Titik Awal LCPA</span></div>
            <div class="popup-row"><span class="popup-label">Kabupaten</span><span class="popup-value">Jembrana</span></div>
            <div class="popup-row"><span class="popup-label">Koordinat</span><span class="popup-value">8°10'S 114°26'E</span></div>
        `)
        .addTo(mainMap);

    // Kota Denpasar
    const cityIcon = L.divIcon({
        html: `<div style="background:#0F172A;border:3px solid #22C55E;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;"><i class="fa-solid fa-city" style="color:#22C55E;font-size:9px;"></i></div>`,
        className: '', iconSize: [20,20], iconAnchor: [10,10]
    });
    L.marker(DENPASAR, { icon: cityIcon })
        .bindPopup(`
            <div class="popup-title"><i class="fa-solid fa-city"></i> Kota Denpasar</div>
            <div class="popup-row"><span class="popup-label">Fungsi</span><span class="popup-value">Titik Tujuan LCPA</span></div>
            <div class="popup-row"><span class="popup-label">Tipe</span><span class="popup-value">Ibu Kota Provinsi</span></div>
            <div class="popup-row"><span class="popup-label">Koordinat</span><span class="popup-value">8°40'S 115°13'E</span></div>
        `)
        .addTo(mainMap);

    // Bandara Ngurah Rai
    const airportIcon = L.divIcon({
        html: `<div style="background:#0F172A;border:3px solid #F59E0B;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;"><i class="fa-solid fa-plane" style="color:#F59E0B;font-size:9px;"></i></div>`,
        className: '', iconSize: [20,20], iconAnchor: [10,10]
    });
    L.marker([-8.748, 115.167], { icon: airportIcon })
        .bindPopup(`
            <div class="popup-title"><i class="fa-solid fa-plane"></i> Bandara I Gusti Ngurah Rai</div>
            <div class="popup-row"><span class="popup-label">IATA</span><span class="popup-value">DPS</span></div>
            <div class="popup-row"><span class="popup-label">Kabupaten</span><span class="popup-value">Badung</span></div>
        `)
        .addTo(mainMap);

    // Mouse coordinate display
    mainMap.on('mousemove', (e) => {
        const lat = e.latlng.lat.toFixed(5);
        const lng = e.latlng.lng.toFixed(5);
        document.getElementById('coordText').textContent = `${lat}°, ${lng}°`;
    });

    // Fit Bali bounds
    mainMap.fitBounds(BALI_BOUNDS);
}

// Basemap switcher
document.querySelectorAll('.basemap-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.basemap-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const type = btn.dataset.basemap;
        Object.values(basemaps).forEach(bm => mainMap.removeLayer(bm));
        basemaps[type].addTo(mainMap);
        basemaps[type].bringToBack();
    });
});

// Layer panel toggle
document.getElementById('layerPanelToggle').addEventListener('click', () => {
    document.getElementById('layerPanel').classList.toggle('open');
});
document.getElementById('layerPanelClose').addEventListener('click', () => {
    document.getElementById('layerPanel').classList.remove('open');
});

// Layer checkboxes
function bindLayerCheckbox(id, layerGetter) {
    const checkbox = document.getElementById(id);
    if (!checkbox) return;
    checkbox.addEventListener('change', () => {
        const layer = layerGetter();
        if (!layer) return;
        if (checkbox.checked) { mainMap.addLayer(layer); }
        else { mainMap.removeLayer(layer); }
    });
}

// Legend toggle
document.getElementById('legendToggle').addEventListener('click', () => {
    const body = document.getElementById('legendBody');
    const btn  = document.getElementById('legendToggle');
    body.style.display = body.style.display === 'none' ? 'block' : 'none';
    btn.querySelector('i').className = body.style.display === 'none'
        ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down';
});

// ────────────────────────────────────────────────────────────────
// 3. COMPARISON MAP
// ────────────────────────────────────────────────────────────────
function initCompMap() {
    if (compMap) return;
    compMap = L.map('comparisonMap', {
        center: [-8.42, 115.09],
        zoom: 9,
        zoomControl: false
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap'
    }).addTo(compMap);

    L.control.zoom({ position: 'bottomright' }).addTo(compMap);

    compLcpa1 = L.polyline(lcpa1Coords, { color: '#22C55E', weight: 4, opacity: .9 });
    compLcpa2 = L.polyline(lcpa2Coords, { color: '#EF4444', weight: 4, opacity: .9, dashArray: '8 4' });

    compLcpa1.addTo(compMap);
    compLcpa2.addTo(compMap);

    // Markers
    L.marker(GILIMANUK, { icon: L.divIcon({ html: `<div style="background:#0F172A;border:3px solid #3B82F6;width:16px;height:16px;border-radius:50%;"></div>`, className: '', iconSize:[16,16], iconAnchor:[8,8] }) }).addTo(compMap);
    L.marker(DENPASAR, { icon: L.divIcon({ html: `<div style="background:#0F172A;border:3px solid #22C55E;width:16px;height:16px;border-radius:50%;"></div>`, className: '', iconSize:[16,16], iconAnchor:[8,8] }) }).addTo(compMap);

    compMap.fitBounds(BALI_BOUNDS);
}

// Show/hide comparison layers
window.showComparison = function(mode) {
    if (!compMap) initCompMap();
    document.querySelectorAll('.comp-btn').forEach(b => b.classList.remove('active'));

    if (mode === 'both') {
        document.getElementById('showBoth').classList.add('active');
        compLcpa1.addTo(compMap);
        compLcpa2.addTo(compMap);
        document.getElementById('compCard1').style.opacity = '1';
        document.getElementById('compCard2').style.opacity = '1';
    } else if (mode === 'sim1') {
        document.getElementById('showSim1').classList.add('active');
        compLcpa1.addTo(compMap);
        compMap.removeLayer(compLcpa2);
        document.getElementById('compCard1').style.opacity = '1';
        document.getElementById('compCard2').style.opacity = '.4';
    } else {
        document.getElementById('showSim2').classList.add('active');
        compMap.removeLayer(compLcpa1);
        compLcpa2.addTo(compMap);
        document.getElementById('compCard1').style.opacity = '.4';
        document.getElementById('compCard2').style.opacity = '1';
    }
};

// ────────────────────────────────────────────────────────────────
// 4. LAYER CHECKBOXES (bind after map init)
// ────────────────────────────────────────────────────────────────
function bindLayerControls() {
    bindLayerCheckbox('layerAdmin',  () => adminLayer);
    bindLayerCheckbox('layerLcpa1',  () => lcpa1Layer);
    bindLayerCheckbox('layerLcpa2',  () => lcpa2Layer);
}

// ────────────────────────────────────────────────────────────────
// 5. STAT COUNTER ANIMATION
// ────────────────────────────────────────────────────────────────
function animateCounters() {
    const cards = document.querySelectorAll('.stat-value[data-target]');
    cards.forEach(el => {
        const target   = parseFloat(el.dataset.target);
        const isFloat  = target % 1 !== 0;
        const duration = 1800;
        const start    = performance.now();

        function tick(now) {
            const elapsed  = now - start;
            const progress = Math.min(elapsed / duration, 1);
            const eased    = 1 - Math.pow(1 - progress, 3); // ease-out cubic
            const current  = target * eased;
            el.textContent = isFloat
                ? current.toFixed(1)
                : Math.round(current).toLocaleString('id-ID');
            if (progress < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
    });
}

// Observe stats section to trigger counter
const statsSection = document.getElementById('dashboard');
if (statsSection) {
    const statsObserver = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) {
            animateCounters();
            statsObserver.disconnect();
        }
    }, { threshold: 0.4 });
    statsObserver.observe(statsSection);
}

// ────────────────────────────────────────────────────────────────
// 6. PARAMETER TABS
// ────────────────────────────────────────────────────────────────
document.querySelectorAll('.param-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.param-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const sim = tab.dataset.sim;
        document.getElementById('simTable1').classList.toggle('hidden', sim !== '1');
        document.getElementById('simTable2').classList.toggle('hidden', sim !== '2');
    });
});

// ────────────────────────────────────────────────────────────────
// 7. CHARTS (Chart.js)
// ────────────────────────────────────────────────────────────────
function initCharts() {
    // Chart defaults
    Chart.defaults.font.family = "'Inter', sans-serif";
    Chart.defaults.color       = '#64748b';

    // ── 7.1 Bar Chart: Slope Distribution ────────────────────────
    const ctxSlope = document.getElementById('chartSlope').getContext('2d');
    new Chart(ctxSlope, {
        type: 'bar',
        data: {
            labels: ['Datar\n(0–8%)', 'Landai\n(8–15%)', 'Agak Curam\n(15–25%)', 'Curam\n(25–40%)', 'Sangat Curam\n(>40%)'],
            datasets: [{
                label: 'Luas (km²)',
                data: [1820, 1340, 980, 890, 606],
                backgroundColor: [
                    'rgba(34,197,94,.8)',
                    'rgba(132,204,22,.8)',
                    'rgba(234,179,8,.8)',
                    'rgba(249,115,22,.8)',
                    'rgba(239,68,68,.8)'
                ],
                borderRadius: 6,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { grid: { color: 'rgba(0,0,0,.05)' }, ticks: { font: { size: 11 } } },
                x: { grid: { display: false }, ticks: { font: { size: 10 } } }
            }
        }
    });

    // ── 7.2 Pie Chart: Land Use ───────────────────────────────────
    const ctxLanduse = document.getElementById('chartLanduse').getContext('2d');
    new Chart(ctxLanduse, {
        type: 'doughnut',
        data: {
            labels: ['Hutan', 'Sawah', 'Permukiman', 'Perkebunan', 'Semak Belukar', 'Lainnya'],
            datasets: [{
                data: [1350, 1120, 980, 820, 640, 326],
                backgroundColor: [
                    '#166534', '#4ade80', '#f97316', '#a3e635', '#84cc16', '#94a3b8'
                ],
                borderWidth: 2, borderColor: '#fff',
                hoverOffset: 6
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { font: { size: 11 }, padding: 12, boxWidth: 14 }
                }
            }
        }
    });

    // ── 7.3 Line Chart: Cost Accumulation along LCPA ─────────────
    const ctxCost   = document.getElementById('chartCost').getContext('2d');
    const distance  = Array.from({ length: 21 }, (_, i) => (i * 5.5).toFixed(1) + ' km');
    const costSim1  = [0, 82, 145, 198, 264, 312, 380, 435, 490, 552, 618, 672, 745, 810, 868, 920, 975, 1024, 1068, 1102, 1148];
    const costSim2  = [0, 78, 138, 192, 258, 318, 395, 458, 512, 578, 645, 698, 770, 835, 892, 948, 1002, 1055, 1098, 1135, 1168];

    new Chart(ctxCost, {
        type: 'line',
        data: {
            labels: distance,
            datasets: [
                {
                    label: 'Simulasi 1',
                    data: costSim1,
                    borderColor: '#22C55E', backgroundColor: 'rgba(34,197,94,.08)',
                    borderWidth: 2.5, fill: true,
                    tension: 0.4, pointRadius: 3, pointHoverRadius: 6
                },
                {
                    label: 'Simulasi 2',
                    data: costSim2,
                    borderColor: '#EF4444', backgroundColor: 'rgba(239,68,68,.06)',
                    borderWidth: 2.5, fill: true,
                    tension: 0.4, pointRadius: 3, pointHoverRadius: 6,
                    borderDash: [6, 3]
                }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    position: 'top',
                    labels: { font: { size: 12 }, padding: 16, boxWidth: 20 }
                },
                tooltip: {
                    callbacks: {
                        label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(0)} unit cost`
                    }
                }
            },
            scales: {
                y: {
                    title: { display: true, text: 'Akumulasi Cost (unit)', font: { size: 11 } },
                    grid: { color: 'rgba(0,0,0,.05)' }
                },
                x: {
                    title: { display: true, text: 'Jarak dari Gilimanuk', font: { size: 11 } },
                    grid: { display: false },
                    ticks: { maxTicksLimit: 10, font: { size: 10 } }
                }
            }
        }
    });
}

// ────────────────────────────────────────────────────────────────
// 8. SCROLL REVEAL ANIMATIONS
// ────────────────────────────────────────────────────────────────
function initScrollReveal() {
    const revealEls = document.querySelectorAll(
        '.stat-card, .team-card, .ref-card, .latar-card, .tujuan-list, .chart-card, .timeline-item, .adv-item, .comp-card'
    );

    const revealObs = new IntersectionObserver((entries) => {
        entries.forEach((entry, i) => {
            if (entry.isIntersecting) {
                setTimeout(() => {
                    entry.target.style.opacity    = '1';
                    entry.target.style.transform  = 'translateY(0)';
                }, (entry.target.dataset.delay || 0));
                revealObs.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });

    revealEls.forEach((el, i) => {
        el.style.opacity   = '0';
        el.style.transform = 'translateY(24px)';
        el.style.transition = `opacity .5s ease ${(i % 4) * 80}ms, transform .5s ease ${(i % 4) * 80}ms`;
        revealObs.observe(el);
    });
}

// ────────────────────────────────────────────────────────────────
// 9. SMOOTH SCROLL for anchor links
// ────────────────────────────────────────────────────────────────
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
        e.preventDefault();
        const target = document.querySelector(anchor.getAttribute('href'));
        if (!target) return;
        const offset = 80;
        const top = target.getBoundingClientRect().top + window.scrollY - offset;
        window.scrollTo({ top, behavior: 'smooth' });
    });
});

// ────────────────────────────────────────────────────────────────
// 10. INITIALISE EVERYTHING
// ────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    initMainMap();
    initCompMap();
    bindLayerControls();
    initCharts();
    initScrollReveal();

    // Open layer panel by default on desktop
    if (window.innerWidth >= 900) {
        setTimeout(() => {
            document.getElementById('layerPanel').classList.add('open');
        }, 600);
    }
});
