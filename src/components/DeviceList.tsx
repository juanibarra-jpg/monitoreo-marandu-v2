import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Server,
  Network,
  Router,
  PhoneCall,
  Printer,
  BatteryCharging,
  Search,
  Check,
  Copy,
  Plus,
  Trash2,
  Activity,
  Zap,
  Wifi,
  Radio,
  X,
  RotateCw,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  FileText,
  SlidersHorizontal,
  Filter,
  Sparkles,
  Layers,
  ArrowUpDown,
  ListPlus,
  Moon,
  Clock,
  Sunrise,
  Wrench,
  ShieldCheck,
  Sliders,
  ChevronDown,
  ChevronRight,
  Cloud,
  Building2,
  MapPin,
  ArrowRightLeft
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import {
  NetworkDevice,
  DeviceType,
  DeviceStatus,
  LocationGroupType,
  RealPingResult,
  RealPortResult,
  AvailabilityProfile
} from '../types';
import { BulkImportModal, HOSTED_GROUP_RULES } from './BulkImportModal';
import {
  DEVICE_TYPE_CATALOG,
  getDeviceLocationMeta,
  getDeviceTypeLabel,
  isRouterDevice as checkIsRouterDevice,
  isSwitchDevice as checkIsSwitchDevice,
  isDeviceFailing,
  renderDeviceIcon
} from '../utils/deviceMeta';

export type ExtendedDeviceCategory = 'all' | DeviceType;

export const isRouterDevice = checkIsRouterDevice;
export const isSwitchDevice = checkIsSwitchDevice;

