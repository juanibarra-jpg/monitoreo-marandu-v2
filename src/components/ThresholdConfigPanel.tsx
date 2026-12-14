import React, { useState } from 'react';
import {
  Sliders,
  Plus,
  Trash2,
  Check,
  AlertTriangle,
  AlertOctagon,
  Info,
  Server,
  Network,
  BatteryCharging,
  Cpu,
  HardDrive,
  Activity,
  Bell,
  Mail,
  MessageSquare,
  Send,
  Volume2,
  Radio,
  RotateCcw,
  Sparkles,
  Search,
  ExternalLink
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { AlertRule, AlertSeverity, DeviceType } from '../types';
import { DEVICE_TYPE_CATALOG, getDeviceTypeLabel } from '../utils/deviceMeta';

interface ThresholdConfigPanelProps {
  onOpenChannelsTab?: () => void;
}

export const ThresholdConfigPanel: React.FC<ThresholdConfigPanelProps> = ({ onOpenChannelsTab }) => {
  const {
    alertRules,
    notificationChannels,
    addAlertRule,
    updateAlertRule,
    deleteAlertRule,
    resetAlertRulesToDefaults,
    toggleAlertRule,
    updateAlertRuleThreshold
  } = useNetwork();

  const [filterType, setFilterType] = useState<DeviceType | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);

  // New Rule Form State
  const [name, setName] = useState('');
  const [deviceType, setDeviceType] = useState<DeviceType | 'all'>('all');
  const [metricKey, setMetricKey] = useState('currentLatencyMs');
  const [metricLabel, setMetricLabel] = useState('Latencia RTT');
  const [condition, setCondition] = useState<'>' | '<' | '==' | '!='>('>');
  const [threshold, setThreshold] = useState('100');
  const [unit, setUnit] = useState('ms');
  const [severity, setSeverity] = useState<AlertSeverity>('critical');
  const [description, setDescription] = useState('');
  const [selectedChannels, setSelectedChannels] = useState<string[]>(['chan-email', 'chan-slack', 'chan-telegram']);

  // Find primary rules for quick-slider cards
  const latencyRule = alertRules.find(r => r.id === 'rule-latency-high' || r.metricKey === 'currentLatencyMs');
  const cpuRule = alertRules.find(r => r.id === 'rule-cpu-high' || r.metricKey === 'cpuUsagePercent');
  const ramRule = alertRules.find(r => r.metricKey === 'ramUsagePercent');
  const lossRule = alertRules.find(r => r.metricKey === 'packetLossPercent');
  const batteryRule = alertRules.find(r => r.metricKey === 'batteryChargePercent');

  const applyTemplate = (templateKey: 'latency' | 'cpu' | 'ram' | 'loss' | 'battery') => {
    if (templateKey === 'latency') {
      setName('Latencia Crítica RTT (> 100ms)');
      setDeviceType('all');
      setMetricKey('currentLatencyMs');
      setMetricLabel('Latencia ICMP RTT');
      setCondition('>');
      setThreshold('100');
      setUnit('ms');
      setSeverity('critical');
      setDescription('Dispara alerta si el tiempo de respuesta RTT excede 100ms sostenidos.');
      setSelectedChannels(['chan-email', 'chan-slack', 'chan-telegram', 'chan-sound']);
    } else if (templateKey === 'cpu') {
      setName('Sobrecarga de CPU (> 80%)');
      setDeviceType('server_pc');
      setMetricKey('cpuUsagePercent');
      setMetricLabel('Uso de CPU');
      setCondition('>');
      setThreshold('80');
      setUnit('%');
      setSeverity('critical');
      setDescription('Alerta temprana de saturación de procesador en servidores de misión crítica.');
      setSelectedChannels(['chan-email', 'chan-slack', 'chan-telegram']);
    } else if (templateKey === 'ram') {
      setName('Consumo Excesivo de RAM (> 90%)');
      setDeviceType('server_pc');
      setMetricKey('ramUsagePercent');
      setMetricLabel('Memoria RAM');
      setCondition('>');
      setThreshold('90');
      setUnit('%');
      setSeverity('warning');
      setDescription('Riesgo de agotamiento de memoria física y activación de swap paging.');
      setSelectedChannels(['chan-email', 'chan-slack']);
    } else if (templateKey === 'loss') {
      setName('Pérdida de Paquetes WAN/LAN (> 5%)');
      setDeviceType('all');
      setMetricKey('packetLossPercent');
      setMetricLabel('Pérdida de Paquetes');
      setCondition('>');
      setThreshold('5');
      setUnit('%');
      setSeverity('warning');
      setDescription('Indicio de degradación de enlace o congestión en buffers de switch.');
      setSelectedChannels(['chan-email', 'chan-slack']);
    } else if (templateKey === 'battery') {
      setName('Batería Baja en UPS (< 25%)');
      setDeviceType('ups');
      setMetricKey('batteryChargePercent');
      setMetricLabel('Carga de Batería');
      setCondition('<');
      setThreshold('25');
      setUnit('%');
      setSeverity('critical');
      setDescription('Nivel crítico de reserva eléctrica durante corte de suministro AC.');
      setSelectedChannels(['chan-email', 'chan-telegram', 'chan-sound']);
    }
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    addAlertRule({
      name,
      deviceType,
      metricKey,
      metricLabel,
      condition,
      threshold: isNaN(Number(threshold)) ? threshold : Number(threshold),
      unit,
      severity,
      enabled: true,
      description: description || `Alerta automática cuando ${metricLabel || metricKey} ${condition} ${threshold}${unit || ''}`,
      notificationChannelIds: selectedChannels
    });

    setShowModal(false);
    setName('');
    setDescription('');
  };

  const toggleChannelForNewRule = (chanId: string) => {
    setSelectedChannels(prev =>
      prev.includes(chanId) ? prev.filter(id => id !== chanId) : [...prev, chanId]
    );
  };

  const filteredRules = alertRules.filter(r => {
    if (filterType !== 'all' && r.deviceType !== 'all' && r.deviceType !== filterType) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = r.name.toLowerCase().includes(q);
      const matchDesc = r.description?.toLowerCase().includes(q) || false;
      const matchMetric = r.metricKey.toLowerCase().includes(q);
      if (!matchName && !matchDesc && !matchMetric) return false;
    }
    return true;
  });

  const getChannelIcon = (type: string) => {
    switch (type) {
      case 'email': return <Mail className="w-3 h-3 text-[#141414]" />;
      case 'slack_teams':
      case 'webhook': return <MessageSquare className="w-3 h-3 text-[#2E5BFF]" />;
      case 'telegram': return <Send className="w-3 h-3 text-[#0088cc]" />;
      case 'sound': return <Volume2 className="w-3 h-3 text-[#E63946]" />;
      case 'sms': return <Radio className="w-3 h-3 text-[#2A9D8F]" />;
      default: return <Bell className="w-3 h-3 text-[#141414]" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Primary Threshold Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Latency Threshold Card */}
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-2">
              <div className="p-2 bg-[#EAE9E5] border border-[#141414]/20 rounded-sm">
                <Activity className="w-5 h-5 text-[#D35400]" />
              </div>
              <div>
                <h4 className="font-serif font-bold text-sm text-[#141414]">
                  Umbral de Latencia RTT (ICMP)
                </h4>
                <p className="text-xs text-[#141414]/60">
                  Aplica a todos los dispositivos monitoreados por ping
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-xl font-mono font-bold text-[#141414]">
                {latencyRule ? `${latencyRule.threshold} ms` : '100 ms'}
              </span>
              <span className="block text-[10px] uppercase font-mono text-[#D35400] font-bold">
                {Number(latencyRule?.threshold || 100) <= 80 ? 'Sensible' : Number(latencyRule?.threshold || 100) <= 120 ? 'Estándar' : 'Tolerante'}
              </span>
            </div>
          </div>

          {/* Interactive Range Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-mono text-[#141414]/60">
              <span>20 ms (LAN Estricto)</span>
              <span>100 ms (Recomendado)</span>
              <span>300 ms (WAN Satelital)</span>
            </div>
            <input
              type="range"
              min="20"
              max="300"
              step="5"
              value={Number(latencyRule?.threshold || 100)}
              onChange={(e) => {
                if (latencyRule) {
                  updateAlertRuleThreshold(latencyRule.id, Number(e.target.value));
                }
              }}
              className="w-full accent-[#D35400] cursor-pointer h-2 bg-[#EAE9E5] rounded-sm"
            />
            {/* Color Zone Bar */}
            <div className="h-1.5 w-full rounded-sm flex overflow-hidden">
              <div className="bg-[#2A9D8F] w-[25%]" title="0-70ms: Óptimo" />
              <div className="bg-[#E9C46A] w-[20%]" title="70-100ms: Precaución" />
              <div className="bg-[#E76F51] w-[55%]" title=">100ms: Crítico" />
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#141414]/60 font-serif">Ajustes rápidos:</span>
              {[50, 80, 100, 150].map(val => (
                <button
                  key={val}
                  onClick={() => latencyRule && updateAlertRuleThreshold(latencyRule.id, val)}
                  className={`px-2 py-0.5 text-xs font-mono rounded-sm border transition-colors ${
                    Number(latencyRule?.threshold) === val
                      ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                      : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/20 hover:border-[#141414]'
                  }`}
                >
                  {val}ms
                </button>
              ))}
            </div>

            {/* Channels count badge */}
            <button
              onClick={onOpenChannelsTab}
              className="text-[11px] text-[#2E5BFF] hover:underline flex items-center space-x-1 font-serif"
            >
              <span>{latencyRule?.notificationChannelIds?.length || 4} canales vinculados</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* CPU Threshold Card */}
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-2">
              <div className="p-2 bg-[#EAE9E5] border border-[#141414]/20 rounded-sm">
                <Cpu className="w-5 h-5 text-[#E63946]" />
              </div>
              <div>
                <h4 className="font-serif font-bold text-sm text-[#141414]">
                  Umbral de Uso de CPU Servidores
                </h4>
                <p className="text-xs text-[#141414]/60">
                  Monitoreo de carga sostenida en clústeres y hosts
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-xl font-mono font-bold text-[#141414]">
                {cpuRule ? `${cpuRule.threshold} %` : '80 %'}
              </span>
              <span className="block text-[10px] uppercase font-mono text-[#E63946] font-bold">
                {Number(cpuRule?.threshold || 80) <= 75 ? 'Preventivo' : Number(cpuRule?.threshold || 80) <= 85 ? 'Recomendado' : 'Al Límite'}
              </span>
            </div>
          </div>

          {/* Range Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-mono text-[#141414]/60">
              <span>50%</span>
              <span>80% (Recomendado)</span>
              <span>95% (Crítico)</span>
            </div>
            <input
              type="range"
              min="50"
              max="95"
              step="1"
              value={Number(cpuRule?.threshold || 80)}
              onChange={(e) => {
                if (cpuRule) {
                  updateAlertRuleThreshold(cpuRule.id, Number(e.target.value));
                }
              }}
              className="w-full accent-[#E63946] cursor-pointer h-2 bg-[#EAE9E5] rounded-sm"
            />
            <div className="h-1.5 w-full rounded-sm flex overflow-hidden">
              <div className="bg-[#2A9D8F] w-[35%]" title="0-65%: Normal" />
              <div className="bg-[#E9C46A] w-[25%]" title="65-80%: Advertencia" />
              <div className="bg-[#E63946] w-[40%]" title=">80%: Saturación" />
            </div>
          </div>

          {/* Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#141414]/60 font-serif">Ajustes rápidos:</span>
              {[70, 75, 80, 85, 90].map(val => (
                <button
                  key={val}
                  onClick={() => cpuRule && updateAlertRuleThreshold(cpuRule.id, val)}
                  className={`px-2 py-0.5 text-xs font-mono rounded-sm border transition-colors ${
                    Number(cpuRule?.threshold) === val
                      ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                      : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/20 hover:border-[#141414]'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>

            <button
              onClick={onOpenChannelsTab}
              className="text-[11px] text-[#2E5BFF] hover:underline flex items-center space-x-1 font-serif"
            >
              <span>{cpuRule?.notificationChannelIds?.length || 3} canales vinculados</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Secondary Quick Metric Controls (RAM, Loss, Battery) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* RAM Metric */}
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-serif font-bold text-xs text-[#141414] flex items-center space-x-1">
              <HardDrive className="w-3.5 h-3.5 text-[#2E5BFF]" />
              <span>Memoria RAM</span>
            </span>
            <span className="font-mono text-xs font-bold text-[#141414]">
              {ramRule ? `${ramRule.threshold}%` : '90%'}
            </span>
          </div>
          <input
            type="range"
            min="60"
            max="98"
            step="1"
            value={Number(ramRule?.threshold || 90)}
            onChange={(e) => ramRule && updateAlertRuleThreshold(ramRule.id, Number(e.target.value))}
            className="w-full accent-[#2E5BFF] cursor-pointer h-1.5 bg-[#EAE9E5] rounded-sm"
          />
          <div className="flex justify-between text-[10px] text-[#141414]/50 font-mono">
            <span>60%</span>
            <span>Umbral: &gt; {ramRule?.threshold || 90}%</span>
            <span>98%</span>
          </div>
        </div>

        {/* Packet Loss Metric */}
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-serif font-bold text-xs text-[#141414] flex items-center space-x-1">
              <Network className="w-3.5 h-3.5 text-[#E63946]" />
              <span>Pérdida Paquetes</span>
            </span>
            <span className="font-mono text-xs font-bold text-[#141414]">
              {lossRule ? `${lossRule.threshold}%` : '5%'}
            </span>
          </div>
          <input
            type="range"
            min="1"
            max="25"
            step="1"
            value={Number(lossRule?.threshold || 5)}
            onChange={(e) => lossRule && updateAlertRuleThreshold(lossRule.id, Number(e.target.value))}
            className="w-full accent-[#E63946] cursor-pointer h-1.5 bg-[#EAE9E5] rounded-sm"
          />
          <div className="flex justify-between text-[10px] text-[#141414]/50 font-mono">
            <span>1%</span>
            <span>Umbral: &gt; {lossRule?.threshold || 5}%</span>
            <span>25%</span>
          </div>
        </div>

        {/* UPS Battery Metric */}
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-serif font-bold text-xs text-[#141414] flex items-center space-x-1">
              <BatteryCharging className="w-3.5 h-3.5 text-[#C0392B]" />
              <span>Batería UPS</span>
            </span>
            <span className="font-mono text-xs font-bold text-[#141414]">
              {batteryRule ? `${batteryRule.threshold}%` : '25%'}
            </span>
          </div>
          <input
            type="range"
            min="10"
            max="50"
            step="1"
            value={Number(batteryRule?.threshold || 25)}
            onChange={(e) => batteryRule && updateAlertRuleThreshold(batteryRule.id, Number(e.target.value))}
            className="w-full accent-[#C0392B] cursor-pointer h-1.5 bg-[#EAE9E5] rounded-sm"
          />
          <div className="flex justify-between text-[10px] text-[#141414]/50 font-mono">
            <span>10%</span>
            <span>Umbral: &lt; {batteryRule?.threshold || 25}%</span>
            <span>50%</span>
          </div>
        </div>
      </div>

      {/* Rules Inventory Table Header & Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
          <div className="flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-[#141414]" />
            <h3 className="font-serif font-bold text-sm text-[#141414]">
              Inventario de Reglas de Umbral ({alertRules.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative w-full sm:w-48">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#141414]/50" />
              <input
                type="text"
                placeholder="Buscar regla o métrica..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1 bg-[#EAE9E5] text-xs font-serif border border-[#141414]/30 rounded-sm focus:border-[#141414] outline-none"
              />
            </div>

            {/* Scope Filter */}
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              className="bg-[#EAE9E5] border border-[#141414]/30 rounded-sm px-2.5 py-1 text-xs font-serif outline-none focus:border-[#141414]"
            >
              <option value="all">Todos los Ámbitos</option>
              {DEVICE_TYPE_CATALOG.map(meta => (
                <option key={meta.type} value={meta.type}>{meta.label}</option>
              ))}
            </select>

            <button
              onClick={resetAlertRulesToDefaults}
              className="px-2.5 py-1 bg-[#EAE9E5] hover:bg-[#D5D4CE] border border-[#141414]/30 rounded-sm text-xs font-serif transition-colors flex items-center space-x-1"
              title="Restablecer reglas a valores predeterminados"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Predeterminados</span>
            </button>

            <button
              onClick={() => {
                applyTemplate('latency');
                setShowModal(true);
              }}
              className="px-3 py-1 bg-[#141414] text-[#FFFFFF] hover:bg-[#333333] border border-[#141414] rounded-sm text-xs font-serif font-bold transition-colors flex items-center space-x-1.5 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva Regla</span>
            </button>
          </div>
        </div>

        {/* Rules Table */}
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#141414] bg-[#EAE9E5]">
                <th className="p-3 font-serif font-bold text-[#141414] w-12 text-center">Estado</th>
                <th className="p-3 font-serif font-bold text-[#141414]">Nombre de la Regla</th>
                <th className="p-3 font-serif font-bold text-[#141414]">Ámbito</th>
                <th className="p-3 font-serif font-bold text-[#141414]">Condición de Disparo</th>
                <th className="p-3 font-serif font-bold text-[#141414]">Severidad</th>
                <th className="p-3 font-serif font-bold text-[#141414]">Canales Notificados</th>
                <th className="p-3 font-serif font-bold text-[#141414] text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141414]/10">
              {filteredRules.map((rule) => {
                const assignedChannels = notificationChannels.filter(c =>
                  rule.notificationChannelIds ? rule.notificationChannelIds.includes(c.id) : true
                );

                return (
                  <tr key={rule.id} className="hover:bg-[#EAE9E5]/40 transition-colors">
                    {/* Switch */}
                    <td className="p-3 text-center">
                      <button
                        onClick={() => toggleAlertRule(rule.id)}
                        className={`w-9 h-5 rounded-full transition-colors relative inline-flex items-center px-0.5 ${
                          rule.enabled ? 'bg-[#141414]' : 'bg-[#CCCCCC]'
                        }`}
                        title={rule.enabled ? 'Regla activa' : 'Regla pausada'}
                      >
                        <span
                          className={`w-4 h-4 rounded-full bg-[#FFFFFF] transition-transform shadow-sm ${
                            rule.enabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </td>

                    {/* Name & Desc */}
                    <td className="p-3">
                      <div className="font-serif font-bold text-[#141414] flex items-center space-x-1.5">
                        <span>{rule.name}</span>
                        {!rule.enabled && (
                          <span className="text-[10px] font-mono uppercase bg-[#EAE9E5] text-[#141414]/60 px-1 py-0.2 rounded">
                            Pausada
                          </span>
                        )}
                      </div>
                      {rule.description && (
                        <p className="text-[11px] text-[#141414]/60 mt-0.5 line-clamp-1">
                          {rule.description}
                        </p>
                      )}
                    </td>

                    {/* Device Scope */}
                    <td className="p-3">
                      <span className="font-mono text-[11px] bg-[#EAE9E5] px-2 py-0.5 rounded-sm border border-[#141414]/20 uppercase">
                        {rule.deviceType === 'all' ? 'Todos los Equipos' : getDeviceTypeLabel(rule.deviceType)}
                      </span>
                    </td>

                    {/* Condition & Threshold */}
                    <td className="p-3">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-mono text-xs font-bold text-[#141414] bg-[#EAE9E5] px-2 py-0.5 rounded-sm border border-[#141414]/20">
                          {rule.metricLabel || rule.metricKey} {rule.condition} {rule.threshold}{rule.unit || ''}
                        </span>
                      </div>
                    </td>

                    {/* Severity */}
                    <td className="p-3">
                      <span
                        className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-sm text-[11px] font-serif font-bold border ${
                          rule.severity === 'critical'
                            ? 'bg-[#E63946]/10 text-[#E63946] border-[#E63946]/30'
                            : rule.severity === 'warning'
                            ? 'bg-[#D35400]/10 text-[#D35400] border-[#D35400]/30'
                            : 'bg-[#2E5BFF]/10 text-[#2E5BFF] border-[#2E5BFF]/30'
                        }`}
                      >
                        {rule.severity === 'critical' ? (
                          <AlertOctagon className="w-3 h-3" />
                        ) : rule.severity === 'warning' ? (
                          <AlertTriangle className="w-3 h-3" />
                        ) : (
                          <Info className="w-3 h-3" />
                        )}
                        <span className="capitalize">{rule.severity}</span>
                      </span>
                    </td>

                    {/* Notification Channels Chips */}
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {assignedChannels.map(chan => (
                          <span
                            key={chan.id}
                            className="inline-flex items-center space-x-1 px-1.5 py-0.5 bg-[#EAE9E5] border border-[#141414]/20 rounded text-[10px] font-serif text-[#141414]"
                            title={`${chan.name} (${chan.type})`}
                          >
                            {getChannelIcon(chan.type)}
                            <span>{chan.name.split(' ')[0]}</span>
                          </span>
                        ))}
                        {assignedChannels.length === 0 && (
                          <span className="text-[11px] text-[#141414]/40 italic">Ningún canal</span>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          onClick={() => deleteAlertRule(rule.id)}
                          className="p-1 hover:bg-[#E63946]/10 text-[#141414]/50 hover:text-[#E63946] rounded transition-colors"
                          title="Eliminar regla de umbral"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredRules.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#141414]/60 font-serif">
                    No se encontraron reglas coincidentes con el criterio de búsqueda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: New Alert Rule */}
      {showModal && (
        <div className="fixed inset-0 bg-[#141414]/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border-2 border-[#141414] rounded-sm max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#141414]/20 pb-3">
              <div className="flex items-center space-x-2">
                <Sliders className="w-5 h-5 text-[#141414]" />
                <h3 className="font-serif font-bold text-base text-[#141414]">
                  Nueva Regla de Umbral y Alerta Automática
                </h3>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-[#141414]/60 hover:text-[#141414] font-bold text-lg"
              >
                ✕
              </button>
            </div>

            {/* Quick Templates Bar */}
            <div className="space-y-1.5 bg-[#EAE9E5] p-3 rounded-sm border border-[#141414]/20">
              <span className="text-xs font-serif font-bold text-[#141414] flex items-center space-x-1">
                <Sparkles className="w-3.5 h-3.5 text-[#D35400]" />
                <span>Cargar Plantilla Estándar:</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyTemplate('latency')}
                  className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[11px] font-serif border border-[#141414]/30 rounded-sm transition-colors"
                >
                  ⚡ Latencia &gt; 100ms
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate('cpu')}
                  className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[11px] font-serif border border-[#141414]/30 rounded-sm transition-colors"
                >
                  💻 CPU &gt; 80%
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate('ram')}
                  className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[11px] font-serif border border-[#141414]/30 rounded-sm transition-colors"
                >
                  🧠 RAM &gt; 90%
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate('loss')}
                  className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[11px] font-serif border border-[#141414]/30 rounded-sm transition-colors"
                >
                  📉 Pérdida &gt; 5%
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate('battery')}
                  className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[11px] font-serif border border-[#141414]/30 rounded-sm transition-colors"
                >
                  🔋 Batería &lt; 25%
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateRule} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-serif font-bold text-[#141414]">
                  Nombre de la Regla
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ej. Latencia Crítica RTT Core (> 100ms)"
                  className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-serif outline-none focus:border-[#141414]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-serif font-bold text-[#141414]">
                    Ámbito / Tipo de Dispositivo
                  </label>
                  <select
                    value={deviceType}
                    onChange={(e) => setDeviceType(e.target.value as any)}
                    className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-serif outline-none focus:border-[#141414]"
                  >
                    <option value="all">Todos los Dispositivos</option>
                    {DEVICE_TYPE_CATALOG.map(meta => (
                      <option key={meta.type} value={meta.type}>{meta.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-serif font-bold text-[#141414]">
                    Severidad Asignada
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as any)}
                    className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-serif outline-none focus:border-[#141414]"
                  >
                    <option value="critical">Crítica (Rojo - Requiere Intervención Inmediata)</option>
                    <option value="warning">Advertencia (Ámbar - Degradación)</option>
                    <option value="info">Informativa (Azul - Notificación Operativa)</option>
                  </select>
                </div>
              </div>

              {/* Metric & Condition */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="col-span-1 space-y-1">
                  <label className="text-xs font-serif font-bold text-[#141414]">
                    Métrica a Evaluar
                  </label>
                  <select
                    value={metricKey}
                    onChange={(e) => {
                      setMetricKey(e.target.value);
                      if (e.target.value === 'currentLatencyMs') {
                        setMetricLabel('Latencia RTT');
                        setUnit('ms');
                      } else if (e.target.value === 'cpuUsagePercent') {
                        setMetricLabel('Uso de CPU');
                        setUnit('%');
                      } else if (e.target.value === 'ramUsagePercent') {
                        setMetricLabel('Memoria RAM');
                        setUnit('%');
                      } else if (e.target.value === 'packetLossPercent') {
                        setMetricLabel('Pérdida de Paquetes');
                        setUnit('%');
                      } else if (e.target.value === 'batteryChargePercent') {
                        setMetricLabel('Batería UPS');
                        setUnit('%');
                      }
                    }}
                    className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-2 py-1.5 text-xs font-serif outline-none focus:border-[#141414]"
                  >
                    <option value="currentLatencyMs">Latencia Ping (ms)</option>
                    <option value="cpuUsagePercent">Uso de CPU (%)</option>
                    <option value="ramUsagePercent">Memoria RAM (%)</option>
                    <option value="packetLossPercent">Pérdida Paquetes (%)</option>
                    <option value="batteryChargePercent">Batería UPS (%)</option>
                  </select>
                </div>

                <div className="col-span-1 space-y-1">
                  <label className="text-xs font-serif font-bold text-[#141414]">
                    Operador
                  </label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as any)}
                    className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-2 py-1.5 text-xs font-serif outline-none focus:border-[#141414]"
                  >
                    <option value=">">&gt; Mayor que</option>
                    <option value="<">&lt; Menor que</option>
                    <option value="==">== Igual a</option>
                    <option value="!=">!= Distinto de</option>
                  </select>
                </div>

                <div className="col-span-1 space-y-1">
                  <label className="text-xs font-serif font-bold text-[#141414]">
                    Valor Umbral ({unit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono font-bold outline-none focus:border-[#141414]"
                  />
                </div>
              </div>

              {/* Notification Channels Selection */}
              <div className="space-y-2 border-t border-[#141414]/15 pt-3">
                <label className="text-xs font-serif font-bold text-[#141414] block">
                  Canales de Notificación Vinculados para esta Regla:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {notificationChannels.map(chan => {
                    const isChecked = selectedChannels.includes(chan.id);
                    return (
                      <label
                        key={chan.id}
                        className={`flex items-center space-x-2.5 p-2 rounded-sm border cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[#141414]/5 border-[#141414]'
                            : 'bg-[#FFFFFF] border-[#141414]/20 hover:border-[#141414]/50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleChannelForNewRule(chan.id)}
                          className="accent-[#141414] rounded-sm"
                        />
                        <div className="flex items-center space-x-1.5 flex-1 min-w-0">
                          {getChannelIcon(chan.type)}
                          <div className="min-w-0 flex-1">
                            <span className="text-xs font-serif font-bold text-[#141414] block truncate">
                              {chan.name}
                            </span>
                            <span className="text-[10px] text-[#141414]/50 block font-mono capitalize">
                              {chan.type} • Min: {chan.minSeverity}
                            </span>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-serif font-bold text-[#141414]">
                  Descripción Operativa / Instrucción NOC
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="ej. Enviar ticket a Guardia NOC de Redes y contactar al proveedor de enlace si persiste."
                  className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-serif outline-none focus:border-[#141414]"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-[#141414]/20">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3 py-1.5 bg-[#EAE9E5] hover:bg-[#D5D4CE] border border-[#141414]/30 rounded-sm text-xs font-serif transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#141414] text-[#FFFFFF] hover:bg-[#333333] border border-[#141414] rounded-sm text-xs font-serif font-bold transition-colors shadow-sm"
                >
                  Guardar Regla de Umbral
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
