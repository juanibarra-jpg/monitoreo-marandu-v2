import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  Server,
  AlertTriangle,
  Radio,
  RefreshCw,
  Volume2,
  VolumeX,
  Layers,
  Database,
  History,
  ChevronDown,
  Palette,
  Check,
  FileText,
  GitFork,
  Pause,
  Play
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { AppTheme } from '../types';

const THEMES: { id: AppTheme; name: string; tag: string; description: string; colors: string[] }[] = [
  {
    id: 'marandu',
    name: 'Marandu Institucional',
    tag: 'Corporativo Claro',
    description: 'Identidad Marandu Comunicaciones: base limpia #F8FAFC, azul petróleo y verde tecnológico',
    colors: ['#F8FAFC', '#093549', '#007B4F', '#0095D9', '#F39200']
  },
  {
    id: 'marandu-dark',
    name: 'Marandu Nocturno',
    tag: 'NOC Oscuro',
    description: 'Modo oscuro limpio para centros de operaciones 24/7 con acentos del isotipo Marandu',
    colors: ['#0B131E', '#111D2E', '#0095D9', '#007B4F', '#7F227E']
  },
  {
    id: 'editorial',
    name: 'Editorial Monospaced',
    tag: 'Técnico Suizo',
    description: 'Papel técnico cálido y contrastes nítidos clásicos',
    colors: ['#E4E3E0', '#FFFFFF', '#141414']
  },
  {
    id: 'cyber',
    name: 'NOC Cyber-Obsidian',
    tag: 'Sala de Control 24/7',
    description: 'Modo oscuro profundo para videowalls y turnos nocturnos',
    colors: ['#0B0F17', '#111827', '#0284C7', '#10B981']
  },
  {
    id: 'slate',
    name: 'Industrial Slate',
    tag: 'Enterprise Moderno',
    description: 'Estética limpia corporativa en azul cobalto y pizarra fría',
    colors: ['#F8FAFC', '#FFFFFF', '#2563EB', '#0F172A']
  },
  {
    id: 'terminal',
    name: 'Phosphor Terminal',
    tag: 'Retro-UNIX Console',
    description: 'Consola telecomunicaciones con monospace y fósforo verde',
    colors: ['#080C09', '#111612', '#4ADE80']
  },
  {
    id: 'bauhaus',
    name: 'Bauhaus Modernism',
    tag: 'Modernismo 1919',
    description: 'Composición geométrica, triada primaria y contraste tipográfico',
    colors: ['#DE3831', '#134074', '#F4B41A', '#121212']
  },
  {
    id: 'ubiquiti',
    name: 'UniFi Enterprise',
    tag: 'Ubiquiti Dark Console',
    description: 'Grafito profundo, azul cian luminoso y métricas de precisión',
    colors: ['#0B0E14', '#161B22', '#006FFF', '#00C389']
  },
  {
    id: 'glacier',
    name: 'Bruma Glaciar',
    tag: 'Blanco · Celeste · Gris',
    description: 'Tríada armoniosa de blanco puro, celeste grisáceo etéreo y gris grafito',
    colors: ['#FFFFFF', '#D8E2EC', '#475569']
  }
];

