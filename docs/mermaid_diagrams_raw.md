# Instructions for Rendering Mermaid Diagrams

**IMPORTANT**: Copy ONLY the code between the triple backticks (```mermaid and ```) for each diagram below. 
Do NOT copy the markdown headers (##) or the backtick markers themselves.

---

## Diagram 1: Complete System Architecture (COMPACT VERSION)

**Copy from the line AFTER "```mermaid" to the line BEFORE the closing "```"**

```mermaid
flowchart TB
    subgraph Client["Mobile Layer"]
        UI[Dashboard]
        WS_Client[WebSocket Client]
        HTTP_Client[HTTP Client]
        Protocol_Switch[Protocol Selector]
    end

    subgraph Backend["Backend Server"]
        Express[Express API<br/>Port 3000]
        SocketIO[Socket.IO<br/>WebSocket]
        MQTT_Sub[MQTT Subscriber<br/>sensors/#]
        DB[Database]
        AQI_Engine[AQI Calculator]
    end

    subgraph Broker["MQTT Broker"]
        Aedes[Aedes Broker]
        TCP_Port[Port 1883]
        WS_Port[Port 8883]
    end

    subgraph Simulator["NodeMCU Simulator"]
        NodeMCU[ESP8266 Simulator]
        Sensors[5 Sensors<br/>CO₂ CO NO₂<br/>Temp Humidity]
        AQI_Local[Local AQI]
    end

    Sensors --> NodeMCU
    NodeMCU --> AQI_Local

    NodeMCU -->|HTTP POST<br/>548B| Express
    Express --> AQI_Engine
    Express --> DB
    HTTP_Client -->|Poll 5s| Express
    Express --> HTTP_Client
    HTTP_Client --> UI

    NodeMCU -->|MQTT Publish<br/>171B QoS 1| TCP_Port
    TCP_Port --> Aedes
    Aedes --> WS_Port
    WS_Port --> MQTT_Sub
    MQTT_Sub --> DB
    MQTT_Sub --> SocketIO
    
    WS_Client -->|Connect| SocketIO
    SocketIO -->|Push 45-53ms| WS_Client
    WS_Client --> UI

    Protocol_Switch -.-> HTTP_Client
    Protocol_Switch -.-> WS_Client

    classDef clientStyle fill:#e1f5ff,stroke:#01579b,stroke-width:2px
    classDef backendStyle fill:#fff9c4,stroke:#f57f17,stroke-width:2px
    classDef brokerStyle fill:#f3e5f5,stroke:#4a148c,stroke-width:2px
    classDef simStyle fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px

    class UI,WS_Client,HTTP_Client,Protocol_Switch clientStyle
    class Express,SocketIO,MQTT_Sub,DB,AQI_Engine backendStyle
    class Aedes,TCP_Port,WS_Port brokerStyle
    class NodeMCU,Sensors,AQI_Local simStyle
```

---

## Diagram 2: Sequence Diagram (Communication Flow)

```mermaid
sequenceDiagram
    participant S as NodeMCU Simulator
    participant B as MQTT Broker
    participant M as MQTT Subscriber
    participant DB as Database
    participant API as Express API
    participant WS as Socket.IO Server
    participant C as Mobile Client

    Note over S: Sensor Reading Cycle<br/>Every 15 seconds
    S->>S: Read 5 Sensors<br/>(CO₂, CO, NO₂, Temp, RH)
    S->>S: Calculate Local AQI

    rect rgb(240, 230, 255)
        Note over S,C: MQTT Protocol Flow (QoS 1)
        S->>B: PUBLISH sensors/channel123/readings<br/>171 bytes QoS 1
        B->>S: PUBACK
        B->>M: Forward Message
        M->>M: Parse channelId
        M->>DB: Store Reading
        M->>M: Add serverTransmitTime
        M->>WS: Forward to Socket.IO
        WS->>C: newReading Event<br/>{reading, serverTransmitTime}
        C->>C: Calculate Latency<br/>Result: 53ms avg
        C->>C: Update Dashboard UI
    end

    rect rgb(255, 243, 224)
        Note over S,C: HTTP Protocol Flow
        S->>API: POST /api/sensor-data<br/>548 bytes
        API->>API: Calculate AQI
        API->>DB: Store Reading
        API-->>S: 200 OK
        Note over C: Poll every 5s
        C->>API: GET /api/channels/123/data
        API->>DB: Query Latest
        DB-->>API: Return Readings
        API-->>C: JSON Response
        C->>C: Update Dashboard<br/>Latency: 2500ms avg
    end

    rect rgb(227, 242, 253)
        Note over S,C: WebSocket Protocol Flow
        S->>API: POST /api/sensor-data
        API->>API: Calculate AQI
        API->>DB: Store Reading
        API->>API: Add serverTransmitTime
        API->>WS: Trigger WebSocket Emit
        WS->>C: newReading Event
        C->>C: Calculate Latency<br/>Result: 45ms avg
        C->>C: Real-time Update
    end

    rect rgb(255, 235, 238)
        Note over C,WS: Connection Management
        C->>WS: connect() - HTTP Upgrade
        WS-->>C: Connected (180ms)
        C->>WS: join-channel Event
        WS->>WS: socket.join('channel123')
        WS-->>C: ACK
        
        loop Every 30s
            WS->>C: PING
            C-->>WS: PONG
        end
        
        C-xWS: Network Failure
        Note over C: useRef Pattern Prevents<br/>Infinite Reconnect
        C->>C: Exponential backoff
        C->>WS: Reconnect (180ms)
        WS-->>C: Restored
        C->>WS: Re-join channel
    end
```

---

## Diagram 3: Protocol Comparison

```mermaid
graph TB
    subgraph HTTP_Protocol["HTTP Protocol (2500ms latency)"]
        H_Client["Mobile Client"]
        H_Server["Express Server"]
        H_DB["Database"]
        
        H_Client -->|"Poll GET<br/>Every 5s"| H_Server
        H_Server -->|"Query"| H_DB
        H_DB -->|"Records"| H_Server
        H_Server -->|"548 bytes"| H_Client
        
        H_Stats["⚡ Performance:<br/>• Latency: 2500ms<br/>• Bandwidth: 548B<br/>• Reliability: 100%<br/>• Connection: 150ms/req"]
    end

    subgraph WS_Protocol["WebSocket Protocol (45ms latency)"]
        W_Client["Mobile Client"]
        W_Server["Socket.IO Server"]
        W_DB["Database"]
        
        W_Client <-->|"Persistent<br/>180ms initial"| W_Server
        W_Client -->|"join-channel"| W_Server
        W_Server -->|"Query"| W_DB
        W_DB -->|"Data"| W_Server
        W_Server -->|"Push 185 bytes"| W_Client
        
        W_Stats["⚡ Performance:<br/>• Latency: 45ms<br/>• Bandwidth: 185B<br/>• Reliability: 99.2%<br/>• Connection: <0.1ms/msg"]
    end

    subgraph MQTT_Protocol["MQTT Protocol (53ms latency)"]
        M_Publisher["NodeMCU"]
        M_Broker["Aedes Broker"]
        M_Subscriber["Backend Subscriber"]
        M_DB["Database"]
        M_WS["Socket.IO"]
        M_Client["Mobile Client"]
        
        M_Publisher -->|"PUBLISH<br/>171 bytes QoS 1"| M_Broker
        M_Broker -->|"PUBACK"| M_Publisher
        M_Broker -->|"Route"| M_Subscriber
        M_Subscriber -->|"Store"| M_DB
        M_Subscriber -->|"Forward"| M_WS
        M_WS -->|"Push"| M_Client
        
        M_Stats["⚡ Performance:<br/>• QoS 1: 53ms, 100% ⭐<br/>• Bandwidth: 171B<br/>• 69% savings<br/>• Connection: 20-30ms"]
    end

    style HTTP_Protocol fill:#ffebee,stroke:#c62828,stroke-width:3px
    style WS_Protocol fill:#e3f2fd,stroke:#1565c0,stroke-width:3px
    style MQTT_Protocol fill:#f3e5f5,stroke:#6a1b9a,stroke-width:3px
    style H_Stats fill:#ffcdd2
    style W_Stats fill:#bbdefb
    style M_Stats fill:#e1bee7
```

---

## Diagram 4: Hybrid Architecture Topology

```mermaid
graph TB
    subgraph IoT_Devices["IoT Device Layer"]
        D1["Simulator 1<br/>Channel A"]
        D2["Simulator 2<br/>Channel B"]
        D3["Simulator 3<br/>Channel C"]
    end

    subgraph Protocol_Layer["Protocol Selection"]
        HTTP_EP["HTTP Endpoint<br/>548 bytes"]
        MQTT_EP["MQTT Broker<br/>171 bytes"]
    end

    subgraph Backend_Services["Backend Services"]
        API["Express API"]
        MQTT_S["MQTT Subscriber"]
        WS_S["Socket.IO Server"]
        DB_S["Database"]
        AQI_S["AQI Calculator"]
    end

    subgraph Client_Apps["Client Applications"]
        Mobile1["App 1<br/>WebSocket"]
        Mobile2["App 2<br/>HTTP Polling"]
        Mobile3["App 3<br/>WebSocket"]
    end

    D1 -->|"HTTP POST"| HTTP_EP
    D2 -->|"MQTT QoS 1"| MQTT_EP
    D3 -->|"MQTT QoS 1"| MQTT_EP

    HTTP_EP --> API
    MQTT_EP --> MQTT_S

    API --> AQI_S
    API --> DB_S
    MQTT_S --> DB_S
    MQTT_S --> WS_S
    API --> WS_S

    WS_S -->|"Push 45-53ms"| Mobile1
    API -->|"Poll 2500ms"| Mobile2
    WS_S -->|"Push 45-53ms"| Mobile3

    classDef deviceStyle fill:#c8e6c9,stroke:#2e7d32,stroke-width:2px
    classDef protocolStyle fill:#fff9c4,stroke:#f57f17,stroke-width:2px
    classDef backendStyle fill:#e1f5ff,stroke:#01579b,stroke-width:2px
    classDef clientStyle fill:#f3e5f5,stroke:#4a148c,stroke-width:2px

    class D1,D2,D3 deviceStyle
    class HTTP_EP,MQTT_EP protocolStyle
    class API,MQTT_S,WS_S,DB_S,AQI_S backendStyle
    class Mobile1,Mobile2,Mobile3 clientStyle
```

---

## Diagram 5: Performance Metrics

```mermaid
graph LR
    subgraph Metrics["Key Performance Indicators"]
        Latency["Latency (ms)<br/>━━━━━━━━━━<br/>HTTP: 2498<br/>WebSocket: 45<br/>MQTT QoS 0: 39<br/>MQTT QoS 1: 53 ⭐<br/>MQTT QoS 2: 91"]
        
        Bandwidth["Bandwidth (bytes)<br/>━━━━━━━━━━<br/>HTTP: 548<br/>WebSocket: 185<br/>MQTT: 171 ⭐<br/>Savings: 69%"]
        
        Reliability["Reliability (%)<br/>━━━━━━━━━━<br/>HTTP: 100.0<br/>WebSocket: 99.2<br/>MQTT QoS 0: 94.7<br/>MQTT QoS 1: 100.0 ⭐<br/>MQTT QoS 2: 100.0"]
        
        Connection["Connection Overhead<br/>━━━━━━━━━━<br/>HTTP: 150ms/req<br/>WebSocket: 180ms initial<br/>then <0.1ms/msg<br/>MQTT: 20-30ms ⭐"]
    end

    Latency --> Recommendation["🏆 Optimal: MQTT QoS 1<br/>━━━━━━━━━━<br/>✓ 53ms latency<br/>✓ 69% bandwidth savings<br/>✓ 100% reliability<br/>✓ 2.3% duplicates<br/>✓ Low overhead"]
    Bandwidth --> Recommendation
    Reliability --> Recommendation
    Connection --> Recommendation

    style Metrics fill:#e8f5e9,stroke:#2e7d32,stroke-width:3px
    style Latency fill:#fff9c4
    style Bandwidth fill:#e1f5ff
    style Reliability fill:#f3e5f5
    style Connection fill:#ffebee
    style Recommendation fill:#c8e6c9,stroke:#1b5e20,stroke-width:4px
```

---

# How to Use These Diagrams

## Method 1: Mermaid Live Editor (Recommended)
1. Go to https://mermaid.live/
2. Copy ONLY the code starting from `flowchart TB` or `sequenceDiagram` or `graph TB` (the first line after ```mermaid)
3. Copy until the last styling line (before the closing ```)
4. Paste into the editor
5. Export as PNG (1200x800px, 300 DPI for IEEE paper)

## Method 2: VS Code with Mermaid Extension
1. Install "Markdown Preview Mermaid Support" extension
2. Open this file in VS Code
3. Right-click on a diagram → "Preview Mermaid"
4. Right-click preview → "Save as PNG"

## Method 3: Command Line (mermaid-cli)
```bash
# Install mermaid-cli
npm install -g @mermaid-js/mermaid-cli

# Extract each diagram to separate .mmd file, then:
mmdc -i diagram1.mmd -o architecture.png -w 1200 -H 800 -b white
mmdc -i diagram2.mmd -o sequence.png -w 1200 -H 800 -b white
mmdc -i diagram3.mmd -o comparison.png -w 1200 -H 800 -b white
mmdc -i diagram4.mmd -o topology.png -w 1200 -H 800 -b white
mmdc -i diagram5.mmd -o metrics.png -w 1200 -H 800 -b white
```

## For IEEE Paper
- Use Diagram 1 (Complete System Architecture) as main figure
- Export at 300 DPI
- Width: 3.5 inches (single column) or 7 inches (double column)
- Save as `architecture_diagram.png` in docs folder
