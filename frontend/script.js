const API_BASE = "http://127.0.0.1:8000";
let stockChart = null;

function normalizeSymbol(symbol) {
  let clean = symbol.trim().toUpperCase();
  if (!clean) return "";
  if (!clean.includes(".")) clean += ".NS";
  return clean;
}

function toggleDarkMode() {
  document.body.classList.toggle("dark");
}

function saveRecentSearch(symbol) {
  let searches = JSON.parse(localStorage.getItem("recentSearches")) || [];
  searches = searches.filter((item) => item !== symbol);
  searches.unshift(symbol);
  searches = searches.slice(0, 6);
  localStorage.setItem("recentSearches", JSON.stringify(searches));
  renderRecentSearches();
}

function renderRecentSearches() {
  const container = document.getElementById("recent-searches");
  const searches = JSON.parse(localStorage.getItem("recentSearches")) || [];

  if (!searches.length) {
    container.innerHTML = `<p class="muted">No recent searches yet.</p>`;
    return;
  }

  container.innerHTML = searches
    .map((symbol) => `<div class="chip" onclick="fillAndAnalyze('${symbol}')">${symbol}</div>`)
    .join("");
}

function fillAndAnalyze(symbol) {
  document.getElementById("symbol").value = symbol;
  analyzeStock();
}

function addWatch() {
  const raw = document.getElementById("symbol").value;
  const symbol = normalizeSymbol(raw);

  if (!symbol) {
    alert("Please enter a stock symbol first.");
    return;
  }

  let watchlist = JSON.parse(localStorage.getItem("watchlist")) || [];
  watchlist = watchlist.filter((item) => item !== symbol);
  watchlist.unshift(symbol);
  watchlist = watchlist.slice(0, 10);

  localStorage.setItem("watchlist", JSON.stringify(watchlist));
  renderWatchlist();
}

function removeWatch(symbol) {
  let watchlist = JSON.parse(localStorage.getItem("watchlist")) || [];
  watchlist = watchlist.filter((item) => item !== symbol);
  localStorage.setItem("watchlist", JSON.stringify(watchlist));
  renderWatchlist();
}

function renderWatchlist() {
  const container = document.getElementById("watchlist");
  const watchlist = JSON.parse(localStorage.getItem("watchlist")) || [];

  if (!watchlist.length) {
    container.innerHTML = `<p class="muted">No stocks in watchlist.</p>`;
    return;
  }

  container.innerHTML = watchlist
    .map(
      (symbol) => `
        <div class="watch-row">
          <strong>${symbol}</strong>
          <div class="watch-actions">
            <button class="watch-mini-btn secondary-btn" onclick="fillAndAnalyze('${symbol}')">Analyze</button>
            <button class="watch-mini-btn remove-btn" onclick="removeWatch('${symbol}')">Remove</button>
          </div>
        </div>
      `
    )
    .join("");
}

function getTrendClass(trend) {
  if (trend === "Bullish") return "positive";
  if (trend === "Bearish") return "negative";
  return "warning";
}

function getRsiClass(status) {
  if (status === "Overbought") return "negative";
  if (status === "Oversold") return "positive";
  return "warning";
}

function formatChange(change) {
  const value = Number(change);
  if (isNaN(value)) return "0.00%";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function renderPriceChart(labels, prices, symbol) {
  const canvas = document.getElementById("stockChart");
  const title = document.getElementById("chart-title");

  if (!canvas) return;
  title.textContent = `${symbol} price chart`;

  const ctx = canvas.getContext("2d");

  if (stockChart) {
    stockChart.destroy();
  }

  stockChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: labels,
      datasets: [
        {
          label: `${symbol} Close Price`,
          data: prices,
          borderWidth: 2,
          tension: 0.25,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false
    }
  });
}

