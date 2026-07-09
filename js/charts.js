// ============================================================================
// CHARTS.JS — Thin wrappers around Chart.js. Keeps chart config in one place
// and destroys/recreates instances cleanly so re-renders never leak memory.
// ============================================================================

const Charts = (() => {
  const instances = {};

  function themeColors() {
    const dark = document.body.classList.contains("theme-dark");
    return {
      grid: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)",
      text: dark ? "#9aa7b0" : "#5b6670",
      accent: "#00d68f",
      accent2: "#ffb020",
      accent3: "#ff5c5c",
      accent4: "#5c9dff",
    };
  }

  function kill(id) {
    if (instances[id]) {
      instances[id].destroy();
      delete instances[id];
    }
  }

  function baseOptions(extra) {
    const c = themeColors();
    return Object.assign(
      {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: c.text, font: { family: "'IBM Plex Mono', monospace", size: 11 } } } },
        scales: {
          x: { ticks: { color: c.text, font: { size: 10 } }, grid: { color: c.grid } },
          y: { ticks: { color: c.text, font: { size: 10 } }, grid: { color: c.grid } },
        },
      },
      extra || {}
    );
  }

  function barChart(canvasId, labels, dataset, opts) {
    kill(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    const c = themeColors();
    instances[canvasId] = new Chart(ctx, {
      type: "bar",
      data: { labels, datasets: [{ label: (opts && opts.label) || "Hours", data: dataset, backgroundColor: (opts && opts.colors) || c.accent, borderRadius: 4, barThickness: (opts && opts.thin) ? 10 : 18 }] },
      options: baseOptions({ plugins: { legend: { display: !!(opts && opts.legend) } } }),
    });
  }

  function multiBarChart(canvasId, labels, series) {
    kill(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    instances[canvasId] = new Chart(ctx, {
      type: "bar",
      data: { labels, datasets: series.map((s) => ({ label: s.label, data: s.data, backgroundColor: s.color, borderRadius: 4 })) },
      options: baseOptions({ plugins: { legend: { display: true } } }),
    });
  }

  function lineChart(canvasId, labels, dataset, opts) {
    kill(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    const c = themeColors();
    instances[canvasId] = new Chart(ctx, {
      type: "line",
      data: { labels, datasets: [{ label: (opts && opts.label) || "", data: dataset, borderColor: (opts && opts.color) || c.accent, backgroundColor: "transparent", tension: 0.35, pointRadius: 3 }] },
      options: baseOptions({ plugins: { legend: { display: !!(opts && opts.legend) } } }),
    });
  }

  function multiLineChart(canvasId, labels, series) {
    kill(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    instances[canvasId] = new Chart(ctx, {
      type: "line",
      data: { labels, datasets: series.map((s) => ({ label: s.label, data: s.data, borderColor: s.color, backgroundColor: "transparent", tension: 0.35, pointRadius: 2 })) },
      options: baseOptions({ plugins: { legend: { display: true } } }),
    });
  }

  function pieChart(canvasId, labels, dataset, colors) {
    kill(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    const c = themeColors();
    instances[canvasId] = new Chart(ctx, {
      type: "doughnut",
      data: { labels, datasets: [{ data: dataset, backgroundColor: colors, borderWidth: 2, borderColor: getComputedStyle(document.body).getPropertyValue("--surface") || "#0f1318" }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "right", labels: { color: c.text, font: { size: 10 }, boxWidth: 12 } } } },
    });
  }

  function radarChart(canvasId, labels, series) {
    kill(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    const c = themeColors();
    instances[canvasId] = new Chart(ctx, {
      type: "radar",
      data: { labels, datasets: series.map((s) => ({ label: s.label, data: s.data, borderColor: s.color, backgroundColor: s.color + "33", pointBackgroundColor: s.color })) },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: c.text } } },
        scales: { r: { angleLines: { color: c.grid }, grid: { color: c.grid }, pointLabels: { color: c.text, font: { size: 10 } }, ticks: { display: false, backdropColor: "transparent" }, min: 0, max: 100 } },
      },
    });
  }

  function burnChart(canvasId, labels, plannedRemaining, actualRemaining) {
    kill(canvasId);
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    const c = themeColors();
    instances[canvasId] = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          { label: "Ideal burn-down", data: plannedRemaining, borderColor: c.text, borderDash: [4, 4], pointRadius: 0, tension: 0 },
          { label: "Actual remaining", data: actualRemaining, borderColor: c.accent3, backgroundColor: c.accent3 + "22", fill: true, tension: 0.25, pointRadius: 2 },
        ],
      },
      options: baseOptions({ plugins: { legend: { display: true } } }),
    });
  }

  return { barChart, multiBarChart, lineChart, multiLineChart, pieChart, radarChart, burnChart, kill, themeColors };
})();
