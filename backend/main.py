from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import yfinance as yf

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def normalize_symbol(symbol: str) -> str:
    symbol = symbol.upper().strip()
    if "." not in symbol:
        symbol += ".NS"
    return symbol


def get_stock_name(stock, symbol: str) -> str:
    try:
        info = stock.info
        return info.get("longName") or info.get("shortName") or symbol
    except Exception:
        return symbol


def get_current_and_prev_close(stock):
    current_price = None
    prev_close = None

    try:
        hist = stock.history(period="5d", interval="1d", auto_adjust=False)
        if not hist.empty:
            current_price = round(float(hist["Close"].iloc[-1]), 2)
            if len(hist) >= 2:
                prev_close = round(float(hist["Close"].iloc[-2]), 2)
    except Exception:
        pass

    try:
        if current_price is None or prev_close is None:
            info = stock.info
            if current_price is None:
                current_price = info.get("currentPrice")
            if prev_close is None:
                prev_close = info.get("previousClose")
    except Exception:
        pass

    return current_price, prev_close


def get_history_by_timeframe(stock, timeframe: str):
    try:
        if timeframe == "intraday":
            hist = stock.history(period="5d", interval="15m", auto_adjust=False)
        elif timeframe == "long":
            hist = stock.history(period="1y", interval="1d", auto_adjust=False)
        else:
            hist = stock.history(period="3mo", interval="1d", auto_adjust=False)

        if hist.empty:
            hist = stock.history(period="6mo", interval="1d", auto_adjust=False)

        if hist.empty:
            hist = stock.history(period="1y", interval="1d", auto_adjust=False)

        return hist
    except Exception:
        return yf.Ticker("RELIANCE.NS").history(period="1mo", interval="1d", auto_adjust=False)[:0]


def calculate_rsi(hist, period: int = 14):
    close_delta = hist["Close"].diff()

    gain = close_delta.where(close_delta > 0, 0.0)
    loss = -close_delta.where(close_delta < 0, 0.0)

    avg_gain = gain.rolling(window=period).mean()
    avg_loss = loss.rolling(window=period).mean()

    rs = avg_gain / avg_loss
    rsi = 100 - (100 / (1 + rs))

    return rsi


def get_rsi_status(rsi_value: float) -> str:
    if rsi_value >= 70:
        return "Overbought"
    elif rsi_value <= 30:
        return "Oversold"
    else:
        return "Neutral"


def build_analysis(symbol: str, timeframe: str = "short"):
    symbol = normalize_symbol(symbol)
    stock = yf.Ticker(symbol)

    name = get_stock_name(stock, symbol)
    current_price, _ = get_current_and_prev_close(stock)
    hist = get_history_by_timeframe(stock, timeframe)

    if hist.empty:
        return {
            "error": "Historical data not available",
            "symbol": symbol,
            "name": name
        }

    hist = hist.copy()
    hist["MA20"] = hist["Close"].rolling(20).mean()
    hist["RSI"] = calculate_rsi(hist)

    latest_close = round(float(hist["Close"].iloc[-1]), 2)

    ma20_raw = hist["MA20"].iloc[-1]
    ma20 = round(float(ma20_raw), 2) if ma20_raw == ma20_raw else latest_close

    rsi_raw = hist["RSI"].iloc[-1]
    rsi = round(float(rsi_raw), 2) if rsi_raw == rsi_raw else 50.0
    rsi_status = get_rsi_status(rsi)

    lookback = min(20, len(hist))
    support = round(float(hist["Low"].tail(lookback).min()), 2)
    resistance = round(float(hist["High"].tail(lookback).max()), 2)

    if latest_close > ma20:
        trend = "Bullish"
        signal = "Buy on dips"
    elif latest_close < ma20:
        trend = "Bearish"
        signal = "Sell on rise"
    else:
        trend = "Sideways"
        signal = "Wait"

    entry = latest_close
    stop_loss = round(support * 0.99, 2)
    target = round(resistance * 1.01, 2)

    if trend == "Bullish":
        explanation = (
            f"{name} is showing a bullish trend because the latest close is above the 20-period moving average. "
            f"Support is near {support} and resistance is near {resistance}. "
            f"RSI is {rsi}, which indicates {rsi_status.lower()} momentum. "
            f"If price holds above support, buy-on-dips may be considered."
        )
    elif trend == "Bearish":
        explanation = (
            f"{name} is showing a bearish trend because the latest close is below the 20-period moving average. "
            f"Support is near {support} and resistance is near {resistance}. "
            f"RSI is {rsi}, which indicates {rsi_status.lower()} momentum. "
            f"Selling on rises or waiting for confirmation may be safer."
        )
    else:
        explanation = (
            f"{name} is moving sideways at the moment. "
            f"Support is near {support} and resistance is near {resistance}. "
            f"RSI is {rsi}, which indicates {rsi_status.lower()} momentum. "
            f"Waiting for breakout or breakdown could offer better clarity."
        )

    chart_hist = hist.tail(30)
    chart_dates = []
    for idx in chart_hist.index:
        try:
            chart_dates.append(str(idx.date()))
        except Exception:
            chart_dates.append(str(idx))

    chart_prices = [round(float(price), 2) for price in chart_hist["Close"].tolist()]

    return {
        "symbol": symbol,
        "name": name,
        "timeframe": timeframe,
        "current_price": current_price if current_price is not None else latest_close,
        "latest_close": latest_close,
        "ma20": ma20,
        "rsi": rsi,
        "rsi_status": rsi_status,
        "support": support,
        "resistance": resistance,
        "trend": trend,
        "signal": signal,
        "entry": entry,
        "stop_loss": stop_loss,
        "target": target,
        "disclaimer": "Educational analysis only. This is not financial advice.",
        "explanation": explanation,
        "chart_dates": chart_dates,
        "chart_prices": chart_prices
    }


