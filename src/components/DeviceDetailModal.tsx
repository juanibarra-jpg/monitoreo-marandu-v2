import React, { useState } from 'react';
import {
  X,
  Activity,
  Server,
  Network,
  PhoneCall,
  Printer,
  BatteryCharging,
  Clock,
  MapPin,
  Shield,
  Wifi,
  Radio,
  Cpu,
  HardDrive,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Zap,
  RotateCw,
  Sliders,
  Layers,
  FileText,
  Terminal,
  Play,
  Moon,
  Sunrise,
  Wrench,
  ShieldCheck,
  Check,
  ChevronDown,
  Calendar
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip
} from 'recharts';
import { NetworkDevice, SwitchPort, RealPingResult, RealPortResult, AvailabilityProfile, DeviceType } from '../types';
import { useNetwork } from '../context/NetworkContext';
import {
  DEVICE_TYPE_CATALOG,
  getDeviceLocationMeta,
  getDeviceTypeLabel,
  renderDeviceIcon
} from '../utils/deviceMeta';

interface DeviceDetailModalProps {
  device: NetworkDevice;
  onClose: () => void;
  onManualPoll: () => void;
}

export const DeviceDetailModal: React.FC<DeviceDetailModalProps> = ({
  device,
  onClose,
  onManualPoll
}) => {
  const {
    theme,
    locations,
    updateRealDevice,
    testRealPing,
    testRealPorts,
    testRealSnmp,
    openAuditReport,
    openQuickDiagnostic,
    setDeviceAvailabilityProfile,
    setDeviceMaintenance
  } = useNetwork();
  const [isUpdatingMeta, setIsUpdatingMeta] = useState<boolean>(false);
  const locMeta = getDeviceLocationMeta(device, locations);
  const [selectedPort, setSelectedPort] = useState<SwitchPort | null>(
    device.switchMetrics?.ports[0] || null
  );
  const [activeTab, setActiveTab] = useState<'metrics' | 'availability' | 'ports' | 'services' | 'snmp' | 'diagnostics'>('metrics');

  // Diagnostics Tab State
  const [isPinging, setIsPinging] = useState<boolean>(false);
  const [livePingResult, setLivePingResult] = useState<RealPingResult | null>(null);
  const [isCheckingPorts, setIsCheckingPorts] = useState<boolean>(false);
  const [livePortResults, setLivePortResults] = useState<RealPortResult[] | null>(null);
  const [isQueryingSnmp, setIsQueryingSnmp] = useState<boolean>(false);
  const [liveSnmpData, setLiveSnmpData] = useState<any>(null);

  const chartColor = theme === 'marandu' ? '#0095D9' : theme === 'marandu-dark' ? '#38BDF8' : theme === 'terminal' ? '#4ADE80' : theme === 'cyber' ? '#38BDF8' : theme === 'slate' ? '#2563EB' : theme === 'bauhaus' ? '#DE3831' : theme === 'ubiquiti' ? '#006FFF' : theme === 'glacier' ? '#4A7C9D' : '#141414';
  const tooltipBg = theme === 'marandu-dark' ? '#111D2E' : theme === 'terminal' ? '#0E1711' : theme === 'cyber' ? '#111827' : theme === 'ubiquiti' ? '#161B22' : '#FFFFFF';
  const tooltipBorder = theme === 'marandu' ? '#DCE4EE' : theme === 'marandu-dark' ? '#1F334D' : theme === 'terminal' ? '#1C4023' : theme === 'cyber' ? '#243040' : theme === 'slate' ? '#CBD5E1' : theme === 'ubiquiti' ? '#293140' : theme === 'glacier' ? '#C2D1E0' : '#141414';
  const tooltipText = theme === 'marandu' ? '#0F172A' : theme === 'marandu-dark' ? '#F1F5F9' : theme === 'terminal' ? '#4ADE80' : theme === 'cyber' ? '#F1F5F9' : theme === 'ubiquiti' ? '#F0F3F9' : theme === 'glacier' ? '#1E293B' : '#141414';
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Availability profile state
  const currentProfile: AvailabilityProfile = device.availabilityProfile || (device.sleepScheduleEnabled ? 'scheduled_sleep' : 'always_active_24_7');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState<boolean>(false);

  // Maintenance mode state
  const [maintReason, setMaintReason] = useState<string>(device.maintenanceReason || 'Mantenimiento preventivo de hardware');
  const [maintTimeoutHours, setMaintTimeoutHours] = useState<number>(device.maintenanceTimeoutHours || 2);
  const [isSavingMaint, setIsSavingMaint] = useState<boolean>(false);
  const [maintNotification, setMaintNotification] = useState<string | null>(null);

  const handleProfileChange = async (newProfile: AvailabilityProfile) => {
    setIsUpdatingProfile(true);
    try {
      await setDeviceAvailabilityProfile(device.id, newProfile);
      setMaintNotification(`Perfil cambiado a: ${newProfile === 'scheduled_sleep' ? 'Modo Descanso' : newProfile === 'always_active_24_7' ? 'Siempre Activo 24/7' : 'Apagado Ocasional'}`);
      setTimeout(() => setMaintNotification(null), 3000);
    } catch (err) {
      console.error('Error al actualizar perfil:', err);
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleToggleMaintenance = async (active: boolean) => {
    setIsSavingMaint(true);
    try {
      await setDeviceMaintenance(
        device.id,
        active,
        active ? (maintReason.trim() || 'Mantenimiento programado de hardware/software') : undefined,
        active ? (maintTimeoutHours > 0 ? maintTimeoutHours : undefined) : undefined
      );
      setMaintNotification(active ? 'Modo Mantenimiento ACTIVADO. Alertas suprimidas para este equipo.' : 'Mantenimiento FINALIZADO. Monitoreo regular reanudado.');
      setTimeout(() => setMaintNotification(null), 3500);
    } catch (err) {
      console.error('Error al cambiar mantenimiento:', err);
    } finally {
      setIsSavingMaint(false);
    }
  };

  const handleChangeLocation = async (nextLocationId: string) => {
    const loc = locations.find(l => l.id === nextLocationId);
    if (!loc) return;
    setIsUpdatingMeta(true);
    try {
      await updateRealDevice(device.id, {
        locationId: loc.id,
        locationGroup: loc.groupType,
        locationName: loc.name
      });
    } finally {
      setIsUpdatingMeta(false);
    }
  };

  const handleChangeType = async (nextType: DeviceType) => {
    setIsUpdatingMeta(true);
    try {
      await updateRealDevice(device.id, { type: nextType });
    } finally {
      setIsUpdatingMeta(false);
    }
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    onManualPoll();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const handleRunLivePing = async () => {
    setIsPinging(true);
    setLivePingResult(null);
    try {
      const res = await testRealPing(device.ipAddress, 4);
      setLivePingResult(res);
    } catch (err) {
      console.error('Live ping failed:', err);
    } finally {
      setIsPinging(false);
    }
  };

  const handleRunLivePorts = async () => {
    setIsCheckingPorts(true);
    setLivePortResults(null);
    try {
      const ports = [22, 80, 443, 161, 8291, 5060, 9100, 3389];
      const res = await testRealPorts(device.ipAddress, ports);
      setLivePortResults(res);
    } catch (err) {
      console.error('Live port check failed:', err);
    } finally {
      setIsCheckingPorts(false);
    }
  };

  const handleRunLiveSnmp = async () => {
    setIsQueryingSnmp(true);
    setLiveSnmpData(null);
    try {
      const res = await testRealSnmp(device.ipAddress, 'public');
      setLiveSnmpData(res);
    } catch (err) {
      console.error('Live SNMP query failed:', err);
    } finally {
      setIsQueryingSnmp(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#141414]/50 backdrop-blur-[2px] overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-[#E4E3E0] border border-[#141414] rounded-sm shadow-none overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="p-3 sm:p-4 border-b border-[#141414] bg-[#FFFFFF] flex flex-col sm:flex-row sm:items-start justify-between gap-3 shrink-0">
          <div className="flex items-start space-x-3 min-w-0 flex-1">
            <div className="p-2 sm:p-2.5 bg-[#EAE9E5] border border-[#141414] rounded-sm text-[#141414] shrink-0">
              {renderDeviceIcon(device, 'w-5 h-5')}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h3 className="text-base font-serif font-bold text-[#141414]">{device.name}</h3>
                <span className="text-xs font-mono px-2 py-0.5 rounded-sm bg-[#EAE9E5] text-[#141414] border border-[#141414]/30">
                  {device.hostname}
                </span>
                {/* Status Badge */}
                <span className={`text-[11px] font-mono px-2 py-0.5 rounded-sm font-bold uppercase tracking-wider flex items-center space-x-1 ${
                  device.isMaintenance || device.status === 'maintenance'
                    ? 'bg-[#FFF7ED] text-[#C2410C] border border-[#F97316]'
                    : device.status === 'online'
                    ? 'bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]'
                    : device.status === 'warning'
                    ? 'bg-[#FEF5E7] text-[#8C5302] border border-[#8C5302]'
                    : device.status === 'modo_descanso'
                    ? 'bg-[#EEF2FF] text-[#4338CA] border border-[#6366F1]'
                    : device.status === 'descanso_probable'
                    ? 'bg-[#FAF5FF] text-[#7C3AED] border border-[#A855F7]'
                    : device.status === 'esperando_encendido'
                    ? 'bg-[#FFFBEB] text-[#B45309] border border-[#F59E0B]'
                    : 'bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]'
                }`}>
                  {(device.isMaintenance || device.status === 'maintenance') && <Wrench className="w-3 h-3 mr-1 text-[#C2410C]" />}
                  {device.status === 'modo_descanso' && <Moon className="w-3 h-3 mr-1" />}
                  {device.status === 'descanso_probable' && <Clock className="w-3 h-3 mr-1" />}
                  {device.status === 'esperando_encendido' && <Sunrise className="w-3 h-3 mr-1" />}
                  <span>{device.isMaintenance || device.status === 'maintenance' ? 'MANTENIMIENTO' : device.status}</span>
                </span>

                {/* Profile Badge */}
                <span className={`text-[11px] font-mono px-2 py-0.5 rounded-sm font-bold border flex items-center space-x-1 ${
                  currentProfile === 'scheduled_sleep'
                    ? 'bg-[#EEF2FF] text-[#4338CA] border-[#6366F1]'
                    : currentProfile === 'always_active_24_7'
                    ? 'bg-[#ECFDF5] text-[#065F46] border-[#10B981]'
                    : 'bg-[#FFFBEB] text-[#92400E] border-[#F59E0B]'
                }`}
                title={
                  currentProfile === 'scheduled_sleep'
                    ? 'Perfil 1: Descanso Programado (PCs de oficina, impresoras)'
                    : currentProfile === 'always_active_24_7'
                    ? 'Perfil 2: Siempre Activo 24/7 (Servidores, Routers, Switches)'
                    : 'Perfil 3: Apagado Ocasional / Variable (Laptops de guardia, puestos auxiliares)'
                }>
                  {currentProfile === 'scheduled_sleep' && <Moon className="w-3 h-3" />}
                  {currentProfile === 'always_active_24_7' && <Shield className="w-3 h-3" />}
                  {currentProfile === 'occasional_variable' && <RotateCw className="w-3 h-3" />}
                  <span>
                    {currentProfile === 'scheduled_sleep' ? 'Descanso Programado' : currentProfile === 'always_active_24_7' ? '24/7 Crítico' : 'Apagado Ocasional'}
                  </span>
                </span>

                {/* Quick Maintenance Badge / Action */}
                {device.isMaintenance && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-sm font-bold bg-[#FFEDD5] text-[#9A3412] border border-[#F97316] flex items-center space-x-1 animate-pulse" title="Alertas silenciadas por mantenimiento técnico">
                    <Wrench className="w-3 h-3" />
                    <span>Silenciado</span>
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#555555] font-mono">
                <span>IP: <strong className="text-[#141414]">{device.ipAddress}</strong></span>
                <span className="inline-flex items-center space-x-1">
                  <span>{locMeta.groupType === 'zona' ? 'Zona:' : 'Nodo:'}</span>
                  <select
                    value={locMeta.id}
                    disabled={isUpdatingMeta}
                    onChange={(e) => handleChangeLocation(e.target.value)}
                    className="bg-[#F6F5F2] border border-[#141414]/30 rounded-xs px-1.5 py-0.5 text-[11px] font-serif font-bold text-[#141414] cursor-pointer"
                    title="Reasignar Nodo o Zona"
                  >
                    <optgroup label="Nodos">
                      {locations.filter(l => l.groupType === 'nodo').map(l => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                      ))}
                    </optgroup>
                    {locations.some(l => l.groupType === 'zona') && (
                      <optgroup label="Zonas">
                        {locations.filter(l => l.groupType === 'zona').map(l => (
                          <option key={l.id} value={l.id}>{l.name}</option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </span>
                <span className="inline-flex items-center space-x-1">
                  <span>Tipo:</span>
                  <select
                    value={device.type}
                    disabled={isUpdatingMeta}
                    onChange={(e) => handleChangeType(e.target.value as DeviceType)}
                    className="bg-[#F6F5F2] border border-[#141414]/30 rounded-xs px-1.5 py-0.5 text-[11px] font-serif font-bold text-[#141414] cursor-pointer"
                    title={`Tipo actual: ${getDeviceTypeLabel(device)}`}
                  >
                    {DEVICE_TYPE_CATALOG.map(meta => (
                      <option key={meta.type} value={meta.type}>{meta.label}</option>
                    ))}
                  </select>
                </span>
                <span>MAC: {device.macAddress}</span>
                <span>SNMP: {device.snmpVersion}</span>
                <span>Uptime: {device.uptimeDays.toFixed(1)} días</span>
                <span>Último sondeo: {device.lastPolled}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0 self-end sm:self-auto">
            <button
              onClick={() => openQuickDiagnostic(device)}
              className="px-2.5 py-1.5 rounded-sm bg-[#FFFBEB] hover:bg-[#D97706] hover:text-[#FFFFFF] text-[#92400E] border border-[#FCD34D] text-xs font-serif font-bold transition-all flex items-center space-x-1.5 cursor-pointer group"
              title="Ejecutar Diagnóstico Rápido: Ping, Traceroute y SNMP simultáneos"
            >
              <Zap className="w-3.5 h-3.5 text-[#D97706] group-hover:text-[#FFFFFF] transition-colors" />
              <span className="hidden sm:inline">Diagnóstico Rápido</span>
            </button>
            <button
              onClick={() => openAuditReport(device)}
              className="px-2.5 py-1.5 rounded-sm bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] text-xs font-serif font-bold transition-all flex items-center space-x-1.5 cursor-pointer group"
              title="Generar y descargar informe de auditoría técnica en PDF para este dispositivo"
            >
              <FileText className="w-3.5 h-3.5 text-[#0284C7] group-hover:text-[#FFFFFF] transition-colors" />
              <span className="hidden sm:inline">Exportar PDF</span>
            </button>
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className={`p-1.5 rounded-sm bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] transition-all ${
                isRefreshing ? 'animate-spin' : ''
              }`}
              title="Consultar métricas SNMP ahora"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-sm bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] transition-all"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Device Sub-navigation tabs */}
        <div className="px-3 sm:px-4 border-b border-[#141414] bg-[#EAE9E5] flex items-center gap-3 sm:gap-4 text-xs overflow-x-auto no-scrollbar shrink-0">
          <button
            onClick={() => setActiveTab('metrics')}
            className={`py-2 font-serif font-bold border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'metrics'
                ? 'border-[#141414] text-[#141414]'
                : 'border-transparent text-[#555555] hover:text-[#141414]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Métricas & Telemetría</span>
          </button>

          <button
            onClick={() => setActiveTab('availability')}
            className={`py-2 font-serif font-bold border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'availability'
                ? 'border-[#141414] text-[#141414]'
                : 'border-transparent text-[#555555] hover:text-[#141414]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Perfil & Mantenimiento</span>
            {device.isMaintenance && (
              <span className="w-2 h-2 rounded-full bg-[#F97316] animate-pulse ml-0.5" />
            )}
          </button>

          {device.switchMetrics && (
            <button
              onClick={() => setActiveTab('ports')}
              className={`py-2 font-serif font-bold border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap shrink-0 ${
                activeTab === 'ports'
                  ? 'border-[#141414] text-[#141414]'
                  : 'border-transparent text-[#555555] hover:text-[#141414]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Matriz de Puertos ({device.switchMetrics.portsUp}/{device.switchMetrics.portsTotal} Up)</span>
            </button>
          )}

          {device.serverMetrics && (
            <button
              onClick={() => setActiveTab('services')}
              className={`py-2 font-serif font-bold border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap shrink-0 ${
                activeTab === 'services'
                  ? 'border-[#141414] text-[#141414]'
                  : 'border-transparent text-[#555555] hover:text-[#141414]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Servicios Críticos ({device.serverMetrics.services.length})</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('snmp')}
            className={`py-2 font-serif font-bold border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'snmp'
                ? 'border-[#141414] text-[#141414]'
                : 'border-transparent text-[#555555] hover:text-[#141414]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>OIDs & MIBs SNMP</span>
          </button>

          <button
            onClick={() => setActiveTab('diagnostics')}
            className={`py-2 font-serif font-bold border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'diagnostics'
                ? 'border-[#141414] text-[#141414]'
                : 'border-transparent text-[#555555] hover:text-[#141414]'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Diagnóstico en Vivo (ICMP / TCP)</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* Global Maintenance Alert Banner across all tabs */}
          {device.isMaintenance && (
            <div className="bg-[#FFF7ED] border border-[#F97316] p-3 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-none">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-[#FFEDD5] border border-[#FDBA74] rounded-sm text-[#C2410C]">
                  <Wrench className="w-5 h-5 animate-bounce" />
                </div>
                <div>
                  <div className="font-serif font-bold text-xs text-[#9A3412] flex items-center space-x-1.5">
                    <span>EQUIPO EN MODO MANTENIMIENTO ACTIVO</span>
                    <span className="text-[10px] font-mono font-normal px-1.5 py-0.5 bg-[#FFEDD5] text-[#C2410C] rounded-xs">
                      Alertas Suprimidas
                    </span>
                  </div>
                  <div className="text-[11px] text-[#C2410C] font-mono mt-0.5">
                    <strong>Motivo:</strong> {device.maintenanceReason || 'Intervención de hardware/software'}
                    {device.maintenanceExpiresAt ? (
                      <span> • <strong>Auto-expira:</strong> {new Date(device.maintenanceExpiresAt).toLocaleTimeString()} ({Math.max(0, Math.round((new Date(device.maintenanceExpiresAt).getTime() - Date.now()) / 60000))} min restantes)</span>
                    ) : (
                      <span> • <strong>Duración:</strong> Manual (sin auto-expiración)</span>
                    )}
                  </div>
                </div>
              </div>
              <button
                onClick={() => handleToggleMaintenance(false)}
                disabled={isSavingMaint}
                className="px-3 py-1.5 bg-[#C2410C] hover:bg-[#9A3412] text-[#FFFFFF] font-serif font-bold text-xs rounded-sm transition-colors cursor-pointer whitespace-nowrap self-start sm:self-center"
              >
                Finalizar Mantenimiento
              </button>
            </div>
          )}

          {/* TAB: AVAILABILITY & MAINTENANCE */}
          {activeTab === 'availability' && (
            <div className="space-y-4">
              {maintNotification && (
                <div className="p-3 bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28] rounded-sm font-mono text-xs font-bold flex items-center justify-between animate-fade-in">
                  <span>✓ {maintNotification}</span>
                  <button onClick={() => setMaintNotification(null)} className="text-[#0A5C28] hover:opacity-75">✕</button>
                </div>
              )}

              {/* Grid with Availability Profiles and Maintenance Mode */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 1. SELECCIÓN DE PERFIL DE DISPONIBILIDAD */}
                <div className="bg-[#FFFFFF] p-4 rounded-sm border border-[#141414] space-y-3">
                  <div className="border-b border-[#141414]/15 pb-2 flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-2">
                        <ShieldCheck className="w-4 h-4 text-[#141414]" />
                        <span>Perfil de Disponibilidad</span>
                      </h4>
                      <p className="text-[11px] text-[#555555] font-serif">
                        Define la política de tolerancia y supresión de alertas de apagado para este host.
                      </p>
                    </div>
                    {isUpdatingProfile && (
                      <span className="text-[10px] font-mono text-[#0A5C28] animate-pulse">Guardando...</span>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {/* Perfil 1: scheduled_sleep */}
                    <div
                      onClick={() => handleProfileChange('scheduled_sleep')}
                      className={`p-3 rounded-sm border cursor-pointer transition-all ${
                        currentProfile === 'scheduled_sleep'
                          ? 'bg-[#EEF2FF] border-[#6366F1] text-[#1E1B4B] shadow-xs'
                          : 'bg-[#F9F8F5] border-[#D1D5DB] text-[#374151] hover:bg-[#F3F4F6]'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center space-x-2.5">
                          <input
                            type="radio"
                            id="profile-scheduled-sleep"
                            name="deviceAvailabilityProfile"
                            checked={currentProfile === 'scheduled_sleep'}
                            onChange={() => handleProfileChange('scheduled_sleep')}
                            className="accent-[#4338CA] cursor-pointer w-4 h-4"
                          />
                          <label htmlFor="profile-scheduled-sleep" className="font-serif font-bold text-xs flex items-center space-x-1.5 cursor-pointer">
                            <Moon className="w-4 h-4 text-[#4338CA]" />
                            <span>Perfil 1: Modo Descanso Programado</span>
                          </label>
                        </div>
                        {currentProfile === 'scheduled_sleep' && (
                          <span className="text-[10px] font-mono font-bold text-[#4338CA] bg-[#E0E7FF] px-2 py-0.5 rounded-xs border border-[#C7D2FE]">
                            ASIGNADO
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] text-[#4B5563] pl-6.5 font-serif leading-relaxed">
                        <strong>Default para PCs de oficina e impresoras.</strong> Suprime alertas de fuera de línea durante:
                      </p>
                      <ul className="mt-1 pl-9 list-disc text-[10px] font-mono text-[#555555] space-y-0.5">
                        <li>Lunes a Viernes: 13:00 / 14:00 hs hasta 07:00 hs del día siguiente.</li>
                        <li>Fines de Semana: Sábados y Domingos 24 horas de corrido.</li>
                        <li>Feriados y Asuetos: Modo descanso permanente.</li>
                        <li>Ventana de encendido matutino: Tolerancia 07:00 a 07:15 hs.</li>
                      </ul>
                    </div>

                    {/* Perfil 2: always_active_24_7 */}
                    <div
                      onClick={() => handleProfileChange('always_active_24_7')}
                      className={`p-3 rounded-sm border cursor-pointer transition-all ${
                        currentProfile === 'always_active_24_7'
                          ? 'bg-[#ECFDF5] border-[#10B981] text-[#064E3B] shadow-xs'
                          : 'bg-[#F9F8F5] border-[#D1D5DB] text-[#374151] hover:bg-[#F3F4F6]'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center space-x-2.5">
                          <input
                            type="radio"
                            id="profile-always-active"
                            name="deviceAvailabilityProfile"
                            checked={currentProfile === 'always_active_24_7'}
                            onChange={() => handleProfileChange('always_active_24_7')}
                            className="accent-[#059669] cursor-pointer w-4 h-4"
                          />
                          <label htmlFor="profile-always-active" className="font-serif font-bold text-xs flex items-center space-x-1.5 cursor-pointer">
                            <Shield className="w-4 h-4 text-[#059669]" />
                            <span>Perfil 2: Siempre Activo (24/7 - Crítico)</span>
                          </label>
                        </div>
                        {currentProfile === 'always_active_24_7' && (
                          <span className="text-[10px] font-mono font-bold text-[#059669] bg-[#D1FAE5] px-2 py-0.5 rounded-xs border border-[#A7F3D0]">
                            ASIGNADO
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] text-[#4B5563] pl-6.5 font-serif leading-relaxed">
                        <strong>Para servidores, routers, switches y enlaces troncales.</strong> NUNCA entra en modo descanso.
                      </p>
                      <ul className="mt-1 pl-9 list-disc text-[10px] font-mono text-[#555555] space-y-0.5">
                        <li>Monitoreo activo ininterrumpido 24 horas, los 365 días del año.</li>
                        <li>Dispara alerta crítica inmediata y notificación ante pérdida de ICMP.</li>
                      </ul>
                    </div>

                    {/* Perfil 3: occasional_variable */}
                    <div
                      onClick={() => handleProfileChange('occasional_variable')}
                      className={`p-3 rounded-sm border cursor-pointer transition-all ${
                        currentProfile === 'occasional_variable'
                          ? 'bg-[#FFFBEB] border-[#F59E0B] text-[#78350F] shadow-xs'
                          : 'bg-[#F9F8F5] border-[#D1D5DB] text-[#374151] hover:bg-[#F3F4F6]'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center space-x-2.5">
                          <input
                            type="radio"
                            id="profile-occasional-variable"
                            name="deviceAvailabilityProfile"
                            checked={currentProfile === 'occasional_variable'}
                            onChange={() => handleProfileChange('occasional_variable')}
                            className="accent-[#D97706] cursor-pointer w-4 h-4"
                          />
                          <label htmlFor="profile-occasional-variable" className="font-serif font-bold text-xs flex items-center space-x-1.5 cursor-pointer">
                            <RotateCw className="w-4 h-4 text-[#D97706]" />
                            <span>Perfil 3: Apagado Ocasional / Variable</span>
                          </label>
                        </div>
                        {currentProfile === 'occasional_variable' && (
                          <span className="text-[10px] font-mono font-bold text-[#D97706] bg-[#FEF3C7] px-2 py-0.5 rounded-xs border border-[#FDE68A]">
                            ASIGNADO
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] text-[#4B5563] pl-6.5 font-serif leading-relaxed">
                        <strong>Para equipos no críticos con apagado impredecible</strong> (laptops de guardia, puestos auxiliares o impresoras secundarias).
                      </p>
                      <ul className="mt-1 pl-9 list-disc text-[10px] font-mono text-[#555555] space-y-0.5">
                        <li>Tolerancia flexible a desconexión.</li>
                        <li>Suprime alertas rojas cuando el equipo se encuentra fuera de línea.</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* 2. MODO MANTENIMIENTO INDIVIDUAL */}
                <div className={`p-4 rounded-sm border space-y-3.5 transition-colors ${
                  device.isMaintenance
                    ? 'bg-[#FFF7ED] border-[#F97316]'
                    : 'bg-[#FFFFFF] border-[#141414]'
                }`}>
                  <div className="border-b border-[#141414]/15 pb-2 flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-2">
                        <Wrench className={`w-4 h-4 ${device.isMaintenance ? 'text-[#C2410C]' : 'text-[#141414]'}`} />
                        <span>Modo Mantenimiento Individual</span>
                      </h4>
                      <p className="text-[11px] text-[#555555] font-serif">
                        Silencia temporalmente todas las alarmas de este equipo durante intervenciones técnicas.
                      </p>
                    </div>
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-xs uppercase ${
                      device.isMaintenance
                        ? 'bg-[#FFEDD5] text-[#C2410C] border border-[#FDBA74]'
                        : 'bg-[#EAE9E5] text-[#555555]'
                    }`}>
                      {device.isMaintenance ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>

                  {device.isMaintenance ? (
                    <div className="space-y-3">
                      <div className="p-3 bg-[#FFFFFF] rounded-sm border border-[#FDBA74] space-y-2 font-mono text-xs">
                        <div className="text-[11px] text-[#C2410C] font-bold flex items-center space-x-1.5">
                          <AlertTriangle className="w-4 h-4" />
                          <span>INTERVENCIÓN TÉCNICA EN CURSO</span>
                        </div>
                        <div className="text-[#141414]">
                          <strong>Motivo:</strong> {device.maintenanceReason || 'Mantenimiento de hardware/software'}
                        </div>
                        {device.maintenanceStartedAt && (
                          <div className="text-[11px] text-[#555555]">
                            <strong>Iniciado a las:</strong> {device.maintenanceStartedAt}
                          </div>
                        )}
                        {device.maintenanceExpiresAt ? (
                          <div className="text-[11px] text-[#C2410C] font-bold">
                            <strong>Auto-expiración programada:</strong> {new Date(device.maintenanceExpiresAt).toLocaleTimeString()} ({Math.max(0, Math.round((new Date(device.maintenanceExpiresAt).getTime() - Date.now()) / 60000))} minutos restantes)
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#555555]">
                            <strong>Auto-expiración:</strong> Manual (sin tiempo límite establecido)
                          </div>
                        )}
                      </div>

                      <p className="text-[11px] text-[#6B7280] font-serif">
                        Mientras el modo mantenimiento permanezca activo, no se emitirán alertas sonoras, notificaciones webhook ni correos de guardia por fallas en este equipo.
                      </p>

                      <button
                        onClick={() => handleToggleMaintenance(false)}
                        disabled={isSavingMaint}
                        className="w-full py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-[#FFFFFF] font-serif font-bold text-xs rounded-sm transition-colors cursor-pointer flex items-center justify-center space-x-2"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Finalizar Mantenimiento y Reanudar Monitoreo Regular</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-[11px] text-[#555555] font-serif leading-relaxed">
                        Programa una ventana de trabajo antes de reiniciar, desconectar cables o actualizar el firmware del dispositivo para prevenir falsos positivos en el centro de operaciones de red.
                      </p>

                      <div>
                        <label className="block text-[11px] font-mono text-[#555555] mb-1 font-bold">
                          Motivo del Mantenimiento:
                        </label>
                        <input
                          type="text"
                          value={maintReason}
                          onChange={(e) => setMaintReason(e.target.value)}
                          placeholder="Ej: Reemplazo de disco rígido, parche de seguridad, migración..."
                          className="w-full px-3 py-1.5 bg-[#FFFFFF] border border-[#141414] rounded-sm text-xs font-mono focus:outline-none focus:ring-1 focus:ring-[#141414]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-mono text-[#555555] mb-1 font-bold">
                          Ventana de Auto-Expiración:
                        </label>
                        <select
                          value={maintTimeoutHours}
                          onChange={(e) => setMaintTimeoutHours(Number(e.target.value))}
                          className="w-full px-3 py-1.5 bg-[#FFFFFF] border border-[#141414] rounded-sm text-xs font-mono focus:outline-none cursor-pointer"
                        >
                          <option value={1}>1 hora (Intervención rápida)</option>
                          <option value={2}>2 horas (Ventana estándar recomendada)</option>
                          <option value={4}>4 horas (Medio turno de trabajo)</option>
                          <option value={8}>8 horas (Turno completo de guardia)</option>
                          <option value={24}>24 horas (Mantenimiento mayor / infraestructura)</option>
                          <option value={0}>Sin límite (Finalización manual requerida)</option>
                        </select>
                        <span className="text-[10px] text-[#777777] font-serif block mt-1">
                          Al vencer el tiempo límite, el sistema reactivará automáticamente el monitoreo regular y la emisión de alertas.
                        </span>
                      </div>

                      <button
                        onClick={() => handleToggleMaintenance(true)}
                        disabled={isSavingMaint}
                        className="w-full py-2.5 bg-[#141414] hover:bg-[#333333] text-[#FFFFFF] font-serif font-bold text-xs rounded-sm transition-colors cursor-pointer flex items-center justify-center space-x-2"
                      >
                        <Wrench className="w-4 h-4 text-[#F59E0B]" />
                        <span>Activar Modo Mantenimiento Individual</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: METRICS */}
          {activeTab === 'metrics' && (
            <>
              {/* Connectivity & ICMP latency row */}
              <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                  <div>
                    <h4 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-1.5">
                      <Wifi className="w-4 h-4 text-[#141414]" />
                      <span>Conectividad ICMP Ping & Pérdida de Paquetes</span>
                    </h4>
                    <p className="text-[11px] text-[#555555] font-serif">Ronda de sondeos ICMP periódicos hacia {device.ipAddress}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono">
                    <span className="text-[#555555]">Actual: <strong className="text-[#141414] font-bold">{device.ping.currentLatencyMs} ms</strong></span>
                    <span className="text-[#555555]">Pérdida: <strong className={device.ping.packetLossPercent > 0 ? 'text-[#9B1C1C]' : 'text-[#0A5C28]'}>{device.ping.packetLossPercent}%</strong></span>
                    <span className="text-[#555555]">Jitter: <strong className="text-[#141414]">{device.ping.jitterMs} ms</strong></span>
                  </div>
                </div>

                <div className="h-32 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={device.ping.history}>
                      <defs>
                        <linearGradient id="devicePingGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={chartColor} stopOpacity={0.25} />
                          <stop offset="95%" stopColor={chartColor} stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="time" stroke="#777777" fontSize={10} tickLine={false} />
                      <YAxis stroke="#777777" fontSize={10} tickLine={false} unit="ms" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: tooltipBg,
                          borderColor: tooltipBorder,
                          borderRadius: '2px',
                          color: tooltipText,
                          fontSize: '11px',
                          fontFamily: 'monospace'
                        }}
                        itemStyle={{ color: tooltipText }}
                      />
                      <Area type="monotone" dataKey="latency" stroke={chartColor} strokeWidth={1.5} fillOpacity={1} fill="url(#devicePingGrad)" name="Latencia (ms)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Availability Profile & Maintenance status banner in Metrics */}
              <div className="bg-[#FFFFFF] p-3 rounded-sm border border-[#141414] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center space-x-2.5">
                  <div className="p-1.5 bg-[#F6F5F2] border border-[#141414]/20 rounded-xs">
                    <ShieldCheck className="w-4 h-4 text-[#141414]" />
                  </div>
                  <div>
                    <div className="font-serif font-bold text-xs text-[#141414] flex items-center space-x-1.5">
                      <span>Perfil de Alerta Asignado:</span>
                      <span className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded-xs border ${
                        currentProfile === 'scheduled_sleep'
                          ? 'bg-[#EEF2FF] text-[#4338CA] border-[#6366F1]'
                          : currentProfile === 'always_active_24_7'
                          ? 'bg-[#ECFDF5] text-[#065F46] border-[#10B981]'
                          : 'bg-[#FFFBEB] text-[#92400E] border-[#F59E0B]'
                      }`}>
                        {currentProfile === 'scheduled_sleep' ? 'Perfil 1: Descanso Programado' : currentProfile === 'always_active_24_7' ? 'Perfil 2: Siempre Activo 24/7' : 'Perfil 3: Apagado Ocasional'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#555555] font-serif mt-0.5">
                      {device.isMaintenance
                        ? `🔧 En Mantenimiento: ${device.maintenanceReason || 'Intervención técnica en curso'}`
                        : device.sleepStatusNote || (currentProfile === 'scheduled_sleep' ? 'Supresión de alertas nocturna y fines de semana activa.' : currentProfile === 'always_active_24_7' ? 'Monitoreo continuo 24/7 sin descanso.' : 'Tolerancia flexible a desconexión.')
                      }
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('availability')}
                  className="px-2.5 py-1 text-xs font-serif font-bold bg-[#EAE9E5] hover:bg-[#141414] hover:text-[#FFFFFF] border border-[#141414] rounded-sm transition-colors cursor-pointer self-start sm:self-center whitespace-nowrap"
                >
                  Gestionar Perfil & Mantenimiento →
                </button>
              </div>

              {/* SPECIFIC TELEMETRY BASED ON DEVICE TYPE */}

              {/* 1. SWITCHES & ROUTERS */}
              {device.switchMetrics && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-[#FFFFFF] p-3 rounded-sm border border-[#141414]">
                      <span className="text-[#555555] block text-[10px] font-serif uppercase">Puertos Enlace Up</span>
                      <span className="text-lg font-bold font-mono text-[#0A5C28]">
                        {device.switchMetrics.portsUp} / {device.switchMetrics.portsTotal}
                      </span>
                    </div>
                    <div className="bg-[#FFFFFF] p-3 rounded-sm border border-[#141414]">
                      <span className="text-[#555555] block text-[10px] font-serif uppercase">Tráfico Entrante (RX)</span>
                      <span className="text-lg font-bold font-mono text-[#141414]">
                        {device.switchMetrics.totalRxMbps.toFixed(1)} <span className="text-xs text-[#555555]">Mbps</span>
                      </span>
                    </div>
                    <div className="bg-[#FFFFFF] p-3 rounded-sm border border-[#141414]">
                      <span className="text-[#555555] block text-[10px] font-serif uppercase">Tráfico Saliente (TX)</span>
                      <span className="text-lg font-bold font-mono text-[#141414]">
                        {device.switchMetrics.totalTxMbps.toFixed(1)} <span className="text-xs text-[#555555]">Mbps</span>
                      </span>
                    </div>
                    <div className="bg-[#FFFFFF] p-3 rounded-sm border border-[#141414]">
                      <span className="text-[#555555] block text-[10px] font-serif uppercase">Carga Backplane / Temp</span>
                      <span className="text-lg font-bold font-mono text-[#141414]">
                        {device.switchMetrics.backplaneLoadPercent}% • {device.switchMetrics.temperatureC}°C
                      </span>
                    </div>
                  </div>

                  {/* Port Matrix Preview */}
                  <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414]">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-2">
                      <span className="font-serif font-bold text-[#141414] text-xs">Vista de Panel Frontal (Puertos RJ45/SFP)</span>
                      <span className="text-[#555555] text-[10px] font-serif">Haz clic en cualquier puerto para ver telemetría de interfaz</span>
                    </div>
                    <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-12 lg:grid-cols-16 gap-1 bg-[#EAE9E5] p-2 rounded-sm border border-[#141414]/20">
                      {device.switchMetrics.ports.map(port => (
                        <button
                          key={port.id}
                          onClick={() => setSelectedPort(port)}
                          className={`p-1 text-center rounded-sm border transition-all ${
                            selectedPort?.id === port.id
                              ? 'border-[#141414] ring-2 ring-[#141414] bg-[#FFFFFF]'
                              : 'border-[#141414]/30 hover:border-[#141414] bg-[#FFFFFF]'
                          }`}
                        >
                          <div className={`w-2 h-2 mx-auto rounded-full mb-0.5 ${
                            port.status === 'up'
                              ? 'bg-[#0A5C28]'
                              : port.status === 'error'
                              ? 'bg-[#9B1C1C]'
                              : 'bg-[#888888]'
                          }`} />
                          <span className="text-[9px] font-mono text-[#141414] font-bold block">{port.id}</span>
                        </button>
                      ))}
                    </div>

                    {/* Selected Port Inspector */}
                    {selectedPort && (
                      <div className="mt-2.5 p-2.5 bg-[#F6F5F2] rounded-sm border border-[#141414]/20 text-xs font-mono grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <span className="text-[#555555] block text-[10px] font-serif">Interfaz:</span>
                          <span className="font-bold text-[#141414]">{selectedPort.name}</span>
                        </div>
                        <div>
                          <span className="text-[#555555] block text-[10px] font-serif">Velocidad / VLAN:</span>
                          <span className="text-[#141414]">{selectedPort.speed} • VLAN {selectedPort.vlan}</span>
                        </div>
                        <div>
                          <span className="text-[#555555] block text-[10px] font-serif">Tráfico RX / TX:</span>
                          <span className="text-[#0A5C28] font-bold">↓{selectedPort.rxMbps} Mbps</span> / <span className="text-[#141414]">↑{selectedPort.txMbps} Mbps</span>
                        </div>
                        <div>
                          <span className="text-[#555555] block text-[10px] font-serif">PoE / Errores:</span>
                          <span className="text-[#141414]">
                            {selectedPort.poeEnabled ? `${selectedPort.poeWatts}W PoE` : 'Sin PoE'} • {selectedPort.errorsRx + selectedPort.errorsTx} errs
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 2. PCS & SERVERS */}
              {device.serverMetrics && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {/* CPU */}
                    <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414]">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-serif font-bold text-[#141414] flex items-center space-x-1">
                          <Cpu className="w-3.5 h-3.5 text-[#141414]" />
                          <span>CPU Load</span>
                        </span>
                        <span className="font-mono text-[#141414] font-bold">{device.serverMetrics.cpuUsagePercent}%</span>
                      </div>
                      <div className="w-full bg-[#E4E3E0] h-2 rounded-sm overflow-hidden mb-2 border border-[#141414]/20">
                        <div
                          className={`h-full ${
                            device.serverMetrics.cpuUsagePercent > 85 ? 'bg-[#9B1C1C]' : 'bg-[#141414]'
                          }`}
                          style={{ width: `${device.serverMetrics.cpuUsagePercent}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-[#555555] font-mono">
                        <span>Temp: <strong className="text-[#141414]">{device.serverMetrics.cpuTempC}°C</strong></span>
                        <span>Load: {device.serverMetrics.loadAverage.join(', ')}</span>
                      </div>
                    </div>

                    {/* RAM */}
                    <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414]">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-serif font-bold text-[#141414] flex items-center space-x-1">
                          <Activity className="w-3.5 h-3.5 text-[#141414]" />
                          <span>Memoria RAM</span>
                        </span>
                        <span className="font-mono text-[#141414] font-bold">{device.serverMetrics.ramUsagePercent}%</span>
                      </div>
                      <div className="w-full bg-[#E4E3E0] h-2 rounded-sm overflow-hidden mb-2 border border-[#141414]/20">
                        <div
                          className="h-full bg-[#555555]"
                          style={{ width: `${device.serverMetrics.ramUsagePercent}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-[#555555] font-mono">
                        <span>Usada: <strong className="text-[#141414]">{device.serverMetrics.ramUsedGb.toFixed(1)} GB</strong></span>
                        <span>Total: {device.serverMetrics.ramTotalGb} GB</span>
                      </div>
                    </div>

                    {/* Storage */}
                    <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414]">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-serif font-bold text-[#141414] flex items-center space-x-1">
                          <HardDrive className="w-3.5 h-3.5 text-[#141414]" />
                          <span>Almacenamiento NVMe/SSD</span>
                        </span>
                        <span className="font-mono text-[#0A5C28] font-bold">{device.serverMetrics.diskUsagePercent}%</span>
                      </div>
                      <div className="w-full bg-[#E4E3E0] h-2 rounded-sm overflow-hidden mb-2 border border-[#141414]/20">
                        <div
                          className="h-full bg-[#0A5C28]"
                          style={{ width: `${device.serverMetrics.diskUsagePercent}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-[#555555] font-mono">
                        <span>Usado: <strong className="text-[#141414]">{device.serverMetrics.diskUsedGb} GB</strong></span>
                        <span>Capacidad: {device.serverMetrics.diskTotalGb} GB</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. IP PHONES */}
              {device.phoneMetrics && (
                <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414] space-y-3">
                  <h4 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-1.5">
                    <PhoneCall className="w-4 h-4 text-[#141414]" />
                    <span>Telemetría VoIP & Estado de Llamada SIP</span>
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Registro SIP:</span>
                      <span className="text-xs font-bold text-[#0A5C28] uppercase font-mono">
                        {device.phoneMetrics.sipRegistration}
                      </span>
                    </div>
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Extensión:</span>
                      <span className="text-xs font-bold text-[#141414] font-mono">
                        {device.phoneMetrics.extension}
                      </span>
                    </div>
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Codec Activo:</span>
                      <span className="text-xs font-bold text-[#141414] font-mono">
                        {device.phoneMetrics.codec}
                      </span>
                    </div>
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">MOS Score (1-5):</span>
                      <span className="text-xs font-bold text-[#0A5C28] font-mono">
                        {device.phoneMetrics.mosScore} / 5.0 (Excelente)
                      </span>
                    </div>
                  </div>
                  <div className="p-2 bg-[#EAE9E5] rounded-sm text-[#141414] font-mono text-[11px] flex flex-wrap justify-between gap-2">
                    <span>Servidor PBX: {device.phoneMetrics.pbxServer}</span>
                    <span>Jitter Buffer: {device.phoneMetrics.jitterBufferMs} ms</span>
                  </div>
                </div>
              )}

              {/* 4. PRINTERS */}
              {device.printerMetrics && (
                <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414] space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <h4 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-1.5">
                      <Printer className="w-4 h-4 text-[#141414]" />
                      <span>Niveles de Consumibles & Estado Mecánico</span>
                    </h4>
                    <span className={`px-2 py-0.5 rounded-sm font-mono text-[11px] font-bold uppercase ${
                      device.printerMetrics.isJam ? 'bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]' : 'bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]'
                    }`}>
                      {device.printerMetrics.printerState}
                    </span>
                  </div>

                  {/* Toner Bars */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {/* Black */}
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <div className="flex justify-between mb-1 text-[11px]">
                        <span className="text-[#141414] font-serif font-bold">Tóner Negro (K)</span>
                        <span className="font-mono text-[#141414] font-bold">{device.printerMetrics.blackTonerPercent}%</span>
                      </div>
                      <div className="w-full bg-[#E4E3E0] h-2 rounded-sm overflow-hidden border border-[#141414]/20">
                        <div
                          className="h-full bg-[#141414]"
                          style={{ width: `${device.printerMetrics.blackTonerPercent}%` }}
                        />
                      </div>
                    </div>

                    {/* Cyan */}
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <div className="flex justify-between mb-1 text-[11px]">
                        <span className="text-[#141414] font-serif font-bold">Cyan (C)</span>
                        <span className="font-mono text-[#1D4ED8] font-bold">{device.printerMetrics.cyanTonerPercent}%</span>
                      </div>
                      <div className="w-full bg-[#E4E3E0] h-2 rounded-sm overflow-hidden border border-[#141414]/20">
                        <div
                          className="h-full bg-[#1D4ED8]"
                          style={{ width: `${device.printerMetrics.cyanTonerPercent}%` }}
                        />
                      </div>
                    </div>

                    {/* Magenta */}
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <div className="flex justify-between mb-1 text-[11px]">
                        <span className="text-[#141414] font-serif font-bold">Magenta (M)</span>
                        <span className="font-mono text-[#BE185D] font-bold">{device.printerMetrics.magentaTonerPercent}%</span>
                      </div>
                      <div className="w-full bg-[#E4E3E0] h-2 rounded-sm overflow-hidden border border-[#141414]/20">
                        <div
                          className="h-full bg-[#BE185D]"
                          style={{ width: `${device.printerMetrics.magentaTonerPercent}%` }}
                        />
                      </div>
                    </div>

                    {/* Yellow */}
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <div className="flex justify-between mb-1 text-[11px]">
                        <span className="text-[#141414] font-serif font-bold">Amarillo (Y)</span>
                        <span className="font-mono text-[#B45309] font-bold">{device.printerMetrics.yellowTonerPercent}%</span>
                      </div>
                      <div className="w-full bg-[#E4E3E0] h-2 rounded-sm overflow-hidden border border-[#141414]/20">
                        <div
                          className="h-full bg-[#B45309]"
                          style={{ width: `${device.printerMetrics.yellowTonerPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Paper trays & Total counters */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[#141414] text-xs font-mono">
                    <div className="bg-[#F6F5F2] p-2 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Bandeja 1 (A4):</span>
                      <span className={device.printerMetrics.paperTray1Status === 'ok' ? 'text-[#0A5C28] font-bold' : 'text-[#9B1C1C] font-bold'}>
                        {device.printerMetrics.paperTray1Status.toUpperCase()}
                      </span>
                    </div>
                    <div className="bg-[#F6F5F2] p-2 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Bandeja 2 (Oficio):</span>
                      <span className={device.printerMetrics.paperTray2Status === 'ok' ? 'text-[#0A5C28] font-bold' : 'text-[#9B1C1C] font-bold'}>
                        {device.printerMetrics.paperTray2Status.toUpperCase()}
                      </span>
                    </div>
                    <div className="bg-[#F6F5F2] p-2 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Páginas Totales:</span>
                      <span className="font-mono text-[#141414] font-bold">{device.printerMetrics.pageCountTotal.toLocaleString()}</span>
                    </div>
                    <div className="bg-[#F6F5F2] p-2 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Vida del Tambor:</span>
                      <span className="font-mono text-[#141414] font-bold">{device.printerMetrics.drumLifePercent}%</span>
                    </div>
                  </div>
                </div>
              )}

              {/* 5. UPS */}
              {device.upsMetrics && (
                <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414] space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <h4 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-1.5">
                      <BatteryCharging className="w-4 h-4 text-[#141414]" />
                      <span>Telemetría Eléctrica & Batería en Tiempo Real</span>
                    </h4>
                    <span className={`px-2 py-0.5 rounded-sm font-mono text-[11px] font-bold uppercase ${
                      device.upsMetrics.lineStatus === 'online'
                        ? 'bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]'
                        : 'bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]'
                    }`}>
                      {device.upsMetrics.lineStatus === 'online' ? 'Suministro AC Normal' : 'Modo Batería (Corte AC)'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Carga de Batería:</span>
                      <span className={`text-lg font-bold font-mono ${
                        device.upsMetrics.batteryChargePercent < 25 ? 'text-[#9B1C1C]' : 'text-[#0A5C28]'
                      }`}>
                        {device.upsMetrics.batteryChargePercent}%
                      </span>
                    </div>
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Autonomía Estimada:</span>
                      <span className="text-lg font-bold font-mono text-[#141414]">
                        {device.upsMetrics.estimatedRuntimeMinutes} <span className="text-xs text-[#555555]">min</span>
                      </span>
                    </div>
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Voltaje Entrada / Salida:</span>
                      <span className="text-sm font-bold font-mono text-[#141414]">
                        {device.upsMetrics.inputVoltageVac}V / {device.upsMetrics.outputVoltageVac}V
                      </span>
                    </div>
                    <div className="bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/20">
                      <span className="text-[#555555] text-[10px] font-serif block">Potencia de Salida:</span>
                      <span className="text-sm font-bold font-mono text-[#141414]">
                        {device.upsMetrics.loadWatts}W ({device.upsMetrics.loadPercent}%)
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB: PORTS (SWITCHES) */}
          {activeTab === 'ports' && device.switchMetrics && (
            <div className="space-y-3">
              <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414] overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="bg-[#EAE9E5] text-[#141414] uppercase font-serif text-[11px] border-b border-[#141414]">
                    <tr>
                      <th className="p-2">Puerto</th>
                      <th className="p-2">Estado</th>
                      <th className="p-2">Velocidad</th>
                      <th className="p-2">VLAN</th>
                      <th className="p-2">PoE</th>
                      <th className="p-2">Tráfico RX</th>
                      <th className="p-2">Tráfico TX</th>
                      <th className="p-2">Errores</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#141414]/15 font-mono text-xs">
                    {device.switchMetrics.ports.map(p => (
                      <tr key={p.id} className="hover:bg-[#F9F8F5]">
                        <td className="p-2 font-bold text-[#141414]">{p.name}</td>
                        <td className="p-2">
                          <span className={`px-1.5 py-0.5 rounded-sm text-[10px] font-bold uppercase ${
                            p.status === 'up'
                              ? 'bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]'
                              : p.status === 'error'
                              ? 'bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]'
                              : 'bg-[#EAE9E5] text-[#555555]'
                          }`}>
                            {p.status}
                          </span>
                        </td>
                        <td className="p-2 text-[#141414]">{p.speed}</td>
                        <td className="p-2 text-[#141414]">VLAN {p.vlan}</td>
                        <td className="p-2 text-[#141414]">{p.poeEnabled ? `${p.poeWatts} W` : '-'}</td>
                        <td className="p-2 text-[#0A5C28] font-bold">{p.rxMbps} Mbps</td>
                        <td className="p-2 text-[#141414]">{p.txMbps} Mbps</td>
                        <td className="p-2 text-[#555555]">{p.errorsRx + p.errorsTx}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: SERVICES (SERVERS) */}
          {activeTab === 'services' && device.serverMetrics && (
            <div className="space-y-2.5">
              <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414] space-y-2.5">
                <h4 className="text-xs font-serif font-bold text-[#141414] uppercase tracking-wider">
                  Demonios y Servicios de Red Monitoreados
                </h4>
                {device.serverMetrics.services.map(srv => (
                  <div
                    key={srv.id}
                    className="p-2.5 bg-[#F6F5F2] rounded-sm border border-[#141414]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-serif font-bold text-[#141414] text-xs">{srv.name}</span>
                        <span className="font-mono text-[10px] text-[#141414] bg-[#FFFFFF] px-1.5 py-0.5 rounded-sm border border-[#141414]">
                          {srv.protocol}:{srv.port}
                        </span>
                      </div>
                      {srv.details && <p className="text-[11px] text-[#555555] mt-0.5 font-mono">{srv.details}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono shrink-0">
                      <span className="text-[#555555]">Latencia: <strong className="text-[#141414]">{srv.latencyMs}ms</strong></span>
                      <span className="text-[#555555]">Uptime: <strong className="text-[#0A5C28]">{srv.uptimePercent}%</strong></span>
                      <span className={`px-2 py-0.5 rounded-sm text-[10px] font-bold uppercase ${
                        srv.status === 'running'
                          ? 'bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]'
                          : srv.status === 'degraded'
                          ? 'bg-[#FEF5E7] text-[#8C5302] border border-[#8C5302]'
                          : 'bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]'
                      }`}>
                        {srv.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: SNMP OIDs */}
          {activeTab === 'snmp' && (
            <div className="bg-[#FFFFFF] p-3.5 rounded-sm border border-[#141414] font-mono text-xs space-y-2.5">
              <h4 className="text-xs font-serif font-bold text-[#141414] uppercase">Mapeo de MIBs y OIDs SNMP</h4>
              <div className="space-y-1.5 text-[#141414]">
                <div className="p-2 bg-[#F6F5F2] rounded-sm border border-[#141414]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-[#141414] font-bold">sysDescr (.1.3.6.1.2.1.1.1.0)</span>
                  <span className="text-[#555555] truncate max-w-full sm:max-w-md">{device.vendor} {device.model} Software Release</span>
                </div>
                <div className="p-2 bg-[#F6F5F2] rounded-sm border border-[#141414]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-[#141414] font-bold">sysUpTime (.1.3.6.1.2.1.1.3.0)</span>
                  <span className="text-[#555555]">{Math.round(device.uptimeDays * 86400 * 100)} timeticks</span>
                </div>
                <div className="p-2 bg-[#F6F5F2] rounded-sm border border-[#141414]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-[#141414] font-bold">ifTable / ifXTable (.1.3.6.1.2.1.31)</span>
                  <span className="text-[#555555]">64-bit HC Octets (High Capacity Counters)</span>
                </div>
                <div className="p-2 bg-[#F6F5F2] rounded-sm border border-[#141414]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-[#141414] font-bold">HOST-RESOURCES-MIB (.1.3.6.1.2.1.25)</span>
                  <span className="text-[#555555]">hrProcessorLoad & hrStorageUsed</span>
                </div>
                <div className="p-2 bg-[#F6F5F2] rounded-sm border border-[#141414]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-[#141414] font-bold">UPS-MIB (.1.3.6.1.2.1.33)</span>
                  <span className="text-[#555555]">upsBatteryStatus & upsOutputPercentLoad</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB: DIAGNOSTICS EN VIVO */}
          {activeTab === 'diagnostics' && (
            <div className="space-y-3.5">
              {/* Ping Probe Section */}
              <div className="bg-[#FFFFFF] p-4 rounded-sm border border-[#141414] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-2">
                      <Wifi className="w-4 h-4 text-[#141414]" />
                      <span>Sondeo ICMP Directo en Tiempo Real (Ping Echo)</span>
                    </h4>
                    <p className="text-xs text-[#555555] font-serif">
                      Envía 4 paquetes ICMP reales desde el binario del sistema a {device.ipAddress}
                    </p>
                  </div>
                  <button
                    onClick={handleRunLivePing}
                    disabled={isPinging}
                    className="px-3.5 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm text-xs flex items-center space-x-1.5 border border-[#141414] transition-all disabled:opacity-50"
                  >
                    {isPinging ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    <span>{isPinging ? 'Enviando Ping...' : 'Lanzar Ping Ahora'}</span>
                  </button>
                </div>

                {livePingResult && (
                  <div className={`p-3 rounded-sm border font-mono text-xs space-y-2 ${
                    livePingResult.online
                      ? 'bg-[#E2F7E8] text-[#0A5C28] border-[#0A5C28]'
                      : 'bg-[#FDE8E8] text-[#9B1C1C] border-[#9B1C1C]'
                  }`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold flex items-center space-x-1.5">
                        {livePingResult.online ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                        <span>{livePingResult.online ? '¡HOST RESPONDE CORRECTAMENTE!' : 'HOST FUERA DE LÍNEA'}</span>
                      </span>
                      <span>Pérdida de paquetes: <strong>{livePingResult.packetLossPercent}%</strong></span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-current/20 text-[11px]">
                      <div>Latencia Actual: <strong>{livePingResult.latencyMs} ms</strong></div>
                      <div>Mínima: <strong>{livePingResult.minLatencyMs} ms</strong></div>
                      <div>Máxima: <strong>{livePingResult.maxLatencyMs} ms</strong></div>
                      <div>Jitter: <strong>{livePingResult.jitterMs} ms</strong></div>
                    </div>

                    {livePingResult.rawOutput && (
                      <div className="mt-2 pt-2 border-t border-current/20">
                        <span className="text-[10px] block opacity-80 mb-1">Salida cruda de la consola Linux:</span>
                        <pre className="bg-[#141414] text-[#4ADE80] p-2 rounded-xs text-[10px] overflow-x-auto whitespace-pre-wrap font-mono">
                          {livePingResult.rawOutput}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* TCP Port Check Section */}
              <div className="bg-[#FFFFFF] p-4 rounded-sm border border-[#141414] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-2">
                      <Network className="w-4 h-4 text-[#141414]" />
                      <span>Verificación de Sockets TCP & Servicios de Red</span>
                    </h4>
                    <p className="text-xs text-[#555555] font-serif">
                      Abre conexiones directas por socket a puertos estándar (22 SSH, 80 HTTP, 443 HTTPS, 8291 WinBox, etc.)
                    </p>
                  </div>
                  <button
                    onClick={handleRunLivePorts}
                    disabled={isCheckingPorts}
                    className="px-3.5 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm text-xs flex items-center space-x-1.5 border border-[#141414] transition-all disabled:opacity-50"
                  >
                    {isCheckingPorts ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    <span>{isCheckingPorts ? 'Comprobando...' : 'Verificar Puertos TCP'}</span>
                  </button>
                </div>

                {livePortResults && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                    {livePortResults.map(p => (
                      <div
                        key={p.port}
                        className={`p-2 rounded-sm border flex flex-col justify-between ${
                          p.open
                            ? 'bg-[#E2F7E8] text-[#0A5C28] border-[#0A5C28]'
                            : 'bg-[#F6F5F2] text-[#777777] border-[#141414]/20'
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-bold">{p.serviceName}</span>
                          <span className="text-[10px]">:{p.port}</span>
                        </div>
                        <div className="mt-1 text-[11px] font-bold">
                          {p.open ? `ABIERTO (${p.latencyMs}ms)` : 'CERRADO / FILTERED'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SNMP Probe Section */}
              <div className="bg-[#FFFFFF] p-4 rounded-sm border border-[#141414] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-2">
                      <Terminal className="w-4 h-4 text-[#141414]" />
                      <span>Consulta SNMP RFC 1213 sysDescr en Tiempo Real</span>
                    </h4>
                    <p className="text-xs text-[#555555] font-serif">
                      Envía solicitud UDP 161 con comunidad '{device.snmpVersion || 'public'}' a {device.ipAddress}
                    </p>
                  </div>
                  <button
                    onClick={handleRunLiveSnmp}
                    disabled={isQueryingSnmp}
                    className="px-3.5 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm text-xs flex items-center space-x-1.5 border border-[#141414] transition-all disabled:opacity-50"
                  >
                    {isQueryingSnmp ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    <span>{isQueryingSnmp ? 'Consultando...' : 'Consultar OID'}</span>
                  </button>
                </div>

                {liveSnmpData && (
                  <div className={`p-3 rounded-sm border font-mono text-xs space-y-1.5 ${
                    liveSnmpData.success
                      ? 'bg-[#E2F7E8] text-[#0A5C28] border-[#0A5C28]'
                      : 'bg-[#FEF5E7] text-[#8C5302] border-[#8C5302]'
                  }`}>
                    {liveSnmpData.success ? (
                      <>
                        <div><strong>sysDescr:</strong> {liveSnmpData.sysDescr}</div>
                        <div><strong>sysUpTime:</strong> {liveSnmpData.sysUpTime} timeticks</div>
                        <div><strong>sysName:</strong> {liveSnmpData.sysName || 'N/A'}</div>
                      </>
                    ) : (
                      <div>
                        <strong>SNMP Timeout:</strong> El dispositivo no tiene el agente SNMP activado en puerto 161 o la comunidad no coincide. (El sondeo ICMP y sockets continúan activos).
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 border-t border-[#141414] bg-[#FFFFFF] flex flex-wrap items-center justify-between gap-2 text-xs text-[#555555] shrink-0">
          <span className="flex items-center space-x-1 font-mono">
            <MapPin className="w-3.5 h-3.5 text-[#555555]" />
            <span>
              {locMeta.groupType === 'zona' ? 'Zona' : 'Nodo'}: <strong className="text-[#141414]">{locMeta.name}</strong>
              {device.location ? ` • ${device.location}` : ''}
              {device.rackPosition ? ` • ${device.rackPosition}` : ''}
            </span>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm transition-all"
          >
            Cerrar Telemetría
          </button>
        </div>
      </div>
    </div>
  );
};
