from flask import Flask, render_template, jsonify, request
import yfinance as yf
import pandas as pd
from datetime import datetime, timedelta
import json
import time

app = Flask(__name__)

# Smaller popular stocks list to avoid rate limiting
# Users can always add more via custom watchlist
POPULAR_STOCKS = [
    'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA',
    'META', 'TSLA', 'JPM', 'V', 'NFLX'
]

# Extended list users can choose from
ALL_STOCKS = [
    'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA', 'META', 'TSLA', 'BRK.B',
    'JPM', 'V', 'JNJ', 'WMT', 'PG', 'MA', 'HD', 'BAC', 'DIS', 'ADBE',
    'NFLX', 'CRM', 'CSCO', 'PEP', 'KO', 'INTC', 'AMD', 'PYPL', 'NKE',
    'BP', 'HSBC', 'VOD', 'GSK', 'SHEL'
]

def calculate_earnings_volatility(ticker, days_before=5, days_after=5):
    """
    Calculate historical volatility around earnings dates
    """
    try:
        stock = yf.Ticker(ticker)

        # Get earnings dates
        earnings_dates = stock.get_earnings_dates(limit=8)

        if earnings_dates is None or earnings_dates.empty:
            return None

        # Get historical price data
        hist = stock.history(period="2y")

        if hist.empty:
            return None

        volatility_data = []

        # Analyze past earnings
        for date in earnings_dates.index[:4]:  # Last 4 earnings
            try:
                date_only = date.date()
                start_date = date_only - timedelta(days=days_before)
                end_date = date_only + timedelta(days=days_after)

                # Get prices around earnings
                mask = (hist.index.date >= start_date) & (hist.index.date <= end_date)
                period_data = hist.loc[mask]

                if len(period_data) > 1:
                    # Calculate percentage change
                    price_change = ((period_data['Close'].iloc[-1] - period_data['Close'].iloc[0]) /
                                  period_data['Close'].iloc[0] * 100)

                    # Calculate daily volatility (standard deviation of returns)
                    returns = period_data['Close'].pct_change().dropna()
                    volatility = returns.std() * 100

                    volatility_data.append({
                        'date': date_only.isoformat(),
                        'price_change': round(price_change, 2),
                        'volatility': round(volatility, 2)
                    })
            except Exception as e:
                continue

        if volatility_data:
            avg_volatility = sum(d['volatility'] for d in volatility_data) / len(volatility_data)
            avg_price_change = sum(abs(d['price_change']) for d in volatility_data) / len(volatility_data)

            return {
                'avg_volatility': round(avg_volatility, 2),
                'avg_price_change': round(avg_price_change, 2),
                'historical_earnings': volatility_data
            }

        return None
    except Exception as e:
        print(f"Error calculating volatility for {ticker}: {str(e)}")
        return None

def get_upcoming_earnings(tickers, days_ahead=30):
    """
    Get upcoming earnings dates for a list of tickers
    """
    results = []
    today = datetime.now()
    end_date = today + timedelta(days=days_ahead)

    for i, ticker in enumerate(tickers):
        try:
            # Add delay between requests to avoid rate limiting
            if i > 0:
                time.sleep(0.5)  # 500ms delay between stocks

            stock = yf.Ticker(ticker)

            # Get earnings dates
            earnings_dates = stock.get_earnings_dates(limit=10)

            if earnings_dates is not None and not earnings_dates.empty:
                # Find next earnings date
                future_earnings = [d for d in earnings_dates.index if d.date() >= today.date()]

                if future_earnings and future_earnings[0].date() <= end_date.date():
                    next_earnings = future_earnings[0]

                    # Calculate volatility metrics
                    volatility_metrics = calculate_earnings_volatility(ticker)

                    # Get basic info (with error handling)
                    try:
                        info = stock.info
                        company_name = info.get('longName', ticker)
                        current_price = info.get('currentPrice', 'N/A')
                        market_cap = info.get('marketCap', 'N/A')
                    except:
                        company_name = ticker
                        current_price = 'N/A'
                        market_cap = 'N/A'

                    # Determine volatility level
                    volatility_level = 'Unknown'
                    if volatility_metrics:
                        avg_vol = volatility_metrics['avg_volatility']
                        if avg_vol < 2:
                            volatility_level = 'Low'
                        elif avg_vol < 4:
                            volatility_level = 'Medium'
                        else:
                            volatility_level = 'High'

                    results.append({
                        'ticker': ticker,
                        'company_name': company_name,
                        'earnings_date': next_earnings.strftime('%Y-%m-%d'),
                        'days_until': (next_earnings.date() - today.date()).days,
                        'volatility_metrics': volatility_metrics,
                        'volatility_level': volatility_level,
                        'current_price': current_price,
                        'market_cap': market_cap
                    })
        except Exception as e:
            print(f"Error fetching data for {ticker}: {str(e)}")
            continue

    # Sort by earnings date
    results.sort(key=lambda x: x['earnings_date'])

    return results

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/earnings', methods=['POST'])
def get_earnings():
    data = request.json
    tickers = data.get('tickers', POPULAR_STOCKS)
    days_ahead = data.get('days_ahead', 30)

    # Limit to prevent abuse
    if isinstance(tickers, list):
        tickers = tickers[:50]  # Max 50 tickers

    days_ahead = min(days_ahead, 90)  # Max 90 days

    earnings_data = get_upcoming_earnings(tickers, days_ahead)

    return jsonify({
        'success': True,
        'data': earnings_data,
        'count': len(earnings_data)
    })

@app.route('/api/popular-stocks')
def get_popular_stocks():
    return jsonify({
        'success': True,
        'stocks': POPULAR_STOCKS,
        'all_stocks': ALL_STOCKS
    })

if __name__ == '__main__':
    import os
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False)
