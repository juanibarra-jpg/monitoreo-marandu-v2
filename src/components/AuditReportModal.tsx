import React, { useState } from 'react';
import {
  FileText,
  Download,
  X,
  ShieldCheck,
  Server,
  Network,
  PhoneCall,
  Printer,
  BatteryCharging,
  AlertTriangle,
  CheckCircle2,
  Filter,
  Layers,
  Building,
  User,
  Sliders,
  Sparkles
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { NetworkDevice, DeviceType, DeviceStatus } from '../types';
import {
  DEVICE_TYPE_CATALOG,
  getDeviceLocationMeta,
  getDeviceTypeLabel
} from '../utils/deviceMeta';
import {
  generateInfrastructureAuditPdf,
  generateDeviceAuditDossierPdf
} from '../utils/pdfReportGenerator';

interface AuditReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDevice?: NetworkDevice | null;
}

export const AuditReportModal: React.FC<AuditReportModalProps> = ({
  isOpen,
  onClose,
  initialDevice = null
}) => {
  const { devices, locations, activeAlerts, auditLogs } = useNetwork();

  // Mode: 'full' (all/filtered devices) or 'single' (specific device technical dossier)
  const [reportMode, setReportMode] = useState<'full' | 'single'>(
    initialDevice ? 'single' : 'full'
  );

  // Filters for full mode
  const [filterType, setFilterType] = useState<DeviceType | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<DeviceStatus | 'all'>('all');
  const [filterLocationId, setFilterLocationId] = useState<string>('all');

  // Single device selection
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    initialDevice ? initialDevice.id : (devices[0]?.id || '')
  );

  // Form fields
  const [title, setTitle] = useState<string>('Auditoría Técnica de Infraestructura y Redes');
  const [auditorName, setAuditorName] = useState<string>('Ing. Auditor de Redes & NOC');
  const [organization, setOrganization] = useState<string>('Marandu Comunicaciones');
  const [notes, setNotes] = useState<string>(
    'Auditoría técnica de disponibilidad de hardware, capa de transporte ICMP y configuración SNMP de dispositivos de red.'
  );

  // Toggles
  const [includeAlerts, setIncludeAlerts] = useState<boolean>(true);
  const [includeSecurityEvaluation, setIncludeSecurityEvaluation] = useState<boolean>(true);

  // Exporting state
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  // Compute devices included in the report
  const devicesToExport = reportMode === 'single'
    ? devices.filter(d => d.id === selectedDeviceId)
    : devices.filter(d => {
        if (filterType !== 'all' && d.type !== filterType) return false;
        if (filterStatus !== 'all' && d.status !== filterStatus) return false;
        if (filterLocationId !== 'all' && getDeviceLocationMeta(d, locations).id !== filterLocationId) return false;
        return true;
      });

  const selectedDevice = devices.find(d => d.id === selectedDeviceId) || devices[0];

  const handleGeneratePdf = async () => {
    setIsExporting(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    try {
      if (reportMode === 'single' && selectedDevice) {
        const deviceAlerts = activeAlerts.filter(a => a.deviceId === selectedDevice.id || a.deviceIp === selectedDevice.ipAddress);
        const deviceLogs = auditLogs.filter(l => l.source === selectedDevice.id || l.message.includes(selectedDevice.name));

        await generateDeviceAuditDossierPdf(selectedDevice, {
          auditorName,
          organization,
          notes,
          relatedAlerts: deviceAlerts,
          relatedLogs: deviceLogs
        });
      } else {
        const locLabel = filterLocationId === 'all'
          ? 'Todos los Nodos y Zonas'
          : (locations.find(l => l.id === filterLocationId)?.name || filterLocationId);
        const filterCriteriaDesc = filterType === 'all' && filterStatus === 'all' && filterLocationId === 'all'
          ? 'Inventario completo sin filtros'
          : `Ubicación: ${locLabel} | Tipo: ${filterType === 'all' ? 'Todos' : getDeviceTypeLabel(filterType)} | Estado: ${filterStatus}`;

        await generateInfrastructureAuditPdf({
          devices: devicesToExport,
          activeAlerts: includeAlerts ? activeAlerts : [],
          auditLogs,
          title,
          auditorName,
          organization,
          notes,
          includeAlerts,
          includeSecurityEvaluation,
          filterCriteria: filterCriteriaDesc
        });
      }

      setSuccessMessage('¡Reporte PDF generado y descargado correctamente!');
      setTimeout(() => {
        setSuccessMessage(null);
      }, 4000);
    } catch (err) {
      console.error('Error generating PDF report:', err);
      setErrorMessage('Ocurrió un error al generar el reporte PDF. Por favor verifique los datos.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#141414]/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-[#FFFFFF] border border-[#141414] rounded-sm shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Modal Header */}
        <div className="p-3.5 sm:p-4 border-b border-[#141414] bg-[#141414] text-[#FFFFFF] flex items-start sm:items-center justify-between gap-2 shrink-0">
          <div className="flex items-start sm:items-center space-x-3 min-w-0">
            <div className="p-2 bg-[#2b2b2b] rounded-sm text-[#38BDF8] border border-[#38BDF8]/40 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-serif font-bold text-base text-[#FFFFFF]">
                  Exportador de Reportes de Auditoría de Red en PDF
                </h3>
                <span className="text-[10px] font-mono px-1.5 py-0.2 bg-[#0284C7] text-[#FFFFFF] rounded-sm font-bold">
                  PDF VECTORIAL
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] font-sans">
                Genera informes técnicos certificados para auditorías de sistemas, ISO 27001 e inventario de TI.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[#94A3B8] hover:text-[#FFFFFF] hover:bg-[#2b2b2b] rounded-sm transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1 text-xs">
          {/* Success / Error Banner */}
          {successMessage && (
            <div className="p-3 bg-[#E2F7E8] border border-[#0A5C28] text-[#0A5C28] rounded-sm flex items-center space-x-2 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-medium">{successMessage}</span>
            </div>
          )}
          {errorMessage && (
            <div className="p-3 bg-[#FDE8E8] border border-[#9B1C1C] text-[#9B1C1C] rounded-sm flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="font-medium">{errorMessage}</span>
            </div>
          )}

          {/* Mode Selector Tabs */}
          <div>
            <label className="block font-serif font-bold text-[#141414] mb-1.5">
              1. Tipo de Informe de Auditoría a Generar
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setReportMode('full')}
                className={`p-3 rounded-sm border text-left transition-all cursor-pointer flex items-start space-x-3 ${
                  reportMode === 'full'
                    ? 'bg-[#EAE9E5] border-[#141414] ring-1 ring-[#141414]'
                    : 'bg-[#FFFFFF] border-[#E2E8F0] hover:border-[#141414]/40 text-[#555555]'
                }`}
              >
                <Layers className={`w-5 h-5 mt-0.5 shrink-0 ${reportMode === 'full' ? 'text-[#141414]' : 'text-[#888888]'}`} />
                <div>
                  <div className="font-serif font-bold text-[#141414] text-xs">
                    Reporte Global de Infraestructura
                  </div>
                  <div className="text-[11px] text-[#555555] mt-0.5 font-sans">
                    Resumen ejecutivo, KPIs de SLA, inventario tabulado completo, alertas activas y evaluación de seguridad.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setReportMode('single')}
                className={`p-3 rounded-sm border text-left transition-all cursor-pointer flex items-start space-x-3 ${
                  reportMode === 'single'
                    ? 'bg-[#EAE9E5] border-[#141414] ring-1 ring-[#141414]'
                    : 'bg-[#FFFFFF] border-[#E2E8F0] hover:border-[#141414]/40 text-[#555555]'
                }`}
              >
                <Server className={`w-5 h-5 mt-0.5 shrink-0 ${reportMode === 'single' ? 'text-[#141414]' : 'text-[#888888]'}`} />
                <div>
                  <div className="font-serif font-bold text-[#141414] text-xs">
                    Ficha Técnica Individual por Dispositivo
                  </div>
                  <div className="text-[11px] text-[#555555] mt-0.5 font-sans">
                    Dossier exhaustivo de un equipo: puertos, servicios, CPU/RAM, telefonía, suministros o banco de baterías.
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Mode Specific Controls */}
          {reportMode === 'full' ? (
            <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm space-y-3">
              <div className="flex items-center space-x-2 font-serif font-bold text-[#141414]">
                <Filter className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Filtros de Alcance de la Auditoría</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-mono text-[#555555] mb-1">
                    Filtrar por Nodo / Zona:
                  </label>
                  <select
                    value={filterLocationId}
                    onChange={e => setFilterLocationId(e.target.value)}
                    className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm p-1.5 font-sans text-xs focus:outline-none"
                  >
                    <option value="all">Todos los Nodos y Zonas</option>
                    <optgroup label="Nodos">
                      {locations.filter(l => l.groupType === 'nodo').map(loc => (
                        <option key={loc.id} value={loc.id}>[Nodo] {loc.name}</option>
                      ))}
                    </optgroup>
                    {locations.some(l => l.groupType === 'zona') && (
                      <optgroup label="Zonas">
                        {locations.filter(l => l.groupType === 'zona').map(loc => (
                          <option key={loc.id} value={loc.id}>[Zona] {loc.name}</option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#555555] mb-1">
                    Filtrar por Tipo de Dispositivo:
                  </label>
                  <select
                    value={filterType}
                    onChange={e => setFilterType(e.target.value as any)}
                    className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm p-1.5 font-sans text-xs focus:outline-none"
                  >
                    <option value="all">Todos los Tipos ({devices.length} equipos)</option>
                    {DEVICE_TYPE_CATALOG.map(meta => (
                      <option key={meta.type} value={meta.type}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#555555] mb-1">
                    Filtrar por Estado Operativo:
                  </label>
                  <select
                    value={filterStatus}
                    onChange={e => setFilterStatus(e.target.value as any)}
                    className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm p-1.5 font-sans text-xs focus:outline-none"
                  >
                    <option value="all">Cualquier Estado (Online, Warning, Critical)</option>
                    <option value="online">Solo Dispositivos Online / Sanos</option>
                    <option value="warning">Solo Equipos en Advertencia</option>
                    <option value="critical">Solo Equipos Críticos u Offline</option>
                  </select>
                </div>
              </div>

              {/* Devices included badge */}
              <div className="text-[11px] text-[#555555] font-mono flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0]">
                <span>Equipos en este reporte: <strong className="text-[#141414] font-bold">{devicesToExport.length}</strong> de {devices.length}</span>
                <span className="text-[10px] text-[#2563EB]">Formato apaisado (Landscape A4)</span>
              </div>
            </div>
          ) : (
            <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm space-y-3">
              <div className="flex items-center space-x-2 font-serif font-bold text-[#141414]">
                <Server className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Selección del Equipo para Ficha Técnica</span>
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#555555] mb-1">
                  Dispositivo de Red Objetivo:
                </label>
                <select
                  value={selectedDeviceId}
                  onChange={e => setSelectedDeviceId(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm p-1.5 font-sans text-xs focus:outline-none"
                >
                  {devices.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name} • {d.ipAddress} [{getDeviceTypeLabel(d)}] ({d.status.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              {selectedDevice && (
                <div className="p-2.5 bg-[#FFFFFF] border border-[#E2E8F0] rounded-sm grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                  <div>
                    <span className="text-[#888888] block text-[10px]">Tipo / Vendor:</span>
                    <span className="text-[#141414] font-bold truncate block">{getDeviceTypeLabel(selectedDevice)} • {selectedDevice.vendor}</span>
                  </div>
                  <div>
                    <span className="text-[#888888] block text-[10px]">Nodo / Zona:</span>
                    <span className="text-[#141414] font-bold truncate block">
                      {getDeviceLocationMeta(selectedDevice, locations).groupType === 'zona' ? 'Zona' : 'Nodo'}: {getDeviceLocationMeta(selectedDevice, locations).name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#888888] block text-[10px]">Sub-ubicación:</span>
                    <span className="text-[#141414] font-bold truncate block">{selectedDevice.location}</span>
                  </div>
                  <div>
                    <span className="text-[#888888] block text-[10px]">Estado:</span>
                    <span className={`font-bold uppercase ${selectedDevice.status === 'online' ? 'text-[#10B981]' : selectedDevice.status === 'warning' ? 'text-[#F59E0B]' : 'text-[#EF4444]'}`}>
                      {selectedDevice.status}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Audit Metadata Inputs */}
          <div>
            <label className="block font-serif font-bold text-[#141414] mb-1.5">
              2. Datos y Metadatos de la Auditoría Técnica
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-[#555555] mb-1">
                  Título del Informe:
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm p-1.5 font-sans text-xs focus:outline-none"
                  placeholder="Ej: Auditoría Trimestral de Infraestructura TI"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#555555] mb-1">
                  Auditor / Ingeniero Responsable:
                </label>
                <input
                  type="text"
                  value={auditorName}
                  onChange={e => setAuditorName(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm p-1.5 font-sans text-xs focus:outline-none"
                  placeholder="Ej: Ing. Juan Ibarra - NOC Lead"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#555555] mb-1">
                  Organización / Empresa / Departamento:
                </label>
                <input
                  type="text"
                  value={organization}
                  onChange={e => setOrganization(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm p-1.5 font-sans text-xs focus:outline-none"
                  placeholder="Ej: Elektroi Enterprise Networks"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#555555] mb-1">
                  Observaciones Generales / Dictamen:
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm p-1.5 font-sans text-xs focus:outline-none"
                  placeholder="Notas adicionales o recomendaciones técnicas"
                />
              </div>
            </div>
          </div>

          {/* Report Content Checkboxes */}
          {reportMode === 'full' && (
            <div>
              <label className="block font-serif font-bold text-[#141414] mb-1.5">
                3. Secciones Adicionales del Informe
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex items-center space-x-2.5 p-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm cursor-pointer hover:bg-[#F1F5F9] transition-colors">
                  <input
                    type="checkbox"
                    checked={includeAlerts}
                    onChange={e => setIncludeAlerts(e.target.checked)}
                    className="accent-[#141414] w-4 h-4 rounded-xs"
                  />
                  <div>
                    <span className="font-serif font-bold text-[#141414] block text-xs">
                      Desglose de Alertas Activas ({activeAlerts.length})
                    </span>
                    <span className="text-[10px] text-[#555555]">
                      Incluye tabla de anomalías de telemetría e incidentes abiertos
                    </span>
                  </div>
                </label>

                <label className="flex items-center space-x-2.5 p-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm cursor-pointer hover:bg-[#F1F5F9] transition-colors">
                  <input
                    type="checkbox"
                    checked={includeSecurityEvaluation}
                    onChange={e => setIncludeSecurityEvaluation(e.target.checked)}
                    className="accent-[#141414] w-4 h-4 rounded-xs"
                  />
                  <div>
                    <span className="font-serif font-bold text-[#141414] block text-xs">
                      Evaluación de Seguridad & Compliance
                    </span>
                    <span className="text-[10px] text-[#555555]">
                      Auditoría de versiones SNMP (v3 vs v2c) y SLA de latencia/pérdida
                    </span>
                  </div>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 sm:p-4 border-t border-[#141414] bg-[#EAE9E5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-[#555555] font-mono flex items-center space-x-1.5">
            <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            <span>Documento técnico listo para exportación formal</span>
          </div>

          <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-sm bg-[#FFFFFF] hover:bg-[#F2F1ED] text-[#141414] border border-[#141414] font-medium text-xs transition-colors cursor-pointer"
            >
              Cerrar
            </button>

            <button
              type="button"
              disabled={isExporting || devicesToExport.length === 0}
              onClick={handleGeneratePdf}
              className="px-4 py-1.5 rounded-sm bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold text-xs flex items-center space-x-2 border border-[#141414] transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Download className={`w-3.5 h-3.5 ${isExporting ? 'animate-bounce' : ''}`} />
              <span>{isExporting ? 'Generando PDF...' : 'Generar y Descargar PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