export function isPrivateIpAddress(ip: string): boolean {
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

interface ParsedQuery {
  explicitType: ExtendedDeviceCategory | null;
  explicitStatus: DeviceStatus | null;
  explicitVendor: string | null;
  explicitIp: string | null;
  explicitLocation: string | null;
  terms: string[];
}

function parseSmartQuery(query: string): ParsedQuery {
  const q = query.trim().toLowerCase();
  if (!q) {
    return {
      explicitType: null,
      explicitStatus: null,
      explicitVendor: null,
      explicitIp: null,
      explicitLocation: null,
      terms: []
    };
  }

  const rawTokens = q.split(/\s+/).filter(Boolean);
  let explicitType: ExtendedDeviceCategory | null = null;
  let explicitStatus: 'online' | 'offline' | 'warning' | 'critical' | 'maintenance' | 'modo_descanso' | null = null;
  let explicitVendor: string | null = null;
  let explicitIp: string | null = null;
  let explicitLocation: string | null = null;
  const terms: string[] = [];

  for (const token of rawTokens) {
    if (token.startsWith('type:') || token.startsWith('tipo:')) {
      const val = token.split(':')[1] || '';
      if (val.includes('switch_router')) explicitType = 'switch_router';
      else if (val.includes('switch')) explicitType = 'switch';
      else if (val.includes('router') || val.includes('rt')) explicitType = 'router';
      else if (val.includes('gen') || val.includes('electr')) explicitType = 'generator';
      else if (val.includes('bank') || val.includes('banco') || val.includes('bat')) explicitType = 'battery_bank';
      else if (val === 'ap' || val.includes('wifi') || val.includes('access_point')) explicitType = 'access_point';
      else if (val.includes('acceso') || val.includes('access_control') || val.includes('ctrl')) explicitType = 'access_control';
      else if (val.includes('radio') || val.includes('enlace') || val.includes('ptp')) explicitType = 'radio_link';
      else if (val === 'ont') explicitType = 'ont';
      else if (val.includes('ups') || val.includes('sai')) explicitType = 'ups';
      else if (val.includes('serv') || val.includes('pc')) explicitType = 'server_pc';
      else if (val.includes('phone') || val.includes('tel') || val.includes('voip')) explicitType = 'ip_phone';
      else if (val.includes('print') || val.includes('imp')) explicitType = 'printer';
      else if (val.includes('onu') || val.includes('gpon') || val.includes('fibra')) explicitType = 'onu';
    } else if (token.startsWith('status:') || token.startsWith('estado:')) {
      const val = token.split(':')[1] || '';
      if (val.includes('mant') || val.includes('maint')) explicitStatus = 'maintenance';
      else if (val.includes('desc') || val.includes('sleep')) explicitStatus = 'modo_descanso';
      else if (val.includes('on')) explicitStatus = 'online';
      else if (val.includes('off') || val.includes('caid') || val.includes('down')) explicitStatus = 'offline';
      else if (val.includes('warn') || val.includes('alert') || val.includes('deg')) explicitStatus = 'warning';
      else if (val.includes('crit')) explicitStatus = 'critical';
    } else if (token.startsWith('vendor:') || token.startsWith('marca:')) {
      explicitVendor = token.split(':')[1] || '';
    } else if (token.startsWith('ip:')) {
      explicitIp = token.split(':')[1] || '';
    } else if (token.startsWith('loc:') || token.startsWith('ubicacion:') || token.startsWith('nodo:') || token.startsWith('zona:')) {
      explicitLocation = token.split(':')[1] || '';
    } else {
      terms.push(token);
    }
  }

  return {
    explicitType,
    explicitStatus,
    explicitVendor,
    explicitIp,
    explicitLocation,
    terms
  };
}

export const DeviceList: React.FC = () => {
  const {
    devices,
    locations,
    filterType,
    setFilterType,
    filterStatus,
    setFilterStatus,
    filterLocationGroup,
    setFilterLocationGroup,
    filterLocationId,
    setFilterLocationId,
    createLocation,
    assignDevicesToLocation,
    searchQuery,
    setSearchQuery,
    setSelectedDevice,
    addRealDevice,
    deleteRealDevice,
    testRealPing,
    testRealPorts,
    openAuditReport,
    openQuickDiagnostic,
    bulkProbeProgress
  } = useNetwork();

  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');
  const [sortBy, setSortBy] = useState<'name' | 'ip' | 'latency' | 'status'>('name');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Quick Create Location (Nodo / Zona) Form State
  const [showNewLocationForm, setShowNewLocationForm] = useState<boolean>(false);
  const [newLocName, setNewLocName] = useState<string>('');
  const [newLocGroup, setNewLocGroup] = useState<LocationGroupType>('nodo');
  const [newLocDesc, setNewLocDesc] = useState<string>('');
  const [isCreatingLoc, setIsCreatingLoc] = useState<boolean>(false);

  // Batch Reassign filtered devices to a Nodo/Zona
  const [reassignTargetId, setReassignTargetId] = useState<string>('loc-edificio-central');
  const [isReassigning, setIsReassigning] = useState<boolean>(false);

  // Add Device Modal State
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState<boolean>(false);
  const [newDeviceIp, setNewDeviceIp] = useState<string>('');
  const [newDeviceName, setNewDeviceName] = useState<string>('');
  const [newDeviceType, setNewDeviceType] = useState<DeviceType>('router');
  const [newDeviceLocationId, setNewDeviceLocationId] = useState<string>('loc-edificio-central');
  const [newDeviceProfile, setNewDeviceProfile] = useState<AvailabilityProfile>('always_active_24_7');
  const [newDeviceVendor, setNewDeviceVendor] = useState<string>('Mikrotik');
  const [newDeviceLocation, setNewDeviceLocation] = useState<string>('');
  const [newDeviceRack, setNewDeviceRack] = useState<string>('Rack 1');
  const [newDeviceSnmp, setNewDeviceSnmp] = useState<string>('public');

  // Probe testing state inside Add Modal
  const [isTestingPing, setIsTestingPing] = useState<boolean>(false);
  const [pingTestResult, setPingTestResult] = useState<RealPingResult | null>(null);
  const [isTestingPorts, setIsTestingPorts] = useState<boolean>(false);
  const [portTestResults, setPortTestResults] = useState<RealPortResult[] | null>(null);
  const [isSavingDevice, setIsSavingDevice] = useState<boolean>(false);

  const handleCopyIp = (ip: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(ip);
    setCopiedIp(ip);
    setTimeout(() => setCopiedIp(null), 2000);
  };

  const handleRunPingTest = async () => {
    if (!newDeviceIp.trim()) return;
    setIsTestingPing(true);
    setPingTestResult(null);
    try {
      const result = await testRealPing(newDeviceIp.trim(), 3);
      setPingTestResult(result);
    } catch (err) {
      console.error('Ping test error:', err);
    } finally {
      setIsTestingPing(false);
    }
  };

  const handleRunPortTest = async () => {
    if (!newDeviceIp.trim()) return;
    setIsTestingPorts(true);
    setPortTestResults(null);
    try {
      const ports = [22, 80, 443, 8291, 5060, 9100];
      const results = await testRealPorts(newDeviceIp.trim(), ports);
      setPortTestResults(results);
    } catch (err) {
      console.error('Port test error:', err);
    } finally {
      setIsTestingPorts(false);
    }
  };

  const handleSaveNewDevice = async () => {
    if (!newDeviceIp.trim()) return;
    setIsSavingDevice(true);
    try {
      const targetLoc = locations.find(l => l.id === newDeviceLocationId) || locations[0];
      await addRealDevice({
        name: newDeviceName.trim() || `Equipo ${newDeviceIp.trim()}`,
        ipAddress: newDeviceIp.trim(),
        hostname: `${newDeviceName.trim().toLowerCase().replace(/\s+/g, '-') || 'host'}.lan`,
        type: newDeviceType,
        vendor: newDeviceVendor.trim() || 'Dispositivo de Red',
        model: 'Hardware Físico / VM',
        location: newDeviceLocation.trim() || targetLoc?.name || 'Edificio Central',
        locationId: targetLoc?.id || 'loc-edificio-central',
        locationGroup: targetLoc?.groupType || 'nodo',
        locationName: targetLoc?.name || 'Edificio Central',
        rackPosition: newDeviceRack.trim() || 'Rack 1',
        snmpVersion: 'v2c',
        availabilityProfile: newDeviceProfile,
        sleepScheduleEnabled: newDeviceProfile === 'scheduled_sleep'
      });
      setShowAddModal(false);
      setNewDeviceIp('');
      setNewDeviceName('');
      setNewDeviceLocation('');
      setPingTestResult(null);
      setPortTestResults(null);
    } catch (err) {
      console.error('Failed to save device:', err);
    } finally {
      setIsSavingDevice(false);
    }
  };

  const handleOpenAddModal = () => {
    if (filterLocationId !== 'all') {
      setNewDeviceLocationId(filterLocationId);
      const loc = locations.find(l => l.id === filterLocationId);
      if (loc?.groupType === 'zona' && !['radio_link', 'ont'].includes(newDeviceType)) {
        setNewDeviceType('radio_link');
      } else if (loc?.groupType === 'nodo' && ['radio_link', 'ont'].includes(newDeviceType)) {
        setNewDeviceType('router');
      }
    }
    setShowAddModal(true);
  };

  const handleCreateLocationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocName.trim() || isCreatingLoc) return;
    setIsCreatingLoc(true);
    try {
      const created = await createLocation({
        name: newLocName.trim(),
        groupType: newLocGroup,
        description: newLocDesc.trim() || undefined
      });
      if (created) {
        setFilterLocationGroup(created.groupType);
        setFilterLocationId(created.id);
        setNewLocName('');
        setNewLocDesc('');
        setShowNewLocationForm(false);
      }
    } finally {
      setIsCreatingLoc(false);
    }
  };

  const handleDeleteDevice = async (id: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm(`¿Eliminar ${name} del monitoreo activo?`)) {
      await deleteRealDevice(id);
    }
  };

  // Smart category state (supports all Nodo, Zona, and legacy device types)
  const [extendedFilterType, setExtendedFilterType] = useState<ExtendedDeviceCategory>(() => {
    return filterType || 'all';
  });

  // Sync with context filterType if modified externally
  useEffect(() => {
    setExtendedFilterType(filterType || 'all');
  }, [filterType]);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut: Press "/" to focus search, "Escape" to clear
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        const tagName = (document.activeElement?.tagName || '').toLowerCase();
        if (tagName !== 'input' && tagName !== 'textarea' && tagName !== 'select') {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        if (searchQuery) {
          setSearchQuery('');
        } else {
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchQuery, setSearchQuery]);

  // Dynamic counts for all locations, categories, and statuses based on live devices
  const counts = useMemo(() => {
    const byCategory = {} as Record<ExtendedDeviceCategory, number>;
    byCategory.all = devices.length;
    DEVICE_TYPE_CATALOG.forEach(item => {
      if (item.type === 'switch') {
        byCategory.switch = devices.filter(isSwitchDevice).length;
      } else if (item.type === 'router') {
        byCategory.router = devices.filter(isRouterDevice).length;
      } else {
        byCategory[item.type] = devices.filter(d => d.type === item.type).length;
      }
    });

    const locationFiltered = devices.filter(dev => {
      const locMeta = getDeviceLocationMeta(dev, locations);
      if (filterLocationGroup !== 'all' && locMeta.groupType !== filterLocationGroup) return false;
      if (filterLocationId !== 'all' && locMeta.id !== filterLocationId) return false;
      return true;
    });

    return {
      byLocationGroup: {
        all: devices.length,
        nodo: devices.filter(d => getDeviceLocationMeta(d, locations).groupType === 'nodo').length,
        zona: devices.filter(d => getDeviceLocationMeta(d, locations).groupType === 'zona').length
      },
      byCategory,
      byStatus: {
        all: locationFiltered.length,
        online: locationFiltered.filter(d => d.status === 'online').length,
        offline: locationFiltered.filter(d => d.status === 'offline' || d.status === 'critical').length,
        warning: locationFiltered.filter(d => d.status === 'warning').length,
        modo_descanso: locationFiltered.filter(d => d.status === 'modo_descanso').length,
        descanso_probable: locationFiltered.filter(d => d.status === 'descanso_probable').length,
        esperando_encendido: locationFiltered.filter(d => d.status === 'esperando_encendido').length,
      }
    };
  }, [devices, locations, filterLocationGroup, filterLocationId]);

  const parsedQuery = useMemo(() => parseSmartQuery(searchQuery), [searchQuery]);

  // Intelligent filter system combining Nodos/Zonas, categories, statuses, and multi-term queries
  const filteredDevices = useMemo(() => {
    return devices.filter(dev => {
      const locMeta = getDeviceLocationMeta(dev, locations);

      // 0. Nodos y Zonas Filter
      if (filterLocationGroup !== 'all' && locMeta.groupType !== filterLocationGroup) {
        return false;
      }
      if (filterLocationId !== 'all' && locMeta.id !== filterLocationId) {
        return false;
      }

      // 1. Category Filter (explicit from search or selected pill)
      const targetCategory: ExtendedDeviceCategory =
        parsedQuery.explicitType ||
        (extendedFilterType !== 'all' ? extendedFilterType : (filterType !== 'all' ? filterType : 'all'));

      if (targetCategory === 'switch') {
        if (!isSwitchDevice(dev)) return false;
      } else if (targetCategory === 'router') {
        if (!isRouterDevice(dev)) return false;
      } else if (targetCategory !== 'all') {
        if (dev.type !== targetCategory) return false;
      }

      // 2. Status Filter (explicit from search or selected pill)
      const targetStatus = parsedQuery.explicitStatus || filterStatus;
      if (targetStatus === 'online') {
        if (dev.status !== 'online') return false;
      } else if (targetStatus === 'offline') {
        if (dev.status !== 'offline' && dev.status !== 'critical') return false;
      } else if (targetStatus === 'warning') {
        if (dev.status !== 'warning') return false;
      } else if (targetStatus === 'critical') {
        if (dev.status !== 'critical') return false;
      } else if (targetStatus !== 'all') {
        if (dev.status !== targetStatus) return false;
      }

      // 3. Explicit prefix qualifiers
      if (parsedQuery.explicitVendor && !dev.vendor.toLowerCase().includes(parsedQuery.explicitVendor)) {
        return false;
      }
      if (parsedQuery.explicitIp && !dev.ipAddress.toLowerCase().includes(parsedQuery.explicitIp)) {
        return false;
      }
      if (
        parsedQuery.explicitLocation &&
        !dev.location.toLowerCase().includes(parsedQuery.explicitLocation) &&
        !locMeta.name.toLowerCase().includes(parsedQuery.explicitLocation)
      ) {
        return false;
      }

      // 4. Natural search query terms (must match all terms)
      if (parsedQuery.terms.length > 0) {
        for (const term of parsedQuery.terms) {
          const isTermSwitch = term === 'switch' || term === 'switches' || term === 'sw';
          const isTermRouter = term === 'router' || term === 'routers' || term === 'rtr' || term === 'gateway';
          const isTermGenerator = term === 'electrogeno' || term === 'electrógeno' || term === 'generador';
          const isTermBattery = term === 'bateria' || term === 'batería' || term === 'baterias' || term === 'baterías';
          const isTermAp = term === 'ap' || term === 'wifi';
          const isTermAccess = term === 'acceso' || term === 'biometria';
          const isTermRadio = term === 'radioenlace' || term === 'ptp' || term === 'ptmp';
          const isTermOnt = term === 'ont';
          const isTermUps = term === 'ups' || term === 'sai';
          const isTermServer = term === 'server' || term === 'servidor' || term === 'pc';
          const isTermPhone = term === 'phone' || term === 'telefono' || term === 'teléfono' || term === 'voip';
          const isTermPrinter = term === 'printer' || term === 'impresora';
          const isTermOnu = term === 'onu' || term === 'gpon' || term === 'fibra';

          const isTermOnline = term === 'online' || term === 'enlinea' || term === 'up' || term === 'activo';
          const isTermOffline = term === 'offline' || term === 'caido' || term === 'caído' || term === 'down';
          const isTermWarning = term === 'warning' || term === 'alerta' || term === 'degradado';

          let matched = false;

          if (isTermSwitch && isSwitchDevice(dev)) matched = true;
          else if (isTermRouter && isRouterDevice(dev)) matched = true;
          else if (isTermGenerator && dev.type === 'generator') matched = true;
          else if (isTermBattery && dev.type === 'battery_bank') matched = true;
          else if (isTermAp && dev.type === 'access_point') matched = true;
          else if (isTermAccess && dev.type === 'access_control') matched = true;
          else if (isTermRadio && dev.type === 'radio_link') matched = true;
          else if (isTermOnt && dev.type === 'ont') matched = true;
          else if (isTermUps && dev.type === 'ups') matched = true;
          else if (isTermServer && dev.type === 'server_pc') matched = true;
          else if (isTermPhone && dev.type === 'ip_phone') matched = true;
          else if (isTermPrinter && dev.type === 'printer') matched = true;
          else if (isTermOnu && dev.type === 'onu') matched = true;
          else if (isTermOnline && dev.status === 'online') matched = true;
          else if (isTermOffline && (dev.status === 'offline' || dev.status === 'critical')) matched = true;
          else if (isTermWarning && dev.status === 'warning') matched = true;
          else {
            const matchName = dev.name.toLowerCase().includes(term);
            const matchIp = dev.ipAddress.toLowerCase().includes(term);
            const matchHost = dev.hostname.toLowerCase().includes(term);
            const matchMac = dev.macAddress.toLowerCase().includes(term);
            const matchVendor = dev.vendor.toLowerCase().includes(term);
            const matchModel = dev.model.toLowerCase().includes(term);
            const matchLocation = dev.location.toLowerCase().includes(term);
            const matchLocName = locMeta.name.toLowerCase().includes(term);
            const matchLocGroup = locMeta.groupType.toLowerCase().includes(term);
            const matchTypeLabel = getDeviceTypeLabel(dev).toLowerCase().includes(term);
            const matchRack = (dev.rackPosition || '').toLowerCase().includes(term);
            const matchHostedIn = (dev.hostedIn?.trim() || 'Desconocido').toLowerCase().includes(term);
            const matchSnmp = dev.snmpVersion.toLowerCase().includes(term);

            let matchSpecific = false;
            if (dev.phoneMetrics?.extension?.toLowerCase().includes(term)) matchSpecific = true;
            if (dev.upsMetrics?.lineStatus?.toLowerCase().includes(term)) matchSpecific = true;
            if (dev.printerMetrics?.printerState?.toLowerCase().includes(term)) matchSpecific = true;
            if (dev.serverMetrics?.services?.some(s => s.name.toLowerCase().includes(term))) matchSpecific = true;

            matched =
              matchName ||
              matchIp ||
              matchHost ||
              matchMac ||
              matchVendor ||
              matchModel ||
              matchLocation ||
              matchLocName ||
              matchLocGroup ||
              matchTypeLabel ||
              matchRack ||
              matchHostedIn ||
              matchSnmp ||
              matchSpecific;
          }

          if (!matched) return false;
        }
      }

      return true;
    });
  }, [devices, locations, filterLocationGroup, filterLocationId, extendedFilterType, filterType, filterStatus, parsedQuery]);

  // Sort devices
  const sortedDevices = useMemo(() => {
    return [...filteredDevices].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'ip') return a.ipAddress.localeCompare(b.ipAddress);
      if (sortBy === 'latency') return a.ping.currentLatencyMs - b.ping.currentLatencyMs;
      if (sortBy === 'status') {
        const order: Record<DeviceStatus, number> = {
          critical: 0,
          offline: 1,
          warning: 2,
          esperando_encendido: 3,
          descanso_probable: 4,
          modo_descanso: 5,
          maintenance: 6,
          online: 7
        };
        return order[a.status] - order[b.status];
      }
      return 0;
    });
  }, [filteredDevices, sortBy]);

  // Group devices by hostedIn ("Alojado en") so CSV batches remain cleanly separated
  const groupedDevices = useMemo(() => {
    const groupsMap = new Map<string, NetworkDevice[]>();
    for (const dev of sortedDevices) {
      const groupName = dev.hostedIn?.trim() || 'Desconocido';
      const bucket = groupsMap.get(groupName);
      if (bucket) {
        bucket.push(dev);
      } else {
        groupsMap.set(groupName, [dev]);
      }
    }

    const canonicalOrder = HOSTED_GROUP_RULES.map(rule => rule.group);
    return Array.from(groupsMap.entries())
      .sort(([a], [b]) => {
        if (a === 'Desconocido' && b !== 'Desconocido') return 1;
        if (b === 'Desconocido' && a !== 'Desconocido') return -1;
        const idxA = canonicalOrder.indexOf(a);
        const idxB = canonicalOrder.indexOf(b);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.localeCompare(b, undefined, { sensitivity: 'base' });
      })
      .map(([groupName, items]) => ({
        groupName,
        items,
        onlineCount: items.filter(d => d.status === 'online').length,
        warningCount: items.filter(d => d.status === 'warning').length,
        offlineCount: items.filter(d => d.status === 'offline' || d.status === 'critical').length
      }));
  }, [sortedDevices]);

  const toggleGroupCollapse = (groupName: string) => {
    setCollapsedGroups(prev => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  const areAllGroupsCollapsed =
    groupedDevices.length > 0 && groupedDevices.every(g => Boolean(collapsedGroups[g.groupName]));

  const handleToggleAllGroups = () => {
    if (areAllGroupsCollapsed) {
      setCollapsedGroups({});
    } else {
      const next: Record<string, boolean> = {};
      groupedDevices.forEach(g => {
        next[g.groupName] = true;
      });
      setCollapsedGroups(next);
    }
  };

  const handleSelectCategory = (cat: ExtendedDeviceCategory) => {
    setExtendedFilterType(cat);
    setFilterType(cat);
  };

  const handleSelectStatus = (status: DeviceStatus | 'all') => {
    setFilterStatus(status);
  };

  const handleResetFilters = () => {
    setFilterLocationGroup('all');
    setFilterLocationId('all');
    setExtendedFilterType('all');
    setFilterType('all');
    setFilterStatus('all');
    setSearchQuery('');
    if (searchInputRef.current) {
      searchInputRef.current.value = '';
    }
  };

  const handleReassignFiltered = async () => {
    if (filteredDevices.length === 0 || !reassignTargetId || isReassigning) return;
    setIsReassigning(true);
    try {
      await assignDevicesToLocation(
        filteredDevices.map(d => d.id),
        reassignTargetId
      );
    } finally {
      setIsReassigning(false);
    }
  };

  const getDeviceIcon = (item: NetworkDevice | DeviceType) => {
    return renderDeviceIcon(item, 'w-4 h-4 text-[#141414]');
  };

  const getStatusBadge = (status: DeviceStatus) => {
    switch (status) {
      case 'online':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-[11px] font-mono font-bold bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#0A5C28] mr-1.5"></span>
            ONLINE
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-[11px] font-mono font-bold bg-[#FEF5E7] text-[#8C5302] border border-[#8C5302]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#8C5302] mr-1.5"></span>
            ALERTA
          </span>
        );
      case 'critical':
      case 'offline':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-[11px] font-mono font-bold bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#9B1C1C] mr-1.5"></span>
            {status === 'critical' ? 'ALERTA CRÍTICA' : 'OFFLINE'}
          </span>
        );
      case 'maintenance':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-[11px] font-mono font-bold bg-[#F3F4F6] text-[#374151] border border-[#6B7280]">
            <Wrench className="w-3 h-3 mr-1 text-[#374151]" />
            MANTENIMIENTO
          </span>
        );
      case 'modo_descanso':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-[11px] font-mono font-bold bg-[#EEF2FF] text-[#4338CA] border border-[#6366F1]" title="Modo Descanso Programado / Asueto (Supresión legítima de alertas)">
            <Moon className="w-3 h-3 mr-1 text-[#4338CA]" />
            DESCANSO
          </span>
        );
      case 'descanso_probable':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-[11px] font-mono font-bold bg-[#FAF5FF] text-[#7C3AED] border border-[#A855F7]" title="Descanso Probable (Ventana de transición 13:00 - 14:00 hs)">
            <Clock className="w-3 h-3 mr-1 text-[#7C3AED]" />
            TRANSICIÓN
          </span>
        );
      case 'esperando_encendido':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-[11px] font-mono font-bold bg-[#FFFBEB] text-[#B45309] border border-[#F59E0B]" title="Esperando Encendido (Tolerancia matutina 07:00 a 07:15 hs)">
            <Sunrise className="w-3 h-3 mr-1 text-[#B45309]" />
            INICIANDO
          </span>
        );
    }
  };

  const isAnyFilterActive =
    filterLocationGroup !== 'all' ||
    filterLocationId !== 'all' ||
    extendedFilterType !== 'all' ||
    filterType !== 'all' ||
    filterStatus !== 'all' ||
    searchQuery.trim() !== '' ||
    parsedQuery.explicitType !== null ||
    parsedQuery.explicitStatus !== null;

  // Visual options for Smart Category filter pills (Nodos, Zonas & Generales)
  const categoryOptions: {
    key: ExtendedDeviceCategory;
    label: string;
    group: 'all' | 'nodo' | 'zona' | 'general';
    icon: React.ReactNode;
    count: number;
  }[] = [
    { key: 'all', label: 'Todos', group: 'all', icon: <Layers className="w-3.5 h-3.5" />, count: counts.byCategory.all || 0 },
    ...DEVICE_TYPE_CATALOG
      .filter(meta => meta.group !== 'general' || (counts.byCategory[meta.type] || 0) > 0)
      .map(meta => ({
        key: meta.type as ExtendedDeviceCategory,
        label: meta.shortLabel,
        group: meta.group,
        icon: renderDeviceIcon(meta.type, 'w-3.5 h-3.5'),
        count: counts.byCategory[meta.type] || 0
      }))
  ];

  // Visual options for Smart Status filter pills
  const statusOptions: { key: DeviceStatus | 'all'; label: string; dotClass: string; count: number }[] = [
    { key: 'all', label: 'Todos', dotClass: 'bg-[#555555]', count: counts.byStatus.all },
    { key: 'online', label: 'En Línea / Online', dotClass: 'bg-[#0A5C28]', count: counts.byStatus.online },
    { key: 'offline', label: 'Fuera de Línea / Offline', dotClass: 'bg-[#9B1C1C]', count: counts.byStatus.offline },
    { key: 'warning', label: 'Alerta / Warning', dotClass: 'bg-[#8C5302]', count: counts.byStatus.warning },
    { key: 'modo_descanso', label: 'Modo Descanso', dotClass: 'bg-[#4338CA]', count: counts.byStatus.modo_descanso },
    { key: 'descanso_probable', label: 'Desc. Probable', dotClass: 'bg-[#7C3AED]', count: counts.byStatus.descanso_probable },
    { key: 'esperando_encendido', label: 'Iniciando (07h)', dotClass: 'bg-[#B45309]', count: counts.byStatus.esperando_encendido },
  ];

  const visibleLocationsForGroup = useMemo(() => {
    if (filterLocationGroup === 'all') return locations;
    return locations.filter(l => l.groupType === filterLocationGroup);
  }, [locations, filterLocationGroup]);

  return (
    <div className="space-y-3.5">
      {/* ========================================================================= */}
      {/* 1. BARRA DE BÚSQUEDA INTELIGENTE & CONTROLES DE VISTA */}
      {/* ========================================================================= */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3.5 space-y-3 shadow-none">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Smart Search Input with Shortcut and Clear Button */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#555555]" />
            <input
              ref={searchInputRef}
              id="input-search-devices"
              type="text"
              placeholder="Buscar por Nombre, IP, MAC, Hostname, Alojado en, Ubicación (o type:ups, status:offline)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-16 py-2 bg-[#FFFFFF] border border-[#141414] rounded-sm text-xs text-[#141414] placeholder-[#777777] focus:outline-none focus:ring-1 focus:ring-[#141414] font-mono"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center space-x-1">
              {searchQuery ? (
                <button
                  onClick={() => setSearchQuery('')}
                  className="p-1 text-[#555555] hover:text-[#141414] hover:bg-[#EAE9E5] rounded-xs transition-colors cursor-pointer"
                  title="Limpiar búsqueda (Escape)"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold bg-[#F0EFEA] text-[#777777] border border-[#D0CECA] rounded-xs">
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Action Controls: Sort, View Toggle, PDF, Add Device */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Sort Dropdown */}
            <div className="flex items-center space-x-1.5 border border-[#141414] rounded-sm px-2 py-1.5 bg-[#FFFFFF]">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#555555]" />
              <select
                id="select-sort-by"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent text-[#141414] focus:outline-none cursor-pointer font-serif text-xs pr-1"
              >
                <option value="name">Ordenar: Nombre</option>
                <option value="status">Ordenar: Severidad</option>
                <option value="ip">Ordenar: IP</option>
                <option value="latency">Ordenar: Latencia</option>
              </select>
            </div>

            {/* View Mode Toggle */}
            <div className="flex bg-[#EAE9E5] border border-[#141414] rounded-sm p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1 rounded-sm text-xs font-serif transition-colors ${
                  viewMode === 'grid' ? 'bg-[#141414] text-[#FFFFFF] font-bold' : 'text-[#555555] hover:text-[#141414]'
                }`}
              >
                Tarjetas
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-sm text-xs font-serif transition-colors ${
                  viewMode === 'table' ? 'bg-[#141414] text-[#FFFFFF] font-bold' : 'text-[#555555] hover:text-[#141414]'
                }`}
              >
                Tabla
              </button>
            </div>

            {/* Export PDF Audit Report Button */}
            <button
              onClick={() => openAuditReport(null)}
              className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] font-serif font-bold rounded-sm text-xs flex items-center space-x-1.5 border border-[#141414] transition-all cursor-pointer group"
              title="Exportar auditoría técnica de los equipos mostrados en formato PDF"
            >
              <FileText className="w-3.5 h-3.5 text-[#0284C7] group-hover:text-[#FFFFFF] transition-colors" />
              <span className="hidden sm:inline">Exportar PDF</span>
              <span className="sm:hidden">PDF</span>
            </button>

            {/* Bulk Import Devices Button */}
            <button
              onClick={() => setShowBulkImportModal(true)}
              className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] font-serif font-bold rounded-sm text-xs flex items-center space-x-1.5 border border-[#141414] transition-all cursor-pointer group shadow-xs"
              title="Importar masivamente una lista de direcciones IP separadas por comas o saltos de línea"
            >
              <ListPlus className="w-3.5 h-3.5 text-[#0A5C28] group-hover:text-[#FFFFFF] transition-colors" />
              <span className="hidden sm:inline">Importar Lote (IPs)</span>
              <span className="sm:hidden">Lote IPs</span>
            </button>

            {/* Add Real Device Button */}
            <button
              onClick={handleOpenAddModal}
              className="px-3 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm text-xs flex items-center space-x-1.5 border border-[#141414] transition-all cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Agregar Equipo</span>
            </button>
          </div>
        </div>

        {bulkProbeProgress.active && bulkProbeProgress.total > 0 && (
          <div className="px-3 py-2 bg-[#F0FDF4] border border-[#BBF7D0] rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono text-[#065F46]">
            <div className="flex items-center space-x-2">
              <RotateCw className="w-3.5 h-3.5 animate-spin text-[#007B4F] shrink-0" />
              <span>
                Verificando lote importado (máx. 5 en simultáneo, timeout 3s):{' '}
                <strong>
                  {bulkProbeProgress.completed} / {bulkProbeProgress.total}
                </strong>
              </span>
            </div>
            <div className="w-full sm:w-44 h-1.5 bg-[#DCFCE7] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#007B4F] transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.round((bulkProbeProgress.completed / bulkProbeProgress.total) * 100))}%`
                }}
              />
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 1B. NAVEGACIÓN Y FILTROS PRINCIPALES: NODOS Y ZONAS                      */}
        {/* ========================================================================= */}
        <div className="pt-2.5 border-t border-[#141414]/15 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-serif font-bold text-[#141414] flex items-center space-x-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#141414]" />
                <span>Ubicación (Nodos y Zonas):</span>
              </span>

              <div className="inline-flex bg-[#EAE9E5] border border-[#141414] rounded-sm p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setFilterLocationGroup('all');
                    setFilterLocationId('all');
                  }}
                  className={`px-2.5 py-1 rounded-sm text-xs font-serif transition-colors cursor-pointer ${
                    filterLocationGroup === 'all'
                      ? 'bg-[#141414] text-[#FFFFFF] font-bold'
                      : 'text-[#555555] hover:text-[#141414]'
                  }`}
                >
                  Todos ({counts.byLocationGroup.all})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterLocationGroup('nodo');
                    setFilterLocationId('all');
                  }}
                  className={`px-2.5 py-1 rounded-sm text-xs font-serif transition-colors cursor-pointer flex items-center space-x-1 ${
                    filterLocationGroup === 'nodo'
                      ? 'bg-[#141414] text-[#FFFFFF] font-bold'
                      : 'text-[#555555] hover:text-[#141414]'
                  }`}
                >
                  <Building2 className="w-3 h-3" />
                  <span>Nodos ({counts.byLocationGroup.nodo})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterLocationGroup('zona');
                    setFilterLocationId('all');
                  }}
                  className={`px-2.5 py-1 rounded-sm text-xs font-serif transition-colors cursor-pointer flex items-center space-x-1 ${
                    filterLocationGroup === 'zona'
                      ? 'bg-[#141414] text-[#FFFFFF] font-bold'
                      : 'text-[#555555] hover:text-[#141414]'
                  }`}
                >
                  <MapPin className="w-3 h-3" />
                  <span>Zonas ({counts.byLocationGroup.zona})</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setNewLocGroup(filterLocationGroup === 'zona' ? 'zona' : 'nodo');
                  setShowNewLocationForm(prev => !prev);
                }}
                className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] rounded-sm text-[11px] font-serif font-bold flex items-center space-x-1 transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Nuevo Nodo / Zona</span>
              </button>
            </div>
          </div>

          {showNewLocationForm && (
            <form
              onSubmit={handleCreateLocationSubmit}
              className="bg-[#F6F5F2] border border-[#141414] rounded-sm p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
            >
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-mono uppercase font-bold text-[#555555] mb-1">Grupo</label>
                <select
                  value={newLocGroup}
                  onChange={(e) => setNewLocGroup(e.target.value as LocationGroupType)}
                  className="w-full px-2 py-1.5 bg-[#FFFFFF] border border-[#141414] rounded-xs text-xs font-serif text-[#141414]"
                >
                  <option value="nodo">Nodo</option>
                  <option value="zona">Zona</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[10px] font-mono uppercase font-bold text-[#555555] mb-1">Nombre *</label>
                <input
                  type="text"
                  required
                  value={newLocName}
                  onChange={(e) => setNewLocName(e.target.value)}
                  placeholder={newLocGroup === 'nodo' ? 'Ej: Nodo Sur' : 'Ej: Zona Rural Norte'}
                  className="w-full px-2 py-1.5 bg-[#FFFFFF] border border-[#141414] rounded-xs text-xs text-[#141414]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-mono uppercase font-bold text-[#555555] mb-1">Descripción</label>
                <input
                  type="text"
                  value={newLocDesc}
                  onChange={(e) => setNewLocDesc(e.target.value)}
                  placeholder="Opcional..."
                  className="w-full px-2 py-1.5 bg-[#FFFFFF] border border-[#141414] rounded-xs text-xs text-[#141414]"
                />
              </div>
              <div className="sm:col-span-2 flex items-center space-x-1">
                <button
                  type="submit"
                  disabled={isCreatingLoc || !newLocName.trim()}
                  className="flex-1 px-2 py-1.5 bg-[#141414] text-[#FFFFFF] text-xs font-serif font-bold rounded-xs cursor-pointer disabled:opacity-50"
                >
                  {isCreatingLoc ? '...' : 'Crear'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewLocationForm(false)}
                  className="px-2 py-1.5 bg-[#FFFFFF] border border-[#141414] text-xs text-[#141414] rounded-xs cursor-pointer"
                >
                  X
                </button>
              </div>
            </form>
          )}

          {/* Individual Nodo/Zona pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterLocationId('all')}
              className={`px-2.5 py-1 rounded-sm text-xs font-serif border transition-all cursor-pointer ${
                filterLocationId === 'all'
                  ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] font-bold'
                  : 'bg-[#F9F8F5] hover:bg-[#EAE9E5] text-[#141414] border-[#141414]/30'
              }`}
            >
              Todas las ubicaciones
            </button>
            {visibleLocationsForGroup.map(loc => {
              const locDevs = devices.filter(d => getDeviceLocationMeta(d, locations).id === loc.id);
              const failingCount = locDevs.filter(isDeviceFailing).length;
              const isSelected = filterLocationId === loc.id;
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => {
                    setFilterLocationGroup(loc.groupType);
                    setFilterLocationId(loc.id);
                  }}
                  className={`px-2.5 py-1 rounded-sm text-xs font-serif flex items-center space-x-1.5 border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] font-bold shadow-xs'
                      : failingCount > 0
                      ? 'bg-[#FEF5F5] hover:bg-[#FDE8E8] text-[#9B1C1C] border-[#9B1C1C]/60'
                      : 'bg-[#F9F8F5] hover:bg-[#EAE9E5] text-[#141414] border-[#141414]/30'
                  }`}
                >
                  {loc.groupType === 'nodo' ? (
                    <Building2 className="w-3 h-3 shrink-0" />
                  ) : (
                    <MapPin className="w-3 h-3 shrink-0" />
                  )}
                  <span>{loc.name}</span>
                  <span className="text-[9px] font-mono uppercase opacity-75">
                    ({loc.groupType})
                  </span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-xs font-bold ${
                      isSelected ? 'bg-[#FFFFFF] text-[#141414]' : 'bg-[#E5E4DE] text-[#141414]'
                    }`}
                  >
                    {locDevs.length}
                  </span>
                  {failingCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-[#9B1C1C] shrink-0" title={`${failingCount} equipo(s) con falla`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 2. FILTROS INTELIGENTES: TIPO DE DISPOSITIVO (Nodo / Zona / General)      */}
        {/* ========================================================================= */}
        <div className="pt-2 border-t border-[#141414]/15 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <div className="flex items-center space-x-2 text-xs text-[#141414] font-serif font-bold">
              <Filter className="w-3.5 h-3.5 text-[#141414]" />
              <span>Tipo de Dispositivo:</span>
            </div>
            {parsedQuery.explicitType && (
              <span className="text-[11px] font-mono text-[#0284C7] bg-[#E0F2FE] px-2 py-0.5 rounded-xs font-bold border border-[#BAE6FD]">
                Filtro automático aplicado desde búsqueda: <strong className="uppercase">{parsedQuery.explicitType}</strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {categoryOptions.map(cat => {
              const isSelected =
                (parsedQuery.explicitType ? parsedQuery.explicitType === cat.key : extendedFilterType === cat.key) ||
                (cat.key === 'all' && extendedFilterType === 'all' && !parsedQuery.explicitType && filterType === 'all');

              return (
                <button
                  key={cat.key}
                  onClick={() => handleSelectCategory(cat.key)}
                  className={`px-2.5 py-1.5 rounded-sm text-xs font-serif flex items-center space-x-1.5 border transition-all cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] font-bold shadow-xs'
                      : 'bg-[#F9F8F5] hover:bg-[#EAE9E5] text-[#141414] border-[#141414]/30'
                  }`}
                >
                  <span className={isSelected ? 'text-[#38BDF8]' : 'text-[#555555]'}>{cat.icon}</span>
                  <span>{cat.label}</span>
                  <span
                    className={`ml-1 text-[10px] font-mono px-1.5 py-0.2 rounded-xs font-bold ${
                      isSelected ? 'bg-[#FFFFFF] text-[#141414]' : 'bg-[#E5E4DE] text-[#555555]'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* ========================================================================= */}
          {/* 3. FILTROS INTELIGENTES: ESTADO OPERATIVO (Online / Offline / Warning) */}
          {/* ========================================================================= */}
          <div className="pt-2 border-t border-[#141414]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <div className="flex items-center space-x-2 text-xs text-[#141414] font-serif font-bold">
              <Activity className="w-3.5 h-3.5 text-[#141414]" />
              <span>Estado Operativo:</span>
            </div>
            {parsedQuery.explicitStatus && (
              <span className="text-[11px] font-mono text-[#9B1C1C] bg-[#FDE8E8] px-2 py-0.5 rounded-xs font-bold border border-[#F8B4B4]">
                Filtro automático aplicado desde búsqueda: <strong className="uppercase">{parsedQuery.explicitStatus}</strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {statusOptions.map(st => {
              const isSelected = parsedQuery.explicitStatus ? parsedQuery.explicitStatus === st.key : filterStatus === st.key;

              return (
                <button
                  key={st.key}
                  onClick={() => handleSelectStatus(st.key)}
                  className={`px-2.5 py-1.5 rounded-sm text-xs font-serif flex items-center space-x-1.5 border transition-all cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] font-bold shadow-xs'
                      : 'bg-[#F9F8F5] hover:bg-[#EAE9E5] text-[#141414] border-[#141414]/30'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${st.dotClass}`}></span>
                  <span>{st.label}</span>
                  <span
                    className={`ml-1 text-[10px] font-mono px-1.5 py-0.2 rounded-xs font-bold ${
                      isSelected ? 'bg-[#FFFFFF] text-[#141414]' : 'bg-[#E5E4DE] text-[#555555]'
                    }`}
                  >
                    {st.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* ========================================================================= */}
          {/* 4. FILTROS ACTIVOS & ATAJOS RÁPIDOS DE NOC */}
          {/* ========================================================================= */}
          {isAnyFilterActive && (
            <div className="pt-2 border-t border-[#141414]/15 flex flex-wrap items-center justify-between gap-2 bg-[#F6F5F2] p-2 rounded-sm">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-serif font-bold text-[#555555] text-[11px]">Filtros Activos:</span>

                {filterLocationGroup !== 'all' && (
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-[#FFFFFF] border border-[#141414] rounded-xs text-[11px] font-mono font-bold text-[#141414]">
                    <span>Grupo: {filterLocationGroup === 'nodo' ? 'Nodos' : 'Zonas'}</span>
                    <button
                      onClick={() => {
                        setFilterLocationGroup('all');
                        setFilterLocationId('all');
                      }}
                      className="hover:text-[#9B1C1C] cursor-pointer ml-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {filterLocationId !== 'all' && (
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-[#FFFFFF] border border-[#141414] rounded-xs text-[11px] font-mono font-bold text-[#141414]">
                    <span>Sitio: {locations.find(l => l.id === filterLocationId)?.name || filterLocationId}</span>
                    <button
                      onClick={() => setFilterLocationId('all')}
                      className="hover:text-[#9B1C1C] cursor-pointer ml-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {/* Active Category Tag */}
                {extendedFilterType !== 'all' && (
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-[#FFFFFF] border border-[#141414] rounded-xs text-[11px] font-mono font-bold text-[#141414]">
                    <span>Tipo: {categoryOptions.find(c => c.key === extendedFilterType)?.label}</span>
                    <button
                      onClick={() => handleSelectCategory('all')}
                      className="hover:text-[#9B1C1C] cursor-pointer ml-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {/* Active Status Tag */}
                {filterStatus !== 'all' && (
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-[#FFFFFF] border border-[#141414] rounded-xs text-[11px] font-mono font-bold text-[#141414]">
                    <span>Estado: {statusOptions.find(s => s.key === filterStatus)?.label}</span>
                    <button
                      onClick={() => handleSelectStatus('all')}
                      className="hover:text-[#9B1C1C] cursor-pointer ml-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {/* Active Search Text Tag */}
                {searchQuery.trim() !== '' && (
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-[#FFFFFF] border border-[#141414] rounded-xs text-[11px] font-mono font-bold text-[#141414]">
                    <span>Búsqueda: &quot;{searchQuery.trim()}&quot;</span>
                    <button
                      onClick={() => setSearchQuery('')}
                      className="hover:text-[#9B1C1C] cursor-pointer ml-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>

              {/* Reset All Button */}
              <button
                onClick={handleResetFilters}
                className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#9B1C1C] border border-[#9B1C1C] rounded-xs text-xs font-serif font-bold flex items-center space-x-1 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restablecer Filtros</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Counter summary & Quick NOC presets + Reassign control */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs text-[#555555] px-1 font-serif">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            Mostrando <strong className="text-[#141414] font-mono">{sortedDevices.length}</strong> de <span className="font-mono">{devices.length}</span> dispositivos
          </span>
          <span className="text-[#888888] hidden sm:inline">•</span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
            <span className="text-[#0A5C28] font-bold">🟢 {counts.byStatus.online} Online</span>
            <span className="text-[#8C5302] font-bold">🟡 {counts.byStatus.warning} Alerta</span>
            <span className="text-[#9B1C1C] font-bold">🔴 {counts.byStatus.offline} Offline</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {sortedDevices.length > 0 && locations.length > 0 && (
            <div className="flex items-center space-x-1 bg-[#FFFFFF] border border-[#141414]/40 rounded-xs px-1.5 py-0.5">
              <ArrowRightLeft className="w-3 h-3 text-[#555555]" />
              <select
                value={reassignTargetId}
                onChange={(e) => setReassignTargetId(e.target.value)}
                className="bg-transparent text-[11px] font-serif text-[#141414] focus:outline-none cursor-pointer"
                title="Seleccionar Nodo o Zona destino para mover los equipos mostrados"
              >
                {locations.map(l => (
                  <option key={l.id} value={l.id}>
                    {l.groupType === 'nodo' ? 'Nodo' : 'Zona'}: {l.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isReassigning}
                onClick={handleReassignFiltered}
                className="px-2 py-0.5 bg-[#141414] hover:bg-[#333333] text-[#FFFFFF] rounded-xs font-mono text-[10px] font-bold cursor-pointer disabled:opacity-50"
              >
                {isReassigning ? 'Moviendo...' : `Asignar (${sortedDevices.length})`}
              </button>
            </div>
          )}

          <button
            onClick={() => {
              setFilterStatus('offline');
              setExtendedFilterType('all');
            }}
            className="px-2 py-0.5 bg-[#FFFFFF] hover:bg-[#FDE8E8] text-[#9B1C1C] border border-[#F8B4B4] rounded-xs font-mono font-bold cursor-pointer transition-colors"
          >
            🔴 Ver Caídos
          </button>
          <button
            onClick={() => {
              handleSelectCategory('router');
              setFilterStatus('all');
            }}
            className="px-2 py-0.5 bg-[#FFFFFF] hover:bg-[#E0F2FE] text-[#0284C7] border border-[#BAE6FD] rounded-xs font-mono font-bold cursor-pointer transition-colors"
          >
            🌐 Routers
          </button>
        </div>
      </div>

      {/* Empty State with Diagnostic Feedback */}
      {sortedDevices.length === 0 && (
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#F6F5F2] border border-[#141414]/20 flex items-center justify-center mx-auto text-[#555555]">
            <Search className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-serif font-bold text-[#141414]">No se encontraron dispositivos coincidentes</h3>
            <p className="text-xs text-[#555555] mt-1 max-w-md mx-auto font-serif">
              Ningún equipo coincide con los criterios de búsqueda y filtros seleccionados.
            </p>
          </div>

          <div className="bg-[#F9F8F5] p-3 rounded-sm border border-[#141414]/20 max-w-md mx-auto text-left text-xs font-mono space-y-1">
            <div className="text-[11px] font-bold text-[#141414] uppercase tracking-wider font-serif">Filtros aplicados:</div>
            {searchQuery && <div>• Búsqueda de texto: <strong className="text-[#141414]">"{searchQuery}"</strong></div>}
            {extendedFilterType !== 'all' && <div>• Categoría: <strong className="text-[#141414]">{extendedFilterType}</strong></div>}
            {filterStatus !== 'all' && <div>• Estado: <strong className="text-[#141414]">{filterStatus}</strong></div>}
          </div>

          <div className="flex items-center justify-center space-x-2 pt-2">
            <button
              onClick={handleResetFilters}
              className="px-4 py-2 bg-[#141414] text-[#FFFFFF] rounded-sm text-xs font-serif font-bold flex items-center space-x-2 hover:bg-[#2b2b2b] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restablecer Todos los Filtros</span>
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 bg-[#FFFFFF] text-[#141414] border border-[#141414] rounded-sm text-xs font-serif font-bold hover:bg-[#F0EFEA] transition-colors cursor-pointer"
            >
              + Registrar Nuevo Equipo
            </button>
          </div>
        </div>
      )}

      {/* Group Controls Summary Bar */}
      {sortedDevices.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-serif">
            <span className="font-bold text-[#141414] flex items-center space-x-1.5">
              <Cloud className="w-3.5 h-3.5 text-[#555555]" />
              <span>Grupos de Alojamiento ({groupedDevices.length}):</span>
            </span>
            <span className="text-[11px] text-[#555555] font-mono">
              {sortedDevices.length} dispositivo{sortedDevices.length !== 1 ? 's' : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleAllGroups}
            className="px-2.5 py-1 bg-[#F6F5F2] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414]/40 rounded-xs text-[11px] font-serif font-bold flex items-center space-x-1 transition-colors cursor-pointer"
          >
            {areAllGroupsCollapsed ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Expandir todos</span>
              </>
            ) : (
              <>
                <ChevronRight className="w-3.5 h-3.5" />
                <span>Contraer todos</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Grid View (Grouped & Collapsible) */}
      {viewMode === 'grid' && sortedDevices.length > 0 && (
        <div className="space-y-3">
          {groupedDevices.map(({ groupName, items, onlineCount, warningCount, offlineCount }) => {
            const isCollapsed = Boolean(collapsedGroups[groupName]);
            const isUnknownGroup = groupName === 'Desconocido';

            return (
              <div key={groupName} className="bg-[#FFFFFF] border border-[#141414] rounded-sm overflow-hidden">
                {/* Collapsible Group Header */}
                <button
                  type="button"
                  onClick={() => toggleGroupCollapse(groupName)}
                  aria-expanded={!isCollapsed}
                  className="w-full px-3.5 py-2.5 bg-[#EAE9E5] hover:bg-[#DFDDD8] border-b border-[#141414]/20 flex flex-wrap items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-[#141414] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#141414] shrink-0" />
                    )}
                    {isUnknownGroup ? (
                      <Server className="w-4 h-4 text-[#555555] shrink-0" />
                    ) : (
                      <Cloud className="w-4 h-4 text-[#141414] shrink-0" />
                    )}
                    <span className="font-serif font-bold text-sm text-[#141414] truncate">
                      {groupName}
                    </span>
                    <span className="px-2 py-0.5 bg-[#FFFFFF] border border-[#141414]/30 rounded-xs font-mono text-[10px] font-bold text-[#141414] shrink-0">
                      {items.length} {items.length === 1 ? 'equipo' : 'equipos'}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 text-[10px] font-mono shrink-0">
                    {onlineCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]/30 rounded-xs font-bold">
                        {onlineCount} online
                      </span>
                    )}
                    {warningCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#FEF5E7] text-[#8C5302] border border-[#8C5302]/30 rounded-xs font-bold">
                        {warningCount} alerta
                      </span>
                    )}
                    {offlineCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]/30 rounded-xs font-bold">
                        {offlineCount} offline
                      </span>
                    )}
                  </div>
                </button>

                {/* Collapsible Group Cards */}
                {!isCollapsed && (
                  <div className="p-3 bg-[#F6F5F2]/50 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {items.map(dev => {
                      const locMeta = getDeviceLocationMeta(dev, locations);
                      const typeLabel = getDeviceTypeLabel(dev);
                      return (
                        <div
                          key={dev.id}
                          onClick={() => setSelectedDevice(dev)}
                          className="bg-[#FFFFFF] border border-[#141414] hover:border-[#000000] rounded-sm p-3.5 shadow-none transition-all cursor-pointer flex flex-col justify-between group"
                        >
                          {/* Card Header */}
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center space-x-2.5 min-w-0">
                                <div className="p-1.5 bg-[#EAE9E5] rounded-sm border border-[#141414]/30 shrink-0">
                                  {getDeviceIcon(dev)}
                                </div>
                                <div className="min-w-0">
                                  <h4 className="text-sm font-serif font-bold text-[#141414] group-hover:underline transition-colors truncate">
                                    {dev.name}
                                  </h4>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                    <span className="px-1.5 py-0.2 bg-[#EAE9E5] text-[#141414] border border-[#141414]/25 rounded-xs font-mono text-[10px] font-bold">
                                      {typeLabel}
                                    </span>
                                    <span className="text-[11px] text-[#555555] font-mono truncate">
                                      {dev.vendor}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center space-x-1.5 shrink-0">
                                {getStatusBadge(dev.status)}
                                <button
                                  onClick={(e) => handleDeleteDevice(dev.id, dev.name, e)}
                                  className="p-1 text-[#888888] hover:text-[#9B1C1C] hover:bg-[#FDE8E8] rounded-xs transition-colors"
                                  title="Eliminar dispositivo del monitoreo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Networking identifiers */}
                            <div className="mt-2.5 space-y-1.5 text-xs bg-[#F6F5F2] p-2 rounded-sm border border-[#141414]/20 font-mono">
                              <div className="grid grid-cols-2 gap-2">
                                <div className="flex items-center justify-between pr-2 border-r border-[#141414]/20">
                                  <span className="text-[#555555] text-[10px]">IP:</span>
                                  <button
                                    onClick={(e) => handleCopyIp(dev.ipAddress, e)}
                                    className="text-[#141414] hover:underline font-bold flex items-center space-x-1"
                                    title="Copiar IP"
                                  >
                                    <span>{dev.ipAddress}</span>
                                    {copiedIp === dev.ipAddress ? (
                                      <Check className="w-3 h-3 text-[#0A5C28]" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-[#555555]" />
                                    )}
                                  </button>
                                </div>
                                <div className="flex items-center justify-between pl-1">
                                  <span className="text-[#555555] text-[10px]">Ping:</span>
                                  <span className="text-[#141414] font-bold">
                                    {dev.ping.currentLatencyMs.toFixed(1)}ms
                                  </span>
                                </div>
                              </div>
                              <div className="pt-1 border-t border-[#141414]/10 flex items-center justify-between text-[10px]">
                                <span className="text-[#555555] flex items-center space-x-1">
                                  {locMeta.groupType === 'nodo' ? (
                                    <Building2 className="w-3 h-3 text-[#141414]" />
                                  ) : (
                                    <MapPin className="w-3 h-3 text-[#141414]" />
                                  )}
                                  <span>{locMeta.groupType === 'nodo' ? 'Nodo:' : 'Zona:'}</span>
                                </span>
                                <span className="text-[#141414] font-bold truncate max-w-[190px]" title={locMeta.name}>
                                  {locMeta.name}
                                </span>
                              </div>
                            </div>

                            {/* Telemetry teaser */}
                            <div className="mt-2">
                              {dev.switchMetrics && (
                                <div className="text-xs space-y-1">
                                  <div className="flex justify-between text-[#555555] text-[11px] font-mono">
                                    <span>Puertos Up: <strong className="text-[#0A5C28]">{dev.switchMetrics.portsUp}/{dev.switchMetrics.portsTotal}</strong></span>
                                    <span>{(dev.switchMetrics.totalRxMbps / 1000).toFixed(1)} Gbps</span>
                                  </div>
                                </div>
                              )}
                              {dev.serverMetrics && (
                                <div className="text-xs space-y-1 font-mono text-[11px]">
                                  <div className="flex justify-between text-[#555555]">
                                    <span>CPU: <strong className="text-[#141414]">{dev.serverMetrics.cpuUsagePercent}%</strong></span>
                                    <span>RAM: <strong className="text-[#141414]">{dev.serverMetrics.ramUsagePercent}%</strong></span>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Card Footer */}
                          <div className="mt-3 pt-2.5 border-t border-[#141414]/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#555555] font-serif">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="truncate max-w-[150px] sm:max-w-none">{dev.location}</span>
                              {dev.hostedIn && (
                                <span className="px-1.5 py-0.5 bg-[#EAE9E5] text-[#141414] border border-[#141414]/20 rounded-xs font-mono text-[10px] truncate max-w-[150px]" title={`Alojado en: ${dev.hostedIn}`}>
                                  {dev.hostedIn}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openQuickDiagnostic(dev);
                                }}
                                className="text-[10px] text-[#92400E] bg-[#FFFBEB] hover:bg-[#D97706] hover:text-[#FFFFFF] border border-[#FCD34D] font-mono font-bold flex items-center space-x-1 px-2 py-0.5 rounded-xs transition-colors cursor-pointer group"
                                title="Diagnóstico Rápido: Ejecución simultánea de Ping, Traceroute y SNMP"
                              >
                                <Zap className="w-3 h-3 text-[#D97706] group-hover:text-[#FFFFFF] transition-colors" />
                                <span>Diagnóstico</span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openAuditReport(dev);
                                }}
                                className="text-[10px] text-[#0284C7] hover:text-[#141414] font-mono flex items-center space-x-1 px-1.5 py-0.5 rounded-xs hover:bg-[#EAE9E5] transition-colors cursor-pointer"
                                title="Exportar ficha técnica y auditoría en PDF de este equipo"
                              >
                                <FileText className="w-3 h-3" />
                                <span>PDF</span>
                              </button>
                              <span className="font-mono text-[10px] hidden sm:inline">Sondeo: {dev.lastPolled}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Table View (Grouped & Collapsible with "Alojado en" column) */}
      {viewMode === 'table' && sortedDevices.length > 0 && (
        <div className="space-y-3">
          {groupedDevices.map(({ groupName, items, onlineCount, warningCount, offlineCount }) => {
            const isCollapsed = Boolean(collapsedGroups[groupName]);
            const isUnknownGroup = groupName === 'Desconocido';

            return (
              <div key={groupName} className="bg-[#FFFFFF] border border-[#141414] rounded-sm overflow-hidden">
                {/* Collapsible Group Header */}
                <button
                  type="button"
                  onClick={() => toggleGroupCollapse(groupName)}
                  aria-expanded={!isCollapsed}
                  className="w-full px-3.5 py-2.5 bg-[#EAE9E5] hover:bg-[#DFDDD8] border-b border-[#141414]/20 flex flex-wrap items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-[#141414] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#141414] shrink-0" />
                    )}
                    {isUnknownGroup ? (
                      <Server className="w-4 h-4 text-[#555555] shrink-0" />
                    ) : (
                      <Cloud className="w-4 h-4 text-[#141414] shrink-0" />
                    )}
                    <span className="font-serif font-bold text-sm text-[#141414] truncate">
                      {groupName}
                    </span>
                    <span className="px-2 py-0.5 bg-[#FFFFFF] border border-[#141414]/30 rounded-xs font-mono text-[10px] font-bold text-[#141414] shrink-0">
                      {items.length} {items.length === 1 ? 'equipo' : 'equipos'}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 text-[10px] font-mono shrink-0">
                    {onlineCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]/30 rounded-xs font-bold">
                        {onlineCount} online
                      </span>
                    )}
                    {warningCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#FEF5E7] text-[#8C5302] border border-[#8C5302]/30 rounded-xs font-bold">
                        {warningCount} alerta
                      </span>
                    )}
                    {offlineCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]/30 rounded-xs font-bold">
                        {offlineCount} offline
                      </span>
                    )}
                  </div>
                </button>

                {/* Collapsible Group Table */}
                {!isCollapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse font-serif">
                      <thead>
                        <tr className="border-b border-[#141414] bg-[#F6F5F2] text-[#141414]">
                          <th className="px-2.5 lg:px-3 py-2 whitespace-nowrap">Equipo</th>
                          <th className="px-2.5 lg:px-3 py-2 whitespace-nowrap">Tipo</th>
                          <th className="px-2.5 lg:px-3 py-2 whitespace-nowrap">Dirección IP</th>
                          <th className="px-2.5 lg:px-3 py-2 whitespace-nowrap">Nodo / Zona</th>
                          <th className="px-2.5 lg:px-3 py-2 whitespace-nowrap">Estado</th>
                          <th className="hidden lg:table-cell px-2.5 lg:px-3 py-2 whitespace-nowrap">Latencia</th>
                          <th className="hidden xl:table-cell px-2.5 lg:px-3 py-2 whitespace-nowrap">MAC</th>
                          <th className="hidden 2xl:table-cell px-2.5 lg:px-3 py-2 whitespace-nowrap">Alojado en</th>
                          <th className="sticky right-0 z-10 bg-[#F6F5F2] px-2.5 lg:px-3 py-2 text-right whitespace-nowrap border-l border-[#141414]/15 shadow-[-6px_0_10px_-6px_rgba(20,20,20,0.18)]">
                            Acción
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#141414]/15">
                        {items.map(dev => {
                          const hostedLabel = dev.hostedIn?.trim() || 'Desconocido';
                          const isUnknownHosted = hostedLabel === 'Desconocido';
                          const locMeta = getDeviceLocationMeta(dev, locations);
                          const typeLabel = getDeviceTypeLabel(dev);
                          return (
                            <tr
                              key={dev.id}
                              onClick={() => setSelectedDevice(dev)}
                              className="hover:bg-[#F9F8F5] cursor-pointer transition-colors"
                            >
                              <td className="px-2.5 lg:px-3 py-2 max-w-[175px] sm:max-w-[205px] xl:max-w-[230px]">
                                <div className="flex items-center space-x-2 min-w-0">
                                  <span className="shrink-0">{getDeviceIcon(dev)}</span>
                                  <div className="min-w-0 flex-1">
                                    <div
                                      className="font-serif font-bold text-[#141414] truncate"
                                      title={dev.name}
                                    >
                                      {dev.name}
                                    </div>
                                    <div
                                      className="text-[10px] text-[#555555] font-mono truncate"
                                      title={`${dev.vendor} ${dev.location}`.trim()}
                                    >
                                      {dev.vendor}{dev.location && dev.location !== locMeta.name ? ` • ${dev.location}` : ''}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-2.5 lg:px-3 py-2 font-serif text-[#141414] whitespace-nowrap">
                                <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 bg-[#F6F5F2] border border-[#141414]/25 rounded-xs text-[11px] font-mono font-bold text-[#141414]">
                                  {renderDeviceIcon(dev, 'w-3 h-3 text-[#141414]')}
                                  <span>{typeLabel}</span>
                                </span>
                              </td>
                              <td className="px-2.5 lg:px-3 py-2 font-mono text-[#141414] font-bold whitespace-nowrap">
                                {dev.ipAddress}
                              </td>
                              <td className="px-2.5 lg:px-3 py-2 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-xs font-mono text-[11px] border ${
                                    locMeta.groupType === 'nodo'
                                      ? 'bg-[#EAE9E5] text-[#141414] border-[#141414]/35 font-bold'
                                      : 'bg-[#E0F2FE] text-[#0369A1] border-[#7DD3FC] font-bold'
                                  }`}
                                  title={`${locMeta.groupType === 'nodo' ? 'Nodo' : 'Zona'}: ${locMeta.name}`}
                                >
                                  {locMeta.groupType === 'nodo' ? (
                                    <Building2 className="w-3 h-3 shrink-0" />
                                  ) : (
                                    <MapPin className="w-3 h-3 shrink-0" />
                                  )}
                                  <span className="max-w-[140px] truncate">{locMeta.name}</span>
                                </span>
                              </td>
                              <td className="px-2.5 lg:px-3 py-2 whitespace-nowrap">
                                {getStatusBadge(dev.status)}
                              </td>
                              <td className="hidden lg:table-cell px-2.5 lg:px-3 py-2 font-mono whitespace-nowrap">
                                {dev.ping.currentLatencyMs.toFixed(1)} ms
                              </td>
                              <td className="hidden xl:table-cell px-2.5 lg:px-3 py-2 font-mono text-[11px] text-[#141414] whitespace-nowrap">
                                {dev.macAddress?.trim() || 'Desconocido'}
                              </td>
                              <td className="hidden 2xl:table-cell px-2.5 lg:px-3 py-2">
                                <span
                                  title={hostedLabel}
                                  className={`inline-block max-w-[130px] xl:max-w-[155px] truncate align-middle px-2 py-0.5 rounded-xs font-mono text-[11px] border ${
                                    isUnknownHosted
                                      ? 'bg-[#F6F5F2] text-[#555555] border-[#141414]/20'
                                      : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/35 font-bold'
                                  }`}
                                >
                                  {hostedLabel}
                                </span>
                              </td>
                              <td className="sticky right-0 z-10 bg-[#FFFFFF] px-2.5 lg:px-3 py-2 text-right whitespace-nowrap border-l border-[#141414]/15 shadow-[-6px_0_10px_-6px_rgba(20,20,20,0.18)]">
                                <div className="flex items-center justify-end space-x-1" onClick={e => e.stopPropagation()}>
                                  <button
                                    onClick={() => openQuickDiagnostic(dev)}
                                    className="px-2 py-1 rounded-sm bg-[#FFFBEB] hover:bg-[#D97706] hover:text-[#FFFFFF] text-[#92400E] border border-[#FCD34D] font-medium transition-all text-xs flex items-center space-x-1 cursor-pointer group"
                                    title="Diagnóstico Rápido: Ejecución simultánea de Ping, Traceroute y verificación SNMP"
                                  >
                                    <Zap className="w-3.5 h-3.5 text-[#D97706] group-hover:text-[#FFFFFF] transition-colors shrink-0" />
                                    <span className="hidden 2xl:inline">Diagnóstico Rápido</span>
                                    <span className="hidden sm:inline 2xl:hidden">Diag.</span>
                                  </button>
                                  <button
                                    onClick={() => setSelectedDevice(dev)}
                                    className="px-2 py-1 rounded-sm bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] font-medium transition-all text-xs cursor-pointer"
                                    title="Inspeccionar equipo"
                                  >
                                    <span className="hidden xl:inline">Inspeccionar</span>
                                    <span className="xl:hidden">Ver</span>
                                  </button>
                                  <button
                                    onClick={() => openAuditReport(dev)}
                                    className="p-1 text-[#555555] hover:text-[#0284C7] hover:bg-[#F0F9FF] border border-transparent hover:border-[#BAE6FD] rounded-xs transition-colors cursor-pointer"
                                    title={`Exportar Ficha Técnica de Auditoría PDF (${dev.name})`}
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={(e) => handleDeleteDevice(dev.id, dev.name, e)}
                                    className="p-1 text-[#888888] hover:text-[#9B1C1C] hover:bg-[#FDE8E8] rounded-xs transition-colors cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: REGISTRAR EQUIPO REAL CON PRUEBA PREVIA EN VIVO */}
      {/* ========================================================== */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#141414]/50 backdrop-blur-[2px]">
          <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 sm:p-5 shadow-2xl space-y-4">
            {/* Modal Title */}
            <div className="flex items-center justify-between border-b border-[#141414]/20 pb-3">
              <div className="flex items-center space-x-2">
                <Server className="w-5 h-5 text-[#141414]" />
                <h3 className="font-serif font-bold text-base text-[#141414]">
                  Registrar Dispositivo de Red Físico / Real
                </h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-sm text-[#555555] hover:text-[#141414]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#555555] font-serif">
              El motor autónomo Elektroi iniciará el sondeo continuo (ICMP Ping cada 10s + chequeo de sockets) y lo guardará en disco.
            </p>

            {/* Bulk Import Shortcut Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 bg-[#F6F5F2] border border-[#141414]/20 rounded-xs text-xs gap-2">
              <div className="flex items-center space-x-2 text-[#141414]">
                <ListPlus className="w-4 h-4 text-[#0A5C28] shrink-0" />
                <span className="font-serif">¿Deseas agregar múltiples equipos a la vez usando una lista?</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setShowBulkImportModal(true);
                }}
                className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] rounded-xs font-serif font-bold text-[11px] transition-colors cursor-pointer shrink-0"
              >
                Abrir Importador Masivo (IPs) →
              </button>
            </div>

            {/* Form Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#141414] font-serif font-bold mb-1">Dirección IP *</label>
                <input
                  type="text"
                  placeholder="ej. 192.168.1.1 o 8.8.8.8"
                  value={newDeviceIp}
                  onChange={(e) => setNewDeviceIp(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-1.5 font-mono text-[#141414] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[#141414] font-serif font-bold mb-1">Nombre Descriptivo</label>
                <input
                  type="text"
                  placeholder="ej. Router BGP Core"
                  value={newDeviceName}
                  onChange={(e) => setNewDeviceName(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-1.5 font-serif text-[#141414] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[#141414] font-serif font-bold mb-1">Nodo o Zona de Destino *</label>
                <select
                  value={newDeviceLocationId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setNewDeviceLocationId(id);
                    const loc = locations.find(l => l.id === id);
                    if (loc?.groupType === 'zona' && !['radio_link', 'ont'].includes(newDeviceType)) {
                      setNewDeviceType('radio_link');
                    }
                  }}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-1.5 font-serif text-[#141414] focus:outline-none"
                >
                  <optgroup label="Nodos">
                    {locations
                      .filter(l => l.groupType === 'nodo')
                      .map(l => (
                        <option key={l.id} value={l.id}>
                          [Nodo] {l.name}
                        </option>
                      ))}
                  </optgroup>
                  {locations.some(l => l.groupType === 'zona') && (
                    <optgroup label="Zonas">
                      {locations
                        .filter(l => l.groupType === 'zona')
                        .map(l => (
                          <option key={l.id} value={l.id}>
                            [Zona] {l.name}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[#141414] font-serif font-bold mb-1">Tipo de Dispositivo *</label>
                <select
                  value={newDeviceType}
                  onChange={(e) => {
                    const nextType = e.target.value as DeviceType;
                    setNewDeviceType(nextType);
                    if (nextType === 'server_pc' || nextType === 'printer' || nextType === 'ip_phone') {
                      setNewDeviceProfile('scheduled_sleep');
                    } else {
                      setNewDeviceProfile('always_active_24_7');
                    }
                  }}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-1.5 font-serif text-[#141414] focus:outline-none"
                >
                  <optgroup label="Equipos de Nodo">
                    <option value="router">Router</option>
                    <option value="switch">Switch</option>
                    <option value="generator">Grupo Electrógeno</option>
                    <option value="battery_bank">Banco de Baterías</option>
                    <option value="access_point">Access Point (AP)</option>
                    <option value="access_control">Control de Acceso</option>
                  </optgroup>
                  <optgroup label="Equipos de Zona">
                    <option value="radio_link">Radioenlace</option>
                    <option value="ont">ONT</option>
                  </optgroup>
                  <optgroup label="Equipos Generales / Otros">
                    <option value="server_pc">Servidor / PC</option>
                    <option value="ip_phone">Teléfono IP / PBX</option>
                    <option value="printer">Impresora de Red</option>
                    <option value="ups">Sistema UPS</option>
                    <option value="onu">ONU (Fibra GPON)</option>
                    <option value="switch_router">Switch / Router (Legacy)</option>
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-[#141414] font-serif font-bold mb-1">Fabricante / Vendor</label>
                <input
                  type="text"
                  placeholder="ej. Cisco, Mikrotik, Ubiquiti, Dell"
                  value={newDeviceVendor}
                  onChange={(e) => setNewDeviceVendor(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-1.5 font-serif text-[#141414] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[#141414] font-serif font-bold mb-1">Detalle / Sub-ubicación (Opcional)</label>
                <input
                  type="text"
                  placeholder="ej. Planta 1 / Rack Principal"
                  value={newDeviceLocation}
                  onChange={(e) => setNewDeviceLocation(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-1.5 font-serif text-[#141414] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[#141414] font-serif font-bold mb-1">Comunidad SNMP (Lectura)</label>
                <input
                  type="text"
                  placeholder="public"
                  value={newDeviceSnmp}
                  onChange={(e) => setNewDeviceSnmp(e.target.value)}
                  className="w-full bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-1.5 font-mono text-[#141414] focus:outline-none"
                />
              </div>
            </div>

            {/* LIVE PRE-SAVE TESTS */}
            <div className="bg-[#F6F5F2] border border-[#141414]/30 rounded-sm p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-serif font-bold text-[#141414] flex items-center space-x-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#141414] shrink-0" />
                  <span>Diagnóstico Previo de Conectividad en Tiempo Real</span>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleRunPingTest}
                    disabled={!newDeviceIp || isTestingPing}
                    className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] rounded-sm text-[11px] font-mono transition-colors disabled:opacity-50"
                  >
                    {isTestingPing ? 'Enviando Ping...' : 'Probar Ping ICMP'}
                  </button>
                  <button
                    onClick={handleRunPortTest}
                    disabled={!newDeviceIp || isTestingPorts}
                    className="px-2.5 py-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] rounded-sm text-[11px] font-mono transition-colors disabled:opacity-50"
                  >
                    {isTestingPorts ? 'Probando...' : 'Verificar Puertos'}
                  </button>
                </div>
              </div>

              {/* Ping Result Display */}
              {pingTestResult && (
                <div className={`p-2.5 rounded-sm border text-xs font-mono ${
                  pingTestResult.online
                    ? 'bg-[#E2F7E8] text-[#0A5C28] border-[#0A5C28]'
                    : 'bg-[#FDE8E8] text-[#9B1C1C] border-[#9B1C1C]'
                }`}>
                  <div className="font-bold flex items-center justify-between">
                    <div className="flex items-center space-x-1">
                      {pingTestResult.online ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                      <span>{pingTestResult.online ? '¡HOST RESPONDE A ICMP!' : 'HOST INACCESIBLE VÍA ICMP'}</span>
                    </div>
                    <span className="text-[11px]">
                      Latencia: <strong>{pingTestResult.latencyMs} ms</strong> • Pérdida: <strong>{pingTestResult.packetLossPercent}%</strong>
                    </span>
                  </div>

                  {!pingTestResult.online && (
                    <div className="mt-2 pt-2 border-t border-[#9B1C1C]/20 text-[11px] text-[#771D1D] space-y-1.5 font-sans">
                      <p className="leading-snug">
                        <strong>¿Por qué no responde?</strong>{' '}
                        {isPrivateIpAddress(newDeviceIp) ? (
                          <span>
                            La IP <code>{newDeviceIp}</code> pertenece a una subred privada (RFC 1918). Al ejecutarse Elektroi NMS en un contenedor Cloud sin túnel VPN directo a tu LAN/Intranet física, el servidor no puede enrutar paquetes a tu red privada.
                          </span>
                        ) : (
                          <span>
                            El host de destino no responde a peticiones ICMP Echo (posiblemente bloqueado por un firewall en el equipo o fuera de línea).
                          </span>
                        )}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1 font-mono text-[10px]">
                        <span className="text-[#555555]">Probar hosts alcanzables por WAN:</span>
                        <button
                          type="button"
                          onClick={() => {
                            setNewDeviceIp('8.8.8.8');
                            setNewDeviceName('Google Public DNS');
                            setNewDeviceVendor('Google LLC');
                            setNewDeviceType('server_pc');
                          }}
                          className="px-1.5 py-0.5 bg-[#FFFFFF] border border-[#141414]/30 rounded-xs hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] transition-colors cursor-pointer"
                        >
                          8.8.8.8 (Google)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewDeviceIp('1.1.1.1');
                            setNewDeviceName('Cloudflare DNS');
                            setNewDeviceVendor('Cloudflare');
                            setNewDeviceType('server_pc');
                          }}
                          className="px-1.5 py-0.5 bg-[#FFFFFF] border border-[#141414]/30 rounded-xs hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] transition-colors cursor-pointer"
                        >
                          1.1.1.1 (Cloudflare)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewDeviceIp('127.0.0.1');
                            setNewDeviceName('Servidor NMS Localhost');
                            setNewDeviceVendor('Linux Container');
                            setNewDeviceType('server_pc');
                          }}
                          className="px-1.5 py-0.5 bg-[#FFFFFF] border border-[#141414]/30 rounded-xs hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] transition-colors cursor-pointer"
                        >
                          127.0.0.1 (Loopback)
                        </button>
                      </div>

                      <div className="pt-0.5 text-[11px] text-[#0A5C28] flex items-center space-x-1 font-sans">
                        <span className="font-bold">Aviso:</span>
                        <span>Puedes hacer clic en "Guardar Dispositivo" igualmente; el equipo quedará registrado en tu inventario con telemetría adaptada.</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Port Result Display */}
              {portTestResults && (
                <div className="p-2 bg-[#FFFFFF] rounded-sm border border-[#141414]/20 text-xs font-mono space-y-1">
                  <div className="text-[11px] text-[#555555]">Puertos verificados:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {portTestResults.map(p => (
                      <span
                        key={p.port}
                        className={`px-1.5 py-0.5 rounded-sm text-[10px] font-bold border ${
                          p.open
                            ? 'bg-[#E2F7E8] text-[#0A5C28] border-[#0A5C28]'
                            : 'bg-[#EAE9E5] text-[#777777] border-[#CCCCCC]'
                        }`}
                      >
                        {p.serviceName} ({p.port}): {p.open ? `${p.latencyMs}ms (Abierto)` : 'Cerrado'}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex justify-end space-x-2 pt-2 border-t border-[#141414]/20">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#EAE9E5] text-[#141414] border border-[#141414] rounded-sm text-xs font-serif"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveNewDevice}
                disabled={!newDeviceIp.trim() || isSavingDevice}
                className="px-4 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold rounded-sm text-xs flex items-center space-x-1.5 border border-[#141414] transition-colors disabled:opacity-50"
              >
                {isSavingDevice ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Guardar y Monitorear</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* MODAL: IMPORTACIÓN MASIVA DE EQUIPOS POR LOTE DE IPs */}
      {/* ========================================================== */}
      <BulkImportModal
        isOpen={showBulkImportModal}
        onClose={() => setShowBulkImportModal(false)}
      />
    </div>
  );
};
