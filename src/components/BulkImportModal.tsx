import React, { useState, useMemo, useRef } from 'react';
import {
  X,
  ListPlus,
  Server,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  UploadCloud,
  FileText,
  Loader2,
  HelpCircle,
  Check,
  Sparkles,
  Trash2,
  RefreshCw
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { DeviceType, LocationGroupType, NetworkDevice } from '../types';
import {
  DEVICE_TYPE_CATALOG,
  getDeviceLocationMeta,
  getDeviceTypeLabel,
  renderDeviceIcon
} from '../utils/deviceMeta';

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ParsedEntry {
  id: string;
  ipAddress: string;
  name: string;
  macAddress?: string;
  type: DeviceType;
  vendor: string;
  location: string;
  locationId: string;
  locationGroup: LocationGroupType;
  locationName: string;
  hostedIn?: string;
  isDuplicate: boolean;
  isValid: boolean;
  error?: string;
}

export function isPrivateIp(ip: string): boolean {
  if (!ip) return false;
  const clean = ip.trim();
  if (clean === '127.0.0.1' || clean === 'localhost' || clean === '::1') return false;
  const parts = clean.split('.').map(Number);
  if (parts.length !== 4) return false;
  if (parts[0] === 10) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  return false;
}

function isValidIpv4(target: string): boolean {
  const clean = target.trim();
  const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
  if (!ipv4Regex.test(clean)) return false;
  const octets = clean.split('.').map(Number);
  return octets.every(o => o >= 0 && o <= 255);
}

function isValidIpOrHost(target: string): boolean {
  const clean = target.trim();
  if (!clean) return false;
  if (isValidIpv4(clean)) return true;
  if (/^\d+(\.\d+)*$/.test(clean)) return false;
  // Hostname regex (must contain at least one dot or letter)
  const hostRegex = /^[a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?)*$/;
  return hostRegex.test(clean) && /[a-zA-Z]/.test(clean) && clean.length <= 253;
}

function compareIpOrHostAsc(a: string, b: string): number {
  const aIsIp = isValidIpv4(a);
  const bIsIp = isValidIpv4(b);
  if (aIsIp && bIsIp) {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < 4; i++) {
      if (pa[i] !== pb[i]) return pa[i] - pb[i];
    }
    return 0;
  }
  if (aIsIp && !bIsIp) return -1;
  if (!aIsIp && bIsIp) return 1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function detectCsvDelimiter(sampleLine: string): string {
  const commaCount = (sampleLine.match(/,/g) || []).length;
  const semiCount = (sampleLine.match(/;/g) || []).length;
  const tabCount = (sampleLine.match(/\t/g) || []).length;
  if (tabCount > commaCount && tabCount >= semiCount) return '\t';
  if (semiCount > commaCount) return ';';
  return ',';
}

function isMacAddress(val: string): boolean {
  const clean = val.trim();
  return (
    /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(clean) ||
    /^([0-9A-Fa-f]{4}\.){2}[0-9A-Fa-f]{4}$/.test(clean)
  );
}

interface CsvExtractionResult {
  isStructuredCsv: boolean;
  pairs: Array<{ ipAddress: string; name: string; macAddress?: string }>;
  hasMacColumn: boolean;
  discardedColumns: number;
  skippedInvalidRows: number;
}

function normalizeHeaderText(col: string): string {
  return col
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s_/-]+/g, ' ')
    .trim();
}

function normalizeIpOrHostCandidate(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (isValidIpv4(clean)) return clean;

  // Strip WinBox port (e.g. 10.100.5.1:8291) or CIDR suffix (e.g. 10.100.5.1/24)
  const ipv4WithSuffix = clean.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::\d{1,5}|\/\d{1,2})$/);
  if (ipv4WithSuffix && isValidIpv4(ipv4WithSuffix[1])) {
    return ipv4WithSuffix[1];
  }

  return clean;
}

function isLikelyNonNameValue(val: string): boolean {
  const clean = val.trim();
  if (!clean) return true;
  const upper = clean.toUpperCase();
  if (upper === 'N/A' || clean === '-' || clean === '--' || /^\*+$/.test(clean)) return true;
  if (isMacAddress(clean) || isValidIpv4(normalizeIpOrHostCandidate(clean))) return true;
  if (/^(online|offline|up|down|true|false|yes|no|si|sí|enabled|disabled)$/i.test(clean)) return true;
  if (/^\d+(?:[.,]\d+)?$/.test(clean)) return true;
  if (/^\d+d\s+\d+h/i.test(clean) || /^v?\d+\.\d+(?:\.\d+)*$/i.test(clean)) return true;
  return false;
}

function isGenericLoginOrVendorToken(val: string): boolean {
  return /^(admin|root|user|usuario|mikrotik|routeros|winbox|read|write|full|default)$/i.test(val.trim());
}

