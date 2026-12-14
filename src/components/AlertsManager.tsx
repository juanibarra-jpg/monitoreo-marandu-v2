import React, { useState } from 'react';
import {
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  XCircle,
  Clock,
  Sliders,
  Plus,
  Trash2,
  Check,
  Download,
  Filter,
  Search,
  ShieldAlert,
  BellRing,
  Sparkles,
  Cpu,
  Activity,
  RotateCcw,
  Send,
  MessageSquare,
  Mail,
  Volume2,
  Moon
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { ThresholdConfigPanel } from './ThresholdConfigPanel';
import { NotificationChannelsPanel } from './NotificationChannelsPanel';
import { SleepSchedulePanel } from './SleepSchedulePanel';

export const AlertsManager: React.FC = () => {
  const {
    activeAlerts,
    alertRules,
    notificationChannels,
    auditLogs,
    sleepConfig,
    sleepStatus,
    acknowledgeAlert,
    resolveAlert
  } = useNetwork();

  const [activeTab, setActiveTab] = useState<'active' | 'thresholds' | 'channels' | 'sleepSchedule' | 'logs'>('thresholds');
  const [logFilterSeverity, setLogFilterSeverity] = useState<string>('all');
  const [logSearch, setLogSearch] = useState<string>('');

  const handleExportLogs = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(auditLogs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `elektroi-audit-logs-${new Date().toISOString().slice(0,10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const filteredLogs = auditLogs.filter(log => {
    if (logFilterSeverity !== 'all' && log.severity !== logFilterSeverity) return false;
    if (logSearch.trim() !== '') {
      const q = logSearch.toLowerCase();
      const matchMsg = log.message.toLowerCase().includes(q);
      const matchSrc = log.source.toLowerCase().includes(q);
      if (!matchMsg && !matchSrc) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Tab Selector Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFFFFF] border border-[#141414] rounded-sm p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Active Alerts Tab */}
          <button
            onClick={() => setActiveTab('active')}
            className={`px-3 py-1.5 rounded-sm text-xs font-serif font-bold transition-all flex items-center space-x-1.5 border ${
              activeTab === 'active'
                ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/30 hover:border-[#141414]'
            }`}
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            <span>Alertas Activas</span>
            {activeAlerts.length > 0 && (
              <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                activeTab === 'active' ? 'bg-[#E63946] text-[#FFFFFF]' : 'bg-[#E63946] text-[#FFFFFF]'
              }`}>
                {activeAlerts.length}
              </span>
            )}
          </button>

          {/* Thresholds Config Tab */}
          <button
            onClick={() => setActiveTab('thresholds')}
            className={`px-3 py-1.5 rounded-sm text-xs font-serif font-bold transition-all flex items-center space-x-1.5 border ${
              activeTab === 'thresholds'
                ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/30 hover:border-[#141414]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Configuración de Umbrales</span>
            <span className="font-mono text-[10px] opacity-70">({alertRules.length})</span>
          </button>

          {/* Notification Channels Tab */}
          <button
            onClick={() => setActiveTab('channels')}
            className={`px-3 py-1.5 rounded-sm text-xs font-serif font-bold transition-all flex items-center space-x-1.5 border ${
              activeTab === 'channels'
                ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/30 hover:border-[#141414]'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>Canales de Notificación</span>
            <span className="font-mono text-[10px] opacity-70">({notificationChannels.length})</span>
          </button>

          {/* Sleep Schedule & Holidays Tab */}
          <button
            onClick={() => setActiveTab('sleepSchedule')}
            className={`px-3 py-1.5 rounded-sm text-xs font-serif font-bold transition-all flex items-center space-x-1.5 border ${
              activeTab === 'sleepSchedule'
                ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                : sleepConfig?.unexpectedHolidayActive
                ? 'bg-[#FEE2E2] text-[#DC2626] border-[#F87171] hover:border-[#DC2626]'
                : sleepStatus?.isSleepActive
                ? 'bg-[#EEF2FF] text-[#4338CA] border-[#A5B4FC] hover:border-[#6366F1]'
                : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/30 hover:border-[#141414]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Ventanas de Descanso & Feriados</span>
            {sleepConfig?.unexpectedHolidayActive ? (
              <span className="px-1.5 py-0.2 rounded-xs text-[10px] font-mono font-bold bg-[#DC2626] text-[#FFFFFF] animate-pulse">
                ASUETO
              </span>
            ) : sleepStatus?.isSleepActive ? (
              <span className="px-1.5 py-0.2 rounded-xs text-[10px] font-mono font-bold bg-[#4338CA] text-[#FFFFFF]">
                REPOSO
              </span>
            ) : null}
          </button>

          {/* Audit Logs Tab */}
          <button
            onClick={() => setActiveTab('logs')}
            className={`px-3 py-1.5 rounded-sm text-xs font-serif font-bold transition-all flex items-center space-x-1.5 border ${
              activeTab === 'logs'
                ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/30 hover:border-[#141414]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Auditoría ({auditLogs.length})</span>
          </button>
        </div>

        {activeTab === 'logs' && (
          <button
            onClick={handleExportLogs}
            className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] text-xs font-serif font-bold rounded-sm flex items-center space-x-1 transition-all self-start sm:self-auto border border-[#141414]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Logs JSON</span>
          </button>
        )}
      </div>

      {/* 1. THRESHOLD CONFIGURATION TAB */}
      {activeTab === 'thresholds' && (
        <ThresholdConfigPanel onOpenChannelsTab={() => setActiveTab('channels')} />
      )}

      {/* 2. NOTIFICATION CHANNELS TAB */}
      {activeTab === 'channels' && (
        <NotificationChannelsPanel />
      )}

      {/* 2.5 SLEEP SCHEDULE & HOLIDAYS TAB */}
      {activeTab === 'sleepSchedule' && (
        <SleepSchedulePanel />
      )}

      {/* 3. ACTIVE ALERTS TAB */}
      {activeTab === 'active' && (
        <div className="space-y-4">
          {activeAlerts.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[#0A5C28] mx-auto" />
              <h3 className="text-sm font-serif font-bold text-[#141414]">
                No hay incidentes activos ni umbrales violados
              </h3>
              <p className="text-xs text-[#555555] max-w-md mx-auto font-serif">
                Todos los parámetros de latencia, consumo de CPU, pérdida de paquetes y reserva de energía operan dentro de los umbrales seguros configurados.
              </p>
            </div>
          ) : (
            activeAlerts.map(alert => (
              <div
                key={alert.id}
                className={`p-3.5 rounded-sm border flex flex-col md:flex-row md:items-center justify-between gap-3 transition-all ${
                  alert.severity === 'critical'
                    ? 'bg-[#FFFFFF] border-[#9B1C1C]'
                    : 'bg-[#FFFFFF] border-[#8C5302]'
                }`}
              >
                <div className="flex items-start space-x-3">
                  <div className={`p-2 rounded-sm mt-0.5 border ${
                    alert.severity === 'critical'
                      ? 'bg-[#FDE8E8] text-[#9B1C1C] border-[#9B1C1C]'
                      : 'bg-[#FEF5E7] text-[#8C5302] border-[#8C5302]'
                  }`}>
                    {alert.severity === 'critical' ? <AlertOctagon className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif font-bold text-sm text-[#141414]">{alert.deviceName}</span>
                      <span className="text-xs font-mono text-[#141414]">{alert.deviceIp}</span>
                      <span className={`text-[10px] uppercase font-mono font-bold px-1.5 py-0.5 rounded-sm border ${
                        alert.severity === 'critical'
                          ? 'bg-[#FDE8E8] text-[#9B1C1C] border-[#9B1C1C]'
                          : 'bg-[#FEF5E7] text-[#8C5302] border-[#8C5302]'
                      }`}>
                        {alert.severity}
                      </span>
                      {alert.acknowledged && (
                        <span className="text-[10px] bg-[#EAE9E5] text-[#141414] px-1.5 py-0.5 rounded-sm font-mono border border-[#141414]/30">
                          Reconocida ({alert.acknowledgedBy})
                        </span>
                      )}
                    </div>

                    <h4 className="font-serif font-bold text-sm text-[#141414] mt-1">{alert.title}</h4>
                    <p className="text-xs text-[#444444] font-serif mt-0.5">{alert.message}</p>

                    <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] font-mono text-[#555555]">
                      <span>Telemetría: <strong className="text-[#141414]">{alert.value}</strong></span>
                      <span>Umbral: <strong className="text-[#141414]">{alert.threshold}</strong></span>
                      <span>Hora: {alert.timestamp}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-2 shrink-0 border-t md:border-t-0 pt-2 md:pt-0 border-[#141414]/10">
                  {!alert.acknowledged && (
                    <button
                      onClick={() => acknowledgeAlert(alert.id, 'Operador NOC')}
                      className="px-3 py-1.5 bg-[#EAE9E5] hover:bg-[#dedcd8] text-[#141414] text-xs font-serif font-bold rounded-sm border border-[#141414] transition-all"
                    >
                      Reconocer
                    </button>
                  )}
                  <button
                    onClick={() => resolveAlert(alert.id)}
                    className="px-3 py-1.5 bg-[#0A5C28] hover:bg-[#084820] text-[#FFFFFF] text-xs font-serif font-bold rounded-sm border border-[#0A5C28] transition-all"
                  >
                    Resolver Incidente
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 4. AUDIT LOGS TAB */}
      {activeTab === 'logs' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#555555]" />
              <input
                type="text"
                placeholder="Filtrar por origen o contenido..."
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm pl-8 pr-3 py-1 text-xs font-serif text-[#141414] placeholder-[#777777] focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="flex items-center space-x-2">
              <Filter className="w-3.5 h-3.5 text-[#555555]" />
              <span className="text-xs font-serif text-[#555555]">Severidad:</span>
              <select
                value={logFilterSeverity}
                onChange={(e) => setLogFilterSeverity(e.target.value)}
                className="bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-2 py-1 text-xs font-serif text-[#141414] focus:outline-none focus:border-[#141414]"
              >
                <option value="all">Todas</option>
                <option value="critical">Críticas</option>
                <option value="warning">Advertencias</option>
                <option value="info">Informativas</option>
              </select>
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#141414] bg-[#EAE9E5]">
                  <th className="p-3 font-serif font-bold text-[#141414] w-24">Hora</th>
                  <th className="p-3 font-serif font-bold text-[#141414] w-36">Origen</th>
                  <th className="p-3 font-serif font-bold text-[#141414] w-28">Tipo</th>
                  <th className="p-3 font-serif font-bold text-[#141414] w-24">Nivel</th>
                  <th className="p-3 font-serif font-bold text-[#141414]">Mensaje de Evento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141414]/10 font-serif">
                {filteredLogs.map(log => (
                  <tr key={log.id} className="hover:bg-[#EAE9E5]/50">
                    <td className="p-3 font-mono text-[11px] text-[#555555] whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="p-3 font-mono font-bold text-[#141414]">
                      {log.source}
                    </td>
                    <td className="p-3 font-mono text-[11px] text-[#555555] uppercase">
                      {log.eventType.replace('_', ' ')}
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded-sm text-[10px] font-mono font-bold uppercase border ${
                        log.severity === 'critical'
                          ? 'bg-[#FDE8E8] text-[#9B1C1C] border-[#9B1C1C]'
                          : log.severity === 'warning'
                          ? 'bg-[#FEF5E7] text-[#8C5302] border-[#8C5302]'
                          : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/30'
                      }`}>
                        {log.severity}
                      </span>
                    </td>
                    <td className="p-3 text-[#141414]">
                      {log.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
