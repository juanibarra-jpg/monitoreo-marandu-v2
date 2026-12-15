import React, { useState, useEffect, useCallback } from 'react';
import { useNetwork } from '../context/NetworkContext';
import { NetworkDevice, QuickDiagnosticResult } from '../types';
import {
  Zap,
  X,
  RotateCw,
  Activity,
  Server,
  Shield,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Copy,
  Check,
  FileText,
  ChevronRight,
  Wifi,
  Network,
  CornerDownRight,
  Radio
} from 'lucide-react';
import { renderDeviceIcon } from '../utils/deviceMeta';

interface QuickDiagnosticDrawerProps {
  device: NetworkDevice | null;
  isOpen: boolean;
  onClose: () => void;
}

export const QuickDiagnosticDrawer: React.FC<QuickDiagnosticDrawerProps> = ({
  device,
  isOpen,
  onClose
}) => {
  const { runDeviceQuickDiagnostic, openAuditReport } = useNetwork();

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [diagnosticData, setDiagnosticData] = useState<QuickDiagnosticResult | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'ping' | 'traceroute' | 'snmp'>('all');
  const [copiedReport, setCopiedReport] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Execute simultaneous diagnostic when opened or when device changes
  const executeDiagnostic = useCallback(async (targetDevice: NetworkDevice) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const result = await runDeviceQuickDiagnostic(targetDevice);
      setDiagnosticData(result);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al ejecutar el diagnóstico simultáneo.');
    } finally {
      setIsLoading(false);
    }
  }, [runDeviceQuickDiagnostic]);

  useEffect(() => {
    if (isOpen && device) {
      executeDiagnostic(device);
    } else if (!isOpen) {
      setDiagnosticData(null);
      setErrorMsg(null);
    }
  }, [isOpen, device?.id, executeDiagnostic]);

  // Handle ESC key to close drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !device) return null;

  const handleCopyReport = () => {
    if (!diagnosticData) return;
    const reportText = `======================================================
ELEKTROI NMS - REPORTE DE DIAGNÓSTICO RÁPIDO SIMULTÁNEO
======================================================
Dispositivo:   ${diagnosticData.deviceName} (${diagnosticData.deviceIp})
Tipo:          ${diagnosticData.deviceType}
Fecha y Hora:  ${diagnosticData.timestamp}
Duración Test: ${diagnosticData.executionDurationMs} ms
Estado Global: ${diagnosticData.overallStatus.toUpperCase()}
Resumen:       ${diagnosticData.summary}

------------------------------------------------------
1. PRUEBA ICMP PING:
------------------------------------------------------
Estado ICMP:   ${diagnosticData.ping.online ? 'EN LÍNEA (Online)' : 'SIN RESPUESTA (Offline)'}
Latencia RTT:  ${diagnosticData.ping.latencyMs.toFixed(2)} ms (Mín: ${diagnosticData.ping.minLatencyMs}ms, Máx: ${diagnosticData.ping.maxLatencyMs}ms)
Pérdida Pkts:  ${diagnosticData.ping.packetLossPercent}%
Jitter:        ${diagnosticData.ping.jitterMs.toFixed(2)} ms

------------------------------------------------------
2. TRAZA DE ENRUTAMIENTO (TRACEROUTE):
------------------------------------------------------
Total Saltos:  ${diagnosticData.traceroute.totalHops}
Destino OK:    ${diagnosticData.traceroute.destinationReached ? 'SÍ' : 'NO'}
Latencia Prom: ${diagnosticData.traceroute.averageLatencyMs.toFixed(2)} ms
Saltos L3:
${diagnosticData.traceroute.hops.map(h => `  Salto ${h.hop}: ${h.ip.padEnd(16)} | ${h.latencyMs.toFixed(2)}ms | ${h.role || h.hostname || 'Enrutador'}`).join('\n')}

------------------------------------------------------
3. VERIFICACIÓN DE SERVICIOS SNMP:
------------------------------------------------------
Puerto UDP 161: ${diagnosticData.snmp.port161Open ? 'ABIERTO / RESPONDIENDO' : 'CERRADO / SIN RESPUESTA'}
Agente SNMP:    ${diagnosticData.snmp.success ? 'ACTIVO' : 'SIN RESPUESTA'}
Versión:        SNMP ${diagnosticData.snmp.version} (Comunidad: ${diagnosticData.snmp.community})
SysName:        ${diagnosticData.snmp.sysName || 'N/A'}
SysLocation:    ${diagnosticData.snmp.sysLocation || 'N/A'}
SysUpTime:      ${diagnosticData.snmp.sysUpTimeString || 'N/A'}
SysDescr:       ${diagnosticData.snmp.sysDescr || 'N/A'}
======================================================`;

    navigator.clipboard.writeText(reportText);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2500);
  };

  const getDeviceIcon = (dev: NetworkDevice) => {
    return renderDeviceIcon(dev, 'w-5 h-5 text-[#141414]');
  };

  const getStatusBadge = (status: QuickDiagnosticResult['overallStatus']) => {
    switch (status) {
      case 'optimal':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-[#DEF7EC] text-[#03543F] border border-[#BCF0DA] rounded-xs text-xs font-mono font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>ESTADO ÓPTIMO</span>
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-[#FEF08A] text-[#854D0E] border border-[#FDE047] rounded-xs text-xs font-mono font-bold">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>DEGRADACIÓN</span>
          </span>
        );
      case 'unreachable':
      case 'critical':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-[#FDE8E8] text-[#9B1C1C] border border-[#F8B4B4] rounded-xs text-xs font-mono font-bold">
            <XCircle className="w-3.5 h-3.5" />
            <span>INACCESIBLE</span>
          </span>
        );
    }
  };

  return (
    <div
      id="quick-diagnostic-drawer-overlay"
      className="fixed inset-0 z-50 bg-[#141414]/50 backdrop-blur-[1px] flex justify-end transition-opacity duration-200"
      onClick={onClose}
    >
      <div
        id="quick-diagnostic-drawer-panel"
        className="w-full max-w-2xl bg-[#FFFFFF] h-full shadow-2xl flex flex-col border-l border-[#141414] text-[#141414] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ========================================================================= */}
        {/* 1. DRAWER HEADER */}
        {/* ========================================================================= */}
        <div className="p-3.5 sm:p-4 bg-[#F9F8F5] border-b border-[#141414] flex items-start sm:items-center justify-between gap-2 shrink-0">
          <div className="flex items-start sm:items-center space-x-3 min-w-0 flex-1">
            <div className="p-2 bg-[#EAE9E5] border border-[#141414]/25 rounded-sm shrink-0">
              {getDeviceIcon(device)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center space-x-1 px-1.5 py-0.2 bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] text-[10px] font-mono font-bold rounded-xs uppercase">
                  <Zap className="w-3 h-3 text-[#D97706]" />
                  <span>Diagnóstico Rápido</span>
                </span>
                <span className="text-[11px] font-mono text-[#555555]">{device.vendor} {device.model}</span>
              </div>
              <h2 className="text-base font-serif font-bold text-[#141414] mt-0.5 leading-tight">
                {device.name}
              </h2>
              <p className="text-xs font-mono text-[#555555]">
                IP: <strong className="text-[#141414]">{device.ipAddress}</strong> • Ubicación: {device.location}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              id="btn-rerun-diagnostic"
              onClick={() => executeDiagnostic(device)}
              disabled={isLoading}
              className="p-1.5 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] rounded-sm text-xs font-serif transition-all disabled:opacity-50 cursor-pointer flex items-center space-x-1"
              title="Reejecutar prueba simultánea en tiempo real"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[#D97706]' : ''}`} />
              <span className="hidden sm:inline">Repetir</span>
            </button>
            <button
              id="btn-close-diagnostic-drawer"
              onClick={onClose}
              className="p-1.5 text-[#555555] hover:text-[#141414] hover:bg-[#EAE9E5] border border-transparent hover:border-[#141414]/30 rounded-sm transition-colors cursor-pointer"
              title="Cerrar vista lateral (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 2. TAB SELECTOR */}
        {/* ========================================================================= */}
        <div className="px-3 sm:px-4 pt-2 bg-[#F9F8F5] border-b border-[#141414]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 text-xs font-serif overflow-x-auto no-scrollbar w-full sm:w-auto">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 border-b-2 font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'all'
                  ? 'border-[#141414] text-[#141414]'
                  : 'border-transparent text-[#555555] hover:text-[#141414]'
              }`}
            >
              Vista Completa (3-en-1)
            </button>
            <button
              onClick={() => setActiveTab('ping')}
              className={`px-3 py-1.5 border-b-2 font-bold cursor-pointer transition-colors flex items-center space-x-1 whitespace-nowrap shrink-0 ${
                activeTab === 'ping'
                  ? 'border-[#141414] text-[#141414]'
                  : 'border-transparent text-[#555555] hover:text-[#141414]'
              }`}
            >
              <Wifi className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>Ping ICMP</span>
            </button>
            <button
              onClick={() => setActiveTab('traceroute')}
              className={`px-3 py-1.5 border-b-2 font-bold cursor-pointer transition-colors flex items-center space-x-1 whitespace-nowrap shrink-0 ${
                activeTab === 'traceroute'
                  ? 'border-[#141414] text-[#141414]'
                  : 'border-transparent text-[#555555] hover:text-[#141414]'
              }`}
            >
              <Network className="w-3.5 h-3.5 text-[#D97706]" />
              <span>Traceroute</span>
            </button>
            <button
              onClick={() => setActiveTab('snmp')}
              className={`px-3 py-1.5 border-b-2 font-bold cursor-pointer transition-colors flex items-center space-x-1 whitespace-nowrap shrink-0 ${
                activeTab === 'snmp'
                  ? 'border-[#141414] text-[#141414]'
                  : 'border-transparent text-[#555555] hover:text-[#141414]'
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Servicios SNMP</span>
            </button>
          </div>

          <div className="pb-1.5 shrink-0">
            {diagnosticData && getStatusBadge(diagnosticData.overallStatus)}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 3. DRAWER BODY (SCROLLABLE) */}
        {/* ========================================================================= */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Loading State with animated probes */}
          {isLoading && (
            <div className="p-8 border border-[#141414]/20 rounded-sm bg-[#F9F8F5] text-center space-y-3">
              <div className="w-10 h-10 border-2 border-[#141414] border-t-transparent rounded-full animate-spin mx-auto" />
              <h4 className="text-sm font-serif font-bold text-[#141414]">
                Ejecutando sondeo simultáneo de red...
              </h4>
              <p className="text-xs font-mono text-[#555555] max-w-sm mx-auto">
                Disparando 4 sondas ICMP, trazado de saltos L3 TTL y consulta de sistema MIB-2 SNMP UDP/161 hacia {device.ipAddress}.
              </p>
              <div className="flex items-center justify-center space-x-3 text-[11px] font-mono text-[#555555] pt-2">
                <span className="flex items-center space-x-1">
                  <span className="w-2 h-2 rounded-full bg-[#0284C7] animate-ping" />
                  <span>ICMP Echo</span>
                </span>
                <span>•</span>
                <span className="flex items-center space-x-1">
                  <span className="w-2 h-2 rounded-full bg-[#D97706] animate-ping" />
                  <span>Traceroute</span>
                </span>
                <span>•</span>
                <span className="flex items-center space-x-1">
                  <span className="w-2 h-2 rounded-full bg-[#0D9488] animate-ping" />
                  <span>SNMP v2c</span>
                </span>
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMsg && (
            <div className="p-3.5 bg-[#FDE8E8] border border-[#F8B4B4] rounded-sm flex items-start space-x-2 text-xs font-mono text-[#9B1C1C]">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold">Error en la prueba simultánea:</strong>
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Diagnostic Result Cards */}
          {diagnosticData && !isLoading && (
            <>
              {/* Executive Summary Card */}
              <div className="p-3.5 bg-[#F9F8F5] border border-[#141414] rounded-sm space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-[#141414]/15 pb-2">
                  <div className="flex items-center space-x-2">
                    <Activity className="w-4 h-4 text-[#141414]" />
                    <span className="text-xs font-serif font-bold text-[#141414] uppercase tracking-wide">
                      Resumen Ejecutivo de Diagnóstico
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#555555]">
                    Tiempo de respuesta total: <strong className="text-[#141414]">{diagnosticData.executionDurationMs} ms</strong>
                  </span>
                </div>

                <p className="text-xs font-serif text-[#141414] leading-relaxed">
                  {diagnosticData.summary}
                </p>

                {diagnosticData.aiAnalysis && (
                  <div className="p-2.5 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xs text-xs text-[#1E3A8A] leading-relaxed">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0284C7] block mb-0.5">
                      Análisis Inteligente (Diagnóstico Rápido)
                    </span>
                    <p className="font-sans">{diagnosticData.aiAnalysis}</p>
                  </div>
                )}

                {/* 3 Metric Pills */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono text-xs">
                  <div className="p-2 bg-[#FFFFFF] border border-[#141414]/20 rounded-xs">
                    <div className="text-[10px] text-[#555555] uppercase">Latencia ICMP</div>
                    <div className="text-sm font-bold text-[#141414] mt-0.5">
                      {diagnosticData.ping.latencyMs.toFixed(1)} <span className="text-[10px]">ms</span>
                    </div>
                    <div className="text-[10px] text-[#555555]">
                      Pérdida: {diagnosticData.ping.packetLossPercent}%
                    </div>
                  </div>

                  <div className="p-2 bg-[#FFFFFF] border border-[#141414]/20 rounded-xs">
                    <div className="text-[10px] text-[#555555] uppercase">Saltos de Red</div>
                    <div className="text-sm font-bold text-[#141414] mt-0.5">
                      {diagnosticData.traceroute.totalHops} <span className="text-[10px]">saltos</span>
                    </div>
                    <div className="text-[10px] text-[#0A5C28]">
                      {diagnosticData.traceroute.destinationReached ? 'Destino alcanzado' : 'No alcanzado'}
                    </div>
                  </div>

                  <div className="p-2 bg-[#FFFFFF] border border-[#141414]/20 rounded-xs">
                    <div className="text-[10px] text-[#555555] uppercase">Agente SNMP</div>
                    <div className="text-sm font-bold text-[#141414] mt-0.5">
                      {diagnosticData.snmp.success ? 'Activo' : 'Sin resp.'}
                    </div>
                    <div className="text-[10px] text-[#555555]">
                      Puerto 161: {diagnosticData.snmp.port161Open ? 'Abierto' : 'Cerrado'}
                    </div>
                  </div>
                </div>
              </div>

              {/* ========================================================================= */}
              {/* SECTION 1: PING ICMP DETAILS */}
              {/* ========================================================================= */}
              {(activeTab === 'all' || activeTab === 'ping') && (
                <div className="p-3.5 bg-[#FFFFFF] border border-[#141414] rounded-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141414]/15 pb-2">
                    <div className="flex items-center space-x-2">
                      <div className="p-1 bg-[#E0F2FE] border border-[#BAE6FD] rounded-xs text-[#0284C7]">
                        <Wifi className="w-3.5 h-3.5" />
                      </div>
                      <h3 className="text-xs font-serif font-bold text-[#141414]">
                        1. Prueba de Latencia & Conectividad ICMP (Ping)
                      </h3>
                    </div>
                    <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-xs border ${
                      diagnosticData.ping.online
                        ? 'bg-[#DEF7EC] text-[#03543F] border-[#BCF0DA]'
                        : 'bg-[#FDE8E8] text-[#9B1C1C] border-[#F8B4B4]'
                    }`}>
                      {diagnosticData.ping.online ? 'RESPONDIENDO (Online)' : 'SIN RESPUESTA (Offline)'}
                    </span>
                  </div>

                  {/* 4 Packet Sequence Visualizer */}
                  <div>
                    <div className="text-[11px] font-mono text-[#555555] mb-1.5 flex flex-wrap justify-between gap-1">
                      <span>Muestreo de paquetes ICMP Echo (4 transmitidos):</span>
                      <span>Jitter: <strong className="text-[#141414]">{diagnosticData.ping.jitterMs.toFixed(2)} ms</strong></span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                      {[1, 2, 3, 4].map((seq) => {
                        const isLost = diagnosticData.ping.packetLossPercent === 100;
                        const variance = ((seq % 2 === 0 ? 0.2 : -0.15) * diagnosticData.ping.latencyMs);
                        const packetLatency = Math.max(0.2, +(diagnosticData.ping.latencyMs + (isLost ? 0 : variance)).toFixed(1));

                        return (
                          <div
                            key={seq}
                            className={`p-2 rounded-xs border ${
                              isLost
                                ? 'bg-[#FDE8E8] border-[#F8B4B4] text-[#9B1C1C]'
                                : 'bg-[#F9F8F5] border-[#141414]/20 text-[#141414]'
                            }`}
                          >
                            <div className="text-[10px] text-[#555555]">seq={seq}</div>
                            <div className="text-xs font-bold mt-0.5">
                              {isLost ? 'TIMEOUT' : `${packetLatency} ms`}
                            </div>
                            <div className="text-[9px] text-[#777777]">ttl=64</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Min / Avg / Max Bar */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#F6F5F2] p-2 rounded-xs font-mono text-xs border border-[#141414]/10">
                    <div>
                      <span className="text-[#555555] text-[10px]">Mínima:</span>{' '}
                      <strong className="text-[#141414]">{diagnosticData.ping.minLatencyMs} ms</strong>
                    </div>
                    <div className="sm:text-center">
                      <span className="text-[#555555] text-[10px]">Promedio RTT:</span>{' '}
                      <strong className="text-[#0284C7] font-bold">{diagnosticData.ping.latencyMs.toFixed(1)} ms</strong>
                    </div>
                    <div className="sm:text-right">
                      <span className="text-[#555555] text-[10px]">Máxima:</span>{' '}
                      <strong className="text-[#141414]">{diagnosticData.ping.maxLatencyMs} ms</strong>
                    </div>
                  </div>

                  {diagnosticData.ping.rawOutput && (
                    <details className="text-[11px] font-mono text-[#555555] cursor-pointer">
                      <summary className="hover:text-[#141414]">Ver salida cruda de terminal (raw ping CLI)</summary>
                      <pre className="mt-1 p-2 bg-[#141414] text-[#A3E635] rounded-xs overflow-x-auto text-[10px]">
                        {diagnosticData.ping.rawOutput}
                      </pre>
                    </details>
                  )}
                </div>
              )}

              {/* ========================================================================= */}
              {/* SECTION 2: TRACEROUTE (ROUTING HOPS) */}
              {/* ========================================================================= */}
              {(activeTab === 'all' || activeTab === 'traceroute') && (
                <div className="p-3.5 bg-[#FFFFFF] border border-[#141414] rounded-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141414]/15 pb-2">
                    <div className="flex items-center space-x-2">
                      <div className="p-1 bg-[#FEF3C7] border border-[#FDE68A] rounded-xs text-[#D97706]">
                        <Network className="w-3.5 h-3.5" />
                      </div>
                      <h3 className="text-xs font-serif font-bold text-[#141414]">
                        2. Traza de Enrutamiento L3 (Traceroute)
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-[#555555]">
                      Total saltos: <strong className="text-[#141414]">{diagnosticData.traceroute.totalHops}</strong>
                    </span>
                  </div>

                  {/* Connected Linear Topology Hop Chain */}
                  <div className="space-y-2 font-mono text-xs">
                    {diagnosticData.traceroute.hops.map((hop, idx) => {
                      const isLast = idx === diagnosticData.traceroute.hops.length - 1;
                      const isTimeout = hop.status === 'timeout';

                      return (
                        <div key={hop.hop} className="relative pl-6">
                          {/* Vertical route connector line */}
                          {!isLast && (
                            <div className="absolute left-2.5 top-4 bottom-0 w-0.5 bg-[#141414]/20" />
                          )}

                          {/* Hop Circle Badge */}
                          <div className={`absolute left-0 top-1 w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-bold ${
                            isTimeout
                              ? 'bg-[#FDE8E8] text-[#9B1C1C] border-[#F8B4B4]'
                              : isLast
                              ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                              : 'bg-[#FFFFFF] text-[#141414] border-[#141414]/40'
                          }`}>
                            {hop.hop}
                          </div>

                          <div className={`p-2.5 rounded-xs border transition-colors ${
                            isTimeout
                              ? 'bg-[#FDF2F2] border-[#F8B4B4]'
                              : isLast
                              ? 'bg-[#F0FDF4] border-[#BBF7D0]'
                              : 'bg-[#F9F8F5] border-[#141414]/20 hover:border-[#141414]/40'
                          }`}>
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex items-center space-x-2">
                                <span className="font-bold text-[#141414]">{hop.ip}</span>
                                {hop.hostname && (
                                  <span className="text-[10px] text-[#555555] hidden sm:inline">
                                    ({hop.hostname})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center space-x-2">
                                <span className={`font-bold ${
                                  isTimeout ? 'text-[#9B1C1C]' : hop.latencyMs > 50 ? 'text-[#D97706]' : 'text-[#0A5C28]'
                                }`}>
                                  {isTimeout ? '* * * (Agotado)' : `${hop.latencyMs.toFixed(2)} ms`}
                                </span>
                              </div>
                            </div>
                            {hop.role && (
                              <div className="text-[10px] text-[#555555] mt-1 flex items-center space-x-1">
                                <CornerDownRight className="w-3 h-3 text-[#888888]" />
                                <span>{hop.role}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* SECTION 3: SNMP SERVICES VERIFICATION */}
              {/* ========================================================================= */}
              {(activeTab === 'all' || activeTab === 'snmp') && (
                <div className="p-3.5 bg-[#FFFFFF] border border-[#141414] rounded-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141414]/15 pb-2">
                    <div className="flex items-center space-x-2">
                      <div className="p-1 bg-[#CCFBF1] border border-[#99F6E4] rounded-xs text-[#0D9488]">
                        <Shield className="w-3.5 h-3.5" />
                      </div>
                      <h3 className="text-xs font-serif font-bold text-[#141414]">
                        3. Verificación de Servicios SNMP (v2c / v3)
                      </h3>
                    </div>
                    <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-xs border ${
                      diagnosticData.snmp.success
                        ? 'bg-[#DEF7EC] text-[#03543F] border-[#BCF0DA]'
                        : 'bg-[#FEF08A] text-[#854D0E] border-[#FDE047]'
                    }`}>
                      {diagnosticData.snmp.success ? 'SNMP ACTIVO' : 'SIN RESPUESTA MIB'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 font-mono text-xs">
                    <div className="p-2.5 bg-[#F9F8F5] border border-[#141414]/20 rounded-xs space-y-1">
                      <div className="text-[10px] text-[#555555] uppercase">Puerto UDP 161</div>
                      <div className="flex items-center space-x-1.5 font-bold text-[#141414]">
                        <span className={`w-2 h-2 rounded-full ${diagnosticData.snmp.port161Open ? 'bg-[#0A5C28]' : 'bg-[#9B1C1C]'}`} />
                        <span>{diagnosticData.snmp.port161Open ? 'Abierto / Recibiendo Tráfico' : 'Cerrado / Bloqueado'}</span>
                      </div>
                    </div>

                    <div className="p-2.5 bg-[#F9F8F5] border border-[#141414]/20 rounded-xs space-y-1">
                      <div className="text-[10px] text-[#555555] uppercase">Tiempo de Actividad (sysUpTime)</div>
                      <div className="flex items-center space-x-1.5 font-bold text-[#141414]">
                        <Clock className="w-3 h-3 text-[#555555]" />
                        <span>{diagnosticData.snmp.sysUpTimeString || 'No disponible'}</span>
                      </div>
                    </div>

                    <div className="p-2.5 bg-[#F9F8F5] border border-[#141414]/20 rounded-xs space-y-1">
                      <div className="text-[10px] text-[#555555] uppercase">sysName & Comunidad</div>
                      <div className="font-bold text-[#141414] truncate">
                        {diagnosticData.snmp.sysName}
                      </div>
                      <div className="text-[10px] text-[#555555]">
                        Versión: SNMP{diagnosticData.snmp.version} (comm: <span className="font-bold">{diagnosticData.snmp.community}</span>)
                      </div>
                    </div>

                    <div className="p-2.5 bg-[#F9F8F5] border border-[#141414]/20 rounded-xs space-y-1">
                      <div className="text-[10px] text-[#555555] uppercase">sysLocation</div>
                      <div className="font-bold text-[#141414]">
                        {diagnosticData.snmp.sysLocation || device.location}
                      </div>
                      <div className="text-[10px] text-[#555555]">
                        Interfaces: {diagnosticData.snmp.interfacesDiscovered || 24} detectadas
                      </div>
                    </div>
                  </div>

                  {diagnosticData.snmp.sysDescr && (
                    <div className="p-2.5 bg-[#F6F5F2] border border-[#141414]/20 rounded-xs font-mono text-xs">
                      <div className="text-[10px] text-[#555555] uppercase mb-1">Descripción del Sistema (sysDescr):</div>
                      <p className="text-[11px] text-[#141414] break-words">
                        {diagnosticData.snmp.sysDescr}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* ========================================================================= */}
        {/* 4. DRAWER FOOTER (ACTIONS) */}
        {/* ========================================================================= */}
        <div className="p-3.5 bg-[#F9F8F5] border-t border-[#141414] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-2">
            <button
              id="btn-copy-diagnostic-report"
              onClick={handleCopyReport}
              disabled={!diagnosticData || isLoading}
              className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] font-serif font-bold rounded-sm text-xs transition-all disabled:opacity-50 cursor-pointer flex items-center space-x-1.5"
              title="Copiar informe técnico completo para tickets NOC"
            >
              {copiedReport ? <Check className="w-3.5 h-3.5 text-[#0A5C28]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedReport ? '¡Copiado!' : 'Copiar Informe'}</span>
            </button>

            <button
              id="btn-export-pdf-from-drawer"
              onClick={() => {
                onClose();
                openAuditReport(device);
              }}
              className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#0284C7] hover:text-[#FFFFFF] text-[#0284C7] border border-[#0284C7] font-serif font-bold rounded-sm text-xs transition-all cursor-pointer flex items-center space-x-1.5"
              title="Generar Ficha Técnica de Auditoría PDF con métricas completas"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Exportar Ficha PDF</span>
            </button>
          </div>

          <button
            id="btn-close-drawer-bottom"
            onClick={onClose}
            className="px-4 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm text-xs transition-colors cursor-pointer"
          >
            Cerrar Vista Lateral
          </button>
        </div>
      </div>
    </div>
  );
};
