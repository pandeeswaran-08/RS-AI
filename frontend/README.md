# SpatialBioAI — Frontend Platform (Phase 1)

**SpatialBioAI – Spatially-Aware Multi-Agent RAG for Cellular Neighborhood and Tissue Microenvironment Analysis**

This repository contains the complete **Phase 1 frontend** application with a responsive scientific design system, interactive spatial visualizations, and modular component architecture ready for future API integration.

> **Important:** All datasets, charts, agent indicators, literature records, and report previews in Phase 1 use clearly labeled **illustrative preview data**. No backend server is connected yet, and local dataset file validation runs purely in the browser.

## Pages Included

- **Dashboard** — Research KPIs, quick actions, gene expression & cell population overview, agent status list, recent projects table, and activity timeline.
- **Research Projects** — Grid & table views, search, status filter, sort, Create Project dialog, and Project Details page with 5 tabs (`Overview`, `Datasets`, `Analyses`, `Agent Activity`, `Reports`).
- **Datasets** — Drag-and-drop local file validator (`.h5ad`, `.csv`, `.mtx`, `.tif`, `.tiff`), searchable/sortable dataset table, and metadata detail drawer.
- **Spatial Analysis Workspace** — Interactive gene expression heatmap & distribution histogram, cell population donut & markers, spatial tissue coordinate scatter map, neighborhood co-occurrence enrichment table, and tissue region inspector.
- **AI Agents** — Six-agent workflow pipeline diagram, status cards, agent details panel, execution timeline, preview workflow trigger, and simulated log stream.
- **Literature & RAG** — Sample publication search, retrieved evidence viewer, research questions, and citation references table.
- **Research Reports** — Report list and structured 10-section report preview with PDF export placeholder.
- **Settings & User Profile** — Account settings, appearance & notification toggles, storage overview, and editable researcher profile preview.

## Windows 11 Setup Instructions

1. Ensure **Node.js 20+** and **npm** are installed:
   ```powershell
   node -v
   npm -v
   ```
2. Navigate to the `frontend` directory:
   ```powershell
   cd frontend
   ```
3. Install dependencies:
   ```powershell
   npm install
   ```
4. Start the development server:
   ```powershell
   npm run dev
   ```
   Open the local URL printed in the terminal (default: `http://localhost:5173`).

## Type Check & Production Build

```powershell
# Run strict TypeScript check
npm run typecheck

# Create production bundle in dist/
npm run build

# Preview the production bundle locally
npm run preview
```
