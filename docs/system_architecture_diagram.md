# System Architecture Diagram - Mermaid Code

## Complete System Architecture (Compact Version)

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

## Detailed Communication Flow Sequence Diagram

```mermaid
sequenceDiagram
    participant S as NodeMCU Simulator<br/>(ESP8266)
    participant B as MQTT Broker<br/>(Aedes 1883)
    participant M as MQTT Subscriber<br/>(Backend)
    participant DB as JSON Database
    participant API as Express API<br/>(Port 3000)
    participant WS as Socket.IO Server<br/>(WebSocket)
    participant C as Mobile Client<br/>(React Native)

    Note over S: Sensor Reading Cycle<br/>Every 15 seconds
    S->>S: Read 5 Sensors<br/>(CO₂, CO, NO₂, Temp, RH)
    S->>S: Calculate Local AQI<br/>EPA Algorithm

    rect rgb(240, 230, 255)
        Note over S,C: MQTT Protocol Flow (QoS 1 - Optimal)
        S->>B: PUBLISH sensors/channel123/readings<br/>Payload: 171 bytes<br/>QoS: 1 (At least once)
        B->>S: PUBACK (Acknowledgment)
        Note over B: Broker Routes to<br/>Wildcard Subscribers
        B->>M: Forward Message<br/>Topic: sensors/channel123/readings
        M->>M: Parse channelId from topic
        M->>DB: Store Reading<br/>Atomic JSON write
        M->>M: Add serverTransmitTime<br/>= Date.now()
        M->>WS: Forward to Socket.IO<br/>io.to('channel123').emit()
        WS->>C: newReading Event<br/>{reading, serverTransmitTime}
        C->>C: Calculate Latency<br/>= receiveTime - serverTransmitTime<br/>Result: 53ms avg
        C->>C: Update Dashboard UI<br/>Real-time AQI display
    end

    rect rgb(255, 243, 224)
        Note over S,C: HTTP Protocol Flow (Polling)
        S->>API: POST /api/sensor-data<br/>Payload: 548 bytes<br/>Headers: 387 bytes
        API->>API: Calculate AQI<br/>EPA Linear Interpolation
        API->>DB: Store Reading<br/>Channel-based
        API-->>S: 200 OK Response
        Note over C: Client Polling Loop<br/>Every 5 seconds
        C->>API: GET /api/channels/123/data<br/>Request latest readings
        API->>DB: Query Latest
        DB-->>API: Return Readings
        API-->>C: JSON Response<br/>Latest 100 readings
        C->>C: Update Dashboard<br/>Latency: 2500ms avg
    end

    rect rgb(227, 242, 253)
        Note over S,C: WebSocket Protocol Flow (Without MQTT)
        S->>API: POST /api/sensor-data<br/>Direct HTTP Post
        API->>API: Calculate AQI
        API->>DB: Store Reading
        API->>API: Add serverTransmitTime
        API->>WS: Trigger WebSocket Emit<br/>io.to('channel123')
        WS->>C: newReading Event<br/>{reading, serverTransmitTime}
        C->>C: Calculate Latency<br/>= receiveTime - serverTransmitTime<br/>Result: 45ms avg
        C->>C: Real-time Update<br/>No polling needed
    end

    rect rgb(255, 235, 238)
        Note over C,WS: Connection Management
        C->>WS: connect() - Initial handshake<br/>HTTP Upgrade to WebSocket
        WS-->>C: Connection Established<br/>180ms overhead
        C->>WS: join-channel Event<br/>channelId: 'channel123'
        WS->>WS: Add client to room<br/>socket.join('channel123')
        WS-->>C: ACK - Room joined
        
        Note over C,WS: Keepalive Mechanism
        loop Every 30 seconds
            WS->>C: PING
            C-->>WS: PONG
        end
        
        Note over C,WS: Disconnection & Recovery
        C-xWS: Network Failure
        Note over C: useRef Pattern Prevents<br/>Infinite Reconnect Loop
        C->>C: Detect disconnection<br/>Exponential backoff
        C->>WS: Reconnect Attempt<br/>180ms handshake
        WS-->>C: Connection Restored
        C->>WS: Re-join channel<br/>channelId: 'channel123'
    end
```

