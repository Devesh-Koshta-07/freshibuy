"""
FRESHIBY Admin Prediction Dashboard
Streamlit app with 4 tabs: Demand Forecast, Sales Trends, Churn Risk, Inventory Restock.

Run with: streamlit run dashboard/app.py
"""

import streamlit as st
import plotly.express as px
import plotly.graph_objects as go
import pandas as pd
import requests
import os
from dotenv import load_dotenv

load_dotenv()

ML_SERVICE_URL = os.getenv("ML_SERVICE_URL", "http://localhost:8000")

st.set_page_config(
    page_title="FRESHIBY Admin — AI Predictions",
    page_icon="🔮",
    layout="wide",
    initial_sidebar_state="collapsed",
)

# ─── Custom Styling ───
st.markdown(
    """
    <style>
    .stApp { background: #0f0f23; }
    .main .block-container { padding-top: 2rem; max-width: 1400px; }
    h1, h2, h3 { color: #e2e8f0 !important; }
    .stMetric { background: #1a1a2e; border-radius: 12px; padding: 16px; border: 1px solid rgba(255,255,255,0.08); }
    .stMetric label { color: #94a3b8 !important; }
    .stMetric [data-testid="stMetricValue"] { color: #f8fafc !important; }
    div[data-testid="stTabs"] button { color: #94a3b8 !important; font-weight: 600; }
    div[data-testid="stTabs"] button[aria-selected="true"] { color: #f97316 !important; border-bottom-color: #f97316 !important; }
    </style>
    """,
    unsafe_allow_html=True,
)

# ─── Header ───
st.markdown("# 🔮 FRESHIBY Admin Predictions Dashboard")
st.markdown("*AI-powered business intelligence for your grocery platform*")
st.markdown("---")


def fetch_api(endpoint: str) -> dict:
    """Fetch data from ML service API."""
    try:
        resp = requests.get(f"{ML_SERVICE_URL}{endpoint}", timeout=15)
        if resp.status_code == 200:
            return resp.json()
        return {"error": f"API returned {resp.status_code}"}
    except requests.ConnectionError:
        return {"error": "Cannot connect to ML service. Is it running on port 8000?"}
    except Exception as e:
        return {"error": str(e)}


# ─── Tabs ───
tab1, tab2, tab3, tab4 = st.tabs(
    ["📊 Demand Forecast", "📈 Sales Trends", "⚠️ Churn Risk", "📦 Inventory Restock"]
)

# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# Tab 1: Demand Forecast
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
with tab1:
    st.subheader("📊 Product Demand Forecast")
    days = st.selectbox("Forecast period", [7, 14, 30], index=0, key="demand_days")

    data = fetch_api(f"/admin/demand-forecast?days={days}")

    if "error" in data:
        st.error(data["error"])
    else:
        predictions = data.get("predictions", [])
        if predictions and not predictions[0].get("note"):
            df = pd.DataFrame(predictions)

            fig = go.Figure()
            fig.add_trace(
                go.Bar(
                    x=df["product_name"],
                    y=df["predicted_demand"],
                    marker_color="#f97316",
                    name="Predicted Demand",
                    error_y=dict(
                        type="data",
                        symmetric=False,
                        array=(df["confidence_upper"] - df["predicted_demand"]).tolist(),
                        arrayminus=(df["predicted_demand"] - df["confidence_lower"]).tolist(),
                        color="#fb923c",
                    ),
                )
            )
            fig.update_layout(
                template="plotly_dark",
                paper_bgcolor="#1a1a2e",
                plot_bgcolor="#1a1a2e",
                title=f"Top 20 Products by Predicted Demand ({days} days)",
                xaxis_title="Product",
                yaxis_title="Predicted Units",
                xaxis_tickangle=-45,
                height=500,
            )
            st.plotly_chart(fig, use_container_width=True)

            col1, col2, col3 = st.columns(3)
            col1.metric("🏆 Highest Demand", df.iloc[0]["product_name"], f"{df.iloc[0]['predicted_demand']:.0f} units")
            col2.metric("📦 Products Analyzed", len(predictions))
            col3.metric("📅 Forecast Period", f"{days} days")
        else:
            st.info("📊 Not enough order history to generate demand forecasts. Predictions will appear as data accumulates.")

# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# Tab 2: Sales Trends
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
with tab2:
    st.subheader("📈 Sales Trend Prediction")
    trend_days = st.selectbox("Forecast period", [7, 14, 30], index=1, key="trend_days")

    data = fetch_api(f"/admin/sales-trend?days={trend_days}")

    if "error" in data:
        st.error(data["error"])
    elif data.get("direction") == "unknown":
        st.info("📈 Not enough data for sales trend prediction. Need at least 14 days of order history.")
    else:
        # Summary cards
        col1, col2, col3, col4 = st.columns(4)

        direction_emoji = {"up": "📈", "down": "📉", "stable": "➡️"}.get(data["direction"], "❓")
        col1.metric("Trend Direction", f"{direction_emoji} {data['direction'].title()}")
        col2.metric("Magnitude", f"{data.get('magnitude_percent', 0)}%")
        col3.metric("Recent Daily Avg", f"₹{data.get('recent_daily_avg', 0):,.0f}")
        col4.metric("Forecast Daily Avg", f"₹{data.get('forecast_daily_avg', 0):,.0f}")

        # Forecast chart
        forecast_values = data.get("forecast_values", [])
        if forecast_values:
            fig = go.Figure()
            fig.add_trace(
                go.Scatter(
                    y=forecast_values,
                    mode="lines+markers",
                    name="Forecasted Revenue",
                    line=dict(color="#f97316", width=3),
                    marker=dict(size=6),
                )
            )
            fig.add_hline(
                y=data.get("recent_daily_avg", 0),
                line_dash="dash",
                line_color="#94a3b8",
                annotation_text="Recent Average",
            )
            fig.update_layout(
                template="plotly_dark",
                paper_bgcolor="#1a1a2e",
                plot_bgcolor="#1a1a2e",
                title=f"Revenue Forecast — Next {trend_days} Days",
                xaxis_title="Day",
                yaxis_title="Revenue (₹)",
                height=450,
            )
            st.plotly_chart(fig, use_container_width=True)

        # Weekly summary
        weekly = data.get("weekly_forecast", [])
        if weekly:
            st.markdown("### Weekly Summary")
            wdf = pd.DataFrame(weekly)
            st.dataframe(wdf, use_container_width=True, hide_index=True)

        # Anomalies
        anomalies = data.get("anomalies", [])
        if anomalies:
            st.warning(f"⚠️ {len(anomalies)} anomaly detection(s) in forecast period")

# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# Tab 3: Churn Risk
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
with tab3:
    st.subheader("⚠️ Customer Churn Risk Analysis")

    data = fetch_api("/admin/churn-risk")

    if "error" in data:
        st.error(data["error"])
    else:
        users = data.get("at_risk_users", [])
        if users:
            # Summary metrics
            high_risk = len([u for u in users if u["churn_score"] >= 70])
            medium_risk = len([u for u in users if 40 <= u["churn_score"] < 70])
            low_risk = len([u for u in users if u["churn_score"] < 40])

            col1, col2, col3, col4 = st.columns(4)
            col1.metric("🔴 High Risk", high_risk)
            col2.metric("🟡 Medium Risk", medium_risk)
            col3.metric("🟢 Low Risk", low_risk)
            col4.metric("Total Analyzed", data.get("total_analyzed", 0))

            # Risk distribution chart
            fig = px.histogram(
                pd.DataFrame(users),
                x="churn_score",
                nbins=20,
                color_discrete_sequence=["#f97316"],
                title="Churn Risk Score Distribution",
            )
            fig.update_layout(
                template="plotly_dark",
                paper_bgcolor="#1a1a2e",
                plot_bgcolor="#1a1a2e",
                xaxis_title="Churn Risk Score",
                yaxis_title="Number of Users",
                height=350,
            )
            st.plotly_chart(fig, use_container_width=True)

            # Detailed table
            st.markdown("### Top 50 At-Risk Users")
            df = pd.DataFrame(users[:50])
            display_cols = [c for c in ["user_id", "churn_score", "days_since_last_order", "total_orders", "action"] if c in df.columns]
            st.dataframe(df[display_cols], use_container_width=True, hide_index=True)
        else:
            st.info("⚠️ Not enough user data to generate churn predictions.")

# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# Tab 4: Inventory Restock
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
with tab4:
    st.subheader("📦 Inventory Restock Urgency")

    data = fetch_api("/admin/inventory-restock")

    if "error" in data:
        st.error(data["error"])
    else:
        products = data.get("products", [])
        summary = data.get("summary", {})

        if products:
            # Traffic light summary
            col1, col2, col3 = st.columns(3)
            col1.metric("🔴 Order NOW", summary.get("red", 0))
            col2.metric("🟡 Order This Week", summary.get("amber", 0))
            col3.metric("🟢 Sufficient Stock", summary.get("green", 0))

            # Filter by urgency
            urgency_filter = st.multiselect(
                "Filter by urgency",
                ["red", "amber", "green"],
                default=["red", "amber"],
            )

            filtered = [p for p in products if p["urgency"] in urgency_filter]

            if filtered:
                df = pd.DataFrame(filtered)

                # Color-coded bar chart
                color_map = {"red": "#ef4444", "amber": "#eab308", "green": "#22c55e"}
                fig = go.Figure()

                for urgency_level, color in color_map.items():
                    level_data = df[df["urgency"] == urgency_level]
                    if not level_data.empty:
                        fig.add_trace(
                            go.Bar(
                                x=level_data["product_name"],
                                y=level_data["days_until_stockout"],
                                name=urgency_level.title(),
                                marker_color=color,
                            )
                        )

                fig.update_layout(
                    template="plotly_dark",
                    paper_bgcolor="#1a1a2e",
                    plot_bgcolor="#1a1a2e",
                    title="Days Until Stockout",
                    xaxis_title="Product",
                    yaxis_title="Days",
                    xaxis_tickangle=-45,
                    barmode="group",
                    height=450,
                )
                st.plotly_chart(fig, use_container_width=True)

                # Detailed table
                st.markdown("### Restock Details")
                display_cols = [c for c in ["product_name", "category", "current_stock", "avg_daily_sales", "days_until_stockout", "predicted_stockout_date", "recommended_order_qty", "urgency_label"] if c in df.columns]
                st.dataframe(df[display_cols], use_container_width=True, hide_index=True)
        else:
            st.info("📦 No product inventory data available yet.")

# ─── Sidebar: Retrain button ───
with st.sidebar:
    st.markdown("### 🔧 Admin Controls")
    if st.button("🔄 Retrain All Models", use_container_width=True):
        try:
            resp = requests.post(f"{ML_SERVICE_URL}/retrain", timeout=10)
            if resp.status_code == 200:
                st.success("Model retraining started!")
            else:
                st.error(f"Failed: {resp.status_code}")
        except Exception as e:
            st.error(f"Error: {e}")

    st.markdown("---")
    st.markdown("### 📡 Service Status")
    health = fetch_api("/health")
    if "error" in health:
        st.error("ML Service: Offline")
    else:
        st.success("ML Service: Online")
        models = health.get("models", {})
        for name, status in models.items():
            icon = "✅" if status else "⏳"
            st.markdown(f"{icon} {name.replace('_', ' ').title()}")

        llm = health.get("llm", {})
        st.markdown(f"{'✅' if llm.get('ollama') else '❌'} Ollama LLM")
        st.markdown(f"{'✅' if llm.get('groq') else '❌'} Groq API")
