# UPI Offline P2P Mesh Network Simulator

This project is an interactive end-to-end simulator of a peer-to-peer (P2P) offline mesh network designed to solve offline UPI (Unified Payments Interface) transactions in zero-connectivity environments. 

In regions with poor network infrastructure, sending digital payments directly to a bank server is impossible. This system demonstrates how payments can be securely signed on an offline phone, shared locally using P2P Bluetooth/Wi-Fi Direct hops (gossiping) across nearby devices, and eventually uploaded to the bank by any device that crosses into a 4G/Wi-Fi zone.

---
![alt text](image.png)
## Technical Features

*   **Offline Cryptographic Signing**: Payments are locally signed and encrypted on the client device using RSA-2048 public keys before being packaged into a mesh envelope. Intermediate mesh nodes can carry and route the packet but cannot decrypt or tamper with the payload.
*   **Dynamic Radial Topology Visualizer**: A math-based circular SVG visualizer that dynamically distributes nodes around a circle based on the active node count, displaying Bluetooth peer links and direct 4G uplinks cleanly.
*   **P2P Gossip Simulation**: Multi-hop gossiping simulation engine that mimics mesh network range limits and transfers transaction envelopes hop-by-hop.
*   **Secure Ingestion Engine**: An idempotent Spring Boot settlement backend that prevents double-spending, verifies SHA-256 pin hashes, and drops replayed or stale packets.
*   **Dynamic Account & Node Provisioner**: Real-time forms to register custom accounts in PostgreSQL and add custom virtual devices (with toggles for 4G gateways).

---

## Tech Stack

*   **Backend**: Java 21, Spring Boot 3.3, Hibernate, Spring Data JPA, PostgreSQL.
*   **Frontend**: Next.js 15 (App Router), Tailwind CSS, TypeScript, Lucide Icons.
*   **Cryptography**: RSA-2048 keypairs, SHA-256 hashing.

---

## Prerequisites

Ensure you have the following installed locally:
*   **Java**: JDK 21
*   **Build Tool**: Maven 3.9+
*   **Node.js**: v20+
*   **Database**: PostgreSQL 15+ (configured to run on port `5432`)

---

## Getting Started

### 1. Database Setup
Start your local PostgreSQL service and create a database named `upimesh`:
```sql
CREATE DATABASE upimesh;
```
Verify or update the connection settings in `src/main/resources/application.properties`:
```properties
spring.datasource.url=jdbc:postgresql://localhost:5432/upimesh
spring.datasource.username=postgres
spring.datasource.password=root
```

### 2. Start Java Spring Boot Backend
From the root of the repository, compile the project and run the server:
```bash
# Compile classes
mvn compile

# Launch Spring Boot (listens on port 8080)
mvn spring-boot:run
```
Upon startup, the database tables (`accounts`, `transactions`) are auto-created/updated, and four default demo accounts (`alice`, `bob`, `carol`, `dave`) are seeded into PostgreSQL.

### 3. Start Next.js Frontend Dev Server
Navigate into the `frontend/` directory, install dependencies, and launch the dev server:
```bash
cd frontend
npm install
npm run dev
```
The frontend starts on [http://localhost:3000](http://localhost:3000) and automatically proxies API requests to the Java backend on port `8080`.

---

## Directory Architecture

```
upi-mesh/
├── src/main/java/com/demo/upimesh/
│   ├── controller/      # Spring Boot REST endpoints (ApiController, DashboardController)
│   ├── model/           # JPA entities (Account, Transaction) & DTOs (MeshPacket)
│   ├── service/         # Business logic (BridgeIngestion, Settlement, MeshSimulator, Demo)
│   └── crypto/          # Cryptographic key holders and hybrid encryptor utilities
├── src/main/resources/
│   └── application.properties  # Database connection strings and server configuration
├── frontend/
│   ├── src/app/
│   │   ├── globals.css  # Global styles and Tailwind directives
│   │   ├── layout.tsx   # Base app metadata
│   │   └── page.tsx     # Next.js interactive visualizer dashboard
│   ├── next.config.ts   # Port rewrites to proxy /api calls to port 8080
│   └── package.json     # Node scripts and UI dependencies
└── pom.xml              # Maven dependencies mapping
```

---

## Security Model (Addressing Offline Concerns)

Offline banking introduces severe security risks: tampering, double-spending, and replay attacks. This simulation implements the following cryptographic guards to protect transaction integrity:

### 1. The Offline Trust Problem (Authenticity & Privacy)
*   **PIN Hashing**: The user’s 4-digit PIN is hashed locally using SHA-256 on the offline device.
*   **RSA Encryption**: The payment details (VPA, amount, signed timestamp) along with the PIN hash are encrypted on-device using the **Bank's Public RSA-2048 Key**.
*   **Result**: Intermediate peer nodes carrying the transaction packet see only ciphertext. They cannot view account balances, VPAs, or alter the transaction values, as any alteration breaks the cryptographic verification upon server decryption.

### 2. The Double-Spending Problem (Idempotency)
*   **Ciphertext Hashing**: When the backend ingest service receives a packet from a bridge node, it generates a SHA-256 fingerprint hash of the packet's ciphertext.
*   **Idempotency Filter**: The backend maps this hash to a cache and the transaction database. If a malicious device attempts to upload the same packet multiple times (or if a packet loops in the mesh), the database drops the duplicate upload immediately at the gateway boundary.

### 3. Replay Protection (Freshness Check)
*   **Time-Locked Windows**: The payment payload contains the timestamp of when it was signed on the offline device.
*   **Ingestion Age Gate**: Upon decryption, the bank server compares the packet timestamp with the current server time. If the packet age exceeds the maximum allowed age (e.g. 24 hours) or is future-dated, the transaction is immediately marked as `REJECTED` to prevent delayed replay attacks.

---

## Interactive Walkthrough: Running a Test Simulation

Once both servers are running, follow this flow to simulate an offline transaction:

1.  **Observe Topology**: Look at the **Network Topology Visualizer**. Notice the **4G Cell Tower** at the top center. The node **`phone-stranger-4g`** (colored green) is the *only* node directly connected to the tower with a solid blue line. All other nodes (`phone-alice`, etc.) are offline and connected only to each other via dotted mesh lines.
2.  **Compose Transaction**: In the sidebar, select `alice@demo` as sender, `bob@demo` as receiver, enter `500` as the amount, choose `phone-alice` as the start node, and click **Inject Payment**.
3.  **Inspect Node**: Click on `phone-alice` on the map. Notice its packet queue now holds `1 packets` containing a UUID.
4.  **Simulate Hops**: Click **Run Gossip Round** in the sidebar. This simulates Bluetooth ranges connecting, transferring the packet through the mesh. Click it 2 or 3 times until the packet traverses from Alice, through the strangers, and lands in the queue of `phone-stranger-4g`.
5.  **Direct Ingestion**: Click **Bridges Upload to Backend**. This instructs the online stranger node to upload the transaction to the Cell Tower.
6.  **Ledger Validation**: Scroll down to the **Settlement Ledger**. You will see the transaction settled successfully, displaying a matching **Packet ID** that links it directly to the mesh packet.
7.  **System Reset**: Click **Reset Simulation** to clear the ledger, remove custom provisioned nodes, and restore the postgres database to default seeded balances.
