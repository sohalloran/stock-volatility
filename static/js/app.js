let popularStocks = [];
let allStocks = [];

// Fetch popular stocks on load
async function loadPopularStocks() {
    try {
        const response = await fetch('/api/popular-stocks');
        const data = await response.json();
        if (data.success) {
            popularStocks = data.stocks;
            allStocks = data.all_stocks || data.stocks;
        }
    } catch (error) {
        console.error('Error loading popular stocks:', error);
    }
}

// Fetch earnings data
async function fetchEarningsData() {
    const mode = document.getElementById('stockMode').value;
    const customTickers = document.getElementById('customTickers').value;
    const daysAhead = parseInt(document.getElementById('daysAhead').value);

    let tickers = [];

    if (mode === 'popular') {
        tickers = popularStocks;
    } else if (mode === 'custom') {
        tickers = customTickers.split(',').map(t => t.trim().toUpperCase()).filter(t => t);
    } else if (mode === 'both') {
        const custom = customTickers.split(',').map(t => t.trim().toUpperCase()).filter(t => t);
        tickers = [...new Set([...popularStocks, ...custom])];
    }

    if (tickers.length === 0) {
        alert('Please select stocks to track');
        return;
    }

    // Show loading
    document.getElementById('loading').style.display = 'block';
    document.getElementById('results').style.display = 'none';

    try {
        const response = await fetch('/api/earnings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                tickers: tickers,
                days_ahead: daysAhead
            })
        });

        const data = await response.json();

        if (data.success) {
            displayResults(data.data, data.using_sample);
        } else {
            alert('Error fetching earnings data');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Error fetching earnings data. Please try again.');
    } finally {
        document.getElementById('loading').style.display = 'none';
    }
}

// Handle stock mode change
document.getElementById('stockMode').addEventListener('change', function() {
    const customGroup = document.getElementById('customTickersGroup');
    const mode = this.value;

    if (mode === 'custom' || mode === 'both') {
        customGroup.style.display = 'block';
    } else {
        customGroup.style.display = 'none';
    }
});

// Button click handler
document.getElementById('fetchBtn').addEventListener('click', fetchEarningsData);

function displayResults(earnings, usingSample = false) {
    const summary = document.getElementById('summary');
    const tableDiv = document.getElementById('earningsTable');
    const results = document.getElementById('results');

    if (earnings.length === 0) {
        tableDiv.innerHTML = '<div class="no-data">No upcoming earnings found for the selected period</div>';
        summary.style.display = 'none';
        results.style.display = 'block';
        return;
    }

    // Calculate summary stats
    let highCount = 0, mediumCount = 0, lowCount = 0;
    earnings.forEach(e => {
        if (e.volatility_level === 'High') highCount++;
        else if (e.volatility_level === 'Medium') mediumCount++;
        else if (e.volatility_level === 'Low') lowCount++;
    });

    document.getElementById('totalEarnings').textContent = earnings.length;
    document.getElementById('highVolCount').textContent = highCount;
    document.getElementById('mediumVolCount').textContent = mediumCount;
    document.getElementById('lowVolCount').textContent = lowCount;

    // Build table
    let html = '<h2>Upcoming Earnings Reports</h2>';

    if (usingSample) {
        html += '<div style="background: #fff3cd; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #ffc107;">';
        html += '<strong>📊 Demo Mode:</strong> Showing sample data due to API limitations. Use "Custom Watchlist" to try fetching live data for specific stocks.';
        html += '</div>';
    }

    html += '<div class="earnings-grid">';

    earnings.forEach(earning => {
        const volClass = earning.volatility_level.toLowerCase();
        const metrics = earning.volatility_metrics;

        html += `
            <div class="earning-card ${volClass}">
                <div class="card-header">
                    <div>
                        <h3>${earning.ticker}</h3>
                        <p class="company-name">${earning.company_name}</p>
                    </div>
                    <span class="volatility-badge ${volClass}">${earning.volatility_level}</span>
                </div>

                <div class="card-body">
                    <div class="info-row">
                        <span class="label">Earnings Date:</span>
                        <span class="value">${formatDate(earning.earnings_date)} (${earning.days_until} days)</span>
                    </div>

                    ${earning.current_price !== 'N/A' ? `
                    <div class="info-row">
                        <span class="label">Current Price:</span>
                        <span class="value">$${earning.current_price.toFixed(2)}</span>
                    </div>
                    ` : ''}

                    ${metrics ? `
                    <div class="metrics-section">
                        <h4>Historical Volatility Metrics</h4>
                        <div class="metrics-grid">
                            <div class="metric">
                                <div class="metric-value">${metrics.avg_volatility}%</div>
                                <div class="metric-label">Avg Daily Volatility</div>
                            </div>
                            <div class="metric">
                                <div class="metric-value">${metrics.avg_price_change}%</div>
                                <div class="metric-label">Avg Price Movement</div>
                            </div>
                        </div>

                        <div class="historical-earnings">
                            <strong>Past Earnings Performance:</strong>
                            ${metrics.historical_earnings.map(h => `
                                <div class="historical-item">
                                    <span>${h.date}</span>
                                    <span class="${h.price_change >= 0 ? 'positive' : 'negative'}">
                                        ${h.price_change >= 0 ? '+' : ''}${h.price_change}%
                                    </span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                    ` : '<p class="no-data-small">Volatility data unavailable</p>'}
                </div>
            </div>
        `;
    });

    html += '</div>';
    tableDiv.innerHTML = html;
    summary.style.display = 'block';
    results.style.display = 'block';
}

function formatDate(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

// Initialize app on page load
async function initializeApp() {
    await loadPopularStocks();
    // Auto-load earnings data for popular stocks
    fetchEarningsData();
}

// Load popular stocks and fetch initial data on page load
initializeApp();
