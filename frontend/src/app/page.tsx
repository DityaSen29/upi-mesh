"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Send,
  Activity,
  Play,
  ArrowRight,
  Lock,
  User,
  Wallet,
  Terminal,
  Layers,
  RefreshCcw,
  Network,
  Plus
} from "lucide-react";

interface Device {
  deviceId: string;
  hasInternet: boolean;
  packetCount: number;
  packetIds: string[];
}

interface Account {
  vpa: string;
  holderName: string;
  balance: number;
}

interface Transaction {
  id: number;
  packetId?: string;
  senderVpa: string;
  receiverVpa: string;
  amount: number;
  status: string;
  bridgeNodeId: string;
  hopCount: number;
  settledAt: string;
}

export default function Dashboard() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [idempotencyCacheSize, setIdempotencyCacheSize] = useState<number>(0);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // Transaction Form State
  const [senderVpa, setSenderVpa] = useState<string>("alice@demo");
  const [receiverVpa, setReceiverVpa] = useState<string>("bob@demo");
  const [amount, setAmount] = useState<string>("500");
  const [pin, setPin] = useState<string>("1234");
  const [ttl, setTtl] = useState<number>(5);
  const [startDevice, setStartDevice] = useState<string>("phone-alice");

  // Custom Creator Forms State
  const [newHolderName, setNewHolderName] = useState<string>("");
  const [newVpa, setNewVpa] = useState<string>("");
  const [newBalance, setNewBalance] = useState<string>("");
  const [newDeviceId, setNewDeviceId] = useState<string>("");
  const [newHasInternet, setNewHasInternet] = useState<boolean>(false);

  // Console Logs
  const [logs, setLogs] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isCreatingAccount, setIsCreatingAccount] = useState<boolean>(false);
  const [isCreatingDevice, setIsCreatingDevice] = useState<boolean>(false);
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);

  const logMessage = useCallback((message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev) => [`[${timestamp}] ${message}`, ...prev]);
  }, []);

  // Fetch states from backend
  const refreshState = useCallback(async (isInitial = false) => {
    try {
      const meshResponse = await fetch("/api/mesh/state");
      if (!meshResponse.ok) throw new Error("Failed to fetch mesh state");
      const meshData = await meshResponse.json();
      const loadedDevices: Device[] = meshData.devices || [];
      setDevices(loadedDevices);
      setIdempotencyCacheSize(meshData.idempotencyCacheSize || 0);

      const accountsResponse = await fetch("/api/accounts");
      if (!accountsResponse.ok) throw new Error("Failed to fetch accounts");
      const accountsData = await accountsResponse.json();
      setAccounts(accountsData || []);

      const txResponse = await fetch("/api/transactions");
      if (!txResponse.ok) throw new Error("Failed to fetch transactions");
      const txData = await txResponse.json();
      setTransactions(txData || []);

      // Autofill VPA and Device selectors if defaults change/unselected
      if (accountsData && accountsData.length > 0) {
        const hasSender = accountsData.some((a: Account) => a.vpa === senderVpa);
        if (!hasSender) setSenderVpa(accountsData[0].vpa);

        const hasReceiver = accountsData.some((a: Account) => a.vpa === receiverVpa);
        if (!hasReceiver) {
          const next = accountsData.find((a: Account) => a.vpa !== senderVpa) || accountsData[0];
          setReceiverVpa(next.vpa);
        }
      }

      if (loadedDevices.length > 0) {
        const hasStart = loadedDevices.some((d) => d.deviceId === startDevice);
        if (!hasStart) setStartDevice(loadedDevices[0].deviceId);
      }

      if (isInitial) {
        logMessage("Connected to simulator backend. Loaded topology and accounts.");
      }
    } catch (error) {
      if (isInitial) {
        logMessage("Error connecting to backend server. Make sure the Java API is running.");
      }
    }
  }, [senderVpa, receiverVpa, startDevice, logMessage]);

  useEffect(() => {
    refreshState(true);
    const interval = setInterval(() => {
      refreshState();
    }, 3000);
    return () => clearInterval(interval);
  }, [refreshState]);

  // Handle Injecting Packet
  const handleInject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senderVpa === receiverVpa) {
      alert("Sender and Receiver VPA must be different.");
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/demo/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderVpa,
          receiverVpa,
          amount: parseFloat(amount),
          pin,
          ttl,
          startDevice
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `Status code ${response.status}`);
      }
      
      const res = await response.json();
      logMessage(`Injected packet at ${startDevice}. Packet ID: ${res.packetId.substring(0, 8)} (TTL: ${res.ttl})`);
      refreshState();
    } catch (err: any) {
      logMessage(`Failed to inject payment packet: ${err.message || err}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Creating Account
  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVpa.trim() || !newHolderName.trim() || !newBalance.trim()) return;
    setIsCreatingAccount(true);
    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vpa: newVpa.trim(),
          holderName: newHolderName.trim(),
          balance: parseFloat(newBalance)
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `Status code ${response.status}`);
      }

      const res = await response.json();
      logMessage(`Created account: VPA ${res.vpa} for ${res.holderName} (Starting: INR ${res.balance.toFixed(2)})`);
      setNewVpa("");
      setNewHolderName("");
      setNewBalance("");
      refreshState();
    } catch (err: any) {
      logMessage(`Failed to create account: ${err.message || err}`);
    } finally {
      setIsCreatingAccount(false);
    }
  };

  // Handle Provisioning Device
  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceId.trim()) return;
    setIsCreatingDevice(true);
    try {
      const response = await fetch("/api/mesh/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: newDeviceId.trim(),
          hasInternet: newHasInternet
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `Status code ${response.status}`);
      }

      const res = await response.json();
      logMessage(`Provisioned device: ID ${res.deviceId} (Gateway Mode: ${res.hasInternet ? "Enabled" : "Disabled"})`);
      setNewDeviceId("");
      setNewHasInternet(false);
      refreshState();
    } catch (err: any) {
      logMessage(`Failed to provision device: ${err.message || err}`);
    } finally {
      setIsCreatingDevice(false);
    }
  };

  // Run gossip simulation round
  const handleGossip = async () => {
    try {
      const response = await fetch("/api/mesh/gossip", { method: "POST" });
      if (!response.ok) throw new Error("Gossip action failed");
      const res = await response.json();
      logMessage(`Gossip round finished. Transfers: ${res.transfers}. Node queues: ${JSON.stringify(res.deviceCounts)}`);
      refreshState();
    } catch (err: any) {
      logMessage(`Gossip failed: ${err.message}`);
    }
  };

  // Flush bridge nodes
  const handleFlush = async () => {
    try {
      const response = await fetch("/api/mesh/flush", { method: "POST" });
      if (!response.ok) throw new Error("Upload action failed");
      const res = await response.json();
      logMessage(`Bridge ingestion complete. Attempted uploads: ${res.uploadsAttempted}`);
      
      res.results.forEach((upload: { bridgeNode: string; outcome: string; reason?: string }) => {
        logMessage(`  Node: ${upload.bridgeNode} | Result: ${upload.outcome} ${upload.reason ? `(${upload.reason})` : ""}`);
      });
      refreshState();
    } catch (err: any) {
      logMessage(`Bridge flush failed: ${err.message}`);
    }
  };

  // Reset mesh state and backend cache
  const handleReset = async () => {
    try {
      const response = await fetch("/api/mesh/reset", { method: "POST" });
      if (!response.ok) throw new Error("Reset action failed");
      logMessage("Cleared mesh simulation states and backend cache.");
      refreshState();
    } catch (err: any) {
      logMessage(`Reset failed: ${err.message}`);
    }
  };

  const formatTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString();
    } catch {
      return isoString;
    }
  };

  // Computes circular coordinates. Shuffled down to `58%` center to leave `12%` top for Cell Tower
  const getDevicePosition = (index: number, total: number) => {
    if (total === 1) return { x: 50, y: 58 };
    const angle = (index / total) * 2 * Math.PI - Math.PI / 2;
    return {
      x: 50 + 28 * Math.cos(angle),
      y: 58 + 28 * Math.sin(angle)
    };
  };

  // Identifies peer nodes adjacent to the given device on the topology circle
  const getPeers = (deviceId: string) => {
    const idx = devices.findIndex(d => d.deviceId === deviceId);
    if (idx === -1 || devices.length <= 1) return "None";
    if (devices.length === 2) {
      const otherIdx = idx === 0 ? 1 : 0;
      return devices[otherIdx].deviceId;
    }
    const p1 = devices[(idx - 1 + devices.length) % devices.length].deviceId;
    const p2 = devices[(idx + 1) % devices.length].deviceId;
    return `${p1}, ${p2}`;
  };

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-[#07090e] text-slate-200">
      <header className="sticky top-0 z-50 flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#090d16]/90 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Network className="w-5 h-5 text-emerald-500" />
          <h1 className="text-sm font-mono tracking-wider font-bold text-slate-100">
            UPI Offline Mesh Simulator // Controller
          </h1>
        </div>
      </header>

      <main className="flex-1 p-6 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Controls and Input */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          
          {/* Simulation Command Controls */}
          <div className="p-5 rounded-lg border border-slate-800 bg-[#0e1320] flex flex-col gap-4">
            <h2 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">
              Simulation Actions
            </h2>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                onClick={handleGossip}
                className="w-full flex items-center justify-between px-4 py-2.5 rounded border border-emerald-900/35 bg-emerald-950/20 text-emerald-300 hover:bg-emerald-950/30 cursor-pointer transition text-xs font-mono font-medium"
              >
                <span>Run Gossip Round</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={handleFlush}
                className="w-full flex items-center justify-between px-4 py-2.5 rounded border border-slate-800 bg-slate-905 hover:bg-slate-800 text-slate-200 cursor-pointer transition text-xs font-mono font-medium"
              >
                <span>Bridges Upload to Backend</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={handleReset}
                className="w-full flex items-center justify-between px-4 py-2 rounded border border-rose-950/40 bg-rose-950/10 hover:bg-rose-950/20 text-rose-400 cursor-pointer transition text-xs font-mono font-medium"
              >
                <span>Reset Simulation</span>
                <RefreshCcw className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Form to inject packets */}
          <div className="p-5 rounded-lg border border-slate-800 bg-[#0e1320] flex flex-col gap-4">
            <h2 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">
              Inject Payment Packet
            </h2>

            <form onSubmit={handleInject} className="flex flex-col gap-3.5 text-xs font-mono">
              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400">Sender VPA (Offline)</label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
                  <select
                    value={senderVpa}
                    onChange={(e) => setSenderVpa(e.target.value)}
                    className="w-full bg-[#07090e] border border-slate-800 rounded py-2 pl-9 pr-3 text-slate-200 outline-none focus:border-slate-700 cursor-pointer"
                  >
                    {accounts.map((a) => (
                      <option key={a.vpa} value={a.vpa}>{a.vpa} ({a.holderName})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400">Receiver VPA</label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
                  <select
                    value={receiverVpa}
                    onChange={(e) => setReceiverVpa(e.target.value)}
                    className="w-full bg-[#07090e] border border-slate-800 rounded py-2 pl-9 pr-3 text-slate-200 outline-none focus:border-slate-700 cursor-pointer"
                  >
                    {accounts.map((a) => (
                      <option key={a.vpa} value={a.vpa}>{a.vpa} ({a.holderName})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-slate-400">Amount (INR)</label>
                  <input
                    type="number"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-[#07090e] border border-slate-800 rounded py-2 px-3 text-slate-200 outline-none focus:border-slate-700"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-slate-400">Security PIN</label>
                  <input
                    type="password"
                    required
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full bg-[#07090e] border border-slate-800 rounded py-2 px-3 text-slate-200 outline-none tracking-widest focus:border-slate-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-slate-400">Packet TTL</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={ttl}
                    onChange={(e) => setTtl(parseInt(e.target.value) || 5)}
                    className="w-full bg-[#07090e] border border-slate-800 rounded py-2 px-3 text-slate-200 outline-none focus:border-slate-700"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-slate-400">Injection Node</label>
                  <select
                    value={startDevice}
                    onChange={(e) => setStartDevice(e.target.value)}
                    className="w-full bg-[#07090e] border border-slate-800 rounded py-2 px-3 text-slate-200 outline-none focus:border-slate-700 cursor-pointer"
                  >
                    {devices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>{d.deviceId}</option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-2 py-2.5 px-4 rounded bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] text-slate-950 font-bold tracking-wider cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <RefreshCcw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" /> Inject Payment
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Registration and Provisioning Forms */}
          <div className="p-5 rounded-lg border border-slate-800 bg-[#0e1320] flex flex-col gap-5">
            
            {/* Account registration */}
            <div className="flex flex-col gap-3">
              <h2 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider border-b border-slate-850 pb-2">
                Register Custom Account
              </h2>
              <form onSubmit={handleAddAccount} className="flex flex-col gap-2.5 text-xs font-mono">
                <input
                  type="text"
                  required
                  placeholder="Holder Name (e.g. David)"
                  value={newHolderName}
                  onChange={(e) => setNewHolderName(e.target.value)}
                  className="w-full bg-[#07090e] border border-slate-800 rounded py-2 px-3 text-slate-200 outline-none focus:border-slate-700"
                />
                <input
                  type="text"
                  required
                  placeholder="VPA Identifier (e.g. david@demo)"
                  value={newVpa}
                  onChange={(e) => setNewVpa(e.target.value)}
                  className="w-full bg-[#07090e] border border-slate-800 rounded py-2 px-3 text-slate-200 outline-none focus:border-slate-700"
                />
                <input
                  type="number"
                  required
                  placeholder="Starting Balance (INR)"
                  value={newBalance}
                  onChange={(e) => setNewBalance(e.target.value)}
                  className="w-full bg-[#07090e] border border-slate-800 rounded py-2 px-3 text-slate-200 outline-none focus:border-slate-700"
                />
                <button
                  type="submit"
                  disabled={isCreatingAccount}
                  className="w-full py-2 px-3 rounded bg-slate-800 hover:bg-slate-750 text-slate-200 cursor-pointer flex items-center justify-center gap-1.5 font-bold transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Create Account
                </button>
              </form>
            </div>

            {/* Device provisioning */}
            <div className="flex flex-col gap-3">
              <h2 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider border-b border-slate-850 pb-2">
                Provision Custom Node
              </h2>
              <form onSubmit={handleAddDevice} className="flex flex-col gap-3 text-xs font-mono">
                <input
                  type="text"
                  required
                  placeholder="Device Name (e.g. phone-david)"
                  value={newDeviceId}
                  onChange={(e) => setNewDeviceId(e.target.value)}
                  className="w-full bg-[#07090e] border border-slate-800 rounded py-2 px-3 text-slate-200 outline-none focus:border-slate-700"
                />
                
                <div className="flex items-center justify-between py-1">
                  <label className="text-slate-400 cursor-pointer select-none" htmlFor="gateway-checkbox">
                    4G Internet Gateway
                  </label>
                  <input
                    type="checkbox"
                    id="gateway-checkbox"
                    checked={newHasInternet}
                    onChange={(e) => setNewHasInternet(e.target.checked)}
                    className="w-4 h-4 cursor-pointer accent-emerald-500 rounded bg-[#07090e] border-slate-800"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isCreatingDevice}
                  className="w-full py-2 px-3 rounded bg-slate-800 hover:bg-slate-750 text-slate-200 cursor-pointer flex items-center justify-center gap-1.5 font-bold transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Provision Node
                </button>
              </form>
            </div>

          </div>

        </div>

        {/* Dashboard Visualization */}
        <div className="lg:col-span-8 flex flex-col gap-6">

          {/* Network Visualizer Panel */}
          <div className="p-5 rounded-lg border border-slate-800 bg-[#0e1320] flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">
                Network Topology Visualizer
              </h2>
            </div>

            {/* Custom SVG node rendering */}
            <div className="relative h-80 border border-slate-800/60 bg-[#07090e] rounded-t-lg overflow-hidden flex items-center justify-center">
              
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                {/* 4G Cell Uplink: Draw solid line from Cell Tower to bridge nodes */}
                {devices.map((device, index) => {
                  if (!device.hasInternet) return null;
                  const pos = getDevicePosition(index, devices.length);
                  return (
                    <line
                      key={`internet-${device.deviceId}`}
                      x1="50%"
                      y1="12%"
                      x2={`${pos.x}%`}
                      y2={`${pos.y}%`}
                      stroke="#38bdf8"
                      strokeWidth="2"
                      className="opacity-75"
                    />
                  );
                })}

                {/* Bluetooth Mesh Link: Connect adjacent nodes in a circle */}
                {devices.map((device, index) => {
                  if (devices.length <= 1) return null;
                  const start = getDevicePosition(index, devices.length);
                  const end = getDevicePosition((index + 1) % devices.length, devices.length);
                  return (
                    <line
                      key={`link-${index}`}
                      x1={`${start.x}%`}
                      y1={`${start.y}%`}
                      x2={`${end.x}%`}
                      y2={`${end.y}%`}
                      stroke="#10b981"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                      className="opacity-20"
                    />
                  );
                })}
              </svg>

              {/* Static 4G Cell Tower Node */}
              <div
                style={{ left: "50%", top: "12%" }}
                className="absolute -translate-x-1/2 -translate-y-1/2 p-2 rounded border border-sky-500 bg-sky-950/20 shadow-md shadow-sky-500/10 flex flex-col items-center gap-1"
              >
                <span className="font-mono text-[9px] font-bold text-sky-400">4G Cell Tower / Bank Server</span>
                <span className="text-[8px] font-mono text-sky-500 font-medium">Uplink Gateway</span>
              </div>

              {/* Node Placements */}
              {devices.map((device, index) => {
                const pos = getDevicePosition(index, devices.length);
                const isSelected = selectedDevice === device.deviceId;
                return (
                  <div
                    key={device.deviceId}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    onClick={() => setSelectedDevice(isSelected ? null : device.deviceId)}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 p-2 rounded border cursor-pointer transition select-none flex flex-col gap-1 items-center ${
                      isSelected 
                        ? "bg-slate-900 border-emerald-400 shadow-md scale-105 z-10" 
                        : "bg-[#0c0f17] hover:bg-slate-900 border-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-full ${device.hasInternet ? "bg-emerald-500" : "bg-slate-500"}`} />
                      <span className="font-mono text-[10px] font-bold text-slate-100">{device.deviceId}</span>
                    </div>

                    <div className="flex gap-1 items-center">
                      <Layers className="w-3 h-3 text-slate-500" />
                      <span className="text-[9px] font-mono text-slate-400">
                        {device.packetCount} packets
                      </span>
                    </div>
                  </div>
                );
              })}

              {devices.length === 0 && (
                <div className="flex items-center gap-2 text-slate-500 font-mono text-xs">
                  <Activity className="w-4 h-4 animate-spin text-slate-600" /> Connecting to network...
                </div>
              )}
            </div>

            {/* Map Legend */}
            <div className="flex flex-wrap gap-4 items-center justify-center p-3 border-t border-slate-800 bg-[#07090e]/40 rounded-b-lg text-[9.5px] font-mono text-slate-500">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                <span>Online Gateway (4G)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-slate-500 inline-block" />
                <span>Offline Node (Mesh)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0 border-t-2 border-sky-400 inline-block" />
                <span>4G Cellular Link (Internet)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0 border-t border-dashed border-emerald-500 inline-block" />
                <span>Bluetooth Mesh Link (Local P2P)</span>
              </div>
            </div>

            {selectedDevice && (
              <div className="p-4 rounded bg-slate-900 border border-slate-800 flex flex-col gap-2 font-mono text-xs">
                <div className="flex justify-between border-b border-slate-800 pb-1.5">
                  <span className="font-bold text-slate-300">Node Inspector: {selectedDevice}</span>
                  <button 
                    onClick={() => setSelectedDevice(null)} 
                    className="text-slate-500 hover:text-slate-300"
                  >
                    Close
                  </button>
                </div>
                {(() => {
                  const node = devices.find(d => d.deviceId === selectedDevice);
                  if (!node) return <p className="text-slate-500">Node not found.</p>;
                  return (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-500">Gateway Status:</span>
                        <p className={`font-bold ${node.hasInternet ? "text-emerald-400" : "text-slate-400"}`}>
                          {node.hasInternet ? "Online (4G Gateway)" : "Offline (Mesh Node)"}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Cell Tower Connection:</span>
                        <p className={`font-bold ${node.hasInternet ? "text-sky-450" : "text-slate-500"}`}>
                          {node.hasInternet ? "Connected (Uplink Active)" : "Disconnected (Routing Needed)"}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Bluetooth Mesh Peers:</span>
                        <p className="font-bold text-slate-300">{getPeers(node.deviceId)}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">Packet Load:</span>
                        <p className="font-bold text-slate-200">{node.packetCount} packets</p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-500">Held Packet IDs:</span>
                        {node.packetIds.length > 0 ? (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {node.packetIds.map(id => (
                              <span key={id} className="px-1.5 py-0.5 bg-slate-950 border border-slate-800 text-emerald-450 rounded text-[10px]">
                                {id}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-slate-600 italic">Queue is empty.</p>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Account Balances Grid */}
          <div className="p-5 rounded-lg border border-slate-800 bg-[#0e1320] flex flex-col gap-4">
            <h2 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">
              Account Registry
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {accounts.map((acc) => (
                <div key={acc.vpa} className="p-3.5 rounded bg-[#07090e] border border-slate-850 flex flex-col gap-1.5 font-mono">
                  <div className="flex flex-col text-[10px] text-slate-500">
                    <span className="font-semibold text-slate-400">{acc.holderName}</span>
                    <span className="text-[9px] mt-0.5">{acc.vpa}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-100 mt-1">
                    INR {acc.balance.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Transaction Ledger Table */}
          <div className="p-5 rounded-lg border border-slate-800 bg-[#0e1320] flex flex-col gap-4">
            <h2 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">
              Settlement Ledger
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px] font-mono text-left">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-500 uppercase tracking-wider text-[10px]">
                    <th className="py-2 px-2">TXID</th>
                    <th className="py-2 px-2">Packet ID</th>
                    <th className="py-2 px-2">Sender</th>
                    <th className="py-2 px-2">Receiver</th>
                    <th className="py-2 px-2 text-right">Amount</th>
                    <th className="py-2 px-2 text-center">Status</th>
                    <th className="py-2 px-2 text-center">Bridge</th>
                    <th className="py-2 px-2 text-center">Hops</th>
                    <th className="py-2 px-2 text-right">Settled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-900/30 transition text-slate-300">
                      <td className="py-2.5 px-2 text-slate-500">{tx.id}</td>
                      <td className="py-2.5 px-2 text-slate-400 font-semibold">{tx.packetId ? tx.packetId.substring(0, 8) : "unknown"}</td>
                      <td className="py-2.5 px-2 text-slate-400">{tx.senderVpa}</td>
                      <td className="py-2.5 px-2 text-slate-400">{tx.receiverVpa}</td>
                      <td className="py-2.5 px-2 text-right text-emerald-450 font-bold">INR {tx.amount.toFixed(2)}</td>
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold border inline-block ${
                            tx.status === "SETTLED"
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                              : tx.status === "REJECTED"
                              ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                              : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-405">{tx.bridgeNodeId}</td>
                      <td className="py-2.5 px-2 text-center text-slate-202">{tx.hopCount}</td>
                      <td className="py-2.5 px-2 text-right text-slate-500">{formatTime(tx.settledAt)}</td>
                    </tr>
                  ))}

                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-600 italic">
                        No transactions registered on settlement ledger.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Activity Console Log */}
          <div className="p-5 rounded-lg border border-slate-800 bg-[#0e1320] flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">
                System Console Log
              </h2>
              <button 
                onClick={() => setLogs([])}
                className="text-[10px] font-mono hover:text-slate-200 text-slate-500 cursor-pointer"
              >
                Clear Log
              </button>
            </div>

            <div className="h-44 rounded bg-[#07090e] border border-slate-850 p-4 font-mono text-[10.5px] leading-relaxed text-emerald-500 overflow-y-auto flex flex-col-reverse gap-1">
              {logs.map((log, index) => (
                <div key={index} className="whitespace-pre-wrap select-text">
                  {log}
                </div>
              ))}
              {logs.length === 0 && (
                <p className="text-slate-600 italic">Console output loaded.</p>
              )}
            </div>
          </div>

        </div>

      </main>

      <footer className="mt-auto py-6 border-t border-slate-900 bg-[#07090e] text-center font-mono text-[9px] text-slate-650 uppercase">
        UPI Offline Mesh Network Simulation // Encrypted with RSA-2048
      </footer>
    </div>
  );
}
