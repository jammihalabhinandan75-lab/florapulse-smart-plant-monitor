# FloraPulse — Smart Plant Monitoring System

A modern, responsive web dashboard and zero-dependency Node.js REST API for monitoring indoor plants in real time. Designed as a polished **Smart Plant Monitoring System** mini project with live telemetry visualization, automated irrigation controls, plant health tracking, and ESP32 hardware integration support.

## Folder Structure

```text
mini project/
├── backend/
│   ├── server.js       # Zero-dependency Node.js HTTP & REST API server
│   └── data.json       # Auto-created JSON persistence store
├── frontend/
│   ├── index.html      # Dashboard UI with 5 interactive views
│   ├── styles.css      # Botanical light/dark responsive theme
│   └── app.js          # Live telemetry, SVG art, Canvas charts & API client
└── README.md
```

## Features

- **Overview Dashboard**: Live Garden Health Index ring, Soil Moisture, Temperature, Air Humidity, and Sunlight (lux) KPI cards with dynamic status badges.
- **Interactive Telemetry Charts**: Smooth 24-hour Canvas area chart with metric tabs (`Moisture`, `Temp`, `Humidity`, `Light`) and hover tooltips, plus a dual-line Moisture vs. Humidity comparison chart.
- **Smart Irrigation Controller**: Switch between **Auto** and **Manual** mode, adjust the moisture auto-water threshold slider, and trigger animated **Water Now** cycles.
- **My Plants Manager**: Track 6 preloaded plants with custom botanical SVG illustrations, search and status filters, plant detail modal, watering button, and **Add / Remove Plant** support.
- **Automation Rules**: Toggleable trigger-action rules and a **New Rule** builder.
- **Demo Scenarios**: Instantly switch between `Normal`, `Dry Spell`, `Heat Wave`, and `Fresh Water` from the top bar to demonstrate alerts and auto-irrigation live during presentations.
- **Analytics & CSV Export**: Daily environmental summary cards, plant health breakdown bars, and one-click CSV export.
- **IoT & REST API Guide**: Live JSON packet preview, REST endpoint docs, and copyable **ESP32 Arduino sketch** for connecting real sensors (Capacitive Soil Moisture, DHT22, LDR, 5V Relay Pump).
- **Light & Dark Greenhouse Theme**: Persisted theme toggle with full mobile responsiveness.

## How to Run

### Option 1: Run Full-Stack (Recommended)
No `npm install` is required! Make sure Node.js is installed, then run:

```powershell
node backend/server.js
```

Open your browser at:
- **Website**: `http://localhost:3000`
- **API State**: `http://localhost:3000/api/state`

### Option 2: Frontend-Only Demo
You can also open `frontend/index.html` directly in a browser. FloraPulse automatically falls back to local simulation with `localStorage` persistence.

## REST API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/state` | Returns full dashboard state (sensors, pump, plants, rules, history, logs) |
| `GET` | `/api/telemetry` | Returns latest sensor and pump status |
| `POST` | `/api/ingest` | Accepts live JSON telemetry from an ESP32/Arduino (`moisture`, `temperature`, `humidity`, `light`, `ph`) |
| `POST` | `/api/pump` | Trigger watering or update `mode` / `threshold` |
| `POST` | `/api/plants` | Add a new plant profile |
| `DELETE` | `/api/plants/:id` | Remove a plant profile |
| `POST` | `/api/rules` | Create a new automation rule |
| `PATCH` | `/api/rules/:id` | Toggle an automation rule on/off |
| `POST` | `/api/reset` | Reset demo data to initial defaults |