@app.get("/")
def home():
    return {"message": "Stock AI Backend Running"}


@app.get("/analyze/{symbol}")
def analyze_stock(symbol: str, timeframe: str = "short"):
    return build_analysis(symbol, timeframe)


@app.get("/market-movers")
def market_movers():
    symbols = [
        "RELIANCE.NS",
        "TCS.NS",
        "INFY.NS",
        "HDFCBANK.NS",
        "ICICIBANK.NS",
        "SBIN.NS",
        "LT.NS",
        "ITC.NS"
    ]

    movers = []

    for symbol in symbols:
        try:
            stock = yf.Ticker(symbol)
            name = get_stock_name(stock, symbol)
            price, prev = get_current_and_prev_close(stock)

            if price is not None and prev is not None and prev != 0:
                change = round(((price - prev) / prev) * 100, 2)
                movers.append({
                    "symbol": symbol,
                    "name": name,
                    "price": round(float(price), 2),
                    "change": change
                })
        except Exception:
            continue

    if not movers:
        return {
            "gainers": [],
            "losers": [],
            "snapshot": [],
            "message": "No live market data available right now."
        }

    gainers = sorted(movers, key=lambda x: x["change"], reverse=True)[:3]
    losers = sorted(movers, key=lambda x: x["change"])[:3]

    snapshot = []

    if len(gainers) > 0:
        snapshot.append({
            "label": "Top Gainer",
            "symbol": gainers[0]["symbol"],
            "name": gainers[0]["name"],
            "price": gainers[0]["price"],
            "change": gainers[0]["change"]
        })

    if len(gainers) > 1:
        snapshot.append({
            "label": "Second Gainer",
            "symbol": gainers[1]["symbol"],
            "name": gainers[1]["name"],
            "price": gainers[1]["price"],
            "change": gainers[1]["change"]
        })

    if len(losers) > 0:
        snapshot.append({
            "label": "Top Loser",
            "symbol": losers[0]["symbol"],
            "name": losers[0]["name"],
            "price": losers[0]["price"],
            "change": losers[0]["change"]
        })

    return {
        "gainers": gainers,
        "losers": losers,
        "snapshot": snapshot
    }


@app.get("/news/{symbol}")
def stock_news(symbol: str):
    symbol = normalize_symbol(symbol)

    try:
        ticker = yf.Ticker(symbol)
        news = ticker.news

        output = []
        for item in news[:5]:
            output.append({
                "title": item.get("title", "No title"),
                "link": item.get("link", "#")
            })

        return {"news": output}
    except Exception:
        return {"news": []}


@app.get("/chat")
def stock_chat(message: str):
    text = message.strip().upper()

    timeframe = "short"
    if "INTRADAY" in text:
        timeframe = "intraday"
    elif "LONG" in text or "LONGTERM" in text or "LONG TERM" in text:
        timeframe = "long"
    elif "SHORT" in text or "SHORTTERM" in text or "SHORT TERM" in text:
        timeframe = "short"

    words = text.replace(",", " ").split()
    symbol = None

    for word in words:
        clean_word = word.strip()
        if clean_word.endswith(".NS"):
            symbol = clean_word
            break
        if clean_word.isalpha() and len(clean_word) >= 2:
            symbol = clean_word + ".NS"
            break

    if symbol is None:
        return {
            "reply": "Please mention a valid NSE stock symbol like RELIANCE, TCS, INFY or HDFCBANK."
        }

    analysis = build_analysis(symbol, timeframe)

    if analysis.get("error"):
        return {
            "reply": f"I could not fetch data for {symbol}. Please check the stock symbol and try again."
        }

    reply = (
        f"{analysis['name']} looks {analysis['trend'].lower()} on the {analysis['timeframe']} timeframe. "
        f"Current price is {analysis['current_price']}. "
        f"RSI is {analysis['rsi']} which is {analysis['rsi_status'].lower()}. "
        f"Support is near {analysis['support']} and resistance is near {analysis['resistance']}. "
        f"Signal: {analysis['signal']}. "
        f"Suggested entry is around {analysis['entry']}, stop loss near {analysis['stop_loss']}, "
        f"and target near {analysis['target']}. "
        f"{analysis['disclaimer']}"
    )

    return {"reply": reply}