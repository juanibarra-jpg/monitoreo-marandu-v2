import React, { useState, useMemo } from 'react';
import {
  Moon,
  Sun,
  Sunrise,
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Sliders,
  ShieldCheck,
  ShieldAlert,
  Power,
  RotateCcw,
  Plus,
  Trash2,
  Sparkles,
  Info,
  Laptop,
  Network,
  Save,
  PlayCircle,
  StopCircle,
  HelpCircle
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { HolidayEntry, HolidayType } from '../types';
import { DEVICE_TYPE_CATALOG, getDeviceLocationMeta, getDeviceTypeLabel } from '../utils/deviceMeta';

export const SleepSchedulePanel: React.FC = () => {
  const {
    devices,
    locations,
    sleepConfig,
    sleepStatus,
    updateSleepConfig,
    toggleUnexpectedAsueto,
    addHoliday,
    deleteHoliday,
    setDeviceSleepSchedule,
    setBulkSleepSchedule
  } = useNetwork();

  // Local form state for regular hours
  const [transitionStartTime, setTransitionStartTime] = useState<string>(sleepConfig?.transitionStartTime || '13:00');
  const [strictSleepStartTime, setStrictSleepStartTime] = useState<string>(sleepConfig?.strictSleepStartTime || '14:00');
  const [wakeTime, setWakeTime] = useState<string>(sleepConfig?.wakeTime || '07:00');
  const [wakeToleranceMinutes, setWakeToleranceMinutes] = useState<number>(sleepConfig?.wakeToleranceMinutes || 15);
  const [weekendSleep24h, setWeekendSleep24h] = useState<boolean>(sleepConfig?.weekendSleep24h ?? true);
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);
  const [configSavedSuccess, setConfigSavedSuccess] = useState<boolean>(false);

  // Local form state for unexpected asueto
  const [asuetoReason, setAsuetoReason] = useState<string>('');
  const [isTogglingAsueto, setIsTogglingAsueto] = useState<boolean>(false);

  // Local form state for new holiday
  const [newHolidayDate, setNewHolidayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [newHolidayName, setNewHolidayName] = useState<string>('');
  const [newHolidayType, setNewHolidayType] = useState<HolidayType>('feriado');
  const [newHolidayDescription, setNewHolidayDescription] = useState<string>('');
  const [isAddingHoliday, setIsAddingHoliday] = useState<boolean>(false);

  // Device assignment filters
  const [deviceSearch, setDeviceSearch] = useState<string>('');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [deviceTypeFilter, setDeviceTypeFilter] = useState<string>('all');

  // Time machine simulation
  const [simDate, setSimDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [simTime, setSimTime] = useState<string>('13:30');

  // Keep local config in sync with context when context loads
  React.useEffect(() => {
    if (sleepConfig) {
      setTransitionStartTime(sleepConfig.transitionStartTime || '13:00');
      setStrictSleepStartTime(sleepConfig.strictSleepStartTime || '14:00');
      setWakeTime(sleepConfig.wakeTime || '07:00');
      setWakeToleranceMinutes(sleepConfig.wakeToleranceMinutes || 15);
      setWeekendSleep24h(sleepConfig.weekendSleep24h ?? true);
    }
  }, [sleepConfig]);

  const handleSaveHours = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingConfig(true);
    try {
      await updateSleepConfig({
        transitionStartTime,
        strictSleepStartTime,
        wakeTime,
        wakeToleranceMinutes: Number(wakeToleranceMinutes),
        weekendSleep24h
      });
      setConfigSavedSuccess(true);
      setTimeout(() => setConfigSavedSuccess(false), 3000);
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleToggleAsueto = async () => {
    if (!sleepConfig) return;
    setIsTogglingAsueto(true);
    try {
      const willBeActive = !sleepConfig.unexpectedHolidayActive;
      const reason = willBeActive ? (asuetoReason.trim() || 'Asueto o contingencia operativa inesperada') : '';
      await toggleUnexpectedAsueto(willBeActive, reason);
      if (!willBeActive) {
        setAsuetoReason('');
      }
    } finally {
      setIsTogglingAsueto(false);
    }
  };

  const handleAddHolidaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate || !newHolidayName.trim()) return;
    setIsAddingHoliday(true);
    try {
      await addHoliday({
        date: newHolidayDate,
        name: newHolidayName.trim(),
        type: newHolidayType,
        description: newHolidayDescription.trim() || undefined
      });
      setNewHolidayName('');
      setNewHolidayDescription('');
    } finally {
      setIsAddingHoliday(false);
    }
  };

  const handleApplyPresetHolidays = async () => {
    const currentYear = new Date().getFullYear();
    const presets: Omit<HolidayEntry, 'id'>[] = [
      { date: `${currentYear}-01-01`, name: 'Año Nuevo', type: 'feriado' },
      { date: `${currentYear}-05-01`, name: 'Día del Trabajador', type: 'feriado' },
      { date: `${currentYear}-05-25`, name: 'Revolución de Mayo', type: 'feriado' },
      { date: `${currentYear}-07-09`, name: 'Día de la Independencia', type: 'feriado' },
      { date: `${currentYear}-12-25`, name: 'Navidad', type: 'feriado' }
    ];

    for (const p of presets) {
      if (!sleepConfig?.holidays.some(h => h.date === p.date)) {
        await addHoliday(p);
      }
    }
  };

  // Bulk actions on devices
  const handleBulkEnableOffices = async () => {
    const officeIds = devices
      .filter(d => d.type === 'server_pc' || d.type === 'ip_phone' || d.type === 'printer' || d.name.toLowerCase().includes('pc'))
      .map(d => d.id);
    if (officeIds.length > 0) {
      await setBulkSleepSchedule(officeIds, true);
    }
  };

  const handleBulkDisableCore = async () => {
    const coreTypes = new Set(['router', 'switch', 'switch_router', 'ups', 'generator', 'battery_bank', 'access_point', 'access_control', 'radio_link', 'ont', 'onu']);
    const coreIds = devices
      .filter(d => coreTypes.has(d.type))
      .map(d => d.id);
    if (coreIds.length > 0) {
      await setBulkSleepSchedule(coreIds, false);
    }
  };

  const handleStartSimulation = async (simulatedIso?: string) => {
    const target = simulatedIso || `${simDate}T${simTime}:00`;
    await updateSleepConfig({
      simulationEnabled: true,
      simulatedDateTime: target
    });
  };

  const handleStopSimulation = async () => {
    await updateSleepConfig({
      simulationEnabled: false,
      simulatedDateTime: undefined
    });
  };

  // Filtered devices for the list
  const filteredDevices = useMemo(() => {
    return devices.filter(d => {
      if (deviceFilter === 'enabled' && !d.sleepScheduleEnabled) return false;
      if (deviceFilter === 'disabled' && d.sleepScheduleEnabled) return false;
      if (deviceTypeFilter !== 'all' && d.type !== deviceTypeFilter) return false;
      if (deviceSearch.trim()) {
        const q = deviceSearch.toLowerCase();
        const matchName = d.name.toLowerCase().includes(q);
        const matchIp = d.ipAddress.toLowerCase().includes(q);
        const matchLocation = d.location.toLowerCase().includes(q);
        if (!matchName && !matchIp && !matchLocation) return false;
      }
      return true;
    });
  }, [devices, deviceFilter, deviceTypeFilter, deviceSearch]);

  const devicesWithSleep = devices.filter(d => d.sleepScheduleEnabled);
  const devices247 = devices.filter(d => !d.sleepScheduleEnabled);

  return (
    <div className="space-y-4">
      {/* ========================================================================= */}
      {/* 1. BANNER DE ESTADO EN TIEMPO REAL DEL MODO DESCANSO */}
      {/* ========================================================================= */}
      <div className={`border rounded-sm p-4 transition-all shadow-xs ${
        sleepConfig?.unexpectedHolidayActive
          ? 'bg-[#FEF2F2] border-[#DC2626]'
          : sleepStatus?.isSleepActive
          ? 'bg-[#EEF2FF] border-[#6366F1]'
          : sleepStatus?.isTransitionActive
          ? 'bg-[#FAF5FF] border-[#A855F7]'
          : sleepStatus?.isWakeToleranceActive
          ? 'bg-[#FFFBEB] border-[#F59E0B]'
          : 'bg-[#F0FDF4] border-[#16A34A]'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start space-x-3">
            <div className={`p-2.5 rounded-sm border ${
              sleepConfig?.unexpectedHolidayActive
                ? 'bg-[#FEE2E2] border-[#DC2626] text-[#DC2626]'
                : sleepStatus?.isSleepActive
                ? 'bg-[#E0E7FF] border-[#6366F1] text-[#4338CA]'
                : sleepStatus?.isTransitionActive
                ? 'bg-[#F3E8FF] border-[#A855F7] text-[#7C3AED]'
                : sleepStatus?.isWakeToleranceActive
                ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#D97706]'
                : 'bg-[#DCFCE7] border-[#16A34A] text-[#15803D]'
            }`}>
              {sleepConfig?.unexpectedHolidayActive ? (
                <ShieldAlert className="w-6 h-6 animate-pulse" />
              ) : sleepStatus?.isSleepActive ? (
                <Moon className="w-6 h-6" />
              ) : sleepStatus?.isTransitionActive ? (
                <Clock className="w-6 h-6" />
              ) : sleepStatus?.isWakeToleranceActive ? (
                <Sunrise className="w-6 h-6" />
              ) : (
                <Sun className="w-6 h-6" />
              )}
            </div>

            <div>
              <div className="flex items-center space-x-2">
                <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#555555]">
                  {sleepStatus?.dayOfWeekName || 'Día'} • {sleepStatus?.currentEvaluatedDate} {sleepStatus?.currentEvaluatedTime}
                </span>
                {sleepConfig?.simulationEnabled && (
                  <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono font-bold bg-[#4338CA] text-[#FFFFFF]">
                    MODO SIMULACIÓN NOC
                  </span>
                )}
              </div>

              <h2 className="text-lg font-serif font-bold text-[#141414] mt-0.5">
                {sleepConfig?.unexpectedHolidayActive ? (
                  <span className="text-[#DC2626]">ASUETO INESPERADO ACTIVO</span>
                ) : (
                  sleepStatus?.phaseLabel || 'Fase Operativa'
                )}
              </h2>

              <p className="text-xs text-[#555555] font-serif mt-1 max-w-2xl">
                {sleepConfig?.unexpectedHolidayActive ? (
                  <>Las alertas están <strong>completamente suprimidas</strong> para los equipos de oficina debido al asueto manual: <em>"{sleepConfig.unexpectedHolidayReason}"</em>.</>
                ) : sleepStatus?.isSleepActive ? (
                  <>Ventana de descanso nocturno o fin de semana. El sistema <strong>no marcará error ni offline</strong> a los equipos adheridos al horario de oficina.</>
                ) : sleepStatus?.isTransitionActive ? (
                  <>Ventana de salida laboral (13:00 - 14:00 hs). Los equipos que dejen de responder se clasificarán como <strong>DESCANSO PROBABLE</strong> sin alertar como caída crítica.</>
                ) : sleepStatus?.isWakeToleranceActive ? (
                  <>Margen de tolerancia matutina (07:00 a 07:15 hs). Se espera telemetría de encendido antes de declarar fallas de inicio.</>
                ) : (
                  <>Jornada operativa normal. Todo equipo fuera de línea generará alertas y avisos según los umbrales configurados.</>
                )}
              </p>
            </div>
          </div>

          {/* Quick Metrics of Devices in Schedule */}
          <div className="flex flex-wrap lg:flex-col gap-2 w-full lg:w-auto lg:min-w-[260px] text-xs font-mono bg-[#FFFFFF]/70 p-2.5 rounded-sm border border-[#141414]/15">
            <div className="flex justify-between items-center w-full">
              <span className="text-[#555555]">Equipos con Descanso:</span>
              <strong className="text-[#141414]">{devicesWithSleep.length}</strong>
            </div>
            <div className="flex justify-between items-center w-full">
              <span className="text-[#555555]">Infraestructura 24/7 (Sin descanso):</span>
              <strong className="text-[#0A5C28]">{devices247.length}</strong>
            </div>
            <div className="flex justify-between items-center w-full border-t border-[#141414]/10 pt-1">
              <span className="text-[#555555]">Supresión de Alertas:</span>
              <span className={`font-bold ${
                sleepStatus?.isSleepActive || sleepConfig?.unexpectedHolidayActive
                  ? 'text-[#4338CA]'
                  : 'text-[#555555]'
              }`}>
                {sleepStatus?.isSleepActive || sleepConfig?.unexpectedHolidayActive ? 'ACTIVA (En Reposo)' : 'INACTIVA (Monitoreo Vivo)'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. CONTROL DE "MODO ASUETO INESPERADO" (EXCEPCIÓN INMEDIATA) */}
      {/* ========================================================================= */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <ShieldAlert className="w-4 h-4 text-[#E63946]" />
              <h3 className="text-sm font-serif font-bold text-[#141414]">
                Modo Asueto Inesperado (Activación Inmediata de Contingencia)
              </h3>
            </div>
            <p className="text-xs text-[#555555] font-serif max-w-2xl">
              Use este interruptor maestro cuando ocurra un asueto de improvisto, un corte eléctrico programado en el edificio o una falta justificada de personal. Al activarlo, el motor de monitoreo suprime inmediatamente las alertas de todos los equipos de oficina hasta que sea desactivado.
            </p>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={handleToggleAsueto}
              disabled={isTogglingAsueto}
              className={`px-4 py-2 rounded-sm text-xs font-serif font-bold flex items-center space-x-2 border transition-all cursor-pointer shadow-xs ${
                sleepConfig?.unexpectedHolidayActive
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-[#FFFFFF] border-[#991B1B]'
                  : 'bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] border-[#141414]'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>
                {sleepConfig?.unexpectedHolidayActive ? 'Desactivar Asueto Inesperado' : 'Activar Asueto Inesperado'}
              </span>
            </button>
          </div>
        </div>

        {/* Reason field & active meta */}
        {sleepConfig?.unexpectedHolidayActive ? (
          <div className="mt-3 p-3 bg-[#FEF2F2] border border-[#F87171] rounded-sm text-xs space-y-1">
            <div className="flex items-center justify-between text-[#991B1B] font-bold">
              <span>● Modo Asueto Inesperado Activo para la fecha: {sleepConfig.unexpectedHolidayDate}</span>
              <span className="font-mono text-[11px]">Activado: {sleepConfig.unexpectedHolidayActivatedAt || 'Hoy'} ({sleepConfig.unexpectedHolidayActivatedBy || 'Operador'})</span>
            </div>
            <div className="text-[#7F1D1D] font-serif">
              <strong>Motivo registrado:</strong> {sleepConfig.unexpectedHolidayReason || 'Sin motivo especificado'}
            </div>
          </div>
        ) : (
          <div className="mt-3 flex items-center space-x-2">
            <input
              type="text"
              placeholder="Motivo del asueto inesperado (ej: Corte de energía en planta alta, asueto decretado)..."
              value={asuetoReason}
              onChange={(e) => setAsuetoReason(e.target.value)}
              className="flex-1 px-3 py-1.5 bg-[#FFFFFF] border border-[#141414]/30 rounded-sm text-xs font-serif placeholder-[#777777] focus:outline-none focus:border-[#141414]"
            />
            <span className="text-[11px] text-[#777777] font-serif hidden sm:inline">
              (Opcional para el registro de auditoría)
            </span>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 3. CONFIGURACIÓN DE VENTANA DE DESCANSO REGULAR & CALENDARIO DE FERIADOS */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Column: Regular Hours Configuration */}
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-3.5 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#141414]/15 pb-2.5">
            <div className="flex items-center space-x-2">
              <Sliders className="w-4 h-4 text-[#141414]" />
              <h3 className="text-sm font-serif font-bold text-[#141414]">
                Horarios de Descanso Regular (Lunes a Viernes)
              </h3>
            </div>
            {configSavedSuccess && (
              <span className="text-xs font-mono font-bold text-[#0A5C28] flex items-center space-x-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Guardado</span>
              </span>
            )}
          </div>

          <form onSubmit={handleSaveHours} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-serif font-bold text-[#141414] flex items-center justify-between">
                  <span>Inicio Transición (Salida):</span>
                  <span className="font-mono text-[11px] text-[#7C3AED]">Descanso Probable</span>
                </label>
                <input
                  type="time"
                  value={transitionStartTime}
                  onChange={(e) => setTransitionStartTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#141414]/30 rounded-sm font-mono text-xs focus:border-[#141414] focus:outline-none"
                  required
                />
                <p className="text-[10px] text-[#777777] font-serif">
                  A partir de esta hora (ej: 13:00 hs), los equipos que se apaguen no disparan alertas críticas.
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-serif font-bold text-[#141414] flex items-center justify-between">
                  <span>Descanso Estricto:</span>
                  <span className="font-mono text-[11px] text-[#4338CA]">Modo Descanso</span>
                </label>
                <input
                  type="time"
                  value={strictSleepStartTime}
                  onChange={(e) => setStrictSleepStartTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#141414]/30 rounded-sm font-mono text-xs focus:border-[#141414] focus:outline-none"
                  required
                />
                <p className="text-[10px] text-[#777777] font-serif">
                  A partir de esta hora (ej: 14:00 hs), todos los equipos entran en descanso pleno de corrido.
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-serif font-bold text-[#141414] flex items-center justify-between">
                  <span>Fin de Descanso (Despertar):</span>
                  <span className="font-mono text-[11px] text-[#B45309]">07:00 hs</span>
                </label>
                <input
                  type="time"
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#141414]/30 rounded-sm font-mono text-xs focus:border-[#141414] focus:outline-none"
                  required
                />
                <p className="text-[10px] text-[#777777] font-serif">
                  Hora en que comienza la llegada del personal a la oficina.
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-serif font-bold text-[#141414] flex items-center justify-between">
                  <span>Tolerancia de Encendido:</span>
                  <span className="font-mono text-[11px] text-[#B45309]">{wakeToleranceMinutes} min</span>
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={wakeToleranceMinutes}
                    onChange={(e) => setWakeToleranceMinutes(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-[#141414]/30 rounded-sm font-mono text-xs focus:border-[#141414] focus:outline-none"
                    required
                  />
                  <span className="font-serif text-[#555555] text-xs">minutos</span>
                </div>
                <p className="text-[10px] text-[#777777] font-serif">
                  Margen de gracia (hasta 07:{String(wakeToleranceMinutes).padStart(2, '0')} hs) antes de marcar 'Falla de encendido'.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-[#141414]/10">
              <label className="flex items-center space-x-2 cursor-pointer text-xs font-serif">
                <input
                  type="checkbox"
                  checked={weekendSleep24h}
                  onChange={(e) => setWeekendSleep24h(e.target.checked)}
                  className="rounded-xs border-[#141414] text-[#141414] focus:ring-0"
                />
                <span className="font-bold text-[#141414]">
                  Descanso Continuo en Fines de Semana (Sábados y Domingos 24 hs de corrido)
                </span>
              </label>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSavingConfig}
                className="px-4 py-2 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold text-xs rounded-sm flex items-center space-x-1.5 border border-[#141414] transition-all cursor-pointer shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingConfig ? 'Guardando...' : 'Guardar Horarios'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Holiday Calendar */}
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-3.5 shadow-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#141414]/15 pb-2.5">
              <div className="flex items-center space-x-2">
                <Calendar className="w-4 h-4 text-[#141414]" />
                <h3 className="text-sm font-serif font-bold text-[#141414]">
                  Calendario de Feriados y Asuetos ({sleepConfig?.holidays.length || 0})
                </h3>
              </div>
              <button
                onClick={handleApplyPresetHolidays}
                className="text-[11px] font-serif text-[#0284C7] hover:underline flex items-center space-x-1 cursor-pointer"
                title="Cargar feriados típicos nacionales"
              >
                <Sparkles className="w-3 h-3" />
                <span>Cargar Feriados Clave</span>
              </button>
            </div>

            {/* Add Holiday Form */}
            <form onSubmit={handleAddHolidaySubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div>
                <input
                  type="date"
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  className="w-full px-2 py-1.5 border border-[#141414]/30 rounded-sm font-mono text-xs focus:border-[#141414] focus:outline-none"
                  required
                />
              </div>
              <div>
                <input
                  type="text"
                  placeholder="Nombre (ej: Día de la Bandera)"
                  value={newHolidayName}
                  onChange={(e) => setNewHolidayName(e.target.value)}
                  className="w-full px-2 py-1.5 border border-[#141414]/30 rounded-sm font-serif text-xs focus:border-[#141414] focus:outline-none"
                  required
                />
              </div>
              <div className="flex items-center space-x-1">
                <select
                  value={newHolidayType}
                  onChange={(e) => setNewHolidayType(e.target.value as HolidayType)}
                  className="flex-1 px-2 py-1.5 border border-[#141414]/30 rounded-sm font-serif text-xs bg-[#FFFFFF] focus:border-[#141414] focus:outline-none"
                >
                  <option value="feriado">Feriado</option>
                  <option value="asueto">Asueto</option>
                  <option value="contingencia">Contingencia</option>
                </select>
                <button
                  type="submit"
                  disabled={isAddingHoliday}
                  className="px-2.5 py-1.5 bg-[#141414] text-[#FFFFFF] rounded-sm hover:bg-[#2b2b2b] cursor-pointer"
                  title="Agregar Feriado"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>

            {/* Holidays List */}
            <div className="max-h-56 overflow-y-auto border border-[#141414]/15 rounded-sm divide-y divide-[#141414]/10 bg-[#FAFAFA]">
              {(!sleepConfig?.holidays || sleepConfig.holidays.length === 0) ? (
                <div className="p-4 text-center text-xs text-[#777777] font-serif">
                  No hay feriados programados en el calendario.
                </div>
              ) : (
                sleepConfig.holidays
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map(h => (
                    <div key={h.id} className="p-2 flex items-center justify-between text-xs hover:bg-[#FFFFFF] transition-colors">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono font-bold text-[#141414] bg-[#EAE9E5] px-1.5 py-0.5 rounded-xs text-[11px]">
                          {h.date}
                        </span>
                        <div>
                          <span className="font-serif font-bold text-[#141414]">{h.name}</span>
                          <span className="ml-1.5 text-[10px] font-mono uppercase text-[#777777]">({h.type})</span>
                        </div>
                      </div>
                      <button
                        onClick={() => deleteHoliday(h.id)}
                        className="p-1 text-[#888888] hover:text-[#DC2626] hover:bg-[#FEE2E2] rounded-xs transition-colors cursor-pointer"
                        title="Eliminar feriado"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>

          <div className="text-[11px] text-[#555555] font-serif border-t border-[#141414]/10 pt-2 flex items-center space-x-1.5">
            <Info className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
            <span>
              Durante los días feriados o de asueto programado, los equipos con modo descanso permanecen en reposo las 24 horas.
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. SIMULADOR TEMPORAL (TIME MACHINE DEL NOC) */}
      {/* ========================================================================= */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#141414]/15 pb-2">
          <div className="flex items-center space-x-2">
            <Clock className="w-4 h-4 text-[#4338CA]" />
            <h3 className="text-sm font-serif font-bold text-[#141414]">
              Simulador Temporal para Pruebas del NOC (Time Machine)
            </h3>
          </div>
          <span className="text-[11px] text-[#777777] font-serif">
            Permite probar el comportamiento de alertas en cualquier horario hipotético
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-xs font-serif font-bold text-[#141414]">Atajos Rápidos:</span>

          <button
            onClick={() => handleStartSimulation(`${new Date().toISOString().split('T')[0]}T13:30:00`)}
            className="px-2.5 py-1 bg-[#FAF5FF] hover:bg-[#F3E8FF] text-[#7C3AED] border border-[#D8B4FE] rounded-sm font-serif font-bold transition-colors cursor-pointer"
          >
            ⏰ 13:30 hs (Descanso Probable)
          </button>

          <button
            onClick={() => handleStartSimulation(`${new Date().toISOString().split('T')[0]}T22:00:00`)}
            className="px-2.5 py-1 bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#4338CA] border border-[#C7D2FE] rounded-sm font-serif font-bold transition-colors cursor-pointer"
          >
            🌙 22:00 hs (Descanso Nocturno)
          </button>

          <button
            onClick={() => handleStartSimulation(`${new Date().toISOString().split('T')[0]}T07:05:00`)}
            className="px-2.5 py-1 bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] rounded-sm font-serif font-bold transition-colors cursor-pointer"
          >
            🌅 07:05 hs (Tolerancia Encendido)
          </button>

          <button
            onClick={() => handleStartSimulation(`2026-09-12T15:00:00`)} // Sábado
            className="px-2.5 py-1 bg-[#F5F3FF] hover:bg-[#EDE9FE] text-[#6D28D9] border border-[#DDD6FE] rounded-sm font-serif font-bold transition-colors cursor-pointer"
          >
            📅 Sábado 15:00 hs (Fin de Semana)
          </button>

          {sleepConfig?.simulationEnabled && (
            <button
              onClick={handleStopSimulation}
              className="px-3 py-1 bg-[#141414] text-[#FFFFFF] rounded-sm font-serif font-bold hover:bg-[#2b2b2b] transition-colors cursor-pointer flex items-center space-x-1"
            >
              <StopCircle className="w-3.5 h-3.5" />
              <span>Restaurar Hora Real</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 5. ASIGNACIÓN DE DISPOSITIVOS Y ACCIONES MASIVAS */}
      {/* ========================================================================= */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-3.5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#141414]/15 pb-2.5">
          <div>
            <h3 className="text-sm font-serif font-bold text-[#141414]">
              Asignación de Equipos a la Regla de Descanso ({devicesWithSleep.length} de {devices.length})
            </h3>
            <p className="text-xs text-[#555555] font-serif">
              Indique qué equipos siguen el horario de oficina (se apagan de noche/findes) y cuáles son infraestructura 24/7.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleBulkEnableOffices}
              className="px-2.5 py-1.5 bg-[#FFFFFF] hover:bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE] rounded-sm text-xs font-serif font-bold cursor-pointer transition-colors"
              title="Activar regla de descanso para todas las PCs, Teléfonos e Impresoras"
            >
              💼 Habilitar a PCs & Teléfonos
            </button>
            <button
              onClick={handleBulkDisableCore}
              className="px-2.5 py-1.5 bg-[#FFFFFF] hover:bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] rounded-sm text-xs font-serif font-bold cursor-pointer transition-colors"
              title="Asegurar monitoreo 24/7 continuo para Switches, Routers y UPS"
            >
              ⚡ Mantener 24/7 Switches & UPS
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            placeholder="Filtrar por nombre o IP..."
            value={deviceSearch}
            onChange={(e) => setDeviceSearch(e.target.value)}
            className="px-2.5 py-1 bg-[#FFFFFF] border border-[#141414]/30 rounded-sm font-mono text-xs w-full sm:w-48 focus:border-[#141414] focus:outline-none"
          />

          <select
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value as any)}
            className="px-2 py-1 bg-[#FFFFFF] border border-[#141414]/30 rounded-sm font-serif text-xs focus:border-[#141414] focus:outline-none cursor-pointer"
          >
            <option value="all">Todos los equipos</option>
            <option value="enabled">Solo con Descanso Activo</option>
            <option value="disabled">Solo Infraestructura 24/7</option>
          </select>

          <select
            value={deviceTypeFilter}
            onChange={(e) => setDeviceTypeFilter(e.target.value)}
            className="px-2 py-1 bg-[#FFFFFF] border border-[#141414]/30 rounded-sm font-serif text-xs focus:border-[#141414] focus:outline-none cursor-pointer"
          >
            <option value="all">Todos los tipos</option>
            {DEVICE_TYPE_CATALOG.map(meta => (
              <option key={meta.type} value={meta.type}>{meta.label}</option>
            ))}
          </select>

          <span className="text-[#777777] ml-auto font-mono text-[11px]">
            Mostrando {filteredDevices.length} equipos
          </span>
        </div>

        {/* Device Table */}
        <div className="max-h-72 overflow-auto border border-[#141414]/15 rounded-sm">
          <table className="w-full min-w-[600px] text-left text-xs font-serif border-collapse">
            <thead className="bg-[#EAE9E5] border-b border-[#141414]/15 text-[#141414] sticky top-0">
              <tr>
                <th className="px-3 py-2 font-bold">Equipo</th>
                <th className="px-3 py-2 font-bold">Dirección IP</th>
                <th className="px-3 py-2 font-bold">Tipo</th>
                <th className="px-3 py-2 font-bold">Estado Actual</th>
                <th className="px-3 py-2 font-bold text-center">Regla de Descanso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141414]/10 bg-[#FFFFFF]">
              {filteredDevices.map(dev => {
                const locMeta = getDeviceLocationMeta(dev, locations);
                return (
                <tr key={dev.id} className="hover:bg-[#F9F8F5] transition-colors">
                  <td className="px-3 py-2">
                    <div className="font-bold text-[#141414]">{dev.name}</div>
                    <div className="text-[10px] text-[#555555] font-mono">
                      {locMeta.groupType === 'zona' ? 'Zona' : 'Nodo'}: {locMeta.name} {dev.location ? `• ${dev.location}` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2 font-mono font-bold text-[#141414]">
                    {dev.ipAddress}
                  </td>
                  <td className="px-3 py-2 text-[#555555]">
                    {getDeviceTypeLabel(dev)}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">
                    {dev.status === 'online' && (
                      <span className="text-[#0A5C28] font-bold">🟢 ONLINE</span>
                    )}
                    {dev.status === 'offline' && (
                      <span className="text-[#9B1C1C] font-bold">🔴 OFFLINE</span>
                    )}
                    {dev.status === 'critical' && (
                      <span className="text-[#9B1C1C] font-bold">🔴 CRÍTICO</span>
                    )}
                    {dev.status === 'modo_descanso' && (
                      <span className="text-[#4338CA] font-bold flex items-center space-x-1">
                        <Moon className="w-3 h-3" />
                        <span>DESCANSO</span>
                      </span>
                    )}
                    {dev.status === 'descanso_probable' && (
                      <span className="text-[#7C3AED] font-bold flex items-center space-x-1">
                        <Clock className="w-3 h-3" />
                        <span>TRANSICIÓN</span>
                      </span>
                    )}
                    {dev.status === 'esperando_encendido' && (
                      <span className="text-[#B45309] font-bold flex items-center space-x-1">
                        <Sunrise className="w-3 h-3" />
                        <span>INICIANDO</span>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      onClick={() => setDeviceSleepSchedule(dev.id, !dev.sleepScheduleEnabled)}
                      className={`px-2.5 py-1 rounded-sm text-[11px] font-mono font-bold transition-colors cursor-pointer border ${
                        dev.sleepScheduleEnabled
                          ? 'bg-[#EEF2FF] text-[#4338CA] border-[#6366F1] hover:bg-[#E0E7FF]'
                          : 'bg-[#F3F4F6] text-[#6B7280] border-[#D1D5DB] hover:bg-[#E5E7EB]'
                      }`}
                      title={dev.sleepScheduleEnabled ? 'Click para cambiar a Monitoreo 24/7' : 'Click para activar Modo Descanso'}
                    >
                      {dev.sleepScheduleEnabled ? '🌙 Con Descanso' : '⚡ 24/7 Activo'}
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