## Protocol Comparison Architecture

```mermaid
graph TB
    subgraph HTTP_Protocol["HTTP Protocol - Request/Response (2500ms latency)"]
        H_Client["Mobile Client<br/>React Native"]
        H_Server["Express Server<br/>Port 3000"]
        H_DB["Database<br/>JSON Storage"]
        
        H_Client -->|"1. Poll Request<br/>GET /api/channels/:id<br/>Every 5 seconds"| H_Server
        H_Server -->|"2. Query Data"| H_DB
        H_DB -->|"3. Return Records"| H_Server
        H_Server -->|"4. JSON Response<br/>548 bytes<br/>387B headers + 161B payload"| H_Client
        
        H_Stats["⚡ Performance:<br/>• Latency: 2500ms avg<br/>• Bandwidth: 548B/reading<br/>• Reliability: 100%<br/>• Connection: 150ms/request<br/>• Overhead: 73% redundant polls"]
    end

    subgraph WS_Protocol["WebSocket Protocol - Bidirectional Push (45ms latency)"]
        W_Client["Mobile Client<br/>Socket.IO"]
        W_Server["Socket.IO Server<br/>Port 3000"]
        W_DB["Database<br/>JSON Storage"]
        
        W_Client <-->|"Persistent Connection<br/>Upgrade from HTTP<br/>180ms initial handshake"| W_Server
        W_Client -->|"1. join-channel<br/>Subscribe to channelId"| W_Server
        W_Server -->|"2. Add to Room<br/>socket.join(channelId)"| W_Server
        W_Server -->|"3. Query on Event"| W_DB
        W_DB -->|"4. Return Data"| W_Server
        W_Server -->|"5. Push Event<br/>newReading + serverTransmitTime<br/>185 bytes"| W_Client
        
        W_Stats["⚡ Performance:<br/>• Latency: 45ms avg<br/>• Bandwidth: 185B/reading<br/>• Reliability: 99.2%<br/>• Connection: <0.1ms/message<br/>• Overhead: 50KB memory/conn"]
    end

    subgraph MQTT_Protocol["MQTT Protocol - Publish/Subscribe (53ms latency)"]
        M_Publisher["NodeMCU Simulator<br/>MQTT Client"]
        M_Broker["Aedes Broker<br/>Ports 1883/8883"]
        M_Subscriber["Backend Subscriber<br/>Wildcard: sensors/#"]
        M_DB["Database<br/>JSON Storage"]
        M_WS["Socket.IO Server<br/>Forward to clients"]
        M_Client["Mobile Client<br/>Via WebSocket"]
        
        M_Publisher -->|"1. PUBLISH<br/>sensors/{channelId}/readings<br/>QoS 0/1/2<br/>171 bytes"| M_Broker
        M_Broker -->|"2. PUBACK (QoS 1)<br/>Acknowledge delivery"| M_Publisher
        M_Broker -->|"3. Route Message<br/>Topic matching"| M_Subscriber
        M_Subscriber -->|"4. Parse & Store"| M_DB
        M_Subscriber -->|"5. Forward + Timestamp<br/>serverTransmitTime"| M_WS
        M_WS -->|"6. Push to Clients<br/>io.to(channelId).emit()"| M_Client
        
        M_Stats["⚡ Performance:<br/>• QoS 0: 39ms, 94.7% delivery<br/>• QoS 1: 53ms, 100% delivery ⭐<br/>• QoS 2: 91ms, 100% no dupes<br/>• Bandwidth: 171B (69% savings)<br/>• Connection: 20-30ms overhead"]
    end

    style HTTP_Protocol fill:#ffebee,stroke:#c62828,stroke-width:3px
    style WS_Protocol fill:#e3f2fd,stroke:#1565c0,stroke-width:3px
    style MQTT_Protocol fill:#f3e5f5,stroke:#6a1b9a,stroke-width:3px
    style H_Stats fill:#ffcdd2
    style W_Stats fill:#bbdefb
    style M_Stats fill:#e1bee7
```

## Data Flow Topology - Hybrid Architecture

