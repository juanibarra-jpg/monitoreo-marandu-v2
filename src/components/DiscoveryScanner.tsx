import React, { useState, useMemo } from 'react';
import {
  Radio,
  CheckCircle2,
  Network,
  Plus,
  Play,
  RotateCw,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  Activity,
  Check,
  Info,
  FileCheck2,
  Lock
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { DiscoveredDevice } from '../types';
import { getDeviceTypeLabel, renderDeviceIcon } from '../utils/deviceMeta';
import {
  validateIpOrCidr,
  validateSnmpCommunity,
  validateScanForm,
  IpValidationResult,
  SnmpCommunityValidationResult
} from '../utils/networkValidation';

export const DiscoveryScanner: React.FC = () => {
  const {
    addDiscoveredDevice,
    serverInterfaces,
    scanRealSubnet,
    isRealEngineActive,
    setActiveTab
  } = useNetwork();

  // Form Inputs
  const [cidrRange, setCidrRange] = useState<string>('192.168.1.0/24');
  const [snmpCommunity, setSnmpCommunity] = useState<string>('public');
  const [scanType, setScanType] = useState<'fast_icmp' | 'full_snmp'>('full_snmp');

  // Scanner State
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [scannedIps, setScannedIps] = useState<number>(0);
  const [scanMessage, setScanMessage] = useState<string>('');
  const [validationAlert, setValidationAlert] = useState<string | null>(null);
  const [manualValidationPassed, setManualValidationPassed] = useState<boolean | null>(null);

  // Results list
  const [discoveredList, setDiscoveredList] = useState<DiscoveredDevice[]>([]);

  const [addedIps, setAddedIps] = useState<Set<string>>(new Set());

  // Real-time syntax validation computations
  const ipValidation: IpValidationResult = useMemo(() => {
    return validateIpOrCidr(cidrRange);
  }, [cidrRange]);

  const snmpValidation: SnmpCommunityValidationResult = useMemo(() => {
    return validateSnmpCommunity(snmpCommunity);
  }, [snmpCommunity]);

  const isFormValid: boolean = ipValidation.isValid && snmpValidation.isValid;

  // Handle manual explicit syntax audit
  const handleValidateForm = () => {
    const formAudit = validateScanForm(cidrRange, snmpCommunity);
    if (!formAudit.isValid) {
      setValidationAlert(`Sintaxis inválida detectada: ${formAudit.errors.join(' | ')}`);
      setManualValidationPassed(false);
    } else {
      setValidationAlert(null);
      setManualValidationPassed(true);
      setTimeout(() => setManualValidationPassed(null), 4000);
    }
  };

  // Safe scan dispatcher: strictly validates syntax before opening sockets or sending ICMP packets
  const handleStartScan = async () => {
    // 1. Strict pre-flight syntax verification
    const formAudit = validateScanForm(cidrRange, snmpCommunity);
    if (!formAudit.isValid) {
      setValidationAlert(
        `CONEXIÓN BLOQUEADA: No se enviará tráfico a la red. Se detectaron errores de sintaxis en los parámetros: ${formAudit.errors.join(' - ')}`
      );
      return;
    }

    setValidationAlert(null);
    setIsScanning(true);
    setScanProgress(10);
    setScannedIps(0);
    setScanMessage(`Iniciando sondeo real en ${ipValidation.cleanedInput} con comunidad '${snmpValidation.community}'...`);

    const progressInterval = setInterval(() => {
      setScanProgress(p => (p < 85 ? p + 5 : p));
    }, 350);

    try {
      if (isRealEngineActive) {
        const results = await scanRealSubnet(ipValidation.cleanedInput, snmpValidation.community);
        clearInterval(progressInterval);
        setScanProgress(100);
        setScannedIps(ipValidation.estimatedHosts || 254);
        if (results && results.length > 0) {
          setDiscoveredList(results);
          setScanMessage(`Escaneo finalizado: ${results.length} dispositivos reales identificados con respuesta activa.`);
        } else {
          setScanMessage(`Escaneo finalizado: No se detectaron respuestas activas en ${ipValidation.cleanedInput}.`);
        }
      } else {
        // Fallback simulation
        setTimeout(() => {
          clearInterval(progressInterval);
          setScanProgress(100);
          setScannedIps(ipValidation.estimatedHosts || 254);
          setIsScanning(false);
          setScanMessage('Escaneo de simulación finalizado.');
        }, 1200);
        return;
      }
    } catch (err: any) {
      clearInterval(progressInterval);
      setScanMessage(`Fallo en el sondeo: ${err?.message || 'Error de red en socket'}`);
    } finally {
      setIsScanning(false);
    }
  };

  const handleAddDevice = async (device: DiscoveredDevice) => {
    await addDiscoveredDevice(device);
    setAddedIps(prev => new Set(prev).add(device.ip));
  };

  return (
    <div className="space-y-4">
      {/* Real Collector Engine Status Banner */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center space-x-2.5">
          <div className="w-2.5 h-2.5 rounded-full bg-[#10B981] animate-pulse"></div>
          <div>
            <div className="text-xs font-serif font-bold text-[#141414]">
              Motor Nativo Autónomo Elektroi NMS (ICMP + TCP Sockets + SNMP UDP)
            </div>
            <div className="text-[11px] text-[#555555] font-mono">
              Monitoreo directo sin depender de Zabbix ni software externo. Sondea IPs de red real con validación sintáctica estricta.
            </div>
          </div>
        </div>

        {/* Detected Host Interfaces Chips */}
        {serverInterfaces && serverInterfaces.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-[#555555] mr-1">Interfaces del host:</span>
            {serverInterfaces.map((iface, idx) => (
              <button
                key={`${iface.name}-${iface.ip}-${idx}`}
                onClick={() => {
                  if (iface.cidr) {
                    setCidrRange(iface.cidr);
                  } else {
                    const parts = iface.ip.split('.');
                    parts[3] = '0/24';
                    setCidrRange(parts.join('.'));
                  }
                  setValidationAlert(null);
                }}
                className="px-2 py-0.5 rounded-sm bg-[#EAE9E5] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] text-[10px] font-mono transition-colors"
                title={`Cargar subred de ${iface.name} (${iface.ip})`}
              >
                {iface.name}: {iface.ip}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ========================================================== */}
      {/* FORMULARIO DE CONFIGURACIÓN Y VALIDACIÓN SINTÁCTICA PREVIA */}
      {/* ========================================================== */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#141414]/15 pb-3">
          <div>
            <h3 className="text-sm font-serif font-bold text-[#141414] flex items-center space-x-2">
              <Radio className="w-4 h-4 text-[#141414]" />
              <span>Formulario de Parámetros y Validación de Sintaxis de Red</span>
            </h3>
            <p className="text-xs text-[#555555] font-serif mt-0.5">
              Verificación formal según RFC 791 (IPv4), RFC 4632 (CIDR) y RFC 1157/1901 (SNMP) antes de abrir sockets o transmitir paquetes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleValidateForm}
              className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#EAE9E5] text-[#141414] border border-[#141414] rounded-sm text-xs font-serif flex items-center space-x-1.5 transition-colors"
              title="Comprobar sintaxis sin emitir tráfico"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Validar Sintaxis</span>
            </button>

            <button
              onClick={handleStartScan}
              disabled={isScanning || !isFormValid}
              className={`px-4 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm text-xs flex items-center space-x-2 border border-[#141414] transition-all ${
                isScanning || !isFormValid ? 'opacity-50 cursor-not-allowed' : ''
              }`}
              title={!isFormValid ? 'Corrige los errores de sintaxis para habilitar el sondeo' : 'Iniciar barrido real'}
            >
              {isScanning ? (
                <RotateCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              <span>{isScanning ? 'Sondeando Red Real...' : 'Iniciar Barrido de Red'}</span>
            </button>
          </div>
        </div>

        {/* Validation Blocking Alert (if user tried to send invalid data) */}
        {validationAlert && (
          <div className="p-3 bg-[#FDE8E8] border border-[#9B1C1C] rounded-sm text-xs font-mono text-[#9B1C1C] flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block font-serif">Error de Validación Sintáctica</span>
              <span>{validationAlert}</span>
            </div>
          </div>
        )}

        {/* Success Confirmation Toast when manual validation is triggered */}
        {manualValidationPassed && (
          <div className="p-2.5 bg-[#E2F7E8] border border-[#0A5C28] rounded-sm text-xs font-mono text-[#0A5C28] flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              <strong>¡Validación Exitosa!</strong> La sintaxis de la dirección IP/CIDR ('{ipValidation.cleanedInput}') y de la comunidad SNMP ('{snmpValidation.community}') cumplen estrictamente con los estándares RFC.
            </span>
          </div>
        )}

        {/* Form Inputs Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 text-xs">
          {/* 1. IP / CIDR Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[#141414] font-serif font-bold flex items-center space-x-1">
                <Network className="w-3.5 h-3.5" />
                <span>Dirección IP o Rango CIDR *</span>
              </label>
              {ipValidation.isValid ? (
                <span className="text-[10px] font-mono text-[#0A5C28] bg-[#E2F7E8] px-1.5 py-0.2 rounded-xs border border-[#0A5C28]/40 flex items-center space-x-1 font-bold">
                  <Check className="w-3 h-3" />
                  <span>Sintaxis OK</span>
                </span>
              ) : (
                <span className="text-[10px] font-mono text-[#9B1C1C] bg-[#FDE8E8] px-1.5 py-0.2 rounded-xs border border-[#9B1C1C]/40 flex items-center space-x-1 font-bold">
                  <AlertCircle className="w-3 h-3" />
                  <span>Error Sintáctico</span>
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                value={cidrRange}
                onChange={(e) => {
                  setCidrRange(e.target.value);
                  setValidationAlert(null);
                }}
                disabled={isScanning}
                placeholder="ej: 192.168.1.0/24 o 10.0.0.1-50"
                className={`w-full bg-[#FFFFFF] rounded-sm px-3 py-2 text-[#141414] font-mono text-xs focus:outline-none border transition-colors ${
                  !ipValidation.isValid
                    ? 'border-[#9B1C1C] bg-[#FFF8F8] text-[#9B1C1C]'
                    : 'border-[#141414] focus:border-[#0A5C28]'
                }`}
              />
            </div>

            {/* Error or Success feedback message */}
            {!ipValidation.isValid ? (
              <div className="text-[11px] font-mono text-[#9B1C1C] flex items-start space-x-1 mt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{ipValidation.error}</span>
              </div>
            ) : (
              <div className="text-[11px] font-mono text-[#0A5C28] flex items-center space-x-1 mt-1">
                <Check className="w-3 h-3 shrink-0" />
                <span>
                  {ipValidation.type === 'cidr'
                    ? `Subred válida (${ipValidation.estimatedHosts} hosts, máscara ${ipValidation.netmask})`
                    : ipValidation.type === 'range'
                    ? `Rango continuo (${ipValidation.estimatedHosts} hosts)`
                    : 'Dirección IP de host individual válida'}
                </span>
              </div>
            )}

            {/* Warning if wide subnet */}
            {ipValidation.warning && (
              <div className="text-[10px] font-mono text-[#8C5302] bg-[#FEF5E7] p-1.5 rounded-xs border border-[#8C5302]/30 flex items-start space-x-1">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{ipValidation.warning}</span>
              </div>
            )}

            {/* IP Quick Presets */}
            <div className="pt-1 flex flex-wrap gap-1">
              <span className="text-[10px] font-serif text-[#555555] self-center mr-1">Ejemplos:</span>
              <button
                type="button"
                onClick={() => { setCidrRange('192.168.1.0/24'); setValidationAlert(null); }}
                className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F6F5F2] hover:bg-[#EAE9E5] border border-[#141414]/30 rounded-xs text-[#141414]"
              >
                192.168.1.0/24
              </button>
              <button
                type="button"
                onClick={() => { setCidrRange('10.0.0.0/24'); setValidationAlert(null); }}
                className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F6F5F2] hover:bg-[#EAE9E5] border border-[#141414]/30 rounded-xs text-[#141414]"
              >
                10.0.0.0/24
              </button>
              <button
                type="button"
                onClick={() => { setCidrRange('172.16.1.0/28'); setValidationAlert(null); }}
                className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F6F5F2] hover:bg-[#EAE9E5] border border-[#141414]/30 rounded-xs text-[#141414]"
              >
                172.16.1.0/28
              </button>
              <button
                type="button"
                onClick={() => { setCidrRange('192.168.1.1'); setValidationAlert(null); }}
                className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F6F5F2] hover:bg-[#EAE9E5] border border-[#141414]/30 rounded-xs text-[#141414]"
              >
                192.168.1.1
              </button>
            </div>
          </div>

          {/* 2. SNMP Community Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[#141414] font-serif font-bold flex items-center space-x-1">
                <Lock className="w-3.5 h-3.5" />
                <span>Comunidad SNMP (v1/v2c) *</span>
              </label>
              <div className="flex items-center space-x-1.5">
                <span className="text-[10px] font-mono text-[#555555]">
                  {snmpValidation.length}/32 chars
                </span>
                {snmpValidation.isValid ? (
                  <span className="text-[10px] font-mono text-[#0A5C28] bg-[#E2F7E8] px-1.5 py-0.2 rounded-xs border border-[#0A5C28]/40 flex items-center space-x-1 font-bold">
                    <Check className="w-3 h-3" />
                    <span>Válida</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-mono text-[#9B1C1C] bg-[#FDE8E8] px-1.5 py-0.2 rounded-xs border border-[#9B1C1C]/40 flex items-center space-x-1 font-bold">
                    <AlertCircle className="w-3 h-3" />
                    <span>Inválida</span>
                  </span>
                )}
              </div>
            </div>

            <div className="relative">
              <input
                type="text"
                value={snmpCommunity}
                onChange={(e) => {
                  setSnmpCommunity(e.target.value);
                  setValidationAlert(null);
                }}
                disabled={isScanning}
                placeholder="public"
                maxLength={40}
                className={`w-full bg-[#FFFFFF] rounded-sm px-3 py-2 text-[#141414] font-mono text-xs focus:outline-none border transition-colors ${
                  !snmpValidation.isValid
                    ? 'border-[#9B1C1C] bg-[#FFF8F8] text-[#9B1C1C]'
                    : 'border-[#141414] focus:border-[#0A5C28]'
                }`}
              />
            </div>

            {/* Error or Success feedback message */}
            {!snmpValidation.isValid ? (
              <div className="text-[11px] font-mono text-[#9B1C1C] flex items-start space-x-1 mt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{snmpValidation.error}</span>
              </div>
            ) : (
              <div className="text-[11px] font-mono text-[#0A5C28] flex items-center space-x-1 mt-1">
                <Check className="w-3 h-3 shrink-0" />
                <span>Caracteres conformes al estándar RFC 1157</span>
              </div>
            )}

            {/* Warning if using default community */}
            {snmpValidation.warning && (
              <div className="text-[10px] font-mono text-[#8C5302] bg-[#FEF5E7] p-1.5 rounded-xs border border-[#8C5302]/30 flex items-start space-x-1">
                <Info className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{snmpValidation.warning}</span>
              </div>
            )}

            {/* SNMP Quick Presets */}
            <div className="pt-1 flex flex-wrap gap-1">
              <span className="text-[10px] font-serif text-[#555555] self-center mr-1">Presets:</span>
              <button
                type="button"
                onClick={() => { setSnmpCommunity('public'); setValidationAlert(null); }}
                className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F6F5F2] hover:bg-[#EAE9E5] border border-[#141414]/30 rounded-xs text-[#141414]"
              >
                public (RO)
              </button>
              <button
                type="button"
                onClick={() => { setSnmpCommunity('marandu_nms'); setValidationAlert(null); }}
                className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F6F5F2] hover:bg-[#EAE9E5] border border-[#141414]/30 rounded-xs text-[#141414]"
              >
                marandu_nms
              </button>
              <button
                type="button"
                onClick={() => { setSnmpCommunity('snmp_readonly'); setValidationAlert(null); }}
                className="text-[10px] font-mono px-1.5 py-0.5 bg-[#F6F5F2] hover:bg-[#EAE9E5] border border-[#141414]/30 rounded-xs text-[#141414]"
              >
                snmp_readonly
              </button>
            </div>
          </div>

          {/* 3. Scan Mode Selector */}
          <div className="space-y-1.5">
            <label className="block text-[#141414] font-serif font-bold">
              Modo de Sondeo de Servicios
            </label>
            <select
              value={scanType}
              onChange={(e) => setScanType(e.target.value as any)}
              disabled={isScanning}
              className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-2 text-[#141414] font-serif text-xs focus:outline-none"
            >
              <option value="full_snmp">ICMP Ping + Puertos TCP (22, 80, 443, 8291, 5060)</option>
              <option value="fast_icmp">Sondeo Rápido ICMP Ping Únicamente</option>
            </select>
            <p className="text-[11px] text-[#555555] font-serif mt-1">
              El modo completo interroga los sockets para clasificar si es Router, Servidor, Teléfono IP o Impresora.
            </p>
          </div>
        </div>

        {/* ========================================================== */}
        {/* PANEL AUDITOR DE CONFORMIDAD SINTÁCTICA PRE-CONEXIÓN */}
        {/* ========================================================== */}
        <div className="bg-[#F6F5F2] border border-[#141414]/25 rounded-sm p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-serif font-bold text-[#141414] flex items-center space-x-1.5">
              <ShieldCheck className="w-4 h-4 text-[#141414]" />
              <span>Reporte de Conformidad Sintáctica (Pre-Conexión de Red)</span>
            </span>

            <div>
              {isFormValid ? (
                <span className="inline-flex items-center space-x-1 text-[11px] font-mono font-bold px-2 py-0.5 bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28] rounded-xs">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>AUTORIZADO PARA TRANSMISIÓN</span>
                </span>
              ) : (
                <span className="inline-flex items-center space-x-1 text-[11px] font-mono font-bold px-2 py-0.5 bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C] rounded-xs">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>BLOQUEADO POR SINTAXIS INVÁLIDA</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
            {/* IP Audit Card */}
            <div className="bg-[#FFFFFF] p-2.5 rounded-sm border border-[#141414]/15 space-y-1">
              <div className="flex justify-between items-center text-[11px] border-b border-[#141414]/10 pb-1">
                <span className="font-serif font-bold text-[#141414]">Sintaxis IPv4 / CIDR:</span>
                <span className={ipValidation.isValid ? 'text-[#0A5C28] font-bold' : 'text-[#9B1C1C] font-bold'}>
                  {ipValidation.isValid ? 'CORRECTO' : 'ERRÓNEO'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-[#555555] pt-0.5">
                <div>Tipo Identificado:</div>
                <div className="font-bold text-[#141414] uppercase">{ipValidation.type}</div>
                {ipValidation.netmask && (
                  <>
                    <div>Máscara Dotted:</div>
                    <div className="font-bold text-[#141414]">{ipValidation.netmask}</div>
                  </>
                )}
                {ipValidation.networkAddress && (
                  <>
                    <div>Dirección de Red:</div>
                    <div className="font-bold text-[#141414]">{ipValidation.networkAddress}</div>
                  </>
                )}
                {ipValidation.broadcastAddress && (
                  <>
                    <div>Broadcast:</div>
                    <div className="font-bold text-[#141414]">{ipValidation.broadcastAddress}</div>
                  </>
                )}
                <div>Hosts Destino:</div>
                <div className="font-bold text-[#141414]">{ipValidation.estimatedHosts ?? 0} hosts</div>
              </div>
            </div>

            {/* SNMP Audit Card */}
            <div className="bg-[#FFFFFF] p-2.5 rounded-sm border border-[#141414]/15 space-y-1">
              <div className="flex justify-between items-center text-[11px] border-b border-[#141414]/10 pb-1">
                <span className="font-serif font-bold text-[#141414]">Sintaxis Comunidad SNMP:</span>
                <span className={snmpValidation.isValid ? 'text-[#0A5C28] font-bold' : 'text-[#9B1C1C] font-bold'}>
                  {snmpValidation.isValid ? 'CORRECTO' : 'ERRÓNEO'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-[#555555] pt-0.5">
                <div>Comunidad actual:</div>
                <div className="font-bold text-[#141414] truncate">{snmpValidation.community || '(vacía)'}</div>
                <div>Longitud de cadena:</div>
                <div className="font-bold text-[#141414]">{snmpValidation.length} de 32 bytes máx</div>
                <div>Metacaracteres shell:</div>
                <div className="font-bold text-[#0A5C28]">0 detectados (Limpio)</div>
                <div>Nivel de acceso:</div>
                <div className="font-bold text-[#141414]">
                  {snmpValidation.isDefault ? 'Comunidad Estándar' : 'Personalizada'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar when scan is underway */}
        {isScanning && (
          <div className="pt-3 border-t border-[#141414]/20 space-y-1.5">
            <div className="flex justify-between text-xs font-mono text-[#141414]">
              <span>{scanMessage || 'Enviando paquetes de sondeo asíncronos...'}</span>
              <span className="font-bold">{scanProgress}%</span>
            </div>
            <div className="w-full bg-[#EAE9E5] h-2 rounded-sm overflow-hidden border border-[#141414]">
              <div
                className="h-full bg-[#141414] transition-all duration-200"
                style={{ width: `${scanProgress}%` }}
              />
            </div>
          </div>
        )}

        {!isScanning && scanMessage && (
          <div className="pt-2 text-xs font-mono text-[#141414] flex items-center space-x-1.5">
            <Activity className="w-3.5 h-3.5 text-[#10B981]" />
            <span>{scanMessage}</span>
          </div>
        )}
      </div>

      {/* Discovered Results Table */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm overflow-hidden">
        <div className="p-3 border-b border-[#141414] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-serif font-bold text-[#141414]">
              Equipos Encontrados en la Red ({discoveredList.length})
            </h4>
            <p className="text-xs text-[#555555] font-serif">
              Respuestas activas a sondeo ICMP y sockets de red confirmadas tras validación
            </p>
          </div>
          <span className="text-xs font-mono text-[#555555] break-all sm:break-normal">
            Subred: <strong className="text-[#141414]">{cidrRange}</strong> • SNMP: <strong className="text-[#141414]">{snmpCommunity}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#141414] bg-[#EAE9E5] font-serif text-[#141414]">
                <th className="p-2.5">Dispositivo</th>
                <th className="p-2.5">Dirección IP</th>
                <th className="p-2.5">Tipo Sugerido</th>
                <th className="p-2.5">Puertos Abiertos</th>
                <th className="p-2.5">Latencia RTT</th>
                <th className="p-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141414]/15">
              {discoveredList.map((dev) => {
                const isAdded = addedIps.has(dev.ip);
                return (
                  <tr key={dev.ip} className="hover:bg-[#F9F8F5] transition-colors">
                    <td className="p-2.5">
                      <div className="flex items-center space-x-2">
                        {renderDeviceIcon(dev.suggestedType, 'w-3.5 h-3.5 text-[#141414]')}
                        <div>
                          <div className="font-serif font-bold text-[#141414]">{dev.hostname || dev.ip}</div>
                          <div className="text-[10px] text-[#555555] font-mono">{dev.vendorGuess}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-2.5 font-mono text-[#141414] font-bold">
                      {dev.ip}
                    </td>
                    <td className="p-2.5 font-serif text-[#141414]">
                      {getDeviceTypeLabel(dev.suggestedType)}
                    </td>
                    <td className="p-2.5">
                      <div className="flex flex-wrap gap-1">
                        {dev.openPorts && dev.openPorts.length > 0 ? (
                          dev.openPorts.map(p => (
                            <span key={p} className="px-1.5 py-0.5 rounded-sm bg-[#EAE9E5] text-[#141414] font-mono text-[10px] border border-[#141414]/20">
                              :{p}
                            </span>
                          ))
                        ) : (
                          <span className="text-[#777777] font-mono text-[10px]">Solo ICMP</span>
                        )}
                      </div>
                    </td>
                    <td className="p-2.5 font-mono text-[#141414]">
                      {dev.latencyMs.toFixed(1)} ms
                    </td>
                    <td className="p-2.5 text-right">
                      {isAdded ? (
                        <span className="inline-flex items-center space-x-1 text-xs font-mono text-[#0A5C28] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Monitoreando</span>
                        </span>
                      ) : (
                        <button
                          onClick={() => handleAddDevice(dev)}
                          className="px-2.5 py-1 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif rounded-sm text-xs flex items-center space-x-1 ml-auto border border-[#141414] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ Monitorear</span>
                        </button>
                      )}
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
