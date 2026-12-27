<div align="center">

# ⚡ Modbus Emulator

**Interactive Neo-Brutalism Modbus TCP PLC Hardware Emulator & Real-Time Socket Workbench**

Emulate **Mitsubishi FX5U-32MR/ES** and **Haiwell AC10-S0R** PLCs with a real Node.js TCP socket server (`FC01`–`FC06`, `FC15`, `FC16`), live WebSocket telemetry, SQLite persistence, and a draggable 2D hardware canvas.

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=000000" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?style=for-the-badge&logo=typescript&logoColor=FFFFFF" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8.3-646CFF?style=for-the-badge&logo=vite&logoColor=FFFFFF" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=FFFFFF" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Fluent_UI-v9-0078D4?style=for-the-badge&logo=microsoft&logoColor=FFFFFF" alt="Fluent UI" />
</p>

<p>
  <img src="https://img.shields.io/badge/Express-4.21-000000?style=for-the-badge&logo=express&logoColor=FFFFFF" alt="Express" />
  <img src="https://img.shields.io/badge/WebSocket-ws-99E885?style=for-the-badge&logoColor=000000" alt="WebSocket" />
  <img src="https://img.shields.io/badge/SQLite-better--sqlite3-003B57?style=for-the-badge&logo=sqlite&logoColor=FFFFFF" alt="SQLite" />
  <img src="https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?style=for-the-badge&logo=drizzle&logoColor=000000" alt="Drizzle ORM" />
  <img src="https://img.shields.io/badge/Modbus_TCP-FC01--FC16-F7CB46?style=for-the-badge&logoColor=000000" alt="Modbus TCP" />
  <img src="https://img.shields.io/badge/UI_Style-Neo--Brutalism-FE90E8?style=for-the-badge&logoColor=000000" alt="Neo-Brutalism UI" />
</p>

</div>

---

## Screenshots

### Live 2D PLC Hardware Emulation

| Mitsubishi FX5U-32MR/ES (Horizontal + DIN Rail) | Haiwell AC10-S0R (Vertical + Horizontal RJ45) |
| :---: | :---: |
| ![Mitsubishi FX5U-32MR/ES Live Emulator](docs/fx5u-emulator.png) | ![Haiwell AC10-S0R Live Emulator](docs/haiwell-emulator.png) |

### Register Management, Networking & Diagnostics

| Pin & Register Configurator | Network & TCP Socket Settings (+ Live Probe) |
| :---: | :---: |
| ![Pin & Register Configurator](docs/register-configurator.png) | ![Network & TCP Socket Settings](docs/network-settings.png) |

| Register Inspector & Dummy Data Simulator | Raw Modbus TCP Frame Log Terminal |
| :---: | :---: |
| ![Register Inspector Popover](docs/register-inspector.png) | ![Raw Modbus TCP Frame Log](docs/frame-log-terminal.png) |

---

## Highlights

- **Real Modbus TCP Server (`net`)** — Native MBAP frame parsing with TCP fragmentation buffering, supporting `FC01`, `FC02`, `FC03`, `FC04`, `FC05`, `FC06`, `FC15`, and `FC16` plus standard exception responses (`0x01`, `0x02`, `0x03`, `0x04`).
- **Dual Interactive 2D PLC Units** — Pixel-aligned **Mitsubishi FX5U-32MR/ES** (`X0`–`X17`, `Y0`–`Y17` staggered terminal strips) and **Haiwell AC10-S0R** (`X0`–`X7`, `Y0`–`Y7` vertical screw clamps + horizontal RJ45 jack).
- **Rearrangeable Canvas & Orthogonal Wires** — Pan & zoom (`50%–250%`) with 4-corner **Fit to Page**, click any terminal pin to spawn/toggle its label overlay, drag any label badge freely, and drag or flip 90° orthogonal wire bends (`localStorage` persisted per PLC).
- **Live Telemetry & Raw Frame Stream** — Real-time WebSocket push (`/ws`) for connected master IPs, Rx/Tx counters, latency, LED state changes, and raw hex MBAP frame logs.
- **Built-In Signal Simulator** — Per-register dummy data generator supporting `STATIC`, `SINE`, `RANDOM`, `INCREMENT`, and `PULSE` modes.
- **Loopback Socket Probe** — Send real Modbus TCP requests straight from the Network modal or Terminal bar to validate register reads/writes end-to-end.

---

## Project Structure