```mermaid
graph TB
    subgraph IoT_Devices["IoT Device Layer"]
        D1["Simulator 1<br/>Channel A"]
        D2["Simulator 2<br/>Channel B"]
        D3["Simulator 3<br/>Channel C"]
    end

    subgraph Protocol_Layer["Protocol Selection Layer"]
        HTTP_EP["HTTP Endpoint<br/>POST /api/sensor-data<br/>548 bytes"]
        MQTT_EP["MQTT Broker<br/>Port 1883<br/>171 bytes"]
    end

    subgraph Backend_Services["Backend Services Layer"]
        API["Express API<br/>REST Endpoints"]
        MQTT_S["MQTT Subscriber<br/>Wildcard: sensors/#"]
        WS_S["Socket.IO Server<br/>Channel Rooms"]
        DB_S["JSON Database<br/>Persistent Storage"]
        AQI_S["AQI Calculator<br/>EPA Algorithm"]
    end

    subgraph Client_Apps["Client Application Layer"]
        Mobile1["Mobile App 1<br/>WebSocket Active"]
        Mobile2["Mobile App 2<br/>HTTP Polling"]
        Mobile3["Mobile App 3<br/>WebSocket Active"]
    end

    %% Device to Protocol
    D1 -->|"HTTP POST"| HTTP_EP
    D2 -->|"MQTT Publish<br/>QoS 1"| MQTT_EP
    D3 -->|"MQTT Publish<br/>QoS 1"| MQTT_EP

    %% Protocol to Backend
    HTTP_EP --> API
    MQTT_EP --> MQTT_S

    %% Backend Interconnections
    API --> AQI_S
    API --> DB_S
    MQTT_S --> DB_S
    MQTT_S --> WS_S
    API --> WS_S

    %% Backend to Clients
    WS_S -->|"Real-time Push<br/>45-53ms"| Mobile1
    API -->|"Polling Response<br/>2500ms"| Mobile2
    WS_S -->|"Real-time Push<br/>45-53ms"| Mobile3

    %% Styling
    classDef deviceStyle fill:#c8e6c9,stroke:#2e7d32,stroke-width:2px
    classDef protocolStyle fill:#fff9c4,stroke:#f57f17,stroke-width:2px
    classDef backendStyle fill:#e1f5ff,stroke:#01579b,stroke-width:2px
    classDef clientStyle fill:#f3e5f5,stroke:#4a148c,stroke-width:2px

    class D1,D2,D3 deviceStyle
    class HTTP_EP,MQTT_EP protocolStyle
    class API,MQTT_S,WS_S,DB_S,AQI_S backendStyle
    class Mobile1,Mobile2,Mobile3 clientStyle
```

## Performance Metrics Comparison

```mermaid
graph LR
    subgraph Metrics["Key Performance Indicators"]
        Latency["Latency (ms)<br/>━━━━━━━━━━<br/>HTTP: 2498<br/>WebSocket: 45<br/>MQTT QoS 0: 39<br/>MQTT QoS 1: 53 ⭐<br/>MQTT QoS 2: 91"]
        
        Bandwidth["Bandwidth (bytes)<br/>━━━━━━━━━━<br/>HTTP: 548<br/>WebSocket: 185<br/>MQTT: 171 ⭐<br/>Savings: 69%"]
        
        Reliability["Reliability (%)<br/>━━━━━━━━━━<br/>HTTP: 100.0%<br/>WebSocket: 99.2%<br/>MQTT QoS 0: 94.7%<br/>MQTT QoS 1: 100.0% ⭐<br/>MQTT QoS 2: 100.0%"]
        
        Connection["Connection Overhead<br/>━━━━━━━━━━<br/>HTTP: 150ms/request<br/>WebSocket: 180ms initial<br/>then <0.1ms/msg<br/>MQTT: 20-30ms ⭐"]
    end

    Latency --> Recommendation["🏆 Optimal Choice:<br/>MQTT QoS 1<br/>━━━━━━━━━━<br/>✓ 53ms latency<br/>✓ 69% bandwidth savings<br/>✓ 100% reliability<br/>✓ 2.3% duplicates<br/>✓ Low connection overhead"]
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