async function analyzeStock() {
  const rawSymbol = document.getElementById("symbol").value;
  const timeframe = document.getElementById("timeframe").value;
  const resultBox = document.getElementById("result");

  const symbol = normalizeSymbol(rawSymbol);

  if (!symbol) {
    resultBox.innerHTML = `<p class="negative">Please enter a stock symbol.</p>`;
    return;
  }

  resultBox.innerHTML = `<p class="muted">Loading analysis...</p>`;

  try {
    const response = await fetch(
      `${API_BASE}/analyze/${encodeURIComponent(symbol)}?timeframe=${encodeURIComponent(timeframe)}`
    );
    const data = await response.json();

    if (!response.ok || data.error) {
      resultBox.innerHTML = `
        <div class="analysis-card">
          <p class="negative">Stock data not available. Try RELIANCE, TCS, INFY or HDFCBANK.</p>
        </div>
      `;
      return;
    }

    resultBox.innerHTML = `
      <h2 style="margin:0 0 14px;">${data.name || data.symbol} (${data.symbol})</h2>

      <div class="analysis-grid">
        <div class="analysis-card">
          <h4>Overview</h4>
          <p><strong>Timeframe:</strong> ${data.timeframe}</p>
          <p><strong>Current Price:</strong> ${data.current_price ?? data.latest_close ?? "N/A"}</p>
          <p><strong>Latest Close:</strong> ${data.latest_close ?? "N/A"}</p>
          <p><strong>MA20:</strong> ${data.ma20 ?? "N/A"}</p>
        </div>

        <div class="analysis-card">
          <h4>Levels</h4>
          <p><strong>Support:</strong> ${data.support ?? "N/A"}</p>
          <p><strong>Resistance:</strong> ${data.resistance ?? "N/A"}</p>
          <p><strong>Entry:</strong> ${data.entry ?? "N/A"}</p>
          <p><strong>Stop Loss:</strong> ${data.stop_loss ?? "N/A"}</p>
        </div>

        <div class="analysis-card">
          <h4>Signal</h4>
          <p><strong>Trend:</strong> <span class="${getTrendClass(data.trend)}">${data.trend ?? "N/A"}</span></p>
          <p><strong>Signal:</strong> ${data.signal ?? "N/A"}</p>
          <p><strong>Target:</strong> ${data.target ?? "N/A"}</p>
        </div>

        <div class="analysis-card">
          <h4>RSI Indicator</h4>
          <p><strong>RSI:</strong> ${data.rsi ?? "N/A"}</p>
          <p><strong>Status:</strong> <span class="${getRsiClass(data.rsi_status)}">${data.rsi_status ?? "N/A"}</span></p>
        </div>

        <div class="analysis-card full-span">
          <h4>AI Explanation</h4>
          <p>${data.explanation ?? "No explanation available."}</p>
        </div>
      </div>

      <div class="disclaimer-box">
        <strong>Disclaimer:</strong> ${data.disclaimer ?? "Educational analysis only."}
      </div>
    `;

    saveRecentSearch(data.symbol);
    loadNews(data.symbol);

    if (data.chart_dates && data.chart_prices && data.chart_dates.length > 0) {
      renderPriceChart(data.chart_dates, data.chart_prices, data.symbol);
    }
  } catch (error) {
    resultBox.innerHTML = `<p class="negative">Something went wrong while fetching data.</p>`;
  }
}

async function loadNews(symbol) {
  const newsDiv = document.getElementById("news-list");
  newsDiv.innerHTML = `<p class="muted">Loading news...</p>`;

  try {
    const response = await fetch(`${API_BASE}/news/${encodeURIComponent(symbol)}`);
    const data = await response.json();

    if (!data.news || data.news.length === 0) {
      newsDiv.innerHTML = `<p class="muted">No news found for this stock.</p>`;
      return;
    }

    newsDiv.innerHTML = data.news
      .map(
        (item) => `
          <div class="news-item">
            <a href="${item.link}" target="_blank" rel="noopener noreferrer">${item.title}</a>
          </div>
        `
      )
      .join("");
  } catch (error) {
    newsDiv.innerHTML = `<p class="negative">Failed to load stock news.</p>`;
  }
}