```text
.
├── docs/                          # README screenshots & documentation assets
│   ├── fx5u-emulator.png
│   ├── haiwell-emulator.png
│   ├── register-configurator.png
│   ├── network-settings.png
│   ├── register-inspector.png
│   └── frame-log-terminal.png
├── public/
│   ├── favicon.svg                # Neo-Brutalism smiley-gear app favicon
│   └── assets/
│       └── plc/                   # Tracked PLC & RJ45 hardware visuals
│           ├── haiwell-ac10-s0r.png
│           ├── mitsubishi-fx5u-32mr.png
│           └── rj45-ethernet-cable.png
├── server/
│   ├── modbusServer.ts            # Native Node.js Modbus TCP (MBAP) server & probe
│   └── simulator.ts               # Background register simulation engine
├── shared/
│   └── types.ts                   # Shared TypeScript contracts (API, WS, domain)
├── src/
│   ├── components/
│   │   ├── BottomStatusBar.tsx    # Live bind IP, Rx/Tx counter, WS indicator
│   │   ├── Header.tsx             # Brand header, PLC switcher, server controls
│   │   ├── InspectorPopover.tsx   # Quick register value & simulator editor
│   │   ├── NetworkModal.tsx       # Bind IP, port, Unit ID & live TCP probe modal
│   │   ├── PlcStage.tsx           # Pan/zoom 2D canvas, pins, draggable badges & wires
│   │   ├── RegisterDrawer.tsx     # Full CRUD pin/register configurator drawer
│   │   ├── TelemetryStrip.tsx     # Docked KPI & pinned live register chips
│   │   └── TerminalLogDrawer.tsx  # Slide-up raw MBAP hex frame log viewer
│   ├── db/
│   │   ├── drizzle.config.ts      # Drizzle Kit configuration
│   │   ├── index.ts               # better-sqlite3 connection (WAL mode + auto-DDL)
│   │   ├── schema.ts              # SQLite table definitions
│   │   └── seed.ts                # Default PLC profiles, config & register banks
│   ├── hooks/
│   │   └── useModbusSocket.ts     # REST actions + auto-reconnecting WebSocket state
│   ├── utils/
│   │   └── format.ts              # Display formatting & host helpers
│   ├── App.tsx                    # Root workspace shell
│   ├── index.css                  # Tailwind v4 + Neo-Brutalism design tokens
│   ├── main.tsx                   # React 19 entrypoint
│   └── theme.ts                   # Fluent UI v9 theme customization
├── .env.example                   # Environment variable template
├── .gitignore                     # Excludes node_modules, dist, env, local assets
├── index.html                     # HTML entry & Google Fonts
├── metadata.json                  # App metadata
├── package.json                   # Scripts & dependencies
├── server.ts                      # Express HTTP API, WebSocket hub & Vite middleware
├── tsconfig.json                  # TypeScript configuration
└── vite.config.ts                 # Vite bundler configuration
```

---

## Application System Architecture

```mermaid
flowchart LR
  subgraph Masters["External Modbus TCP Masters"]
    M1["SCADA / HMI / ModScan / Python pymodbus"]
  end

  subgraph Backend["Node.js Single-Process Server (server.ts)"]
    direction TB
    TCP["Native Modbus TCP Server\n(server/modbusServer.ts)\nnet.createServer · MBAP FC01–FC16"]
    SIM["Dummy Data Simulator\n(server/simulator.ts)\nSINE · RANDOM · INCREMENT · PULSE"]
    API["Express REST API\n/api/state · /api/registers\n/api/server/* · /api/modbus/probe"]
    WS["WebSocket Hub (/ws)\nReal-time delta & log broadcast"]
    DB[("SQLite (WAL Mode)\ndata/modbus-emulator.db\nDrizzle ORM")]

    TCP <--> DB
    SIM <--> DB
    API <--> DB
    TCP --> WS
    SIM --> WS
    API --> WS
  end

  subgraph Frontend["Browser Client (React 19 + Vite)"]
    UI["Neo-Brutalism 2D Canvas (PlcStage)\nDraggable Labels · 90° Orthogonal Wires\nPin Callouts · Pan & Zoom · Fit to Page"]
    DRAWERS["Register Drawer · Network Modal\nInspector Popover · Frame Log Terminal"]
    HOOK["useModbusSocket Hook"]
    HOOK <--> UI
    HOOK <--> DRAWERS
  end

  M1 <-->|"TCP :5020 (or :502)"| TCP
  API <-->|"HTTP / JSON"| HOOK
  WS -->|"Live Events"| HOOK
```

### Key Data Flows

