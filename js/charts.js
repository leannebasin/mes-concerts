// Gestion des graphiques, statistiques détaillées (Compagnons, Villes, Guests) (Chart.js)

class StatsChartsManager {
  constructor() {
    this.chartInstances = {};
    this.currentYear = 'Global';
    this.artistMode = 'both'; // 'both' | 'main' | 'guests'
    this.filteredEvents = [];
    this.controlsInitialized = false;
  }

  // Palette de couleurs harmonieuse pour thème sombre iOS
  getColors() {
    return [
      '#8b5cf6', // Violet
      '#ec4899', // Rose
      '#3b82f6', // Bleu
      '#10b981', // Émeraude
      '#f59e0b', // Ambre
      '#06b6d4', // Cyan
      '#f97316', // Orange
      '#a855f7', // Pourpre
      '#14b8a6', // Turquoise
      '#6366f1', // Indigo
      '#84cc16', // Lime
      '#e11d48'  // Rouge rubis
    ];
  }

  initControls() {
    if (this.controlsInitialized) return;
    this.controlsInitialized = true;

    // Sélecteur 3 modes pour les artistes (Principaux + Guests, Principaux, Guests)
    const switchEl = document.getElementById('stats-artist-mode-switch');
    if (switchEl) {
      switchEl.querySelectorAll('.seg-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-artist-mode') || 'both';
          this.artistMode = mode;
          switchEl.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b === btn));
          this.renderTopArtists(this.filteredEvents);
        });
      });
    }

    // Clic sur KPI Villes pour défiler vers la carte Villes
    const kpiCities = document.getElementById('kpi-card-cities');
    if (kpiCities) {
      kpiCities.addEventListener('click', () => {
        document.getElementById('stats-cities-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    // Fermeture du modal de détail statistiques
    const detailModal = document.getElementById('modal-stats-detail');
    const closeBtn = document.getElementById('btn-close-stats-detail');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.closeDetailModal());
    }
    if (detailModal) {
      detailModal.addEventListener('click', (e) => {
        if (e.target === detailModal) this.closeDetailModal();
      });
    }
  }

  render(period = 'Global') {
    this.initControls();
    this.currentYear = period;

    const allEvents = window.dataManager.getAll();
    const filtered = period === 'Global'
      ? allEvents
      : allEvents.filter(e => (e.annee === period || (e.date && e.date.startsWith(period))));

    this.filteredEvents = filtered;

    // 1. Mise à jour des cartes KPI
    this.updateKPIs(filtered);

    // 2. Mise à jour / création des graphiques
    this.renderTopArtists(filtered);
    this.renderEventTypes(filtered);
    this.renderPlacements(filtered);
    this.renderBudgetBreakdown(filtered);
    this.renderMerchItems(filtered);
    this.renderCompanions(filtered);
    this.renderCities(filtered);
  }

  splitList(val) {
    if (!val) return [];
    return val
      .toString()
      .split(',')
      .map(s => s.trim())
      .filter(s => s && s.toLowerCase() !== 'nan' && s.toLowerCase() !== 'none');
  }

  // Agrège des libellés insensiblement à la casse tout en conservant le plus joli libellé d'affichage
  aggregateItems(items) {
    const map = new Map();
    items.forEach(raw => {
      const clean = raw.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { label: clean, count: 0 });
      } else {
        const existing = map.get(key);
        // Préférer la version avec majuscule si existante était minuscule
        if (existing.label[0] === existing.label[0].toLowerCase() && clean[0] !== clean[0].toLowerCase()) {
          existing.label = clean;
        }
      }
      map.get(key).count += 1;
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));
  }

  updateKPIs(events) {
    const totalEvents = events.length;
    let totalSpent = 0;
    const cities = new Set();

    events.forEach(e => {
      totalSpent += (e.cout_total || 0);
      if (e.ville && e.ville.trim()) {
        cities.add(e.ville.trim().toLowerCase());
      }
    });

    const avgSpent = totalEvents > 0 ? (totalSpent / totalEvents) : 0;

    const elTotal = document.getElementById('kpi-total-events');
    const elSpent = document.getElementById('kpi-total-spent');
    const elAvg = document.getElementById('kpi-avg-spent');
    const elCities = document.getElementById('kpi-cities');

    if (elTotal) elTotal.textContent = totalEvents;
    if (elSpent) elSpent.textContent = this.formatEuro(totalSpent);
    if (elAvg) elAvg.textContent = this.formatEuro(avgSpent);
    if (elCities) elCities.textContent = cities.size;
  }

  destroyChart(id) {
    if (this.chartInstances[id]) {
      this.chartInstances[id].destroy();
      delete this.chartInstances[id];
    }
  }

  // 1. Top Artistes (Principaux + Guests, Principaux, ou Guests)
  renderTopArtists(events) {
    const canvas = document.getElementById('chart-top-artists');
    if (!canvas) return;
    this.destroyChart('top-artists');

    const rawOccurrences = [];
    events.forEach(e => {
      const mainArtists = this.splitList(e.artistes);
      const guestArtists = this.splitList(e.guests);

      if (this.artistMode === 'main') {
        mainArtists.forEach(a => rawOccurrences.push(a));
      } else if (this.artistMode === 'guests') {
        guestArtists.forEach(a => rawOccurrences.push(a));
      } else {
        // Principaux + Guests (dédupliqués sur un même événement)
        const seenInEvent = new Map();
        [...mainArtists, ...guestArtists].forEach(a => {
          const k = a.toLowerCase();
          if (!seenInEvent.has(k)) seenInEvent.set(k, a);
        });
        seenInEvent.forEach(a => rawOccurrences.push(a));
      }
    });

    const aggregated = this.aggregateItems(rawOccurrences);
    const uniqueBadge = document.getElementById('stats-artists-unique-count');
    if (uniqueBadge) {
      uniqueBadge.textContent = `${aggregated.length} unique${aggregated.length > 1 ? 's' : ''}`;
    }

    const top = aggregated.slice(0, 10);
    const labels = top.length > 0 ? top.map(i => i.label) : ['Aucune donnée'];
    const data = top.length > 0 ? top.map(i => i.count) : [0];
    const barColor = this.artistMode === 'guests' ? '#ec4899' : (this.artistMode === 'both' ? '#a855f7' : '#8b5cf6');

    const ctx = canvas.getContext('2d');
    this.chartInstances['top-artists'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'Nombre de fois',
          data: data,
          backgroundColor: barColor,
          borderRadius: 6,
          borderSkipped: false
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        onHover: (event, elements) => {
          if (event?.native?.target) {
            event.native.target.style.cursor = (elements.length > 0 && top.length > 0) ? 'pointer' : 'default';
          }
        },
        onClick: (event, elements) => {
          if (elements.length > 0 && top.length > 0) {
            const idx = elements[0].index;
            if (top[idx]) this.openArtistDetail(top[idx].label);
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1e1b2e',
            titleColor: '#fff',
            bodyColor: '#e2e8f0',
            borderColor: '#3b2d54',
            borderWidth: 1,
            callbacks: {
              label: (ctx) => ` ${ctx.raw} concert${ctx.raw > 1 ? 's' : ''}`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: '#94a3b8', stepSize: 1 },
            grid: { color: 'rgba(255, 255, 255, 0.06)' }
          },
          y: {
            ticks: { color: '#e2e8f0', font: { size: 12, weight: '500' } },
            grid: { display: false }
          }
        }
      }
    });
  }

  // 2. Types d'événements
  renderEventTypes(events) {
    const canvas = document.getElementById('chart-event-types');
    if (!canvas) return;
    this.destroyChart('event-types');

    const aggregated = this.aggregateItems(events.map(e => (e.type || 'Concert').trim()));
    const labels = aggregated.map(i => i.label);
    const data = aggregated.map(i => i.count);

    const ctx = canvas.getContext('2d');
    this.chartInstances['event-types'] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: data,
          backgroundColor: this.getColors().slice(0, labels.length),
          borderWidth: 2,
          borderColor: '#12121a'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#e2e8f0', boxWidth: 12, padding: 12, font: { size: 11 } }
          },
          tooltip: {
            backgroundColor: '#1e1b2e',
            borderColor: '#3b2d54',
            borderWidth: 1
          }
        },
        cutout: '58%'
      }
    });
  }

  // 3. Placements
  renderPlacements(events) {
    const canvas = document.getElementById('chart-placements');
    if (!canvas) return;
    this.destroyChart('placements');

    const aggregated = this.aggregateItems(events.map(e => (e.placement || 'Autre').trim()));
    const labels = aggregated.map(i => i.label);
    const data = aggregated.map(i => i.count);

    const ctx = canvas.getContext('2d');
    this.chartInstances['placements'] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: data,
          backgroundColor: this.getColors().slice(3, 3 + labels.length),
          borderWidth: 2,
          borderColor: '#12121a'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#e2e8f0', boxWidth: 12, padding: 12, font: { size: 11 } }
          },
          tooltip: {
            backgroundColor: '#1e1b2e',
            borderColor: '#3b2d54',
            borderWidth: 1
          }
        },
        cutout: '58%'
      }
    });
  }

  // 4. Répartition du Budget Réel
  renderBudgetBreakdown(events) {
    const canvas = document.getElementById('chart-budget');
    if (!canvas) return;
    this.destroyChart('budget');

    let billets = 0;
    let transport = 0;
    let logement = 0;
    let merch = 0;

    events.forEach(e => {
      if (e.billet_paye === 'Oui' && !e.prix_billet_inconnu && e.prix_billet) {
        billets += Number(e.prix_billet);
      }
      if (!e.transport_inconnu && e.transport) {
        transport += Number(e.transport);
      }
      if (!e.logement_inconnu && e.logement) {
        logement += Number(e.logement);
      }
      if (!e.merch_inconnu && e.merch) {
        merch += Number(e.merch);
      }
    });

    const categories = ['Billets (payés)', 'Transport', 'Logement', 'Merch'];
    const data = [
      Math.round(billets * 100) / 100,
      Math.round(transport * 100) / 100,
      Math.round(logement * 100) / 100,
      Math.round(merch * 100) / 100
    ];

    const ctx = canvas.getContext('2d');
    this.chartInstances['budget'] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: categories,
        datasets: [{
          data: data,
          backgroundColor: ['#8b5cf6', '#3b82f6', '#10b981', '#ec4899'],
          borderWidth: 2,
          borderColor: '#12121a'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#e2e8f0', boxWidth: 12, padding: 12, font: { size: 11 } }
          },
          tooltip: {
            backgroundColor: '#1e1b2e',
            borderColor: '#3b2d54',
            borderWidth: 1,
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${this.formatEuro(ctx.raw)}`
            }
          }
        },
        cutout: '58%'
      }
    });
  }

  // 5. Articles Merch
  renderMerchItems(events) {
    const canvas = document.getElementById('chart-merch-items');
    if (!canvas) return;
    this.destroyChart('merch-items');

    const raw = [];
    events.forEach(e => {
      raw.push(...this.splitList(e.articles_merch));
    });

    const sorted = this.aggregateItems(raw).slice(0, 8);
    const labels = sorted.map(i => i.label);
    const data = sorted.map(i => i.count);

    const ctx = canvas.getContext('2d');
    this.chartInstances['merch-items'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels.length > 0 ? labels : ['Aucun merch'],
        datasets: [{
          label: 'Quantité',
          data: labels.length > 0 ? data : [0],
          backgroundColor: '#ec4899',
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1e1b2e',
            borderColor: '#3b2d54',
            borderWidth: 1
          }
        },
        scales: {
          x: {
            ticks: { color: '#94a3b8', stepSize: 1 },
            grid: { color: 'rgba(255, 255, 255, 0.06)' }
          },
          y: {
            ticks: { color: '#e2e8f0', font: { size: 12 } },
            grid: { display: false }
          }
        }
      }
    });
  }

  // 6. Compagnons de concert (Graphique + Chips cliquables pour voir le détail)
  renderCompanions(events) {
    const canvas = document.getElementById('chart-companions');
    const chipsContainer = document.getElementById('stats-companions-chips');
    if (!canvas) return;
    this.destroyChart('companions');

    const raw = [];
    events.forEach(e => {
      raw.push(...this.splitList(e.accompagnateurs));
    });

    const allCompanions = this.aggregateItems(raw);
    const top = allCompanions.slice(0, 8);
    const labels = top.map(i => i.label);
    const data = top.map(i => i.count);

    const ctx = canvas.getContext('2d');
    this.chartInstances['companions'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels.length > 0 ? labels : ['Aucun'],
        datasets: [{
          label: 'Concerts partagés',
          data: labels.length > 0 ? data : [0],
          backgroundColor: '#06b6d4',
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        onHover: (event, elements) => {
          if (event?.native?.target) {
            event.native.target.style.cursor = (elements.length > 0 && top.length > 0) ? 'pointer' : 'default';
          }
        },
        onClick: (event, elements) => {
          if (elements.length > 0 && top.length > 0) {
            const idx = elements[0].index;
            if (top[idx]) this.openCompanionDetail(top[idx].label);
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1e1b2e',
            borderColor: '#3b2d54',
            borderWidth: 1,
            callbacks: {
              label: (ctx) => ` ${ctx.raw} concert${ctx.raw > 1 ? 's' : ''} (touchez pour détailler)`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: '#94a3b8', stepSize: 1 },
            grid: { color: 'rgba(255, 255, 255, 0.06)' }
          },
          y: {
            ticks: { color: '#e2e8f0', font: { size: 12 } },
            grid: { display: false }
          }
        }
      }
    });

    if (chipsContainer) {
      if (allCompanions.length === 0) {
        chipsContainer.innerHTML = '<span class="stats-chips-empty">Aucun compagnon renseigné sur cette période.</span>';
      } else {
        chipsContainer.innerHTML = allCompanions.map(item => `
          <button type="button" class="stats-clickable-chip companion" data-companion="${this.escape(item.label)}">
            <span>👤 ${this.escape(item.label)}</span>
            <span class="chip-badge-num">${item.count}</span>
          </button>
        `).join('');

        chipsContainer.querySelectorAll('[data-companion]').forEach(btn => {
          btn.addEventListener('click', () => {
            this.openCompanionDetail(btn.getAttribute('data-companion'));
          });
        });
      }
    }
  }

  // 7. Villes visitées (Graphique + Chips cliquables pour voir le détail)
  renderCities(events) {
    const canvas = document.getElementById('chart-cities');
    const chipsContainer = document.getElementById('stats-cities-chips');
    if (!canvas) return;
    this.destroyChart('cities');

    const raw = [];
    events.forEach(e => {
      if (e.ville && e.ville.trim()) {
        raw.push(e.ville.trim());
      }
    });

    const allCities = this.aggregateItems(raw);
    const top = allCities.slice(0, 8);
    const labels = top.map(i => i.label);
    const data = top.map(i => i.count);

    const ctx = canvas.getContext('2d');
    this.chartInstances['cities'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels.length > 0 ? labels : ['Aucune ville'],
        datasets: [{
          label: 'Concerts',
          data: labels.length > 0 ? data : [0],
          backgroundColor: '#10b981',
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        onHover: (event, elements) => {
          if (event?.native?.target) {
            event.native.target.style.cursor = (elements.length > 0 && top.length > 0) ? 'pointer' : 'default';
          }
        },
        onClick: (event, elements) => {
          if (elements.length > 0 && top.length > 0) {
            const idx = elements[0].index;
            if (top[idx]) this.openCityDetail(top[idx].label);
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1e1b2e',
            borderColor: '#3b2d54',
            borderWidth: 1,
            callbacks: {
              label: (ctx) => ` ${ctx.raw} concert${ctx.raw > 1 ? 's' : ''} (touchez pour détailler)`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: '#94a3b8', stepSize: 1 },
            grid: { color: 'rgba(255, 255, 255, 0.06)' }
          },
          y: {
            ticks: { color: '#e2e8f0', font: { size: 12 } },
            grid: { display: false }
          }
        }
      }
    });

    if (chipsContainer) {
      if (allCities.length === 0) {
        chipsContainer.innerHTML = '<span class="stats-chips-empty">Aucune ville renseignée sur cette période.</span>';
      } else {
        chipsContainer.innerHTML = allCities.map(item => `
          <button type="button" class="stats-clickable-chip city" data-city="${this.escape(item.label)}">
            <span>📍 ${this.escape(item.label)}</span>
            <span class="chip-badge-num">${item.count}</span>
          </button>
        `).join('');

        chipsContainer.querySelectorAll('[data-city]').forEach(btn => {
          btn.addEventListener('click', () => {
            this.openCityDetail(btn.getAttribute('data-city'));
          });
        });
      }
    }
  }

  // =========================================================================
  // MODALS DE DÉTAIL : COMPAGNON / VILLE / ARTISTE
  // =========================================================================
  openCompanionDetail(companionName) {
    if (!companionName) return;
    const targetLower = companionName.trim().toLowerCase();
    const matched = this.filteredEvents.filter(e =>
      this.splitList(e.accompagnateurs).some(acc => acc.toLowerCase() === targetLower)
    );

    const periodLabel = this.currentYear === 'Global' ? 'Tout l\'historique' : `Année ${this.currentYear}`;
    const totalSpent = matched.reduce((sum, e) => sum + (e.cout_total || 0), 0);

    // Artistes vus ensemble (principaux + guests identifiés)
    const mainArtists = this.aggregateItems(matched.flatMap(e => this.splitList(e.artistes)));
    const guestArtists = this.aggregateItems(matched.flatMap(e => this.splitList(e.guests)));
    const types = this.aggregateItems(matched.map(e => (e.type || 'Concert').trim()));
    const placements = this.aggregateItems(matched.map(e => (e.placement || 'Autre').trim()));
    const cities = this.aggregateItems(matched.map(e => (e.ville || '').trim()).filter(Boolean));
    const venues = this.aggregateItems(matched.map(e => (e.lieu || '').trim()).filter(Boolean));

    const bodyHtml = `
      <div class="detail-kpi-row">
        <div class="detail-kpi-box">
          <span class="detail-kpi-val">${matched.length}</span>
          <span class="detail-kpi-lbl">Concert${matched.length > 1 ? 's' : ''}</span>
        </div>
        <div class="detail-kpi-box">
          <span class="detail-kpi-val">${mainArtists.length + guestArtists.length}</span>
          <span class="detail-kpi-lbl">Artistes & Guests</span>
        </div>
        <div class="detail-kpi-box">
          <span class="detail-kpi-val">${this.formatEuro(totalSpent)}</span>
          <span class="detail-kpi-lbl">Dépenses persos</span>
        </div>
      </div>

      ${this.renderDetailBarSection('🎪 Types d\'événements', types, matched.length, '#8b5cf6')}
      ${this.renderDetailBarSection('💺 Placements', placements, matched.length, '#10b981')}

      <div class="detail-section">
        <h4 class="detail-section-title">🎤 Artistes vus avec ${this.escape(companionName)}</h4>
        <div class="detail-tags-wrap">
          ${mainArtists.map(a => `<span class="detail-tag primary">${this.escape(a.label)}${a.count > 1 ? ` <b>×${a.count}</b>` : ''}</span>`).join('')}
          ${guestArtists.map(g => `<span class="detail-tag guest">${this.escape(g.label)} <small>(guest)</small>${g.count > 1 ? ` <b>×${g.count}</b>` : ''}</span>`).join('')}
          ${(mainArtists.length === 0 && guestArtists.length === 0) ? '<span class="detail-empty-txt">Aucun artiste renseigné</span>' : ''}
        </div>
      </div>

      ${cities.length > 0 ? `
        <div class="detail-section">
          <h4 class="detail-section-title">🏙️ Villes & Salles fréquentées ensemble</h4>
          <div class="detail-tags-wrap">
            ${cities.map(c => `<button type="button" class="stats-clickable-chip city" data-jump-city="${this.escape(c.label)}">📍 ${this.escape(c.label)} <span class="chip-badge-num">${c.count}</span></button>`).join('')}
            ${venues.map(v => `<span class="detail-tag neutral">🏟️ ${this.escape(v.label)}${v.count > 1 ? ` <b>×${v.count}</b>` : ''}</span>`).join('')}
          </div>
        </div>
      ` : ''}

      ${this.renderDetailConcertsList('📋 Concerts partagés', matched)}
    `;

    this.showDetailModal(
      `👥 ${companionName}`,
      `${periodLabel} • ${matched.length} concert${matched.length > 1 ? 's' : ''} ensemble`,
      bodyHtml
    );

    // Permettre de sauter vers une ville cliquée
    document.querySelectorAll('[data-jump-city]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.openCityDetail(btn.getAttribute('data-jump-city'));
      });
    });
  }

  openCityDetail(cityName) {
    if (!cityName) return;
    const targetLower = cityName.trim().toLowerCase();
    const matched = this.filteredEvents.filter(e =>
      e.ville && e.ville.trim().toLowerCase() === targetLower
    );

    const periodLabel = this.currentYear === 'Global' ? 'Tout l\'historique' : `Année ${this.currentYear}`;

    // Calcul complet des prix dans cette ville
    let totalSpent = 0;
    let billets = 0;
    let transport = 0;
    let logement = 0;
    let merch = 0;

    matched.forEach(e => {
      totalSpent += (e.cout_total || 0);
      if (e.billet_paye === 'Oui' && !e.prix_billet_inconnu && e.prix_billet) billets += Number(e.prix_billet);
      if (!e.transport_inconnu && e.transport) transport += Number(e.transport);
      if (!e.logement_inconnu && e.logement) logement += Number(e.logement);
      if (!e.merch_inconnu && e.merch) merch += Number(e.merch);
    });
    const avgSpent = matched.length > 0 ? totalSpent / matched.length : 0;

    const mainArtists = this.aggregateItems(matched.flatMap(e => this.splitList(e.artistes)));
    const guestArtists = this.aggregateItems(matched.flatMap(e => this.splitList(e.guests)));
    const types = this.aggregateItems(matched.map(e => (e.type || 'Concert').trim()));
    const placements = this.aggregateItems(matched.map(e => (e.placement || 'Autre').trim()));
    const venues = this.aggregateItems(matched.map(e => (e.lieu || 'Lieu non précisé').trim()));
    const companions = this.aggregateItems(matched.flatMap(e => this.splitList(e.accompagnateurs)));

    const bodyHtml = `
      <div class="detail-kpi-row">
        <div class="detail-kpi-box">
          <span class="detail-kpi-val">${matched.length}</span>
          <span class="detail-kpi-lbl">Concert${matched.length > 1 ? 's' : ''}</span>
        </div>
        <div class="detail-kpi-box">
          <span class="detail-kpi-val">${this.formatEuro(totalSpent)}</span>
          <span class="detail-kpi-lbl">Prix total</span>
        </div>
        <div class="detail-kpi-box">
          <span class="detail-kpi-val">${this.formatEuro(avgSpent)}</span>
          <span class="detail-kpi-lbl">Moy. / concert</span>
        </div>
      </div>

      <div class="detail-section">
        <h4 class="detail-section-title">💸 Détail des prix à ${this.escape(cityName)}</h4>
        <div class="detail-budget-grid">
          <div class="detail-budget-item"><span>🎫 Billets</span><strong>${this.formatEuro(billets)}</strong></div>
          <div class="detail-budget-item"><span>🚆 Transport</span><strong>${this.formatEuro(transport)}</strong></div>
          <div class="detail-budget-item"><span>🏨 Logement</span><strong>${this.formatEuro(logement)}</strong></div>
          <div class="detail-budget-item"><span>🛍️ Merch</span><strong>${this.formatEuro(merch)}</strong></div>
        </div>
      </div>

      ${this.renderDetailBarSection('🏟️ Salles / Lieux', venues, matched.length, '#3b82f6')}
      ${this.renderDetailBarSection('🎪 Types d\'événements', types, matched.length, '#8b5cf6')}
      ${this.renderDetailBarSection('💺 Placements', placements, matched.length, '#10b981')}

      <div class="detail-section">
        <h4 class="detail-section-title">🎤 Artistes & Guests vus à ${this.escape(cityName)}</h4>
        <div class="detail-tags-wrap">
          ${mainArtists.map(a => `<span class="detail-tag primary">${this.escape(a.label)}${a.count > 1 ? ` <b>×${a.count}</b>` : ''}</span>`).join('')}
          ${guestArtists.map(g => `<span class="detail-tag guest">${this.escape(g.label)} <small>(guest)</small>${g.count > 1 ? ` <b>×${g.count}</b>` : ''}</span>`).join('')}
          ${(mainArtists.length === 0 && guestArtists.length === 0) ? '<span class="detail-empty-txt">Aucun artiste renseigné</span>' : ''}
        </div>
      </div>

      <div class="detail-section">
        <h4 class="detail-section-title">👥 Compagnons à ${this.escape(cityName)}</h4>
        <div class="detail-tags-wrap">
          ${companions.length > 0
            ? companions.map(c => `<button type="button" class="stats-clickable-chip companion" data-jump-companion="${this.escape(c.label)}">👤 ${this.escape(c.label)} <span class="chip-badge-num">${c.count}</span></button>`).join('')
            : '<span class="detail-empty-txt">Aucun compagnon renseigné (solo)</span>'}
        </div>
      </div>

      ${this.renderDetailConcertsList(`📋 Concerts à ${this.escape(cityName)}`, matched)}
    `;

    this.showDetailModal(
      `🏙️ ${cityName}`,
      `${periodLabel} • ${matched.length} concert${matched.length > 1 ? 's' : ''}`,
      bodyHtml
    );

    // Permettre de sauter vers un compagnon cliqué
    document.querySelectorAll('[data-jump-companion]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.openCompanionDetail(btn.getAttribute('data-jump-companion'));
      });
    });
  }

  openArtistDetail(artistName) {
    if (!artistName) return;
    const targetLower = artistName.trim().toLowerCase();
    const matched = this.filteredEvents.filter(e => {
      const inMain = this.splitList(e.artistes).some(a => a.toLowerCase() === targetLower);
      const inGuests = this.splitList(e.guests).some(g => g.toLowerCase() === targetLower);
      return inMain || inGuests;
    });

    const periodLabel = this.currentYear === 'Global' ? 'Tout l\'historique' : `Année ${this.currentYear}`;
    const mainCount = matched.filter(e => this.splitList(e.artistes).some(a => a.toLowerCase() === targetLower)).length;
    const guestCount = matched.filter(e => this.splitList(e.guests).some(g => g.toLowerCase() === targetLower)).length;
    const cities = this.aggregateItems(matched.map(e => (e.ville || '').trim()).filter(Boolean));
    const companions = this.aggregateItems(matched.flatMap(e => this.splitList(e.accompagnateurs)));

    const bodyHtml = `
      <div class="detail-kpi-row">
        <div class="detail-kpi-box">
          <span class="detail-kpi-val">${matched.length}</span>
          <span class="detail-kpi-lbl">Total vu(s)</span>
        </div>
        <div class="detail-kpi-box">
          <span class="detail-kpi-val">${mainCount}</span>
          <span class="detail-kpi-lbl">Artiste principal</span>
        </div>
        <div class="detail-kpi-box">
          <span class="detail-kpi-val">${guestCount}</span>
          <span class="detail-kpi-lbl">En Guest</span>
        </div>
      </div>

      ${cities.length > 0 ? `
        <div class="detail-section">
          <h4 class="detail-section-title">🏙️ Villes</h4>
          <div class="detail-tags-wrap">
            ${cities.map(c => `<button type="button" class="stats-clickable-chip city" data-jump-city="${this.escape(c.label)}">📍 ${this.escape(c.label)} <span class="chip-badge-num">${c.count}</span></button>`).join('')}
          </div>
        </div>
      ` : ''}

      ${companions.length > 0 ? `
        <div class="detail-section">
          <h4 class="detail-section-title">👥 Avec qui</h4>
          <div class="detail-tags-wrap">
            ${companions.map(c => `<button type="button" class="stats-clickable-chip companion" data-jump-companion="${this.escape(c.label)}">👤 ${this.escape(c.label)} <span class="chip-badge-num">${c.count}</span></button>`).join('')}
          </div>
        </div>
      ` : ''}

      ${this.renderDetailConcertsList('📋 Dates & Événements', matched)}
    `;

    this.showDetailModal(
      `🎤 ${artistName}`,
      `${periodLabel} • ${matched.length} apparition${matched.length > 1 ? 's' : ''}`,
      bodyHtml
    );

    document.querySelectorAll('[data-jump-city]').forEach(btn => {
      btn.addEventListener('click', () => this.openCityDetail(btn.getAttribute('data-jump-city')));
    });
    document.querySelectorAll('[data-jump-companion]').forEach(btn => {
      btn.addEventListener('click', () => this.openCompanionDetail(btn.getAttribute('data-jump-companion')));
    });
  }

  renderDetailBarSection(title, items, total, color) {
    if (!items || items.length === 0) return '';
    return `
      <div class="detail-section">
        <h4 class="detail-section-title">${title}</h4>
        <div class="detail-bars-list">
          ${items.map(item => {
            const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
            return `
              <div class="detail-bar-row">
                <div class="detail-bar-label-row">
                  <span>${this.escape(item.label)}</span>
                  <span class="detail-bar-count">${item.count} (${pct}%)</span>
                </div>
                <div class="detail-bar-track">
                  <div class="detail-bar-fill" style="width: ${pct}%; background: ${color};"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  renderDetailConcertsList(title, concerts) {
    const sorted = [...concerts].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return `
      <div class="detail-section">
        <h4 class="detail-section-title">${title} (${sorted.length})</h4>
        <div class="detail-concerts-list">
          ${sorted.map(c => {
            const loc = [c.lieu, c.ville].filter(Boolean).join(', ');
            const cost = this.formatEuro(c.cout_total || 0);
            return `
              <div class="detail-concert-row" data-detail-concert-id="${c.id}">
                <div class="detail-concert-top">
                  <strong>${this.escape(c.artistes || c.nom_evenement || 'Concert')}</strong>
                  <span class="detail-concert-cost">${cost}</span>
                </div>
                <div class="detail-concert-meta">
                  📅 ${this.formatDate(c.date)} • ${this.escape(c.type || 'Concert')} • ${this.escape(c.placement || 'Fosse')}
                  ${loc ? `<br>📍 ${this.escape(loc)}` : ''}
                  ${c.guests ? `<br>✨ Guests : ${this.escape(c.guests)}` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  showDetailModal(title, subtitle, bodyHtml) {
    const modal = document.getElementById('modal-stats-detail');
    const titleEl = document.getElementById('stats-detail-title');
    const subEl = document.getElementById('stats-detail-subtitle');
    const bodyEl = document.getElementById('stats-detail-body');

    if (!modal || !bodyEl) return;
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = subtitle;
    bodyEl.innerHTML = bodyHtml;
    bodyEl.scrollTop = 0;

    // Clic sur un concert dans le détail pour l'ouvrir en modification
    bodyEl.querySelectorAll('[data-detail-concert-id]').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-detail-concert-id');
        if (id && window.app) {
          this.closeDetailModal();
          window.app.openEditModal(id);
        }
      });
    });

    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  closeDetailModal() {
    const modal = document.getElementById('modal-stats-detail');
    if (modal) modal.classList.add('hidden');
    document.body.style.overflow = '';
  }

  formatEuro(val) {
    return (Number(val) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }

  formatDate(dateStr) {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
      }
    } catch (e) {}
    return dateStr;
  }

  escape(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}

window.statsManager = new StatsChartsManager();
