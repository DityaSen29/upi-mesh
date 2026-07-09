package com.demo.upimesh.controller;

import com.demo.upimesh.crypto.ServerKeyHolder;
import com.demo.upimesh.model.*;
import com.demo.upimesh.service.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.*;

@RestController
@RequestMapping("/api")
public class ApiController {

    @Autowired private ServerKeyHolder serverKey;
    @Autowired private DemoService demo;
    @Autowired private MeshSimulatorService mesh;
    @Autowired private BridgeIngestionService bridge;
    @Autowired private AccountRepository accountRepo;
    @Autowired private TransactionRepository txRepo;
    @Autowired private IdempotencyService idempotency;

    @GetMapping("/server-key")
    public Map<String, String> getServerPublicKey() {
        return Map.of(
                "publicKey", serverKey.getPublicKeyBase64(),
                "algorithm", "RSA-2048 / OAEP-SHA256"
        );
    }

    @PostMapping("/demo/send")
    public ResponseEntity<?> demoSend(@RequestBody DemoSendRequest req) throws Exception {
        MeshPacket packet = demo.createPacket(
                req.senderVpa, req.receiverVpa, req.amount, req.pin, req.ttl == null ? 5 : req.ttl);

        String startDevice = req.startDevice == null ? "phone-alice" : req.startDevice;
        mesh.inject(startDevice, packet);

        return ResponseEntity.ok(Map.of(
                "packetId", packet.getPacketId(),
                "ttl", packet.getTtl(),
                "injectedAt", startDevice
        ));
    }

    public static class DemoSendRequest {
        public String senderVpa;
        public String receiverVpa;
        public BigDecimal amount;
        public String pin;
        public Integer ttl;
        public String startDevice;
    }

    @GetMapping("/mesh/state")
    public Map<String, Object> meshState() {
        List<Map<String, Object>> deviceData = new ArrayList<>();
        for (VirtualDevice d : mesh.getDevices()) {
            deviceData.add(Map.of(
                    "deviceId", d.getDeviceId(),
                    "hasInternet", d.hasInternet(),
                    "packetCount", d.packetCount(),
                    "packetIds", d.getHeldPackets().stream().map(p -> p.getPacketId().substring(0, 8)).toList()
            ));
        }
        return Map.of("devices", deviceData, "idempotencyCacheSize", idempotency.size());
    }

    @PostMapping("/mesh/gossip")
    public Map<String, Object> meshGossip() {
        MeshSimulatorService.GossipResult r = mesh.gossipOnce();
        return Map.of("transfers", r.transfers(), "deviceCounts", r.deviceCounts());
    }

    @PostMapping("/mesh/flush")
    public Map<String, Object> meshFlush() {
        List<MeshSimulatorService.BridgeUpload> uploads = mesh.collectBridgeUploads();
        List<Map<String, Object>> results = new ArrayList<>();

        uploads.parallelStream().forEach(up -> {
            BridgeIngestionService.IngestResult r = bridge.ingest(up.packet(), up.bridgeNodeId(), 5 - up.packet().getTtl());
            synchronized (results) {
                results.add(Map.of("bridgeNode", up.bridgeNodeId(), "outcome", r.outcome()));
            }
        });
        return Map.of("uploadsAttempted", uploads.size(), "results", results);
    }

    @PostMapping("/mesh/reset")
    public Map<String, Object> meshReset() {
        mesh.resetMesh();
        idempotency.clear();
        txRepo.deleteAll();
        accountRepo.deleteAll();
        accountRepo.save(new Account("alice@demo", "Alice",   new BigDecimal("5000.00")));
        accountRepo.save(new Account("bob@demo",   "Bob",     new BigDecimal("1000.00")));
        accountRepo.save(new Account("carol@demo", "Carol",   new BigDecimal("2500.00")));
        accountRepo.save(new Account("dave@demo",  "Dave",    new BigDecimal("500.00")));
        return Map.of("status", "cleared");
    }

    @PostMapping("/bridge/ingest")
    public ResponseEntity<?> ingest(
            @RequestBody MeshPacket packet,
            @RequestHeader(value = "X-Bridge-Node-Id", defaultValue = "unknown") String bridgeNodeId,
            @RequestHeader(value = "X-Hop-Count", defaultValue = "0") int hopCount) {

        BridgeIngestionService.IngestResult r = bridge.ingest(packet, bridgeNodeId, hopCount);
        return ResponseEntity.ok(r);
    }

    @PostMapping("/accounts")
    public ResponseEntity<?> createAccount(@RequestBody Account account) {
        if (account.getVpa() == null || account.getVpa().trim().isEmpty()) {
            return ResponseEntity.badRequest().body("VPA cannot be empty");
        }
        if (accountRepo.existsById(account.getVpa())) {
            return ResponseEntity.badRequest().body("VPA " + account.getVpa() + " is already registered.");
        }
        if (account.getHolderName() == null || account.getHolderName().trim().isEmpty()) {
            return ResponseEntity.badRequest().body("Holder name cannot be empty");
        }
        if (account.getBalance() == null || account.getBalance().compareTo(BigDecimal.ZERO) < 0) {
            return ResponseEntity.badRequest().body("Balance must be a positive number");
        }
        
        Account saved = accountRepo.save(account);
        return ResponseEntity.ok(saved);
    }

    @PostMapping("/mesh/devices")
    public ResponseEntity<?> createDevice(@RequestBody Map<String, Object> req) {
        String deviceId = (String) req.get("deviceId");
        Boolean hasInternet = (Boolean) req.get("hasInternet");

        if (deviceId == null || deviceId.trim().isEmpty()) {
            return ResponseEntity.badRequest().body("Device ID cannot be empty");
        }

        deviceId = deviceId.toLowerCase().replaceAll("\\s+", "-");

        try {
            mesh.addDevice(deviceId, hasInternet != null && hasInternet);
            return ResponseEntity.ok(Map.of("deviceId", deviceId, "hasInternet", hasInternet != null && hasInternet));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @GetMapping("/accounts")
    public List<Account> listAccounts() { return accountRepo.findAll(); }

    @GetMapping("/transactions")
    public List<Transaction> listTransactions() { return txRepo.findTop20ByOrderByIdDesc(); }
}