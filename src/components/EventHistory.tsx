import React, { useState, useMemo } from 'react';
import {
  History,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Info,
  Calendar,
  Filter,
  Search,
  Download,
  Trash2,
  ArrowUpDown,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  Radio,
  SlidersHorizontal,
  User,
  Clock,
  Sparkles,
  Server,
  Layers,
  Database
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { AuditLog, DeviceStatus } from '../types';

export const EventHistory: React.FC = () => {
  const { auditLogs, clearLogs, devices, setSelectedDevice, addLog } = useNetwork();

  // Filters State
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [eventTypeFilter, setEventTypeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Date Filtering State
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'yesterday' | 'week' | 'custom'>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // UI View Mode (Timeline vs Table)
  const [viewMode, setViewMode] = useState<'timeline' | 'table'>('timeline');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // Today and Yesterday reference strings (YYYY-MM-DD)
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const yesterdayStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  }, []);
  const sevenDaysAgoStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().split('T')[0];
  }, []);

  // Handle Date Preset Changes
  const handleDatePresetChange = (preset: 'all' | 'today' | 'yesterday' | 'week' | 'custom') => {
    setDatePreset(preset);
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === 'yesterday') {
      setStartDate(yesterdayStr);
      setEndDate(yesterdayStr);
    } else if (preset === 'week') {
      setStartDate(sevenDaysAgoStr);
      setEndDate(todayStr);
    }
  };

  // Filter and Sort Logs
  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      // 1. Severity Filter
      if (severityFilter !== 'all' && log.severity !== severityFilter) {
        return false;
      }

      // 2. Event Type Filter
      if (eventTypeFilter !== 'all') {
        if (eventTypeFilter === 'state_change' && log.eventType !== 'state_change') return false;
        if (eventTypeFilter === 'alert_triggered' && log.eventType !== 'alert_triggered') return false;
        if (eventTypeFilter === 'alert_resolved' && log.eventType !== 'alert_resolved') return false;
        if (eventTypeFilter === 'user_action' && log.eventType !== 'user_action') return false;
        if (eventTypeFilter === 'device_added' && log.eventType !== 'device_added') return false;
        if (eventTypeFilter === 'threshold_updated' && log.eventType !== 'threshold_updated') return false;
      }

      // 3. Date Filtering (Using log.date or falling back to todayStr)
      const logDate = log.date || todayStr;
      if (startDate && logDate < startDate) {
        return false;
      }
      if (endDate && logDate > endDate) {
        return false;
      }

      // 4. Search Query Filtering
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesSource = log.source.toLowerCase().includes(query);
        const matchesMessage = log.message.toLowerCase().includes(query);
        const matchesType = log.eventType.toLowerCase().includes(query);
        if (!matchesSource && !matchesMessage && !matchesType) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      const dateA = `${a.date || todayStr} ${a.timestamp}`;
      const dateB = `${b.date || todayStr} ${b.timestamp}`;
      return sortOrder === 'desc' ? dateB.localeCompare(dateA) : dateA.localeCompare(dateB);
    });
  }, [auditLogs, severityFilter, eventTypeFilter, searchQuery, startDate, endDate, sortOrder, todayStr]);

  // Key KPI Calculations
  const totalCount = auditLogs.length;
  const criticalCount = auditLogs.filter(l => l.severity === 'critical').length;
  const warningCount = auditLogs.filter(l => l.severity === 'warning').length;
  const infoCount = auditLogs.filter(l => l.severity === 'info').length;
  const stateChangeCount = auditLogs.filter(l => l.eventType === 'state_change').length;
  const alertCount = auditLogs.filter(l => l.eventType === 'alert_triggered').length;

  // Export Logs to CSV
  const handleExportCSV = () => {
    const headers = ['ID', 'Fecha', 'Hora', 'Origen', 'Tipo de Evento', 'Severidad', 'Mensaje', 'Detalles'];
    const rows = filteredLogs.map(l => [
      l.id,
      l.date || todayStr,
      l.timestamp,
      `"${l.source.replace(/"/g, '""')}"`,
      l.eventType,
      l.severity,
      `"${l.message.replace(/"/g, '""')}"`,
      l.details ? `"${JSON.stringify(l.details).replace(/"/g, '""')}"` : '""'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `historial_eventos_elektroi_${todayStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Logs to JSON
  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(filteredLogs, null, 2));
    const link = document.createElement('a');
    link.setAttribute('href', dataStr);
    link.setAttribute('download', `historial_eventos_elektroi_${todayStr}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Quick Action to inject a simulated state change for immediate verification
  const handleSimulateStateChangeEvent = () => {
    const sampleDevices = devices.length > 0 ? devices : [];
    const targetDev = sampleDevices[Math.floor(Math.random() * sampleDevices.length)];
    const devName = targetDev ? targetDev.name : 'SRV-PROD-DB01';
    const isCrit = Math.random() > 0.5;

    addLog(
      devName,
      'state_change',
      isCrit ? 'critical' : 'warning',
      `Cambio de estado detectado: ${devName} pasó a estado "${isCrit ? 'Crítico (Packet Loss > 15%)' : 'Aviso (Alta Latencia ICMP)'}".`,
      { previousStatus: 'online', newStatus: isCrit ? 'critical' : 'warning', pingMs: isCrit ? 128.4 : 45.2 }
    );
  };

  // Helper for Event Type Badges & Icons
  const getEventBadge = (eventType: AuditLog['eventType']) => {
    switch (eventType) {
      case 'state_change':
        return {
          label: 'Cambio de Estado',
          icon: ArrowUpDown,
          bg: 'bg-[#EFF6FF]',
          border: 'border-[#3B82F6]',
          text: 'text-[#1D4ED8]'
        };
      case 'alert_triggered':
        return {
          label: 'Alerta Generada',
          icon: AlertTriangle,
          bg: 'bg-[#FEF2F2]',
          border: 'border-[#EF4444]',
          text: 'text-[#B91C1C]'
        };
      case 'alert_resolved':
        return {
          label: 'Alerta Resuelta',
          icon: CheckCircle2,
          bg: 'bg-[#ECFDF5]',
          border: 'border-[#10B981]',
          text: 'text-[#047857]'
        };
      case 'device_added':
        return {
          label: 'Equipo Añadido',
          icon: Server,
          bg: 'bg-[#F5F3FF]',
          border: 'border-[#8B5CF6]',
          text: 'text-[#6D28D9]'
        };
      case 'threshold_updated':
        return {
          label: 'Umbral Ajustado',
          icon: SlidersHorizontal,
          bg: 'bg-[#FFFBEB]',
          border: 'border-[#F59E0B]',
          text: 'text-[#B45309]'
        };
      case 'user_action':
        return {
          label: 'Acción de Operador',
          icon: User,
          bg: 'bg-[#F8FAFC]',
          border: 'border-[#64748B]',
          text: 'text-[#334155]'
        };
      default:
        return {
          label: 'Sistema / Telemetría',
          icon: Info,
          bg: 'bg-[#F3F4F6]',
          border: 'border-[#9CA3AF]',
          text: 'text-[#4B5563]'
        };
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Banner & Description */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-[#141414] text-[#FFFFFF] rounded-sm">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-serif font-bold text-[#141414] tracking-tight flex flex-wrap items-center gap-2">
                Historial de Eventos y Auditoría NOC
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28] rounded-xs">
                  REGISTRO ACTIVO
                </span>
              </h2>
              <p className="text-xs text-[#555555] font-serif">
                Bitácora cronológica inmutable de transiciones de estado, alertas generadas, reconocimientos y resoluciones en la infraestructura
              </p>
            </div>
          </div>
        </div>

        {/* Global Controls & Test Dispatcher */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-simulate-event"
            onClick={handleSimulateStateChangeEvent}
            className="px-3 py-1.5 bg-[#141414] hover:bg-[#333333] text-[#FFFFFF] rounded-sm text-xs font-serif font-bold flex items-center space-x-1.5 transition-colors"
            title="Simular un evento de cambio de estado para pruebas"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E4E3E0]" />
            <span>Simular Evento</span>
          </button>

          <button
            id="btn-export-csv"
            onClick={handleExportCSV}
            className="px-2.5 py-1.5 bg-[#FFFFFF] hover:bg-[#EAE9E5] border border-[#141414] text-[#141414] rounded-sm text-xs font-serif font-bold flex items-center space-x-1 transition-colors"
            title="Exportar bitácora a formato CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            id="btn-export-json"
            onClick={handleExportJSON}
            className="px-2.5 py-1.5 bg-[#FFFFFF] hover:bg-[#EAE9E5] border border-[#141414] text-[#141414] rounded-sm text-xs font-serif font-bold flex items-center space-x-1 transition-colors"
            title="Exportar bitácora a formato JSON estructurado"
          >
            <Database className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>

          {auditLogs.length > 0 && (
            <button
              id="btn-clear-logs"
              onClick={() => {
                if (window.confirm('¿Está seguro de vaciar el historial de eventos local?')) {
                  clearLogs();
                }
              }}
              className="p-1.5 text-[#9B1C1C] hover:bg-[#FDE8E8] border border-[#9B1C1C]/40 rounded-sm transition-colors"
              title="Limpiar bitácora local"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* KPI Metric Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
          <span className="text-[11px] font-serif text-[#555555] block">Total Eventos</span>
          <span className="text-xl font-mono font-bold text-[#141414]">{totalCount}</span>
          <span className="text-[10px] font-mono text-[#555555] block">En búfer local</span>
        </div>

        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
          <span className="text-[11px] font-serif text-[#9B1C1C] block font-bold">Críticos</span>
          <span className="text-xl font-mono font-bold text-[#9B1C1C]">{criticalCount}</span>
          <span className="text-[10px] font-mono text-[#555555] block">
            {totalCount > 0 ? `${Math.round((criticalCount / totalCount) * 100)}% del total` : '0%'}
          </span>
        </div>

        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
          <span className="text-[11px] font-serif text-[#B45309] block font-bold">Avisos / Degradación</span>
          <span className="text-xl font-mono font-bold text-[#B45309]">{warningCount}</span>
          <span className="text-[10px] font-mono text-[#555555] block">Atención requerida</span>
        </div>

        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
          <span className="text-[11px] font-serif text-[#0A5C28] block font-bold">Informativos & OK</span>
          <span className="text-xl font-mono font-bold text-[#0A5C28]">{infoCount}</span>
          <span className="text-[10px] font-mono text-[#555555] block">Operaciones normales</span>
        </div>

        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
          <span className="text-[11px] font-serif text-[#2563EB] block font-bold">Cambios de Estado</span>
          <span className="text-xl font-mono font-bold text-[#2563EB]">{stateChangeCount}</span>
          <span className="text-[10px] font-mono text-[#555555] block">Transiciones de red</span>
        </div>

        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
          <span className="text-[11px] font-serif text-[#141414] block font-bold">Alertas Disparadas</span>
          <span className="text-xl font-mono font-bold text-[#141414]">{alertCount}</span>
          <span className="text-[10px] font-mono text-[#555555] block">Incidencias registradas</span>
        </div>
      </div>

      {/* Filter Control Console */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Quick Search */}
          <div className="relative flex-1 w-full lg:max-w-md">
            <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-[#555555]" />
            <input
              id="event-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por equipo, IP, palabra clave o mensaje..."
              className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-[#FFFFFF] border border-[#141414] rounded-sm focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-xs text-[#555555] hover:text-[#141414]"
              >
                ✕
              </button>
            )}
          </div>

          {/* View Mode & Sort Toggles */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-sm border border-[#141414] overflow-hidden bg-[#FFFFFF]">
              <button
                id="btn-view-timeline"
                onClick={() => setViewMode('timeline')}
                className={`px-3 py-1.5 text-xs font-serif transition-colors flex items-center space-x-1 ${
                  viewMode === 'timeline' ? 'bg-[#141414] text-[#FFFFFF] font-bold' : 'hover:bg-[#EAE9E5] text-[#141414]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Línea de Tiempo</span>
              </button>
              <button
                id="btn-view-table"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 text-xs font-serif transition-colors border-l border-[#141414] flex items-center space-x-1 ${
                  viewMode === 'table' ? 'bg-[#141414] text-[#FFFFFF] font-bold' : 'hover:bg-[#EAE9E5] text-[#141414]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Tabla Detallada</span>
              </button>
            </div>

            <button
              id="btn-sort-order"
              onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
              className="px-2.5 py-1.5 border border-[#141414] rounded-sm text-xs font-mono flex items-center space-x-1 hover:bg-[#EAE9E5] transition-colors"
              title={sortOrder === 'desc' ? 'Más recientes primero' : 'Más antiguos primero'}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>{sortOrder === 'desc' ? 'Descendente' : 'Ascendente'}</span>
            </button>
          </div>
        </div>

        {/* Severity & Date Filter Bar */}
        <div className="pt-2 border-t border-[#141414]/15 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 items-center">
          {/* Severity Pills */}
          <div>
            <label className="block text-[11px] font-serif font-bold text-[#141414] mb-1 flex items-center gap-1">
              <ShieldAlert className="w-3 h-3 text-[#555555]" />
              <span>Filtrar por Nivel de Severidad</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                id="filter-sev-all"
                onClick={() => setSeverityFilter('all')}
                className={`px-2.5 py-1 rounded-sm text-xs font-serif transition-colors ${
                  severityFilter === 'all'
                    ? 'bg-[#141414] text-[#FFFFFF] font-bold'
                    : 'bg-[#F2F1ED] border border-[#141414]/25 text-[#141414] hover:bg-[#EAE9E5]'
                }`}
              >
                Todas ({totalCount})
              </button>
              <button
                id="filter-sev-critical"
                onClick={() => setSeverityFilter('critical')}
                className={`px-2.5 py-1 rounded-sm text-xs font-serif flex items-center space-x-1 transition-colors ${
                  severityFilter === 'critical'
                    ? 'bg-[#9B1C1C] text-[#FFFFFF] font-bold'
                    : 'bg-[#FDE8E8] border border-[#9B1C1C]/40 text-[#9B1C1C] hover:bg-[#FCD7D7]'
                }`}
              >
                <XCircle className="w-3 h-3" />
                <span>Críticas ({criticalCount})</span>
              </button>
              <button
                id="filter-sev-warning"
                onClick={() => setSeverityFilter('warning')}
                className={`px-2.5 py-1 rounded-sm text-xs font-serif flex items-center space-x-1 transition-colors ${
                  severityFilter === 'warning'
                    ? 'bg-[#B45309] text-[#FFFFFF] font-bold'
                    : 'bg-[#FEF5E7] border border-[#B45309]/40 text-[#B45309] hover:bg-[#FDE9C9]'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>Avisos ({warningCount})</span>
              </button>
              <button
                id="filter-sev-info"
                onClick={() => setSeverityFilter('info')}
                className={`px-2.5 py-1 rounded-sm text-xs font-serif flex items-center space-x-1 transition-colors ${
                  severityFilter === 'info'
                    ? 'bg-[#0A5C28] text-[#FFFFFF] font-bold'
                    : 'bg-[#E2F7E8] border border-[#0A5C28]/40 text-[#0A5C28] hover:bg-[#C9F2D4]'
                }`}
              >
                <Info className="w-3 h-3" />
                <span>Info ({infoCount})</span>
              </button>
            </div>
          </div>

          {/* Event Type Dropdown */}
          <div>
            <label className="block text-[11px] font-serif font-bold text-[#141414] mb-1 flex items-center gap-1">
              <Radio className="w-3 h-3 text-[#555555]" />
              <span>Categoría de Evento</span>
            </label>
            <select
              id="event-type-filter"
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value)}
              className="w-full text-xs font-serif bg-[#FFFFFF] border border-[#141414] rounded-sm px-2.5 py-1.5 focus:outline-none"
            >
              <option value="all">Todas las Categorías</option>
              <option value="state_change">Cambios de Estado Detectados (Online/Offline/Aviso)</option>
              <option value="alert_triggered">Alertas Generadas (Disparadas por Umbrales)</option>
              <option value="alert_resolved">Alertas Resueltas / Normalizadas</option>
              <option value="user_action">Acciones de Operador (Reconocimientos)</option>
              <option value="device_added">Dispositivos Nuevos Incorporados</option>
              <option value="threshold_updated">Ajustes en Reglas y Umbrales</option>
            </select>
          </div>

          {/* Date Range Picker */}
          <div>
            <label className="block text-[11px] font-serif font-bold text-[#141414] mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-[#555555]" />
              <span>Filtro por Fecha</span>
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                id="event-date-preset"
                value={datePreset}
                onChange={(e) => handleDatePresetChange(e.target.value as any)}
                className="w-full sm:w-auto text-xs font-serif bg-[#FFFFFF] border border-[#141414] rounded-sm px-2 py-1.5 focus:outline-none"
              >
                <option value="all">Cualquier Fecha</option>
                <option value="today">Hoy ({todayStr})</option>
                <option value="yesterday">Ayer ({yesterdayStr})</option>
                <option value="week">Últimos 7 días</option>
                <option value="custom">Personalizado...</option>
              </select>

              {datePreset === 'custom' && (
                <div className="flex flex-wrap items-center gap-1">
                  <input
                    id="event-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="text-xs font-mono border border-[#141414] rounded-sm px-1.5 py-1 bg-[#FFFFFF]"
                    title="Fecha inicial"
                  />
                  <span className="text-xs font-mono text-[#555555]">-</span>
                  <input
                    id="event-end-date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="text-xs font-mono border border-[#141414] rounded-sm px-1.5 py-1 bg-[#FFFFFF]"
                    title="Fecha final"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Filter State Feedback Pill Bar */}
        {(severityFilter !== 'all' || eventTypeFilter !== 'all' || startDate || endDate || searchQuery) && (
          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs border-t border-[#141414]/10">
            <span className="font-serif text-[#555555]">Filtros activos:</span>
            {severityFilter !== 'all' && (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-sm bg-[#141414] text-[#FFFFFF] text-[11px] font-mono">
                <span>Severidad: {severityFilter}</span>
                <button onClick={() => setSeverityFilter('all')} className="hover:text-[#F87171]">✕</button>
              </span>
            )}
            {eventTypeFilter !== 'all' && (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-sm bg-[#141414] text-[#FFFFFF] text-[11px] font-mono">
                <span>Categoría: {eventTypeFilter}</span>
                <button onClick={() => setEventTypeFilter('all')} className="hover:text-[#F87171]">✕</button>
              </span>
            )}
            {(startDate || endDate) && (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-sm bg-[#141414] text-[#FFFFFF] text-[11px] font-mono">
                <span>Rango: {startDate || 'Inicio'} a {endDate || 'Fin'}</span>
                <button onClick={() => handleDatePresetChange('all')} className="hover:text-[#F87171]">✕</button>
              </span>
            )}
            {searchQuery && (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-sm bg-[#141414] text-[#FFFFFF] text-[11px] font-mono">
                <span>Texto: "{searchQuery}"</span>
                <button onClick={() => setSearchQuery('')} className="hover:text-[#F87171]">✕</button>
              </span>
            )}
            <button
              onClick={() => {
                setSeverityFilter('all');
                setEventTypeFilter('all');
                handleDatePresetChange('all');
                setSearchQuery('');
              }}
              className="text-xs text-[#9B1C1C] hover:underline font-serif ml-auto"
            >
              Restablecer todos los filtros
            </button>
          </div>
        )}
      </div>

      {/* Main Content Area (Timeline or Table) */}
      {filteredLogs.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-12 text-center space-y-3">
          <div className="inline-flex p-3 rounded-full bg-[#F3F4F6] text-[#555555] mb-1">
            <History className="w-8 h-8" />
          </div>
          <h3 className="text-base font-serif font-bold text-[#141414]">
            No se encontraron eventos con los criterios seleccionados
          </h3>
          <p className="text-xs text-[#555555] font-serif max-w-md mx-auto">
            Prueba a ampliar el rango de fechas, cambiar la severidad o buscar términos más generales.
          </p>
          <button
            onClick={() => {
              setSeverityFilter('all');
              setEventTypeFilter('all');
              handleDatePresetChange('all');
              setSearchQuery('');
            }}
            className="px-3 py-1.5 bg-[#141414] text-[#FFFFFF] rounded-sm text-xs font-serif font-bold"
          >
            Limpiar Filtros
          </button>
        </div>
      ) : viewMode === 'timeline' ? (
        /* TIMELINE VIEW */
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 sm:p-6 space-y-6">
          <div className="relative pl-6 sm:pl-8 border-l-2 border-[#141414]/20 space-y-6">
            {filteredLogs.map((log) => {
              const badge = getEventBadge(log.eventType);
              const IconComp = badge.icon;
              const isCritical = log.severity === 'critical';
              const isWarning = log.severity === 'warning';
              const isExpanded = expandedLogId === log.id;

              // Find device matching source
              const matchingDevice = devices.find(d => d.name === log.source || d.ipAddress === log.source || d.hostname === log.source);

              return (
                <div key={log.id} className="relative group">
                  {/* Timeline Bullet Marker */}
                  <div
                    className={`absolute -left-[31px] sm:-left-[39px] top-1.5 w-5 h-5 rounded-full flex items-center justify-center border-2 transition-all ${
                      isCritical
                        ? 'bg-[#9B1C1C] border-[#FFFFFF] text-[#FFFFFF] shadow-sm'
                        : isWarning
                        ? 'bg-[#B45309] border-[#FFFFFF] text-[#FFFFFF]'
                        : 'bg-[#FFFFFF] border-[#141414] text-[#141414]'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  </div>

                  {/* Event Card */}
                  <div
                    className={`p-3.5 border rounded-sm transition-all ${
                      isCritical
                        ? 'border-[#9B1C1C]/40 bg-[#FFFDFD]'
                        : isWarning
                        ? 'border-[#B45309]/40 bg-[#FFFDF8]'
                        : 'border-[#141414]/20 bg-[#FFFFFF] hover:border-[#141414]'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Event Type Badge */}
                        <span
                          className={`inline-flex items-center space-x-1 px-2 py-0.5 text-[10px] font-mono font-bold rounded-xs border ${badge.bg} ${badge.border} ${badge.text}`}
                        >
                          <IconComp className="w-3 h-3" />
                          <span>{badge.label}</span>
                        </span>

                        {/* Severity Badge */}
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-xs uppercase tracking-wider ${
                            isCritical
                              ? 'bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]'
                              : isWarning
                              ? 'bg-[#FEF5E7] text-[#B45309] border border-[#B45309]'
                              : 'bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]'
                          }`}
                        >
                          {log.severity}
                        </span>

                        {/* Device / Source Anchor */}
                        <span className="text-xs font-mono font-bold text-[#141414] flex items-center gap-1">
                          {matchingDevice ? (
                            <button
                              onClick={() => setSelectedDevice(matchingDevice)}
                              className="text-[#141414] hover:underline flex items-center gap-1 group/btn"
                              title="Abrir diagnóstico de este equipo"
                            >
                              <span>{log.source}</span>
                              <ExternalLink className="w-3 h-3 text-[#555555] group-hover/btn:text-[#141414]" />
                            </button>
                          ) : (
                            <span>{log.source}</span>
                          )}
                        </span>
                      </div>

                      {/* Timestamp & Date */}
                      <div className="flex items-center space-x-2 text-xs font-mono text-[#555555]">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          <span>{log.date || todayStr}</span>
                        </span>
                        <span>•</span>
                        <span className="font-bold text-[#141414] flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{log.timestamp}</span>
                        </span>
                      </div>
                    </div>

                    {/* Message Body */}
                    <p className="text-xs font-serif text-[#141414] leading-relaxed">
                      {log.message}
                    </p>

                    {/* Expandable Technical Details */}
                    {log.details && Object.keys(log.details).length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-[#141414]/10">
                        <button
                          onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                          className="text-[11px] font-mono text-[#555555] hover:text-[#141414] flex items-center space-x-1"
                        >
                          {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                          <span>{isExpanded ? 'Ocultar telemetría y metadatos' : 'Ver telemetría y metadatos del evento'}</span>
                        </button>

                        {isExpanded && (
                          <div className="mt-2 p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm text-[11px] font-mono space-y-1">
                            <span className="text-[10px] text-[#64748B] font-bold uppercase tracking-wider block mb-1">
                              Parámetros de Captura:
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                              {Object.entries(log.details).map(([key, val]) => (
                                <div key={key} className="bg-[#FFFFFF] p-1.5 rounded border border-[#E2E8F0]">
                                  <span className="text-[#64748B] block text-[10px]">{key}</span>
                                  <strong className="text-[#0F172A] truncate block">
                                    {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                                  </strong>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* TABULAR VIEW */
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#EAE9E5] border-b border-[#141414] text-[#141414] font-serif font-bold">
                  <th className="p-2.5 font-mono text-[11px]">FECHA & HORA</th>
                  <th className="p-2.5 font-mono text-[11px]">SEVERIDAD</th>
                  <th className="p-2.5 font-mono text-[11px]">TIPO DE EVENTO</th>
                  <th className="p-2.5 font-mono text-[11px]">EQUIPO / ORIGEN</th>
                  <th className="p-2.5">DESCRIPCIÓN DEL EVENTO</th>
                  <th className="p-2.5 text-right font-mono text-[11px]">DETALLES</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141414]/10 font-mono">
                {filteredLogs.map((log) => {
                  const badge = getEventBadge(log.eventType);
                  const isCritical = log.severity === 'critical';
                  const isWarning = log.severity === 'warning';
                  const isExpanded = expandedLogId === log.id;
                  const matchingDevice = devices.find(d => d.name === log.source || d.ipAddress === log.source || d.hostname === log.source);

                  return (
                    <React.Fragment key={log.id}>
                      <tr className={`hover:bg-[#F9F8F6] transition-colors ${
                        isCritical ? 'bg-[#FFF9F9]' : isWarning ? 'bg-[#FFFDF7]' : ''
                      }`}>
                        <td className="p-2.5 whitespace-nowrap text-[#555555]">
                          <span>{log.date || todayStr}</span>{' '}
                          <strong className="text-[#141414]">{log.timestamp}</strong>
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.2 rounded-xs uppercase tracking-wider ${
                              isCritical
                                ? 'bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]'
                                : isWarning
                                ? 'bg-[#FEF5E7] text-[#B45309] border border-[#B45309]'
                                : 'bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]'
                            }`}
                          >
                            {log.severity}
                          </span>
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          <span className={`inline-flex items-center space-x-1 px-1.5 py-0.2 text-[10px] rounded-xs border ${badge.bg} ${badge.border} ${badge.text}`}>
                            <span>{badge.label}</span>
                          </span>
                        </td>
                        <td className="p-2.5 whitespace-nowrap font-bold text-[#141414]">
                          {matchingDevice ? (
                            <button
                              onClick={() => setSelectedDevice(matchingDevice)}
                              className="hover:underline flex items-center gap-1"
                            >
                              <span>{log.source}</span>
                              <ExternalLink className="w-3 h-3 text-[#555555]" />
                            </button>
                          ) : (
                            <span>{log.source}</span>
                          )}
                        </td>
                        <td className="p-2.5 font-serif text-[#141414] min-w-[280px]">
                          {log.message}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          {log.details ? (
                            <button
                              onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                              className="text-[11px] text-[#2563EB] hover:underline font-serif"
                            >
                              {isExpanded ? 'Ocultar' : 'Ver payload'}
                            </button>
                          ) : (
                            <span className="text-[#888888]">—</span>
                          )}
                        </td>
                      </tr>

                      {/* Expanded row for details */}
                      {isExpanded && log.details && (
                        <tr className="bg-[#F8FAFC]">
                          <td colSpan={6} className="p-3 border-t border-b border-[#E2E8F0]">
                            <div className="text-[11px] font-mono space-y-1">
                              <span className="text-[#64748B] font-bold text-[10px] uppercase">
                                Telemetría Capturada al Momento del Evento:
                              </span>
                              <pre className="bg-[#FFFFFF] p-2 border border-[#E2E8F0] rounded text-[10px] overflow-x-auto">
                                {JSON.stringify(log.details, null, 2)}
                              </pre>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Footer Info & Retention Note */}
      <div className="p-3 bg-[#EAE9E5] border border-[#141414] rounded-sm flex flex-col sm:flex-row sm:items-center justify-between text-xs font-mono text-[#555555] gap-2">
        <div className="flex items-center space-x-2">
          <span>Mostrando: <strong className="text-[#141414]">{filteredLogs.length}</strong> de <strong className="text-[#141414]">{auditLogs.length}</strong> eventos registrados</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          <span>Retención: Inmutable en memoria / Sincronizado con API</span>
          <span>•</span>
          <span className="text-[#0A5C28] font-bold">Filtro de severidad y fecha activo</span>
        </div>
      </div>
    </div>
  );
};