export const Header: React.FC = () => {
  const {
    pollingInterval,
    setPollingInterval,
    pollingMode,
    setPollingMode,
    manualPoll,
    isScanningNow,
    lastPolledAt,
    isPollingActive,
    activeAlerts,
    soundEnabled,
    setSoundEnabled,
    activeTab,
    setActiveTab,
    theme,
    setTheme,
    openAuditReport
  } = useNetwork();

  const [currentTime, setCurrentTime] = useState<string>(new Date().toLocaleTimeString());
  const [themeMenuOpen, setThemeMenuOpen] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [justPolledToast, setJustPolledToast] = useState<boolean>(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!themeMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemeMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [themeMenuOpen]);

  const handleRefreshClick = () => {
    setIsRefreshing(true);
    manualPoll().finally(() => {
      setTimeout(() => {
        setIsRefreshing(false);
        setJustPolledToast(true);
        setTimeout(() => setJustPolledToast(false), 2000);
      }, 500);
    });
  };

  const criticalAlertsCount = activeAlerts.filter(a => a.severity === 'critical' && !a.acknowledged).length;
  const totalActiveCount = activeAlerts.length;
  const isMaranduBrandTheme = theme === 'marandu' || theme === 'marandu-dark';

  const headerContainerClasses = isMaranduBrandTheme
    ? theme === 'marandu-dark'
      ? 'bg-[#071D29]/95 border-b border-[#163B4F] backdrop-blur-md sticky top-0 z-40 shadow-md'
      : 'bg-[#093549] border-b border-[#062736] sticky top-0 z-40 shadow-sm'
    : 'border-b border-[#141414] bg-[#E4E3E0]/95 backdrop-blur-md sticky top-0 z-40';

  const headerBtnClasses = isMaranduBrandTheme
    ? 'px-2.5 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-lg text-xs font-medium flex items-center space-x-1.5 transition-all cursor-pointer shrink-0'
    : 'px-2 sm:px-2.5 py-1.5 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] border border-[#141414] text-[#141414] rounded-sm text-xs font-medium flex items-center space-x-1.5 transition-all cursor-pointer group shrink-0';

  const navItemClass = (tabId: typeof activeTab) => {
    const active = activeTab === tabId;
    if (isMaranduBrandTheme) {
      return `px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center space-x-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
        active
          ? 'bg-[#007B4F] text-white shadow-sm'
          : 'text-[#CBD5E1] hover:text-white hover:bg-white/10'
      }`;
    }
    return `px-2.5 sm:px-3 py-1 rounded-sm text-xs font-semibold transition-all flex items-center space-x-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'bg-[#141414] text-[#FFFFFF]'
        : 'text-[#333333] hover:text-[#141414] hover:bg-[#CAC9C5]'
    }`;
  };

  return (
    <header className={headerContainerClasses}>
      <div className="max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-8">
        {/* Row 1: Institutional Brand & NOC Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 min-h-[3.75rem]">
          {/* Marandu Comunicaciones Official Brand Lockup */}
          <div className="flex items-center space-x-3 min-w-0">
            <div className="bg-[#F4F5F6] rounded-xl px-2.5 py-1 shadow-sm border border-white/80 shrink-0 flex items-center justify-center">
              <img
                src="/assets/aistudio/Captura_de_pantalla_2026-12-14_182636_509515dd.png"
                alt="Marandu Comunicaciones"
                className="h-8 sm:h-9 w-auto object-contain select-none"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <h1
                  className={`font-bold text-sm sm:text-base tracking-tight truncate ${
                    isMaranduBrandTheme ? 'text-white' : 'text-[#141414]'
                  }`}
                >
                  Monitoreo de Red - Marandu Comunicaciones
                </h1>
              </div>
              <p
                className={`text-[11px] hidden md:block truncate ${
                  isMaranduBrandTheme ? 'text-[#BAE6FD]' : 'text-[#555555]'
                }`}
              >
                Centro de Operaciones de Red · Telemetría ICMP / SNMP Multi-Sitio
              </p>
            </div>
          </div>

          {/* Quick Actions & Live Polling Status */}
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 min-w-0">
            {/* Export Audit Report PDF Button */}
            <button
              id="btn-export-audit-pdf"
              onClick={() => openAuditReport(null)}
              className={headerBtnClasses}
              title="Exportar informe técnico de auditoría de red en PDF"
            >
              <FileText
                className={`w-3.5 h-3.5 transition-colors ${
                  isMaranduBrandTheme ? 'text-[#38BDF8]' : 'text-[#0284C7] group-hover:text-[#FFFFFF]'
                }`}
              />
              <span className="hidden sm:inline font-semibold">Reporte PDF</span>
            </button>

            {/* Theme Selector Dropdown */}
            <div ref={themeMenuRef} className="relative shrink-0">
              <button
                id="btn-theme-selector"
                onClick={() => setThemeMenuOpen(!themeMenuOpen)}
                className={headerBtnClasses}
                title="Selector de apariencia visual"
              >
                <Palette className={`w-3.5 h-3.5 ${isMaranduBrandTheme ? 'text-[#38BDF8]' : 'text-[#141414]'}`} />
                <span className="hidden sm:inline font-semibold">Tema:</span>
                <span className="hidden lg:inline font-mono text-[11px] font-semibold truncate max-w-[125px]">
                  {THEMES.find(t => t.id === theme)?.tag || theme}
                </span>
                <ChevronDown className="w-3 h-3 opacity-80" />
              </button>

              {themeMenuOpen && (
                <div className="fixed left-3 right-3 top-16 sm:top-auto sm:left-auto sm:right-0 sm:absolute sm:mt-1.5 sm:w-80 bg-[#FFFFFF] border border-[#141414] rounded-xl shadow-xl py-1 z-50 text-xs max-h-[75vh] overflow-y-auto text-[#141414]">
                  <div className="px-3 py-2 text-[#555555] border-b border-[#141414]/20 font-bold uppercase tracking-wider text-[10px] flex items-center justify-between">
                    <span>Aspecto Visual</span>
                    <span className="font-mono text-[10px] lowercase">{THEMES.length} variantes</span>
                  </div>
                  {THEMES.map(t => (
                    <button
                      key={t.id}
                      onClick={() => {
                        setTheme(t.id);
                        setThemeMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 flex items-start justify-between border-b border-[#141414]/10 transition-colors cursor-pointer ${
                        theme === t.id
                          ? 'bg-[#EAE9E5] text-[#141414] font-bold'
                          : 'hover:bg-[#F9F8F5] text-[#141414]'
                      }`}
                    >
                      <div className="flex-1 pr-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-xs">{t.name}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded-xs border border-[#141414]/20 font-mono font-normal">
                            {t.tag}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#555555] mt-0.5 leading-tight">
                          {t.description}
                        </p>
                      </div>
                      <div className="flex items-center space-x-1.5 pt-0.5 shrink-0">
                        <div className="flex -space-x-1">
                          {t.colors.map((c, i) => (
                            <span
                              key={i}
                              className="w-2.5 h-2.5 rounded-full border border-[#141414]/30"
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                        {theme === t.id && <Check className="w-3.5 h-3.5 text-[#007B4F]" />}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Polling Mode & Controller (Modo Automático / Modo Manual) */}
            <div
              className={`flex items-center space-x-1 sm:space-x-1.5 p-0.5 sm:p-1 rounded-lg border text-xs shrink-0 ${
                isMaranduBrandTheme
                  ? 'bg-white/10 border-white/20 text-white'
                  : 'bg-[#FFFFFF] border-[#141414] text-[#141414]'
              }`}
            >
              {/* Mode Toggle Buttons: Automático | Manual */}
              <div
                className={`flex items-center rounded-md p-0.5 ${
                  isMaranduBrandTheme ? 'bg-[#062736]/80' : 'bg-[#EAE9E5] border border-[#141414]/20'
                }`}
              >
                <button
                  id="btn-polling-mode-auto"
                  type="button"
                  onClick={() => setPollingMode('auto')}
                  className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                    pollingMode === 'auto'
                      ? isMaranduBrandTheme
                        ? 'bg-[#007B4F] text-white shadow-xs'
                        : 'bg-[#141414] text-[#FFFFFF] shadow-xs'
                      : isMaranduBrandTheme
                      ? 'text-[#CBD5E1] hover:text-white'
                      : 'text-[#555555] hover:text-[#141414]'
                  }`}
                  title="Activar sondeo automático periódico en segundo plano"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${pollingMode === 'auto' ? 'bg-[#22C55E] animate-pulse' : 'bg-[#94A3B8]'}`}></span>
                  <span className="hidden sm:inline">Automático</span>
                  <span className="sm:hidden">Auto</span>
                </button>

                <button
                  id="btn-polling-mode-manual"
                  type="button"
                  onClick={() => setPollingMode('manual')}
                  className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center space-x-1 ${
                    pollingMode === 'manual'
                      ? isMaranduBrandTheme
                        ? 'bg-[#0095D9] text-white shadow-xs'
                        : 'bg-[#141414] text-[#FFFFFF] shadow-xs'
                      : isMaranduBrandTheme
                      ? 'text-[#CBD5E1] hover:text-white'
                      : 'text-[#555555] hover:text-[#141414]'
                  }`}
                  title="Activar modo manual (el sondeo se ejecuta únicamente bajo demanda)"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${pollingMode === 'manual' ? 'bg-[#F59E0B]' : 'bg-[#94A3B8]'}`}></span>
                  <span>Manual</span>
                </button>
              </div>

              {/* Polling Interval Select */}
              <div className="hidden md:flex items-center">
                <select
                  id="select-polling-interval"
                  value={pollingInterval}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (val === 0) {
                      setPollingMode('manual');
                    } else {
                      setPollingInterval(val);
                    }
                  }}
                  className={`bg-transparent font-mono focus:outline-none cursor-pointer text-xs font-semibold px-1.5 py-0.5 border-l ${
                    isMaranduBrandTheme
                      ? 'text-white border-white/20'
                      : 'text-[#141414] border-[#141414]/15'
                  }`}
                  title={pollingMode === 'auto' ? `Intervalo de sondeo: cada ${pollingInterval}s` : 'Sondeo en modo manual'}
                >
                  {pollingMode === 'manual' ? (
                    <>
                      <option value={0} className="bg-[#FFFFFF] text-[#0F172A]">✋ Pausado (Manual)</option>
                      <option value={30} className="bg-[#FFFFFF] text-[#0F172A]">Auto: 30s (Silencioso)</option>
                      <option value={60} className="bg-[#FFFFFF] text-[#0F172A]">Auto: 60s (Suave)</option>
                      <option value={10} className="bg-[#FFFFFF] text-[#0F172A]">Auto: 10s (Económico)</option>
                      <option value={5} className="bg-[#FFFFFF] text-[#0F172A]">Auto: 5s (Estándar)</option>
                      <option value={2} className="bg-[#FFFFFF] text-[#0F172A]">Auto: 2s (Rápido)</option>
                    </>
                  ) : (
                    <>
                      <option value={30} className="bg-[#FFFFFF] text-[#0F172A]">30s (Silencioso)</option>
                      <option value={60} className="bg-[#FFFFFF] text-[#0F172A]">60s (Suave)</option>
                      <option value={10} className="bg-[#FFFFFF] text-[#0F172A]">10s (Económico)</option>
                      <option value={5} className="bg-[#FFFFFF] text-[#0F172A]">5s (Estándar)</option>
                      <option value={2} className="bg-[#FFFFFF] text-[#0F172A]">2s (Rápido)</option>
                      <option value={0} className="bg-[#FFFFFF] text-[#0F172A]">✋ Pausar / Modo Manual</option>
                    </>
                  )}
                </select>
              </div>

              {/* Manual Poll Trigger Button */}
              <button
                id="btn-manual-refresh"
                type="button"
                onClick={handleRefreshClick}
                disabled={isRefreshing || isScanningNow}
                className={`flex items-center space-x-1 px-2.5 py-1 rounded-md transition-all cursor-pointer font-semibold text-[11px] ${
                  isMaranduBrandTheme
                    ? pollingMode === 'manual'
                      ? 'bg-[#0095D9] hover:bg-[#0284C7] text-white shadow-xs'
                      : 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
                    : pollingMode === 'manual'
                    ? 'bg-[#141414] hover:bg-[#333333] text-[#FFFFFF] border border-[#141414] shadow-xs'
                    : 'bg-[#FAF9F5] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414]'
                } ${(isRefreshing || isScanningNow) ? 'opacity-80' : ''}`}
                title={pollingMode === 'manual' ? 'Ejecutar sondeo manual inmediato ahora' : 'Forzar ciclo de sondeo ICMP/SNMP ahora'}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${(isRefreshing || isScanningNow) ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline whitespace-nowrap">
                  {(isRefreshing || isScanningNow)
                    ? 'Sondeando...'
                    : pollingMode === 'manual'
                    ? 'Sondear Ahora'
                    : 'Forzar'}
                </span>
              </button>

              {/* Toast Feedback */}
              {justPolledToast && (
                <span className="hidden xl:inline-block text-[10px] font-mono text-[#15803D] bg-[#ECFDF5] px-1.5 py-0.5 rounded-md border border-[#BBF7D0]">
                  ✓ Actualizado
                </span>
              )}
            </div>

            {/* Discrete Last Check Badge & Pause/Resume Switch */}
            <div
              id="badge-last-poll-status"
              className={`flex items-center space-x-2 px-2.5 py-1 rounded-lg border text-[11px] shrink-0 ${
                isMaranduBrandTheme
                  ? 'bg-white/10 border-white/15 text-[#E2E8F0]'
                  : 'bg-[#FAF9F5] border-[#141414]/25 text-[#333333]'
              }`}
              title={
                isPollingActive
                  ? `Monitoreo silencioso automático cada ${pollingInterval}s`
                  : 'Monitoreo automático en pausa'
              }
            >
              <span className="flex items-center space-x-1.5 font-mono">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isPollingActive ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'
                  }`}
                />
                <span className="whitespace-nowrap">
                  Último chequeo:{' '}
                  <strong className={isMaranduBrandTheme ? 'text-white' : 'text-[#141414]'}>
                    {lastPolledAt}
                  </strong>
                </span>
              </span>

              <button
                id="btn-toggle-auto-polling"
                type="button"
                role="switch"
                aria-checked={isPollingActive}
                onClick={() => setPollingMode(isPollingActive ? 'manual' : 'auto')}
                className={`inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-all cursor-pointer border ${
                  isPollingActive
                    ? isMaranduBrandTheme
                      ? 'bg-white/10 hover:bg-white/20 text-[#CBD5E1] hover:text-white border-white/15'
                      : 'bg-[#FFFFFF] hover:bg-[#EAE9E5] text-[#444444] border-[#141414]/20'
                    : isMaranduBrandTheme
                    ? 'bg-[#007B4F] hover:bg-[#006641] text-white border-[#007B4F]'
                    : 'bg-[#141414] hover:bg-[#333333] text-[#FFFFFF] border-[#141414]'
                }`}
                title={
                  isPollingActive
                    ? 'Pausar monitoreo automático en segundo plano'
                    : 'Reanudar monitoreo automático en segundo plano'
                }
              >
                {isPollingActive ? (
                  <>
                    <Pause className="w-2.5 h-2.5 shrink-0" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-2.5 h-2.5 shrink-0" />
                    <span>Reanudar</span>
                  </>
                )}
              </button>
            </div>

            {/* Sound Toggle */}
            <button
              id="btn-sound-toggle"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-1.5 rounded-lg border transition-all shrink-0 cursor-pointer ${
                isMaranduBrandTheme
                  ? soundEnabled
                    ? 'bg-white/20 text-white border-white/30 hover:bg-white/30'
                    : 'bg-white/5 text-white/60 border-white/15 hover:text-white'
                  : soundEnabled
                  ? 'bg-[#141414] text-[#E4E3E0] border-[#141414]'
                  : 'bg-[#FFFFFF] text-[#888888] hover:text-[#141414] border-[#141414]'
              }`}
              title={soundEnabled ? 'Alertas sonoras activadas' : 'Alertas sonoras silenciadas'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {/* NOC Clock */}
            <div
              className={`hidden lg:flex items-center text-xs font-mono px-2.5 py-1.5 rounded-lg border shrink-0 ${
                isMaranduBrandTheme
                  ? 'bg-white/10 text-white border-white/20'
                  : 'bg-[#FFFFFF] text-[#141414] border-[#141414]'
              }`}
            >
              <span className="text-[#22C55E] mr-1.5">●</span>
              {currentTime}
            </div>
          </div>
        </div>

        {/* Row 2: Unified Responsive Navigation Tabs */}
        <nav
          aria-label="Navegación principal"
          className={`py-2 flex items-center gap-1 overflow-x-auto no-scrollbar ${
            isMaranduBrandTheme ? 'border-t border-white/10' : 'border-t border-[#141414]/15'
          }`}
        >
          <div
            className={`flex items-center gap-1 p-1 min-w-max lg:w-full lg:justify-between ${
              isMaranduBrandTheme
                ? 'bg-[#062736]/80 border border-white/10 rounded-xl'
                : 'bg-[#D8D7D3] border border-[#141414] rounded-sm'
            }`}
          >
            <div className="flex items-center gap-1">
              <button
                id="tab-dashboard"
                onClick={() => setActiveTab('dashboard')}
                className={navItemClass('dashboard')}
              >
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span>Dashboard</span>
              </button>

              <button
                id="tab-devices"
                onClick={() => setActiveTab('devices')}
                className={navItemClass('devices')}
              >
                <Server className="w-3.5 h-3.5 shrink-0" />
                <span>Dispositivos</span>
              </button>

              <button
                id="tab-topology"
                onClick={() => setActiveTab('topology')}
                className={navItemClass('topology')}
              >
                <GitFork
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isMaranduBrandTheme
                      ? activeTab === 'topology'
                        ? 'text-white'
                        : 'text-[#38BDF8]'
                      : 'text-[#0284C7]'
                  }`}
                />
                <span>Mapa de Red</span>
              </button>

              <button
                id="tab-services"
                onClick={() => setActiveTab('services')}
                className={navItemClass('services')}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>Servicios</span>
              </button>

              <button
                id="tab-alerts"
                onClick={() => setActiveTab('alerts')}
                className={`${navItemClass('alerts')} relative`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Alertas</span>
                {totalActiveCount > 0 && (
                  <span
                    className={`ml-0.5 text-[10px] px-1.5 py-0.2 rounded-full font-bold font-mono ${
                      criticalAlertsCount > 0
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-[#D97706] text-white'
                    }`}
                  >
                    {totalActiveCount}
                  </span>
                )}
              </button>

              <button
                id="tab-discovery"
                onClick={() => setActiveTab('discovery')}
                className={navItemClass('discovery')}
              >
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span>Descubrimiento</span>
              </button>

              <button
                id="tab-events"
                onClick={() => setActiveTab('events')}
                className={navItemClass('events')}
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>Historial</span>
              </button>

              <button
                id="tab-architecture"
                onClick={() => setActiveTab('architecture')}
                className={navItemClass('architecture')}
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>Arquitectura & DB</span>
              </button>
            </div>

            <span
              className={`hidden xl:inline-block font-mono text-[10px] px-2.5 whitespace-nowrap ${
                isMaranduBrandTheme ? 'text-[#93C5FD]' : 'text-[#555555]'
              }`}
            >
              {isPollingActive ? `Silencioso · ${pollingInterval}s` : 'Monitoreo Pausado'}
            </span>
          </div>
        </nav>
      </div>

      {/* Subtle Marandu Isotipo Chromatic Accent Line */}
      {isMaranduBrandTheme && (
        <div
          className="h-[3px] w-full"
          style={{
            background: 'linear-gradient(90deg, #007B4F 0%, #82B341 20%, #0095D9 45%, #7F227E 70%, #F39200 88%, #D9001B 100%)'
          }}
        />
      )}
    </header>
  );
};