export function extractIpNamePairsFromCsv(rawContent: string): CsvExtractionResult {
  const cleanedContent = rawContent.replace(/^\uFEFF/, '');
  let nonEmptyLines = cleanedContent
    .split(/[\r\n]+/)
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'));

  if (nonEmptyLines.length === 0) {
    return { isStructuredCsv: false, pairs: [], hasMacColumn: false, discardedColumns: 0, skippedInvalidRows: 0 };
  }

  let explicitDelimiter: string | null = null;
  const sepMatch = nonEmptyLines[0].match(/^sep=(.|\\t)$/i);
  if (sepMatch) {
    explicitDelimiter = sepMatch[1] === '\\t' ? '\t' : sepMatch[1];
    nonEmptyLines = nonEmptyLines.slice(1);
    if (nonEmptyLines.length === 0) {
      return { isStructuredCsv: false, pairs: [], hasMacColumn: false, discardedColumns: 0, skippedInvalidRows: 0 };
    }
  }

  const findIpHeaderIndex = (cols: string[]): number => {
    const primaryIdx = cols.findIndex(col => {
      const h = normalizeHeaderText(col);
      if (!h || h.includes('ipv6') || h.includes('mac')) return false;
      return (
        h === 'ip' ||
        h === 'ip address' ||
        h === 'ipv4' ||
        h === 'ipv4 address' ||
        h === 'direccion ip' ||
        h === 'ipaddress' ||
        h === 'address' ||
        h === 'host' ||
        h === 'ip host' ||
        h === 'host ip' ||
        h === 'connect to' ||
        h === 'connectto' ||
        h === 'ip destino' ||
        h === 'destino' ||
        h === 'target' ||
        h === 'server' ||
        h === 'router ip' ||
        h === 'wan ip' ||
        h === 'lan ip' ||
        h === 'public ip' ||
        h === 'ip publica' ||
        h === 'mgmt ip' ||
        h === 'management ip' ||
        h === 'ip gestion' ||
        h === 'direccion'
      );
    });
    if (primaryIdx !== -1) return primaryIdx;
    return cols.findIndex(col => {
      const h = normalizeHeaderText(col);
      return h === 'gateway' || h === 'puerta de enlace';
    });
  };

  // Scan up to first 5 lines in case there is a title row before the header row
  let headerRowIdx = -1;
  let delimiter = explicitDelimiter || detectCsvDelimiter(nonEmptyLines[0]);
  let headerCols = parseCsvLine(nonEmptyLines[0], delimiter);
  let ipHeaderIdx = -1;

  for (let r = 0; r < Math.min(nonEmptyLines.length - 1, 5); r++) {
    const rowDelim = explicitDelimiter || detectCsvDelimiter(nonEmptyLines[r]);
    const cols = parseCsvLine(nonEmptyLines[r], rowDelim);
    const candidateIpIdx = findIpHeaderIndex(cols);
    if (candidateIpIdx !== -1) {
      headerRowIdx = r;
      delimiter = rowDelim;
      headerCols = cols;
      ipHeaderIdx = candidateIpIdx;
      break;
    }
  }

  if (headerRowIdx !== -1 && ipHeaderIdx !== -1 && nonEmptyLines.length > headerRowIdx + 1) {
    const macHeaderIdx = headerCols.findIndex(col => {
      const h = normalizeHeaderText(col);
      return (
        h === 'mac' ||
        h === 'mac address' ||
        h === 'macaddress' ||
        h === 'direccion mac' ||
        h === 'physical address' ||
        h === 'hw address' ||
        h === 'eth mac'
      );
    });

    const tier1 = new Set([
      'device name', 'devicename', 'nombre', 'nombre dispositivo', 'nombre del dispositivo',
      'nombre equipo', 'nombre de equipo', 'nombre nodo', 'nombre del nodo',
      'name', 'display name', 'alias', 'hostname', 'host name', 'equipo',
      'dispositivo', 'router', 'system name', 'sysname'
    ]);
    const tier2 = new Set([
      'note', 'notes', 'nota', 'notas', 'comment', 'comments', 'comentario', 'comentarios',
      'description', 'descripcion', 'desc', 'observacion', 'observaciones', 'obs',
      'label', 'etiqueta', 'detalle', 'detalles', 'referencia', 'title', 'titulo'
    ]);
    const tier3 = new Set([
      'identity', 'system identity', 'sitio', 'site', 'nodo', 'node',
      'localidad', 'lugar', 'municipio', 'municipalidad', 'dependencia',
      'entidad', 'establecimiento', 'cliente', 'client', 'torre', 'ubicacion', 'location'
    ]);
    const tier4 = new Set(['board name', 'board', 'modelo', 'model']);

    const orderedNameHeaderIndices: number[] = [];
    const pushTierMatches = (tierSet: Set<string>) => {
      headerCols.forEach((col, idx) => {
        if (idx === ipHeaderIdx || idx === macHeaderIdx || orderedNameHeaderIndices.includes(idx)) return;
        const h = normalizeHeaderText(col);
        if (tierSet.has(h)) orderedNameHeaderIndices.push(idx);
      });
    };

    pushTierMatches(tier1);
    pushTierMatches(tier2);
    pushTierMatches(tier3);
    pushTierMatches(tier4);

    if (orderedNameHeaderIndices.length === 0) {
      headerCols.forEach((col, idx) => {
        if (idx === ipHeaderIdx || idx === macHeaderIdx) return;
        const h = normalizeHeaderText(col);
        if (
          h &&
          !/account|group|grupo|user|usuario|login|pass|clave|file|archivo|status|estado|serial/.test(h) &&
          /(nombre|name|note|nota|descrip|coment|observ|identity|alias|sitio|nodo|localidad|label|etiqueta|municip|lugar|detalle)/.test(h)
        ) {
          orderedNameHeaderIndices.push(idx);
        }
      });
    }

    const dataRows: string[][] = [];
    for (let i = headerRowIdx + 1; i < nonEmptyLines.length; i++) {
      dataRows.push(parseCsvLine(nonEmptyLines[i], delimiter));
    }

    // Last-resort column scoring if CSV has an IP header and an unanticipated name header (e.g. "Jurisdicción", "Sede")
    if (orderedNameHeaderIndices.length === 0 && headerCols.length >= 2) {
      let bestCol = -1;
      let bestScore = -1;
      for (let colIdx = 0; colIdx < headerCols.length; colIdx++) {
        if (colIdx === ipHeaderIdx || colIdx === macHeaderIdx) continue;
        const h = normalizeHeaderText(headerCols[colIdx]);
        if (/pass|clave|login|user|usuario|status|estado|serial|height|duration|version|ipv6|port|puerto/.test(h)) {
          continue;
        }
        const values = dataRows
          .map(r => (r[colIdx] || '').trim())
          .filter(v => !isLikelyNonNameValue(v) && !isGenericLoginOrVendorToken(v));
        if (values.length === 0) continue;
        const uniqueRatio = new Set(values).size / values.length;
        const avgLen = values.reduce((acc, v) => acc + v.length, 0) / values.length;
        const score = values.length * (0.5 + uniqueRatio) + Math.min(avgLen, 30) * 0.1;
        if (score > bestScore) {
          bestScore = score;
          bestCol = colIdx;
        }
      }
      if (bestCol !== -1) {
        orderedNameHeaderIndices.push(bestCol);
      }
    }

    const pairs: Array<{ ipAddress: string; name: string; macAddress?: string }> = [];
    let skippedInvalidRows = 0;

    for (const cols of dataRows) {
      const ip = normalizeIpOrHostCandidate(cols[ipHeaderIdx] || '');
      if (!ip || ip.toUpperCase() === 'N/A' || ip === '-' || !isValidIpOrHost(ip)) {
        skippedInvalidRows++;
        continue;
      }

      let resolvedName = '';
      let genericFallback = '';
      for (const nameIdx of orderedNameHeaderIndices) {
        const candidate = (cols[nameIdx] || '').trim();
        if (!candidate || candidate.toUpperCase() === 'N/A' || candidate === '-') continue;
        if (!isGenericLoginOrVendorToken(candidate)) {
          resolvedName = candidate;
          break;
        } else if (!genericFallback) {
          genericFallback = candidate;
        }
      }
      const rawName = resolvedName || genericFallback;

      const rawMac = macHeaderIdx !== -1 ? (cols[macHeaderIdx] || '').trim() : '';
      const normalizedMac =
        rawMac && rawMac.toUpperCase() !== 'N/A' && rawMac !== '-' && isMacAddress(rawMac)
          ? rawMac.toUpperCase()
          : undefined;

      pairs.push({
        ipAddress: ip,
        name: rawName || `Equipo ${ip}`,
        ...(normalizedMac ? { macAddress: normalizedMac } : {})
      });
    }

    pairs.sort((a, b) => compareIpOrHostAsc(a.ipAddress, b.ipAddress));
    const keptColumns = 1 + (orderedNameHeaderIndices.length > 0 ? 1 : 0) + (macHeaderIdx !== -1 ? 1 : 0);

    return {
      isStructuredCsv: true,
      pairs,
      hasMacColumn: macHeaderIdx !== -1 || pairs.some(p => Boolean(p.macAddress)),
      discardedColumns: Math.max(0, headerCols.length - keptColumns),
      skippedInvalidRows
    };
  }

  // Fallback for headerless multi-column CSV rows (>= 2 columns, including WinBox / 2-col "Nombre, IP" / cnMaestro)
  const firstRowCols = parseCsvLine(nonEmptyLines[0], delimiter);
  const firstRowAllIps =
    firstRowCols.length > 1 &&
    firstRowCols.every(tok => !tok || isValidIpv4(normalizeIpOrHostCandidate(tok)));
  const looksLikeExplicitManualMetadata =
    firstRowCols.length >= 3 &&
    isValidIpv4(normalizeIpOrHostCandidate(firstRowCols[0])) &&
    firstRowCols.some(c => /^(router|switch|generator|battery_bank|access_point|access_control|radio_link|ont|switch_router|server_pc|ups|ip_phone|printer|onu)$/i.test(c.trim()));

  if (firstRowCols.length >= 2 && !firstRowAllIps && !looksLikeExplicitManualMetadata) {
    const parsedRows = nonEmptyLines.map(line => parseCsvLine(line, delimiter));
    const pairs: Array<{ ipAddress: string; name: string; macAddress?: string }> = [];
    let skippedInvalidRows = 0;

    // Score columns across rows to find the most descriptive name column (e.g. "Municipalidad de San Pedro")
    const colCount = Math.max(...parsedRows.map(r => r.length));
    const colScores = new Array<number>(colCount).fill(0);

    const matchedRowData: Array<{ cols: string[]; ipIdx: number; ip: string; macIdx: number; macAddress?: string }> = [];
    for (const cols of parsedRows) {
      const ipIdx = cols.findIndex(c => isValidIpv4(normalizeIpOrHostCandidate(c)));
      if (ipIdx === -1) {
        skippedInvalidRows++;
        continue;
      }
      const ip = normalizeIpOrHostCandidate(cols[ipIdx]);
      const macIdx = cols.findIndex((c, idx) => idx !== ipIdx && isMacAddress(c));
      const macAddress = macIdx !== -1 ? cols[macIdx].trim().toUpperCase() : undefined;
      matchedRowData.push({ cols, ipIdx, ip, macIdx, macAddress });
    }

    if (matchedRowData.length > 0) {
      for (let colIdx = 0; colIdx < colCount; colIdx++) {
        const vals = matchedRowData
          .filter(r => colIdx !== r.ipIdx && colIdx !== r.macIdx)
          .map(r => (r.cols[colIdx] || '').trim())
          .filter(v => !isLikelyNonNameValue(v));

        if (vals.length === 0) continue;
        const nonGenericVals = vals.filter(v => !isGenericLoginOrVendorToken(v));
        const activeVals = nonGenericVals.length > 0 ? nonGenericVals : vals;
        const uniqueCount = new Set(activeVals).size;
        const uniqueRatio = uniqueCount / matchedRowData.length;
        const hasSpacesRatio = activeVals.filter(v => /\s/.test(v)).length / activeVals.length;
        const cnMaestroCol2Bonus = colCount >= 6 && colIdx === 2 && uniqueRatio >= 0.4 ? 1.5 : 0;

        colScores[colIdx] =
          (nonGenericVals.length > 0 ? 5 : 1) +
          (activeVals.length / matchedRowData.length) * 4 +
          uniqueRatio * 4 +
          hasSpacesRatio * 2 +
          cnMaestroCol2Bonus;
      }

      for (const row of matchedRowData) {
        const candidateIndices = row.cols
          .map((val, idx) => ({ val: val.trim(), idx }))
          .filter(({ val, idx }) =>
            idx !== row.ipIdx &&
            idx !== row.macIdx &&
            !isLikelyNonNameValue(val)
          );

        candidateIndices.sort((a, b) => colScores[b.idx] - colScores[a.idx]);
        const preferred =
          candidateIndices.find(c => !isGenericLoginOrVendorToken(c.val)) ||
          candidateIndices[0];

        pairs.push({
          ipAddress: row.ip,
          name: preferred ? preferred.val : `Equipo ${row.ip}`,
          ...(row.macAddress ? { macAddress: row.macAddress } : {})
        });
      }

      pairs.sort((a, b) => compareIpOrHostAsc(a.ipAddress, b.ipAddress));
      const hasMac = pairs.some(p => Boolean(p.macAddress));
      return {
        isStructuredCsv: true,
        pairs,
        hasMacColumn: hasMac,
        discardedColumns: Math.max(0, colCount - (hasMac ? 3 : 2)),
        skippedInvalidRows
      };
    }
  }

  return { isStructuredCsv: false, pairs: [], hasMacColumn: false, discardedColumns: 0, skippedInvalidRows: 0 };
}