async function loadMarketMovers() {
  const gainers = document.getElementById("gainers-list");
  const losers = document.getElementById("losers-list");
  const snapshot = document.getElementById("indices-list");

  gainers.innerHTML = `<p class="muted">Loading gainers...</p>`;
  losers.innerHTML = `<p class="muted">Loading losers...</p>`;
  snapshot.innerHTML = `<p class="muted">Loading market snapshot...</p>`;

  try {
    const response = await fetch(`${API_BASE}/market-movers`);
    const data = await response.json();

    if (data.message) {
      gainers.innerHTML = `<p class="muted">${data.message}</p>`;
      losers.innerHTML = `<p class="muted">${data.message}</p>`;
      snapshot.innerHTML = `<p class="muted">${data.message}</p>`;
      return;
    }

    if (data.gainers && data.gainers.length > 0) {
      gainers.innerHTML = data.gainers
        .map(
          (item) => `
            <div class="list-card">
              <strong>${item.symbol}</strong>
              <p>Price: ₹${item.price}</p>
              <p class="${Number(item.change) >= 0 ? "positive" : "negative"}">${formatChange(item.change)}</p>
            </div>
          `
        )
        .join("");
    } else {
      gainers.innerHTML = `<p class="muted">No gainers available right now.</p>`;
    }

    if (data.losers && data.losers.length > 0) {
      losers.innerHTML = data.losers
        .map(
          (item) => `
            <div class="list-card">
              <strong>${item.symbol}</strong>
              <p>Price: ₹${item.price}</p>
              <p class="${Number(item.change) >= 0 ? "positive" : "negative"}">${formatChange(item.change)}</p>
            </div>
          `
        )
        .join("");
    } else {
      losers.innerHTML = `<p class="muted">No losers available right now.</p>`;
    }

    if (data.snapshot && data.snapshot.length > 0) {
      snapshot.innerHTML = data.snapshot
        .map(
          (item) => `
            <div class="list-card">
              <strong>${item.label}</strong>
              <p>${item.symbol}</p>
              <p>Price: ₹${item.price}</p>
              <p class="${Number(item.change) >= 0 ? "positive" : "negative"}">${formatChange(item.change)}</p>
            </div>
          `
        )
        .join("");
    } else {
      snapshot.innerHTML = `<p class="muted">No market snapshot available right now.</p>`;
    }
  } catch (error) {
    gainers.innerHTML = `<p class="negative">Could not load gainers.</p>`;
    losers.innerHTML = `<p class="negative">Could not load losers.</p>`;
    snapshot.innerHTML = `<p class="negative">Could not load market snapshot.</p>`;
  }
}

async function sendChatMessage() {
  const input = document.getElementById("chat-input");
  const box = document.getElementById("chat-response");
  const message = input.value.trim();

  if (!message) {
    box.innerHTML = `<p class="negative">Please type a message.</p>`;
    return;
  }

  box.innerHTML = `<p class="muted">Thinking...</p>`;

  try {
    const response = await fetch(`${API_BASE}/chat?message=${encodeURIComponent(message)}`);
    const data = await response.json();
    box.innerHTML = `<p>${data.reply}</p>`;
  } catch (error) {
    box.innerHTML = `<p class="negative">Chatbot is not responding. Check backend.</p>`;
  }
}

document.addEventListener("DOMContentLoaded", function () {
  renderRecentSearches();
  renderWatchlist();
  loadMarketMovers();

  const symbolInput = document.getElementById("symbol");
  const chatInput = document.getElementById("chat-input");

  if (symbolInput) {
    symbolInput.addEventListener("keypress", function (e) {
      if (e.key === "Enter") analyzeStock();
    });
  }

  if (chatInput) {
    chatInput.addEventListener("keypress", function (e) {
      if (e.key === "Enter") sendChatMessage();
    });
  }

  setInterval(loadMarketMovers, 30000);
});