1. **External Master Write/Read**: A Modbus TCP client sends an MBAP frame to `bindIp:port` (default `0.0.0.0:5020`). `modbusServer.ts` parses the frame, reads/writes the active PLC register bank in memory & SQLite, sends back the MBAP response, records the transaction log, and broadcasts `registers:delta` + `log:added` over `/ws`.
2. **UI Pin / Label Interaction**: Clicking an unpinned terminal pin immediately enables `callout: true` via `PUT /api/registers/:id` (with optimistic UI update). Dragging badges or wire segments updates coordinates in real time and persists layouts per PLC in `localStorage`.
3. **Simulation Loop**: Enabled registers tick on their configured `simIntervalMs` inside `server/simulator.ts`, updating both the live Modbus socket memory map and connected browser clients simultaneously.

---

## Tech Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Frontend Framework** | React `19.0`, TypeScript `7.0`, Vite `8.3` | Modular SPA architecture & fast bundling |
| **UI & Styling** | `@fluentui/react-components` `9.75`, Tailwind CSS `4.3`, `lucide-react` | Neo-Brutalism customized components & icons |
| **Typography** | Archivo Black, DM Sans, IBM Plex Mono | Display headings, UI body & tabular hex/numeric telemetry |
| **Backend Server** | Node.js, Express `4.21`, `tsx` | REST API, Vite dev middleware & production static serving |
| **Real-Time Transport** | WebSocket (`ws` `8.23`) | Sub-second streaming of register deltas, status & raw frames |
| **Industrial Protocol** | Node.js `net` (custom MBAP engine) | Full Modbus TCP server (`FC01–FC06`, `FC15`, `FC16`) & probe |
| **Database & ORM** | SQLite (`better-sqlite3` `13.2`), Drizzle ORM `0.45` | Persistent PLC profiles, network config, registers & logs |

---

## How to Build

### Prerequisites

- **Node.js** `20+` (or `22 LTS` recommended)
- **npm** `10+` (or `bun`)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment (Optional)

Copy `.env.example` to `.env` if you want to customize runtime variables:

```bash
cp .env.example .env
```

> **Tip:** The Modbus TCP bind IP, port (default `5020`), and Unit ID (`1`) are stored in SQLite and configurable directly from the **Network & TCP Socket Settings** modal in the UI.

### 3. Run in Development

```bash
npm run dev
```

This starts the Express server, mounts Vite in dev mode on **`http://localhost:3000`**, initializes and seeds `data/modbus-emulator.db` automatically, and binds the Modbus TCP listener on **`0.0.0.0:5020`**.

### 4. Type-Check & Build for Production

```bash
npm run lint    # Runs tsc --noEmit
npm run build   # Builds frontend bundle into dist/
```

Optional schema push via Drizzle Kit:

```bash
npm run db:push
```

### 5. Start Production Build

```bash
NODE_ENV=production npm start
```

---

## How to Deploy

### Option A: Single-Process Node.js Host (VPS / Railway / Render / Fly.io)

1. Provision a Node.js 22 runtime with a **persistent volume** mounted at `/app/data` (for `modbus-emulator.db`).
2. Expose **two ports** if external Modbus TCP masters need access:
   - **`3000`** (HTTP / WebSocket UI — typically behind TLS reverse proxy)
   - **`5020`** (Raw TCP Modbus socket — or `502` when running with root/`CAP_NET_BIND_SERVICE`)
3. Run:
   ```bash
   npm ci
   npm run build
   NODE_ENV=production npm start
   ```

### Option B: Docker

```dockerfile
FROM node:22-slim

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3000 5020
VOLUME ["/app/data"]

CMD ["npm", "start"]
```

```bash
docker build -t modbus-emulator .
docker run -d \
  -p 3000:3000 \
  -p 5020:5020 \
  -v modbus_data:/app/data \
  --name modbus-emulator \
  modbus-emulator
```

> **Privileged Port `502` on Linux:** Non-root processes cannot bind ports below `1024`. Either keep default port **`5020`**, map `-p 502:5020` in Docker, or grant capability:
> ```bash
> sudo setcap 'cap_net_bind_service=+ep' "$(which node)"
> ```

---

## Git Hygiene Note

Runtime PLC and Ethernet cable visuals are committed under `public/assets/plc/` so the app works immediately after cloning. Temporary upload staging under `public/assets/aistudio/` stays in `.gitignore`; if it was previously pushed to your remote, untrack it with:

```bash
git rm -r --cached public/assets/aistudio
git commit -m "chore: stop tracking public/assets/aistudio"
git push
```

---

<div align="center">
  Built for industrial automation testing, SCADA prototyping, and Modbus TCP debugging.
</div>