function formatCleanIpNameLine(ip: string, name: string, macAddress?: string): string {
  const safeName = name.includes(',') || name.includes('"')
    ? `"${name.replace(/"/g, '""')}"`
    : name;
  return macAddress ? `${ip}, ${safeName}, ${macAddress}` : `${ip}, ${safeName}`;
}

export const HOSTED_GROUP_RULES: Array<{ pattern: string; group: string }> = [
  { pattern: 'cnMaestro-cnmaestro_on_premises', group: 'cn.marandu.com.ar' },
  { pattern: 'API_MND-GLOBALExport-', group: 'cn-global.marandu.com.ar' },
  { pattern: 'API_MND-ESCUELASE', group: 'cn-escuelas.marandu.com.ar' },
  { pattern: 'cnMaestro-MARANDU_CNMAESTRO', group: 'Cloud MARANDU_CNMAESTRO' },
  { pattern: 'cnMaestro-MARANDUCOMUNICACIONESSEExport-', group: 'Cloud MARANDUCOMUNICACIONESSE' },
  { pattern: 'mikrotik', group: 'Mikrotik' }
];

const MIKROTIK_FILENAME_KEYWORDS = [
  'mikrotik',
  'mikritok',
  'mikrotic',
  'microtik',
  'microtic',
  'mkrotik',
  'mirkotik',
  'mikrotk',
  'mikrot',
  'winbox',
  'routerboard',
  'routeros',
  'router-os',
  'router_os',
  'omnitik',
  'mkt'
];

const MIKROTIK_FILENAME_TOKEN_REGEX =
  /(?:^|[^a-z0-9])(mk|ccr\d*|crs\d*|rb\d{2,4}[a-z0-9]*|hap|hex|lhg|sxt|wap|cap|groove|netmetal|chr|dude)(?:$|[^a-z0-9])/i;

