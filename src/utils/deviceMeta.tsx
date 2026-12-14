import React from 'react';
import {
  Router,
  Network,
  Fuel,
  BatteryFull,
  Wifi,
  KeyRound,
  RadioTower,
  Cable,
  Server,
  PhoneCall,
  Printer,
  BatteryCharging,
  Radio
} from 'lucide-react';
import { DeviceType, LocationGroupType, NetworkDevice, NetworkLocation } from '../types';

export interface DeviceTypeMeta {
  type: DeviceType;
  label: string;
  shortLabel: string;
  subtitle: string;
  group: 'nodo' | 'zona' | 'general';
}

export const DEVICE_TYPE_CATALOG: DeviceTypeMeta[] = [
  // Equipos de Nodo
  { type: 'router', label: 'Router', shortLabel: 'Router', subtitle: 'Enrutamiento, BGP, WAN', group: 'nodo' },
  { type: 'switch', label: 'Switch', shortLabel: 'Switch', subtitle: 'Puertos, VLANs, L2/L3', group: 'nodo' },
  { type: 'generator', label: 'Grupo Electrógeno', shortLabel: 'G. Electrógeno', subtitle: 'Generación respaldo AC', group: 'nodo' },
  { type: 'battery_bank', label: 'Banco de Baterías', shortLabel: 'B. Baterías', subtitle: 'Reserva DC / 48V', group: 'nodo' },
  { type: 'access_point', label: 'Access Point (AP)', shortLabel: 'AP WiFi', subtitle: 'Cobertura inalámbrica', group: 'nodo' },
  { type: 'access_control', label: 'Control de Acceso', shortLabel: 'Ctrl. Acceso', subtitle: 'Biometría / Puertas', group: 'nodo' },

  // Equipos de Zona
  { type: 'radio_link', label: 'Radioenlace', shortLabel: 'Radioenlace', subtitle: 'Enlace PtP / PtMP RF', group: 'zona' },
  { type: 'ont', label: 'ONT', shortLabel: 'ONT', subtitle: 'Terminal Óptica FTTH', group: 'zona' },

  // Equipos Generales / Existentes
  { type: 'server_pc', label: 'Servidor / PC', shortLabel: 'Servidor / PC', subtitle: 'CPU, RAM, Discos', group: 'general' },
  { type: 'ip_phone', label: 'Teléfono IP', shortLabel: 'Teléfono IP', subtitle: 'SIP, MOS, VoIP', group: 'general' },
  { type: 'printer', label: 'Impresora', shortLabel: 'Impresora', subtitle: 'Tóner, Papel', group: 'general' },
  { type: 'ups', label: 'Sistema UPS', shortLabel: 'UPS', subtitle: 'Batería, Línea AC', group: 'general' },
  { type: 'onu', label: 'ONU (Fibra GPON)', shortLabel: 'ONU', subtitle: 'Fibra GPON', group: 'general' },
  { type: 'switch_router', label: 'Switch / Router (Legacy)', shortLabel: 'Switch/Router', subtitle: 'Puertos, VLANs', group: 'general' }
];

export const DEVICE_TYPE_MAP: Record<DeviceType, DeviceTypeMeta> = DEVICE_TYPE_CATALOG.reduce(
  (acc, item) => {
    acc[item.type] = item;
    return acc;
  },
  {} as Record<DeviceType, DeviceTypeMeta>
);

export function isRouterDevice(dev: NetworkDevice): boolean {
  if (dev.type === 'router') return true;
  if (dev.type !== 'switch_router') return false;
  const str = `${dev.name} ${dev.model} ${dev.hostname} ${dev.vendor}`.toLowerCase();
  return (
    str.includes('router') ||
    str.includes('rt-') ||
    str.includes('gateway') ||
    str.includes('srx') ||
    str.includes('bgp') ||
    (str.includes('mikrotik') && !str.includes('switch') && !str.includes('crs'))
  );
}

export function isSwitchDevice(dev: NetworkDevice): boolean {
  if (dev.type === 'switch') return true;
  if (dev.type !== 'switch_router') return false;
  return !isRouterDevice(dev);
}

export function getDeviceTypeLabel(item: NetworkDevice | DeviceType): string {
  if (typeof item === 'object') {
    if (item.type === 'switch_router') {
      return isRouterDevice(item) ? 'Router' : 'Switch';
    }
    return DEVICE_TYPE_MAP[item.type]?.label || item.type;
  }
  if (item === 'switch_router') return 'Switch / Router';
  return DEVICE_TYPE_MAP[item]?.label || item;
}

export function renderDeviceIcon(item: NetworkDevice | DeviceType, className = 'w-4 h-4 text-[#141414]'): React.ReactNode {
  const type: DeviceType = typeof item === 'object' ? item.type : item;

  if (typeof item === 'object' && item.type === 'switch_router') {
    return isRouterDevice(item) ? <Router className={className} /> : <Network className={className} />;
  }

  switch (type) {
    case 'router':
      return <Router className={className} />;
    case 'switch':
    case 'switch_router':
      return <Network className={className} />;
    case 'generator':
      return <Fuel className={className} />;
    case 'battery_bank':
      return <BatteryFull className={className} />;
    case 'access_point':
      return <Wifi className={className} />;
    case 'access_control':
      return <KeyRound className={className} />;
    case 'radio_link':
      return <RadioTower className={className} />;
    case 'ont':
      return <Cable className={className} />;
    case 'server_pc':
      return <Server className={className} />;
    case 'ip_phone':
      return <PhoneCall className={className} />;
    case 'printer':
      return <Printer className={className} />;
    case 'ups':
      return <BatteryCharging className={className} />;
    case 'onu':
      return <Radio className={className} />;
    default:
      return <Server className={className} />;
  }
}

export function getDeviceLocationMeta(
  device: NetworkDevice,
  locations: NetworkLocation[]
): { id: string; name: string; groupType: LocationGroupType } {
  if (device.locationId) {
    const matched = locations.find(l => l.id === device.locationId);
    if (matched) {
      return { id: matched.id, name: matched.name, groupType: matched.groupType };
    }
  }
  return {
    id: device.locationId || 'loc-edificio-central',
    name: device.locationName || 'Edificio Central',
    groupType: device.locationGroup || 'nodo'
  };
}

export function isDeviceFailing(dev: NetworkDevice): boolean {
  return dev.status === 'offline' || dev.status === 'critical' || dev.status === 'warning';
}
