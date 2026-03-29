# Architecture Diagram Instructions for IEEE Paper

## Important Note
The IEEE_Report.tex references `architecture_diagram.png` on line ~121:
```latex
\includegraphics[width=0.48\textwidth]{architecture_diagram.png}
```

## How to Generate the Diagram

### Option 1: Use Mermaid Live Editor
1. Go to https://mermaid.live/
2. Copy the "Complete System Architecture" mermaid code from `system_architecture_diagram.md`
3. Adjust styling and layout as needed
4. Export as PNG (recommended: 1200x800 pixels for IEEE column width)
5. Save as `architecture_diagram.png` in the `/docs` folder

### Option 2: Use Command Line (if mermaid-cli installed)
```bash
npm install -g @mermaid-js/mermaid-cli
mmdc -i system_architecture_diagram.md -o architecture_diagram.png -w 1200 -H 800
```

### Option 3: Use draw.io or similar tool
Recreate the architecture manually with these components:

**Layer 1 - Mobile Application:**
- React Native App (Expo 54.0.25)
- Socket.IO Client (WebSocket)
- Fetch API (HTTP REST)

**Layer 2 - Application Server:**
- Express.js 4.19.2 API Server
- Socket.IO Server (WebSocket)
- MQTT Subscriber (mqtt.js)
- JSON Database (data.json)
- AQI Calculation Engine

**Layer 3 - MQTT Broker:**
- Aedes Broker (v0.51.5)
- TCP Port 1883
- WebSocket Port 8883

**Layer 4 - Hardware Simulation:**
- NodeMCU ESP8266 Simulator
- Software Sensors (MH-Z14, MiCS-4514, LM35, HIH-4030)
- Local AQI Calculator

**Data Flow Arrows:**
- HTTP Path: Simulator → Express → Database → Client (polling)
- MQTT Path: Simulator → Aedes → MQTT Subscriber → Database + WebSocket → Client
- WebSocket Path: WebSocket Server → Client (push updates)

## Diagram Requirements for IEEE Format
- Width: 3.5 inches (single column) or 7 inches (double column)
- Resolution: 300 DPI minimum
- Format: PNG, TIFF, or EPS
- Clear labels and legible text at reduced size
- Color: Use grayscale-friendly colors (publication may be B&W)

## Alternative: Comment out the figure
If you don't want to include the diagram, comment out these lines in IEEE_Report.tex:
```latex
% \begin{figure}[htbp]
% \centerline{\includegraphics[width=0.48\textwidth]{architecture_diagram.png}}
% \caption{System architecture...}
% \label{fig:architecture}
% \end{figure}
```

And update references to remove "Figure 1 illustrates..." text.