export function resolveHostedGroupFromFileName(fileName?: string): string | undefined {
  if (!fileName) return undefined;

  const specificRules = HOSTED_GROUP_RULES.filter(rule => rule.group !== 'Mikrotik');
  const exactMatch = specificRules.find(rule => fileName.includes(rule.pattern));
  if (exactMatch) return exactMatch.group;

  const lower = fileName.toLowerCase();
  const ciMatch = specificRules.find(rule => lower.includes(rule.pattern.toLowerCase()));
  if (ciMatch) return ciMatch.group;

  // Strip extension before checking MikroTik hints so extensions never interfere
  const baseName = lower.replace(/\.[^.]+$/, '');
  if (
    MIKROTIK_FILENAME_KEYWORDS.some(keyword => baseName.includes(keyword)) ||
    MIKROTIK_FILENAME_TOKEN_REGEX.test(baseName)
  ) {
    return 'Mikrotik';
  }

  return undefined;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({ isOpen, onClose }) => {
  const { devices, locations, createLocation, addRealDevicesBulk, bulkProbeProgress } = useNetwork();

  const [rawText, setRawText] = useState<string>('');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('loc-edificio-central');
  const [applySelectedToAll, setApplySelectedToAll] = useState<boolean>(true);
  const [defaultType, setDefaultType] = useState<DeviceType>('router');
  const [defaultVendor, setDefaultVendor] = useState<string>('Genérico');
  const [defaultLocation, setDefaultLocation] = useState<string>('Red Local');
  const [defaultRack] = useState<string>('Rack 1');
  const [defaultSnmpVersion, setDefaultSnmpVersion] = useState<'v2c' | 'v3'>('v2c');
  const [namePrefix, setNamePrefix] = useState<string>('Equipo');
  const [detectedHostedGroup, setDetectedHostedGroup] = useState<string | undefined>(undefined);

  // Quick inline creation of a new Nodo/Zona inside Bulk Import modal
  const [showQuickLocForm, setShowQuickLocForm] = useState<boolean>(false);
  const [quickLocName, setQuickLocName] = useState<string>('');
  const [quickLocGroup, setQuickLocGroup] = useState<LocationGroupType>('nodo');
  const [isCreatingQuickLoc, setIsCreatingQuickLoc] = useState<boolean>(false);

  const [csvExtractionInfo, setCsvExtractionInfo] = useState<{
    fileName?: string;
    extractedCount: number;
    hasMacColumn?: boolean;
    discardedColumns: number;
    skippedRows: number;
  } | null>(null);

  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{
    success: boolean;
    count: number;
    skipped: string[];
    devices: NetworkDevice[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedLocationObj = useMemo(() => {
    return (
      locations.find(l => l.id === selectedLocationId) ||
      locations.find(l => l.id === 'loc-edificio-central') ||
      locations[0] || {
        id: 'loc-edificio-central',
        name: 'Edificio Central',
        groupType: 'nodo' as LocationGroupType
      }
    );
  }, [locations, selectedLocationId]);

  const nodoLocations = useMemo(() => locations.filter(l => l.groupType === 'nodo'), [locations]);
  const zonaLocations = useMemo(() => locations.filter(l => l.groupType === 'zona'), [locations]);
  const nodoDeviceTypes = useMemo(() => DEVICE_TYPE_CATALOG.filter(d => d.group === 'nodo'), []);
  const zonaDeviceTypes = useMemo(() => DEVICE_TYPE_CATALOG.filter(d => d.group === 'zona'), []);
  const generalDeviceTypes = useMemo(() => DEVICE_TYPE_CATALOG.filter(d => d.group === 'general'), []);

  // Set of existing IPs for fast collision check
  const existingIpsSet = useMemo(() => {
    return new Set(devices.map(d => d.ipAddress.toLowerCase().trim()));
  }, [devices]);

  // Detect if rawText currently contains raw structured CSV (e.g. pasted directly)
  const rawCsvDetection = useMemo(() => {
    if (!rawText.trim()) return null;
    const res = extractIpNamePairsFromCsv(rawText);
    return res.isStructuredCsv ? res : null;
  }, [rawText]);

  // Parse raw text into structured entries
  const parsedEntries = useMemo<ParsedEntry[]>(() => {
    if (!rawText.trim()) return [];

    // 1. Structured multi-column CSV mode (e.g. cnMaestro export pasted directly)
    if (rawCsvDetection && rawCsvDetection.pairs.length > 0) {
      const seenInBatch = new Set<string>();
      return rawCsvDetection.pairs.map((pair, i) => {
        const lower = pair.ipAddress.toLowerCase();
        const isDupInDb = existingIpsSet.has(lower);
        const isDupInBatch = seenInBatch.has(lower);
        seenInBatch.add(lower);
        const valid = isValidIpOrHost(pair.ipAddress);

        return {
          id: `csv-${i + 1}-${pair.ipAddress}`,
          ipAddress: pair.ipAddress,
          name: pair.name || (namePrefix ? `${namePrefix} ${pair.ipAddress}` : `Equipo ${pair.ipAddress}`),
          macAddress: pair.macAddress,
          type: defaultType,
          vendor: defaultVendor,
          location: defaultLocation,
          locationId: selectedLocationObj.id,
          locationGroup: selectedLocationObj.groupType,
          locationName: selectedLocationObj.name,
          hostedIn: detectedHostedGroup,
          isDuplicate: isDupInDb || isDupInBatch,
          isValid: valid,
          error: !valid ? 'Formato inválido' : isDupInDb ? 'Ya registrado' : isDupInBatch ? 'Duplicado en lote' : undefined
        };
      });
    }

    // 2. Standard line-by-line / IP list / "IP, Nombre" parsing
    const lines = rawText.replace(/^\uFEFF/, '').split(/[\r\n]+/);
    const results: ParsedEntry[] = [];
    const seenInBatch = new Set<string>();

    let idx = 0;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      const delimiter = detectCsvDelimiter(line);
      const tokens = parseCsvLine(line, delimiter).filter(Boolean);
      if (tokens.length === 0) continue;

      // Case A: Single IP/host OR multiple IPv4 addresses on the same line
      const normalizedTokens = tokens.map(normalizeIpOrHostCandidate);
      const allTokensLookLikeIps =
        normalizedTokens.length === 1
          ? isValidIpOrHost(normalizedTokens[0])
          : normalizedTokens.every(tok => isValidIpv4(tok));

      if (allTokensLookLikeIps) {
        for (const target of normalizedTokens) {
          idx++;
          const lower = target.toLowerCase();
          const isDupInDb = existingIpsSet.has(lower);
          const isDupInBatch = seenInBatch.has(lower);
          seenInBatch.add(lower);

          const valid = isValidIpOrHost(target);
          results.push({
            id: `entry-${idx}-${target}`,
            ipAddress: target,
            name: namePrefix ? `${namePrefix} ${target}` : `Equipo ${target}`,
            type: defaultType,
            vendor: defaultVendor,
            location: defaultLocation,
            locationId: selectedLocationObj.id,
            locationGroup: selectedLocationObj.groupType,
            locationName: selectedLocationObj.name,
            hostedIn: detectedHostedGroup,
            isDuplicate: isDupInDb || isDupInBatch,
            isValid: valid,
            error: !valid ? 'Formato de IP o host inválido' : isDupInDb ? 'Ya existe en el sistema' : isDupInBatch ? 'Duplicado en este lote' : undefined
          });
        }
      } else {
        // Case B: Single line formatted as:
        // IP, [Nombre], [MAC], [Tipo], [Fabricante], [Ubicación]  OR  [Nombre], IP, [MAC]
        idx++;
        const firstNormalized = normalizeIpOrHostCandidate(tokens[0]);
        let ipTokenIdx = isValidIpOrHost(firstNormalized) ? 0 : -1;
        if (ipTokenIdx === -1) {
          ipTokenIdx = tokens.findIndex(tok => isValidIpv4(normalizeIpOrHostCandidate(tok)));
        }

        const target = ipTokenIdx !== -1 ? normalizeIpOrHostCandidate(tokens[ipTokenIdx]) : firstNormalized;
        const lower = target.toLowerCase();
        const isDupInDb = existingIpsSet.has(lower);
        const isDupInBatch = seenInBatch.has(lower);
        seenInBatch.add(lower);

        const macTokenIdx = tokens.findIndex((tok, tIdx) => tIdx !== ipTokenIdx && isMacAddress(tok));
        const customMac = macTokenIdx !== -1 ? tokens[macTokenIdx].trim().toUpperCase() : undefined;

        const nonIpNonMacTokens = tokens
          .map((tok, tIdx) => ({ tok: tok.trim(), tIdx }))
          .filter(({ tIdx }) => tIdx !== (ipTokenIdx !== -1 ? ipTokenIdx : 0) && tIdx !== macTokenIdx);

        const customName =
          (nonIpNonMacTokens[0]?.tok) ||
          (namePrefix ? `${namePrefix} ${target}` : `Equipo ${target}`);
        const metadataTokens = nonIpNonMacTokens.slice(1).map(item => item.tok);

        let customType: DeviceType = defaultType;
        if (!applySelectedToAll && metadataTokens[0]) {
          const typeStr = metadataTokens[0].toLowerCase().trim();
          if (typeStr === 'router') customType = 'router';
          else if (typeStr === 'switch') customType = 'switch';
          else if (typeStr === 'generator' || typeStr.includes('electrogen') || typeStr.includes('generador')) customType = 'generator';
          else if (typeStr === 'battery_bank' || typeStr.includes('banco')) customType = 'battery_bank';
          else if (typeStr === 'access_point' || typeStr.includes('access point') || typeStr === 'ap') customType = 'access_point';
          else if (typeStr === 'access_control' || typeStr.includes('control de acceso') || typeStr.includes('biometr')) customType = 'access_control';
          else if (typeStr === 'radio_link' || typeStr.includes('radioenlace') || typeStr.includes('radio')) customType = 'radio_link';
          else if (typeStr === 'ont') customType = 'ont';
          else if (typeStr.includes('switch') || typeStr.includes('router') || typeStr === 'switch_router') customType = 'switch_router';
          else if (typeStr.includes('servidor') || typeStr.includes('server') || typeStr.includes('pc') || typeStr === 'server_pc') customType = 'server_pc';
          else if (typeStr.includes('ups') || typeStr.includes('bateria')) customType = 'ups';
          else if (typeStr.includes('phone') || typeStr.includes('tel')) customType = 'ip_phone';
          else if (typeStr.includes('print') || typeStr.includes('imp')) customType = 'printer';
          else if (typeStr.includes('onu') || typeStr.includes('gpon')) customType = 'onu';
        }

        const customVendor = metadataTokens[1] || defaultVendor;
        const customLocation = metadataTokens[2] || defaultLocation;
        const valid = isValidIpOrHost(target);

        results.push({
          id: `entry-${idx}-${target}`,
          ipAddress: target,
          name: customName,
          macAddress: customMac,
          type: customType,
          vendor: customVendor,
          location: customLocation,
          locationId: selectedLocationObj.id,
          locationGroup: selectedLocationObj.groupType,
          locationName: selectedLocationObj.name,
          hostedIn: detectedHostedGroup,
          isDuplicate: isDupInDb || isDupInBatch,
          isValid: valid,
          error: !valid ? 'Formato inválido' : isDupInDb ? 'Ya registrado' : isDupInBatch ? 'Duplicado en lote' : undefined
        });
      }
    }

    return results;
  }, [rawText, rawCsvDetection, existingIpsSet, defaultType, defaultVendor, defaultLocation, namePrefix, detectedHostedGroup, selectedLocationObj, applySelectedToAll]);

  const validEntriesToImport = useMemo(() => {
    return parsedEntries.filter(e => e.isValid && !e.isDuplicate);
  }, [parsedEntries]);

  const duplicateCount = useMemo(() => {
    return parsedEntries.filter(e => e.isDuplicate).length;
  }, [parsedEntries]);

  const invalidCount = useMemo(() => {
    return parsedEntries.filter(e => !e.isValid).length;
  }, [parsedEntries]);

  const applyCsvExtractionToTextarea = (content: string, fileName?: string) => {
    const resolvedGroup = resolveHostedGroupFromFileName(fileName);
    setDetectedHostedGroup(resolvedGroup);
    if (resolvedGroup === 'Mikrotik') {
      setDefaultType('switch_router');
      if (defaultVendor === 'Genérico' || !defaultVendor.trim()) {
        setDefaultVendor('Mikrotik');
      }
    }

    const extraction = extractIpNamePairsFromCsv(content);
    if (extraction.isStructuredCsv && extraction.pairs.length > 0) {
      const cleanLines = extraction.pairs.map(p => formatCleanIpNameLine(p.ipAddress, p.name, p.macAddress));
      setRawText(cleanLines.join('\n'));
      setCsvExtractionInfo({
        fileName,
        extractedCount: extraction.pairs.length,
        hasMacColumn: extraction.hasMacColumn,
        discardedColumns: extraction.discardedColumns,
        skippedRows: extraction.skippedInvalidRows
      });
    } else {
      setRawText(content.replace(/^\uFEFF/, ''));
      setCsvExtractionInfo(fileName ? {
        fileName,
        extractedCount: 0,
        hasMacColumn: false,
        discardedColumns: 0,
        skippedRows: 0
      } : null);
    }
    setImportError(null);
    setImportResult(null);
  };

  // Presets for quick evaluation
  const handleLoadExample = (type: 'lan' | 'wan' | 'mixed' | 'cnmaestro') => {
    setCsvExtractionInfo(null);
    setDetectedHostedGroup(undefined);
    setImportError(null);
    if (type === 'lan') {
      setRawText(
`# Lote de Switches y Servidores de Distribución LAN
192.168.10.15, SW-DIST-PISO1, switch_router, Cisco Systems, Piso 1
192.168.10.16, SW-DIST-PISO2, switch_router, Cisco Systems, Piso 2
192.168.10.25, SRV-FILESERVER, server_pc, Dell PowerEdge, Datacenter
192.168.10.30, UPS-RACK-B, ups, APC Smart-UPS, Sala UPS
192.168.10.45, IMP-ADMIN-COLOR, printer, HP LaserJet, Administración`
      );
      setDefaultType('switch');
      setApplySelectedToAll(false);
      setDefaultLocation('Sede Central');
    } else if (type === 'wan') {
      setRawText(
`# Enrutadores y Servicios Públicos WAN
8.8.8.8, Google-DNS-Primary, server_pc, Google LLC, Internet WAN
8.8.4.4, Google-DNS-Secondary, server_pc, Google LLC, Internet WAN
1.1.1.1, Cloudflare-Primary, server_pc, Cloudflare, Internet WAN
1.0.0.1, Cloudflare-Secondary, server_pc, Cloudflare, Internet WAN
127.0.0.1, Localhost-Loopback, server_pc, Linux Host, Servidor NMS`
      );
      setDefaultType('server_pc');
      setDefaultLocation('Nube / WAN');
    } else if (type === 'cnmaestro') {
      const sampleCsv = `"Managed Account","MAC","Device Name","IP Address","IPv6 Address","Device Type","Serial Number","Description","Active S/W Version","Duration","Status","Status Time","Status Time (Seconds)","Height"
"Base Infrastructure","BC:A9:93:DC:6A:EA","flia.FURLAM","10.100.78.151","N/A","ePMP SM","EYAL0ZCZ7SSZ","","4.7","401d 5h 45m","Online","2d 13h 43m","222183","N/A"
"Base Infrastructure","58:C1:7A:4B:43:DC","SMs > HCD_Profundidad","10.100.78.250","N/A","ePMP Force 180 SM","E8WF07VVX6TC","","4.5.6","633d 10h 16m","Offline","1d 8h 45m","117939","N/A"
"Base Infrastructure","58:C1:7A:4B:40:E8","Torre10-2","10.100.78.15","N/A","ePMP Force 180 AP","E8WF07G8362C","","4.5","824d 7h 10m","Online","4d 1h 53m","352408","N/A"
"Base Infrastructure","58:C1:7A:B8:C9:7A","PTP-FliaFurlam","10.100.78.14","N/A","ePMP AP","E5YC04THGBMM","","4.7.0.123","1092d 9h 26m","Online","4d 1h 52m","352350","N/A"
"Base Infrastructure","58:C1:7A:B8:BD:CE","Torre10-1","10.100.78.13","N/A","ePMP AP","E5YC0125Q8SK","","4.7.0.123","1093d 5h 4m","Online","4d 1h 16m","350204","N/A"
"Base Infrastructure","BC:A9:93:4F:1B:29","AP-r190-Municipalidad","192.168.1.33","N/A","cnPilot r195W","WFXM1KN6SSW3","Municipalidad de Profundidad","4.7.3-R21","1142d 7h 14m","Online","4d 1h 53m","352419","N/A"`;
      applyCsvExtractionToTextarea(sampleCsv, 'cnMaestro-ejemplo.csv');
      setDefaultType('radio_link');
      setDefaultVendor('Cambium / ePMP');
      setDefaultLocation('Torres de Telecomunicaciones');
      return;
    } else {
      setRawText(
`10.200.1.50, 10.200.1.51, 10.200.1.52, 10.200.1.53, 10.200.1.54
10.200.2.10
10.200.2.11
10.200.2.12`
      );
      setDefaultType('router');
      setDefaultVendor('Mikrotik');
      setDefaultLocation('Red Marandú');
      setNamePrefix('Nodo');
    }
    setImportResult(null);
  };

  // Handle file upload (.txt or .csv)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        applyCsvExtractionToTextarea(content, file.name);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSortCurrentEntriesByIp = () => {
    if (parsedEntries.length === 0) return;
    const sorted = [...parsedEntries].sort((a, b) => compareIpOrHostAsc(a.ipAddress, b.ipAddress));
    const lines = sorted.map(e => formatCleanIpNameLine(e.ipAddress, e.name, e.macAddress));
    setRawText(lines.join('\n'));
    setCsvExtractionInfo(prev => ({
      fileName: prev?.fileName,
      extractedCount: sorted.length,
      hasMacColumn: prev?.hasMacColumn || sorted.some(e => Boolean(e.macAddress)),
      discardedColumns: rawCsvDetection?.discardedColumns || prev?.discardedColumns || 0,
      skippedRows: rawCsvDetection?.skippedInvalidRows || prev?.skippedRows || 0
    }));
  };

  const handleQuickCreateLocation = async () => {
    if (!quickLocName.trim()) return;
    setIsCreatingQuickLoc(true);
    try {
      const created = await createLocation({
        name: quickLocName.trim(),
        groupType: quickLocGroup
      });
      if (created) {
        setSelectedLocationId(created.id);
        if (created.groupType === 'zona' && !['radio_link', 'ont'].includes(defaultType)) {
          setDefaultType('radio_link');
        } else if (created.groupType === 'nodo' && ['radio_link', 'ont'].includes(defaultType)) {
          setDefaultType('router');
        }
        setQuickLocName('');
        setShowQuickLocForm(false);
      }
    } finally {
      setIsCreatingQuickLoc(false);
    }
  };

  // Perform bulk import
  const handleExecuteImport = async () => {
    if (validEntriesToImport.length === 0) return;

    setIsImporting(true);
    setImportError(null);
    try {
      const payload = validEntriesToImport.map(entry => ({
        ipAddress: entry.ipAddress,
        name: entry.name,
        hostname: `host-${entry.ipAddress.replace(/[^a-zA-Z0-9]/g, '-')}`,
        ...(entry.macAddress ? { macAddress: entry.macAddress } : {}),
        type: applySelectedToAll ? defaultType : entry.type,
        vendor: entry.vendor,
        location: entry.location,
        locationId: selectedLocationObj.id,
        locationGroup: selectedLocationObj.groupType,
        locationName: selectedLocationObj.name,
        rackPosition: defaultRack,
        snmpVersion: defaultSnmpVersion,
        ...(entry.hostedIn ? { hostedIn: entry.hostedIn } : {})
      }));

      const res = await addRealDevicesBulk({
        devices: payload,
        defaultType,
        defaultVendor,
        defaultLocation,
        defaultLocationId: selectedLocationObj.id,
        defaultRack,
        defaultSnmpVersion,
        applySelectedToAll
      });

      if (!res.success) {
        setImportError(res.error || 'Error al guardar los dispositivos en el servidor.');
        return;
      }

      setImportResult({
        success: res.success,
        count: res.count,
        skipped: res.skipped || [],
        devices: res.devices || []
      });
    } catch (err: any) {
      console.error('Bulk import error:', err);
      setImportError(err?.message || 'Error inesperado al importar el lote.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleReset = () => {
    setRawText('');
    setCsvExtractionInfo(null);
    setDetectedHostedGroup(undefined);
    setImportError(null);
    setImportResult(null);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#141414]/60 backdrop-blur-[2px] overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 sm:p-6 shadow-2xl space-y-4 my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between gap-2 border-b border-[#141414]/20 pb-3 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-[#141414] text-[#FFFFFF] rounded-xs">
              <ListPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-base text-[#141414] leading-tight">
                Importación Masiva de Dispositivos por Lote
              </h3>
              <p className="text-[11px] text-[#555555] font-serif">
                Da de alta múltiples equipos en una sola operación ingresando direcciones IP o hostnames separados por comas o saltos de línea.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-sm text-[#555555] hover:text-[#141414] hover:bg-[#EAE9E5] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* If successfully imported, show confirmation state */}
        {importResult ? (
          <div className="py-6 px-4 bg-[#F6F5F2] border border-[#141414]/20 rounded-sm text-center space-y-4 my-auto">
            <div className="inline-flex p-3 bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]/30 rounded-full">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h4 className="font-serif font-bold text-lg text-[#141414]">
                ¡Importación Completada Exitosamente!
              </h4>
              <p className="text-xs text-[#555555] max-w-md mx-auto">
                Se han incorporado <strong>{importResult.count}</strong> nuevos dispositivos al monitoreo autónomo. La comprobación de red se ejecuta en lotes seguros de hasta 5 equipos simultáneos.
              </p>
              {bulkProbeProgress.active && bulkProbeProgress.total > 0 && (
                <div className="max-w-md mx-auto mt-2 p-2 bg-[#FFFFFF] border border-[#007B4F]/30 rounded-xs text-left space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#093549]">
                    <span className="flex items-center space-x-1.5 font-semibold">
                      <RefreshCw className="w-3 h-3 animate-spin text-[#007B4F]" />
                      <span>Verificando lotes de 5 equipos...</span>
                    </span>
                    <span className="font-bold">
                      {bulkProbeProgress.completed} / {bulkProbeProgress.total}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#007B4F] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.round((bulkProbeProgress.completed / bulkProbeProgress.total) * 100))}%` }}
                    />
                  </div>
                </div>
              )}
              {importResult.skipped.length > 0 && (
                <p className="text-[11px] text-[#8C5302] bg-[#FEF3C7] border border-[#F59E0B]/30 rounded-xs py-1 px-2.5 inline-block mt-2">
                  Se omitieron <strong>{importResult.skipped.length}</strong> direcciones por ya existir en el inventario.
                </p>
              )}
            </div>

            {/* List preview of added devices */}
            <div className="max-h-48 overflow-y-auto border border-[#141414]/20 rounded-xs bg-[#FFFFFF] text-left text-xs font-mono p-2 space-y-1">
              {importResult.devices.slice(0, 15).map(dev => {
                const liveDev = devices.find(d => d.id === dev.id) || dev;
                const locMeta = getDeviceLocationMeta(liveDev, locations);
                const statusDot =
                  liveDev.status === 'online'
                    ? 'bg-[#0A5C28]'
                    : liveDev.status === 'esperando_encendido'
                    ? 'bg-[#D97706] animate-pulse'
                    : liveDev.status === 'warning'
                    ? 'bg-[#D97706]'
                    : 'bg-[#9B1C1C]';
                const statusText =
                  liveDev.status === 'online'
                    ? `ONLINE (${(liveDev.ping?.currentLatencyMs ?? 0).toFixed(1)} ms)`
                    : liveDev.status === 'esperando_encendido'
                    ? 'EN COLA'
                    : liveDev.status === 'warning'
                    ? `ALERTA (${(liveDev.ping?.currentLatencyMs ?? 0).toFixed(1)} ms)`
                    : 'OFFLINE';
                return (
                  <div key={liveDev.id} className="flex items-center justify-between gap-2 px-2 py-1 bg-[#F9F9F8] rounded-xs border border-[#141414]/10">
                    <div className="flex items-center space-x-2 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${statusDot}`} />
                      {renderDeviceIcon(liveDev, 'w-3.5 h-3.5 text-[#141414] shrink-0')}
                      <span className="font-bold text-[#141414] truncate">{liveDev.name}</span>
                      <span className="text-[#555555] shrink-0">({liveDev.ipAddress})</span>
                    </div>
                    <div className="flex items-center space-x-2 shrink-0">
                      <span className="text-[10px] font-bold text-[#334155]">{statusText}</span>
                      <span className="text-[10px] px-1.5 py-0.5 bg-[#EAE9E5] text-[#141414] border border-[#141414]/20 rounded-xs">
                        {locMeta.groupType === 'zona' ? 'Zona' : 'Nodo'}: {locMeta.name}
                      </span>
                      <span className="text-[10px] text-[#555555] font-sans font-bold">{getDeviceTypeLabel(liveDev)}</span>
                    </div>
                  </div>
                );
              })}
              {importResult.devices.length > 15 && (
                <div className="text-center text-[10px] text-[#777777] py-1">
                  ... y {importResult.devices.length - 15} equipos más dados de alta.
                </div>
              )}
            </div>

            <div className="flex justify-center space-x-2 pt-2">
              <button
                onClick={handleReset}
                className="px-3.5 py-1.5 bg-[#FFFFFF] hover:bg-[#EAE9E5] text-[#141414] border border-[#141414] rounded-sm text-xs font-serif font-bold transition-colors cursor-pointer"
              >
                Importar Otro Lote
              </button>
              <button
                onClick={onClose}
                className="px-4 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm text-xs transition-colors cursor-pointer"
              >
                Ver Equipos en el Tablero
              </button>
            </div>
          </div>
        ) : (
          /* Main Form View */
          <div className="space-y-3.5 overflow-y-auto pr-1 flex-1">
            {/* Quick helper controls bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-serif text-[#555555]">Plantillas:</span>
                <button
                  type="button"
                  onClick={() => handleLoadExample('cnmaestro')}
                  className="px-2 py-0.5 bg-[#F0EFEA] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414]/30 rounded-xs text-[10px] font-serif transition-colors cursor-pointer"
                >
                  CSV cnMaestro (IP + Nombre)
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadExample('lan')}
                  className="px-2 py-0.5 bg-[#F0EFEA] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414]/30 rounded-xs text-[10px] font-serif transition-colors cursor-pointer"
                >
                  LAN Corporativa (CSV)
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadExample('mixed')}
                  className="px-2 py-0.5 bg-[#F0EFEA] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414]/30 rounded-xs text-[10px] font-serif transition-colors cursor-pointer"
                >
                  Lista Simple de IPs
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadExample('wan')}
                  className="px-2 py-0.5 bg-[#F0EFEA] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414]/30 rounded-xs text-[10px] font-serif transition-colors cursor-pointer"
                >
                  Servidores WAN
                </button>
              </div>

              {/* Upload file & Sort buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.csv,text/csv,text/plain"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#F0EFEA] text-[#141414] border border-[#141414]/40 rounded-xs text-[11px] font-serif flex items-center space-x-1 transition-colors cursor-pointer"
                  title="Cargar archivo .csv (ej. cnMaestro) o .txt para extraer y ordenar IP + Nombre automáticamente"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-[#555555]" />
                  <span>Subir Archivo (.txt / .csv)</span>
                </button>
                {parsedEntries.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSortCurrentEntriesByIp}
                    className="px-2 py-1 bg-[#FFFFFF] hover:bg-[#F0EFEA] text-[#141414] border border-[#141414]/40 rounded-xs text-[11px] font-serif flex items-center space-x-1 transition-colors cursor-pointer"
                    title="Extraer IP + Nombre y ordenar ascendentemente por dirección IP"
                  >
                    <RefreshCw className="w-3 h-3 text-[#555555]" />
                    <span>Ordenar por IP</span>
                  </button>
                )}
                {rawText && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="p-1 text-[#888888] hover:text-[#9B1C1C] transition-colors"
                    title="Limpiar texto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Automatic CSV Extraction & Group Assignment Banner */}
            {(csvExtractionInfo || rawCsvDetection || detectedHostedGroup) && (
              <div className="p-2.5 bg-[#E2F7E8] border border-[#0A5C28]/40 rounded-xs text-[11px] font-serif text-[#0A5C28] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start sm:items-center space-x-2">
                  <Sparkles className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
                  <div className="space-y-0.5">
                    <div>
                      {csvExtractionInfo?.fileName ? (
                        <>Archivo <strong>{csvExtractionInfo.fileName}</strong> procesado: </>
                      ) : (
                        <>Formato CSV estructurado detectado: </>
                      )}
                      {(csvExtractionInfo?.extractedCount || rawCsvDetection?.pairs.length || 0) > 0 ? (
                        <>
                          se extrajeron y ordenaron por IP <strong>{csvExtractionInfo?.extractedCount || rawCsvDetection?.pairs.length}</strong> registros (<em>{(csvExtractionInfo?.hasMacColumn || rawCsvDetection?.hasMacColumn) ? 'IP + Nombre + MAC' : 'IP + Nombre'}</em>)
                          {(csvExtractionInfo?.discardedColumns ?? rawCsvDetection?.discardedColumns ?? 0) > 0 && (
                            <>, descartando <strong>{csvExtractionInfo?.discardedColumns ?? rawCsvDetection?.discardedColumns}</strong> columnas innecesarias</>
                          )}
                          {(csvExtractionInfo?.skippedRows ?? rawCsvDetection?.skippedInvalidRows ?? 0) > 0 && (
                            <> ({csvExtractionInfo?.skippedRows ?? rawCsvDetection?.skippedInvalidRows} filas sin IP válida omitidas)</>
                          )}.
                        </>
                      ) : (
                        <>archivo cargado correctamente ({parsedEntries.length} líneas detectadas).</>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[#0A5C28]/90">Alojado en (Grupo asignado):</span>
                      <span className="px-1.5 py-0.5 bg-[#FFFFFF] text-[#141414] border border-[#0A5C28]/40 rounded-xs font-mono font-bold text-[10px]">
                        {detectedHostedGroup || 'Desconocido'}
                      </span>
                    </div>
                  </div>
                </div>
                {rawCsvDetection && (
                  <button
                    type="button"
                    onClick={handleSortCurrentEntriesByIp}
                    className="px-2 py-0.5 bg-[#FFFFFF] text-[#0A5C28] border border-[#0A5C28]/50 rounded-xs text-[10px] font-bold hover:bg-[#0A5C28] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                  >
                    {rawCsvDetection.hasMacColumn ? 'Limpiar texto a IP, Nombre, MAC' : 'Limpiar texto a IP, Nombre'}
                  </button>
                )}
              </div>
            )}

            {/* Textarea for IP input */}
            <div className="space-y-1">
              <label htmlFor="bulk-ip-textarea" className="block text-xs font-serif font-bold text-[#141414] flex flex-wrap items-center justify-between gap-1">
                <span>Lista de Direcciones IP / Nombres de Host</span>
                <span className="text-[10px] font-mono font-normal text-[#555555]">
                  Admite CSV exportados (cnMaestro u otros), &quot;IP, Nombre&quot; o IPs sueltas
                </span>
              </label>
              <textarea
                id="bulk-ip-textarea"
                rows={5}
                value={rawText}
                onChange={(e) => {
                  const val = e.target.value;
                  setRawText(val);
                  if (!val.trim()) {
                    setCsvExtractionInfo(null);
                    setDetectedHostedGroup(undefined);
                  }
                }}
                placeholder={`Sube un archivo .csv (ej. exportación cnMaestro) o pega aquí tus líneas.\nEl sistema extraerá automáticamente IP y Nombre ordenados por IP.\n\nEjemplos válidos:\n10.100.78.13, Torre10-1\n10.100.78.14, PTP-FliaFurlam\n192.168.1.33, AP-r190-Municipalidad`}
                className="w-full p-2.5 bg-[#FFFFFF] border border-[#141414] rounded-sm font-mono text-xs text-[#141414] placeholder-[#888888] focus:outline-none focus:ring-1 focus:ring-[#141414] resize-y"
              />
            </div>

            {/* Parsing Stats Badge */}
            {rawText.trim() && (
              <div className="flex flex-wrap items-center gap-2 p-2 bg-[#F6F5F2] border border-[#141414]/20 rounded-xs text-xs">
                <span className="font-serif font-bold text-[#141414]">Detección en tiempo real:</span>
                <span className="px-2 py-0.5 bg-[#FFFFFF] border border-[#141414]/30 rounded-xs font-mono font-bold text-[#141414]">
                  {parsedEntries.length} totales detectadas
                </span>
                <span className="px-2 py-0.5 bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]/30 rounded-xs font-mono font-bold flex items-center space-x-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{validEntriesToImport.length} listas para importar</span>
                </span>
                {duplicateCount > 0 && (
                  <span className="px-2 py-0.5 bg-[#FEF3C7] text-[#8C5302] border border-[#F59E0B]/30 rounded-xs font-mono flex items-center space-x-1">
                    <AlertTriangle className="w-3 h-3" />
                    <span>{duplicateCount} duplicadas (se omitirán)</span>
                  </span>
                )}
                {invalidCount > 0 && (
                  <span className="px-2 py-0.5 bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]/30 rounded-xs font-mono flex items-center space-x-1">
                    <AlertCircle className="w-3 h-3" />
                    <span>{invalidCount} formato inválido</span>
                  </span>
                )}
              </div>
            )}

            {/* Destination Location (Nodo/Zona) & Device Type Parameters Section */}
            <div className="bg-[#FBFBFA] border border-[#141414]/25 rounded-sm p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141414]/15 pb-1.5">
                <span className="text-xs font-serif font-bold text-[#141414]">
                  Asignación de Nodo / Zona y Tipo de Dispositivo para el Lote
                </span>
                <label className="flex items-center space-x-1.5 text-[11px] font-serif text-[#141414] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applySelectedToAll}
                    onChange={(e) => setApplySelectedToAll(e.target.checked)}
                    className="accent-[#141414] rounded-xs cursor-pointer"
                  />
                  <span className="font-bold">Aplicar este Nodo/Zona y Tipo a todo el lote</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-serif font-bold text-[#141414]">
                      Nodo o Zona de Destino *
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowQuickLocForm(prev => !prev)}
                      className="text-[10px] font-serif font-bold text-[#0284C7] hover:underline cursor-pointer"
                    >
                      {showQuickLocForm ? 'Cerrar' : '+ Nuevo Nodo / Zona'}
                    </button>
                  </div>
                  <select
                    value={selectedLocationObj.id}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedLocationId(nextId);
                      const loc = locations.find(l => l.id === nextId);
                      if (loc?.groupType === 'zona' && !['radio_link', 'ont'].includes(defaultType)) {
                        setDefaultType('radio_link');
                      } else if (loc?.groupType === 'nodo' && ['radio_link', 'ont'].includes(defaultType)) {
                        setDefaultType('router');
                      }
                    }}
                    className="w-full p-1.5 bg-[#FFFFFF] border border-[#141414]/60 rounded-xs text-xs font-serif font-bold text-[#141414]"
                  >
                    {nodoLocations.length > 0 && (
                      <optgroup label="Nodos (Infraestructura Central)">
                        {nodoLocations.map(loc => (
                          <option key={loc.id} value={loc.id}>
                            [Nodo] {loc.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {zonaLocations.length > 0 && (
                      <optgroup label="Zonas (Cobertura / Enlaces)">
                        {zonaLocations.map(loc => (
                          <option key={loc.id} value={loc.id}>
                            [Zona] {loc.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>

                  {showQuickLocForm && (
                    <div className="mt-1.5 p-2 bg-[#EAE9E5] border border-[#141414]/30 rounded-xs flex flex-wrap items-center gap-1.5">
                      <select
                        value={quickLocGroup}
                        onChange={(e) => setQuickLocGroup(e.target.value as LocationGroupType)}
                        className="px-1.5 py-1 bg-[#FFFFFF] border border-[#141414]/40 rounded-xs text-[11px] font-serif"
                      >
                        <option value="nodo">Nodo</option>
                        <option value="zona">Zona</option>
                      </select>
                      <input
                        type="text"
                        value={quickLocName}
                        onChange={(e) => setQuickLocName(e.target.value)}
                        placeholder={quickLocGroup === 'nodo' ? 'Ej: Nodo Norte' : 'Ej: Zona Sur'}
                        className="flex-1 min-w-[110px] px-2 py-1 bg-[#FFFFFF] border border-[#141414]/40 rounded-xs text-[11px] font-serif"
                      />
                      <button
                        type="button"
                        disabled={!quickLocName.trim() || isCreatingQuickLoc}
                        onClick={handleQuickCreateLocation}
                        className="px-2 py-1 bg-[#141414] text-[#FFFFFF] rounded-xs text-[11px] font-serif font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isCreatingQuickLoc ? '...' : 'Crear'}
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-serif font-bold text-[#141414] mb-1">
                    Tipo de Dispositivo *
                  </label>
                  <div className="flex items-center space-x-2">
                    <div className="p-1.5 bg-[#EAE9E5] border border-[#141414]/40 rounded-xs shrink-0">
                      {renderDeviceIcon(defaultType, 'w-4 h-4 text-[#141414]')}
                    </div>
                    <select
                      value={defaultType}
                      onChange={(e) => setDefaultType(e.target.value as DeviceType)}
                      className="flex-1 p-1.5 bg-[#FFFFFF] border border-[#141414]/60 rounded-xs text-xs font-serif font-bold text-[#141414]"
                    >
                      <optgroup label="Equipos de Nodo">
                        {nodoDeviceTypes.map(meta => (
                          <option key={meta.type} value={meta.type}>
                            {meta.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Equipos de Zona">
                        {zonaDeviceTypes.map(meta => (
                          <option key={meta.type} value={meta.type}>
                            {meta.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Equipos Generales / Existentes">
                        {generalDeviceTypes.map(meta => (
                          <option key={meta.type} value={meta.type}>
                            {meta.label}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs pt-1 border-t border-[#141414]/10">
                <div>
                  <label className="block text-[11px] font-serif text-[#555555] mb-1">Fabricante</label>
                  <input
                    type="text"
                    value={defaultVendor}
                    onChange={(e) => setDefaultVendor(e.target.value)}
                    placeholder="Mikrotik, Cisco, Genérico..."
                    className="w-full p-1.5 bg-[#FFFFFF] border border-[#141414]/40 rounded-xs text-xs font-serif text-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-serif text-[#555555] mb-1">Sub-ubicación / Sector</label>
                  <input
                    type="text"
                    value={defaultLocation}
                    onChange={(e) => setDefaultLocation(e.target.value)}
                    placeholder="Datacenter, Torre 1..."
                    className="w-full p-1.5 bg-[#FFFFFF] border border-[#141414]/40 rounded-xs text-xs font-serif text-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-serif text-[#555555] mb-1">Prefijo de Nombre</label>
                  <input
                    type="text"
                    value={namePrefix}
                    onChange={(e) => setNamePrefix(e.target.value)}
                    placeholder="Ej: SW, NODO, EQUIPO..."
                    className="w-full p-1.5 bg-[#FFFFFF] border border-[#141414]/40 rounded-xs text-xs font-serif text-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-serif text-[#555555] mb-1">Versión SNMP</label>
                  <select
                    value={defaultSnmpVersion}
                    onChange={(e) => setDefaultSnmpVersion(e.target.value as 'v2c' | 'v3')}
                    className="w-full p-1.5 bg-[#FFFFFF] border border-[#141414]/40 rounded-xs text-xs font-serif text-[#141414]"
                  >
                    <option value="v2c">SNMP v2c (Estándar)</option>
                    <option value="v3">SNMP v3 (Cifrado)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Live Table Preview of Parsed Entries */}
            {parsedEntries.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-serif">
                  <span className="font-bold text-[#141414]">
                    Previsualización del Lote ({parsedEntries.length} equipos analizados)
                  </span>
                  <span className="text-[11px] text-[#555555]">
                    Destino: <strong>{selectedLocationObj.groupType === 'zona' ? 'Zona' : 'Nodo'} {selectedLocationObj.name}</strong> • {getDeviceTypeLabel(defaultType)}
                  </span>
                </div>

                <div className="border border-[#141414]/20 rounded-xs max-h-44 overflow-auto bg-[#FFFFFF]">
                  <table className="w-full min-w-[840px] text-left text-xs border-collapse">
                    <thead className="bg-[#EAE9E5] text-[#141414] font-serif font-bold text-[11px] sticky top-0 border-b border-[#141414]/20">
                      <tr>
                        <th className="p-1.5 pl-2.5">Estado</th>
                        <th className="p-1.5">Dirección IP / Host</th>
                        <th className="p-1.5">Nombre Asignado</th>
                        <th className="p-1.5">Nodo / Zona</th>
                        <th className="p-1.5">Tipo</th>
                        <th className="p-1.5">MAC</th>
                        <th className="p-1.5">Fabricante</th>
                        <th className="p-1.5">Sub-ubicación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#141414]/10 font-mono text-[11px]">
                      {parsedEntries.map((entry) => (
                        <tr
                          key={entry.id}
                          className={
                            entry.isDuplicate
                              ? 'bg-[#FEF9C3]/40 text-[#713F12]'
                              : !entry.isValid
                              ? 'bg-[#FEE2E2]/50 text-[#991B1B]'
                              : 'hover:bg-[#F6F5F2]'
                          }
                        >
                          <td className="p-1.5 pl-2.5 whitespace-nowrap">
                            {entry.isDuplicate ? (
                              <span className="px-1.5 py-0.5 bg-[#FEF3C7] text-[#8C5302] border border-[#F59E0B]/30 rounded-xs text-[10px] font-sans font-bold">
                                Duplicado
                              </span>
                            ) : !entry.isValid ? (
                              <span className="px-1.5 py-0.5 bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]/30 rounded-xs text-[10px] font-sans font-bold">
                                Inválido
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]/30 rounded-xs text-[10px] font-sans font-bold">
                                Listo
                              </span>
                            )}
                          </td>
                          <td className="p-1.5 font-bold text-[#141414]">{entry.ipAddress}</td>
                          <td className="p-1.5 font-sans truncate max-w-[200px]" title={entry.name}>
                            {entry.name}
                          </td>
                          <td className="p-1.5 font-sans text-[10px] whitespace-nowrap">
                            <span className="px-1.5 py-0.5 bg-[#EAE9E5] text-[#141414] border border-[#141414]/20 rounded-xs font-bold">
                              {entry.locationGroup === 'zona' ? 'Zona' : 'Nodo'}: {entry.locationName}
                            </span>
                          </td>
                          <td className="p-1.5 text-[10px] font-sans text-[#141414] whitespace-nowrap">
                            <span className="inline-flex items-center space-x-1 font-bold">
                              {renderDeviceIcon(entry.type, 'w-3 h-3 text-[#141414]')}
                              <span>{getDeviceTypeLabel(entry.type)}</span>
                            </span>
                          </td>
                          <td className="p-1.5 font-mono text-[10px] text-[#141414] whitespace-nowrap">
                            {entry.macAddress || '—'}
                          </td>
                          <td className="p-1.5 font-sans text-[#555555]">{entry.vendor}</td>
                          <td className="p-1.5 font-sans text-[#555555]">{entry.location}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Import Error Banner */}
        {!importResult && importError && (
          <div className="p-2.5 bg-[#FDE8E8] border border-[#9B1C1C]/40 rounded-xs text-xs text-[#9B1C1C] flex items-center space-x-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="font-serif">{importError}</span>
          </div>
        )}

        {/* Footer Actions */}
        {!importResult && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#141414]/20 shrink-0">
            <div className="text-[11px] font-serif text-[#555555] flex items-center space-x-1">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>
                {validEntriesToImport.length > 0
                  ? `Se importarán ${validEntriesToImport.length} dispositivos nuevos al inventario.`
                  : 'Ingresa al menos una IP válida para habilitar la importación.'}
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 bg-[#FFFFFF] hover:bg-[#EAE9E5] text-[#141414] border border-[#141414] rounded-sm text-xs font-serif transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleExecuteImport}
                disabled={validEntriesToImport.length === 0 || isImporting}
                className="px-4 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm text-xs flex items-center space-x-1.5 border border-[#141414] transition-all cursor-pointer disabled:opacity-50 shadow-xs"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Importando Lote...</span>
                  </>
                ) : (
                  <>
                    <ListPlus className="w-3.5 h-3.5" />
                    <span>Importar {validEntriesToImport.length} Dispositivos</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
