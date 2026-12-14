import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import * as d3 from 'd3';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  GitFork,
  Search,
  Activity,
  Pin,
  Save,
  Download,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Info,
  ExternalLink,
  Cable,
  ArrowRight
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { NetworkDevice, DeviceType, DeviceStatus, LocationGroupType } from '../types';
import {
  DEVICE_TYPE_CATALOG,
  getDeviceLocationMeta,
  getDeviceTypeLabel,
  isRouterDevice,
  renderDeviceIcon
} from '../utils/deviceMeta';

export type TopologyLayoutMode = 'physical_rack' | 'hierarchical' | 'radial' | 'force';

export interface MapNode extends d3.SimulationNodeDatum {
  id: string;
  name: string;
  hostname: string;
  ip: string;
  mac: string;
  type: DeviceType;
  isRouter: boolean;
  status: DeviceStatus;
  latency: number;
  packetLoss: number;
  uptimeDays: number;
  location: string;
  locationId: string;
  locationGroup: LocationGroupType;
  locationName: string;
  rackPosition: string;
  vendor: string;
  model: string;
  rackGroup: string;
  layer: number; // 0=WAN, 1=Core, 2=Dist, 3=Access/Terminal
  layerName: string;
  device: NetworkDevice;
  radius: number;
  isPinned: boolean;
  fx?: number | null;
  fy?: number | null;
}

export interface MapLink extends d3.SimulationLinkDatum<MapNode> {
  id: string;
  source: string | MapNode;
  target: string | MapNode;
  sourceId: string;
  targetId: string;
  sourcePort: string;
  targetPort: string;
  cableType: 'Fibra Monomodo (SMF)' | 'Fibra Multimodo (OM4)' | 'Cobre UTP Cat6A';
  speed: '10 Gbps' | '1 Gbps' | '100 Mbps';
  trafficMbps: number;
  status: 'up' | 'warning' | 'down';
  vlan: number;
  redundant: boolean;
}

interface RackZone {
  id: string;
  title: string;
  subtitle: string;
  location: string;
  x: number;
  y: number;
  width: number;
  height: number;
  nodeIds: string[];
}

const STORAGE_KEY_POSITIONS = 'elektroi_map_saved_positions';

export const NetworkMapView: React.FC = () => {
  const { devices, locations, setSelectedDevice, theme } = useNetwork();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const simulationRef = useRef<d3.Simulation<MapNode, MapLink> | null>(null);

  // Layout & Controls state
  const [layoutMode, setLayoutMode] = useState<TopologyLayoutMode>('physical_rack');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<DeviceStatus | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [locationGroupFilter, setLocationGroupFilter] = useState<'all' | LocationGroupType>('all');
  const [locationIdFilter, setLocationIdFilter] = useState<string>('all');
  const [showTrafficAnimation, setShowTrafficAnimation] = useState<boolean>(true);
  const [showPortLabels, setShowPortLabels] = useState<boolean>(true);
  const [showBandwidthBadges, setShowBandwidthBadges] = useState<boolean>(true);
  const [showAdjacencyTable, setShowAdjacencyTable] = useState<boolean>(false);
  const [isPinModeActive, setIsPinModeActive] = useState<boolean>(false);
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);

  // Selection state
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Dimensions state
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({ width: 1100, height: 680 });
  const [savedPositionsCount, setSavedPositionsCount] = useState<number>(0);

  // Theme palettes
  const isDarkTheme = theme === 'marandu-dark' || theme === 'cyber' || theme === 'terminal' || theme === 'ubiquiti';

  const themeColors = useMemo(() => {
    if (theme === 'marandu') {
      return {
        bg: '#FFFFFF',
        canvasBg: '#F8FAFC',
        gridLines: '#E2E8F0',
        border: '#093549',
        textPrimary: '#0F172A',
        textSecondary: '#64748B',
        cardBg: '#FFFFFF',
        rackBg: '#F1F5F9',
        rackBorder: '#CBD5E1',
        linkUp: '#16A34A',
        linkWarning: '#D97706',
        linkDown: '#DC2626',
        nodeOnline: '#16A34A',
        nodeWarning: '#D97706',
        nodeCritical: '#DC2626',
        particleColor: '#0095D9',
      };
    }
    if (theme === 'marandu-dark') {
      return {
        bg: '#111D2E',
        canvasBg: '#0B131E',
        gridLines: '#1E3048',
        border: '#0095D9',
        textPrimary: '#F1F5F9',
        textSecondary: '#94A3B8',
        cardBg: '#111D2E',
        rackBg: '#162438',
        rackBorder: '#1F334D',
        linkUp: '#22C55E',
        linkWarning: '#F59E0B',
        linkDown: '#EF4444',
        nodeOnline: '#22C55E',
        nodeWarning: '#F59E0B',
        nodeCritical: '#EF4444',
        particleColor: '#38BDF8',
      };
    }
    return {
      bg: isDarkTheme ? '#0B0F17' : '#FFFFFF',
      canvasBg: isDarkTheme ? '#080C13' : '#F6F5F2',
      gridLines: isDarkTheme ? '#1E293B' : '#E5E4DE',
      border: isDarkTheme ? '#334155' : '#141414',
      textPrimary: isDarkTheme ? '#F8FAFC' : '#141414',
      textSecondary: isDarkTheme ? '#94A3B8' : '#555555',
      cardBg: isDarkTheme ? '#111827' : '#FFFFFF',
      rackBg: isDarkTheme ? '#0F172A' : '#ECEAE5',
      rackBorder: isDarkTheme ? '#1E293B' : '#D1D0CB',
      linkUp: isDarkTheme ? '#10B981' : '#0A5C28',
      linkWarning: isDarkTheme ? '#F59E0B' : '#B45309',
      linkDown: isDarkTheme ? '#EF4444' : '#9B1C1C',
      nodeOnline: isDarkTheme ? '#10B981' : '#0A5C28',
      nodeWarning: isDarkTheme ? '#F59E0B' : '#B45309',
      nodeCritical: isDarkTheme ? '#EF4444' : '#9B1C1C',
      particleColor: isDarkTheme ? '#38BDF8' : '#0284C7',
    };
  }, [isDarkTheme, theme]);

  // Handle ResizeObserver
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setDimensions({
            width: Math.floor(width),
            height: Math.max(380, Math.floor(height))
          });
        }
      }
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Check saved positions count
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_POSITIONS);
      if (saved) {
        const parsed = JSON.parse(saved);
        setSavedPositionsCount(Object.keys(parsed).length);
      }
    } catch {
      // ignore
    }
  }, []);

  // Helper to categorize Rack group (preserving Central racks + dynamic Nodo/Zona enclosures)
  const getRackGroup = useCallback((dev: NetworkDevice): { group: string; title: string; subtitle: string; location: string } => {
    const locMeta = getDeviceLocationMeta(dev, locations);
    const loc = (dev.location || '').toLowerCase();
    const rack = (dev.rackPosition || '').toLowerCase();
    const name = dev.name.toLowerCase();

    if (locMeta.groupType === 'zona' || locMeta.id !== 'loc-edificio-central') {
      return {
        group: `loc_${locMeta.id}`,
        title: `${locMeta.groupType === 'nodo' ? 'NODO' : 'ZONA'}: ${locMeta.name.toUpperCase()}`,
        subtitle: locMeta.groupType === 'nodo' ? 'Infraestructura & Energía de Nodo' : 'Enlace Remoto & Terminales de Zona',
        location: locMeta.name
      };
    }

    if (isRouterDevice(dev) || name.includes('rt-') || rack.includes('a-01') || name.includes('edge')) {
      return {
        group: 'rack_a1',
        title: 'GABINETE A-01',
        subtitle: 'Borde WAN & Perímetro de Seguridad BGP',
        location: dev.location || locMeta.name
      };
    }
    if (dev.type === 'switch' || name.includes('core') || rack.includes('a-04') || (dev.type === 'switch_router' && !name.includes('rt-'))) {
      return {
        group: 'rack_a4',
        title: 'GABINETE A-04',
        subtitle: 'Conmutación Core L3 & Agregación de Fibra',
        location: dev.location || locMeta.name
      };
    }
    if (dev.type === 'server_pc' || rack.includes('b-02') || loc.includes('data center')) {
      return {
        group: 'rack_b2',
        title: 'GABINETE B-02',
        subtitle: 'Cómputo, Virtualización & Servidores de Datos',
        location: dev.location || locMeta.name
      };
    }
    if (dev.type === 'ups' || dev.type === 'generator' || dev.type === 'battery_bank' || name.includes('ups') || loc.includes('ups') || loc.includes('power')) {
      return {
        group: 'sala_ups',
        title: 'SALA DE ENERGÍA CRÍTICA',
        subtitle: 'Grupo Electrógeno, Bancos de Baterías & SAIs',
        location: dev.location || locMeta.name
      };
    }
    if (
      dev.type === 'ip_phone' ||
      dev.type === 'printer' ||
      dev.type === 'access_point' ||
      dev.type === 'access_control' ||
      loc.includes('fl') ||
      loc.includes('office') ||
      loc.includes('piso')
    ) {
      return {
        group: 'rack_c1',
        title: 'GABINETE C-01 & PLANTA',
        subtitle: 'Wireless AP, Control de Acceso, VoIP & Oficinas',
        location: dev.location || locMeta.name
      };
    }
    return {
      group: 'rack_exp',
      title: 'BAHÍA DE EXPANSIÓN',
      subtitle: 'Dispositivos de Red Detectados & Acceso',
      location: dev.location || locMeta.name
    };
  }, [locations]);

  // Build Map Nodes and Physical Links
  const { nodes, links, rackZones } = useMemo(() => {
    let savedPositions: Record<string, { x: number; y: number; isPinned?: boolean }> = {};
    try {
      const stored = localStorage.getItem(STORAGE_KEY_POSITIONS);
      if (stored) savedPositions = JSON.parse(stored);
    } catch {
      // ignore
    }

    // 1. Generate Nodes
    const nodeList: MapNode[] = devices.map(dev => {
      const isRtr = isRouterDevice(dev);
      const rackInfo = getRackGroup(dev);
      const locMeta = getDeviceLocationMeta(dev, locations);

      let layer = 3;
      let layerName = 'Acceso / Terminal';
      let radius = 24;

      if (isRtr || dev.name.includes('EDGE')) {
        layer = 0;
        layerName = 'Capa WAN / Borde BGP';
        radius = 32;
      } else if (dev.name.includes('CORE') || dev.type === 'switch' || dev.type === 'switch_router') {
        layer = 1;
        layerName = 'Capa Core L3 / Agregación';
        radius = 30;
      } else if (dev.type === 'radio_link') {
        layer = 1;
        layerName = 'Transporte Inalámbrico / Radioenlace';
        radius = 28;
      } else if (dev.type === 'server_pc') {
        layer = 2;
        layerName = 'Capa Servidores / Cómputo';
        radius = 26;
      } else if (dev.type === 'ups' || dev.type === 'generator' || dev.type === 'battery_bank') {
        layer = 2;
        layerName = 'Infraestructura de Energía Crítica';
        radius = 26;
      } else {
        layer = 3;
        layerName = getDeviceTypeLabel(dev.type);
        radius = 22;
      }

      const saved = savedPositions[dev.id];

      return {
        id: dev.id,
        name: dev.name,
        hostname: dev.hostname,
        ip: dev.ipAddress,
        mac: dev.macAddress,
        type: dev.type,
        isRouter: isRtr,
        status: dev.status,
        latency: dev.ping?.currentLatencyMs ?? 0,
        packetLoss: dev.ping?.packetLossPercent ?? 0,
        uptimeDays: dev.uptimeDays ?? 0,
        location: dev.location || locMeta.name,
        locationId: locMeta.id,
        locationGroup: locMeta.groupType,
        locationName: locMeta.name,
        rackPosition: dev.rackPosition || 'Rack 1',
        vendor: dev.vendor || 'Generic',
        model: dev.model || 'Device',
        rackGroup: rackInfo.group,
        layer,
        layerName,
        device: dev,
        radius,
        isPinned: Boolean(saved?.isPinned),
        fx: saved ? saved.x : null,
        fy: saved ? saved.y : null,
      };
    });

    // 2. Generate Physical Interconnections (Links)
    const linkList: MapLink[] = [];

    const edgeDevice = nodeList.find(n => n.layer === 0) || nodeList.find(n => n.isRouter);
    const coreSwitch =
      nodeList.find(
        n => n.id !== edgeDevice?.id && (n.name.includes('CORE') || n.type === 'switch' || n.type === 'switch_router')
      ) || edgeDevice;

    if (edgeDevice && coreSwitch && edgeDevice.id !== coreSwitch.id) {
      // WAN Edge to Core Switch Trunk (10G Fiber)
      linkList.push({
        id: `link-${edgeDevice.id}-${coreSwitch.id}`,
        source: edgeDevice.id,
        target: coreSwitch.id,
        sourceId: edgeDevice.id,
        targetId: coreSwitch.id,
        sourcePort: 'ge-0/0/0 (SFP+)',
        targetPort: 'Gi1/0/48 (Trunk)',
        cableType: 'Fibra Monomodo (SMF)',
        speed: '10 Gbps',
        trafficMbps: 840.5,
        status: edgeDevice.status === 'offline' || coreSwitch.status === 'offline' ? 'down' : 'up',
        vlan: 1,
        redundant: true
      });
    }

    // Connect end devices to Core Switch
    const primarySwitch = coreSwitch || edgeDevice;

    if (primarySwitch) {
      nodeList.forEach((n, idx) => {
        if (n.id === primarySwitch.id || n.id === edgeDevice?.id) return;

        let sourcePort = `Gi1/0/${idx + 1}`;
        let targetPort = 'eth0';
        let cableType: MapLink['cableType'] = 'Cobre UTP Cat6A';
        let speed: MapLink['speed'] = '1 Gbps';
        let trafficMbps = 45.2;
        let vlan = 10;

        if (n.type === 'server_pc') {
          sourcePort = `Gi1/0/${13 + (idx % 6)}`;
          targetPort = 'bond0 (Dual SFP+)';
          cableType = 'Fibra Multimodo (OM4)';
          speed = '10 Gbps';
          trafficMbps = 480.0;
          vlan = 20;
        } else if (n.type === 'radio_link' || n.type === 'ont' || n.type === 'onu') {
          sourcePort = `SFP1/0/${(idx % 12) + 1}`;
          targetPort = n.type === 'radio_link' ? 'RF/PoE' : 'PON/GE1';
          cableType = n.type === 'radio_link' ? 'Cobre UTP Cat6A' : 'Fibra Monomodo (SMF)';
          speed = '1 Gbps';
          trafficMbps = 185.0;
          vlan = 100;
        } else if (n.type === 'ups' || n.type === 'generator' || n.type === 'battery_bank') {
          sourcePort = 'Gi1/0/45';
          targetPort = 'NMC3 (RJ45)';
          speed = '100 Mbps';
          trafficMbps = 1.8;
          vlan = 50;
        } else if (n.type === 'access_point' || n.type === 'access_control') {
          sourcePort = `Gi1/0/${19 + (idx % 8)}`;
          targetPort = 'LAN (PoE+)';
          speed = '1 Gbps';
          trafficMbps = n.type === 'access_point' ? 120.4 : 4.2;
          vlan = 35;
        } else if (n.type === 'ip_phone') {
          sourcePort = `Gi1/0/${25 + (idx % 8)}`;
          targetPort = 'LAN (PoE+)';
          speed = '100 Mbps';
          trafficMbps = 6.4;
          vlan = 30;
        } else if (n.type === 'printer') {
          sourcePort = 'Gi1/0/37';
          targetPort = 'FastEthernet';
          speed = '1 Gbps';
          trafficMbps = 14.5;
          vlan = 40;
        }

        const isDown = n.status === 'offline' || primarySwitch.status === 'offline';
        const isWarning = n.status === 'warning' || primarySwitch.status === 'warning';

        linkList.push({
          id: `link-${primarySwitch.id}-${n.id}`,
          source: primarySwitch.id,
          target: n.id,
          sourceId: primarySwitch.id,
          targetId: n.id,
          sourcePort,
          targetPort,
          cableType,
          speed,
          trafficMbps,
          status: isDown ? 'down' : isWarning ? 'warning' : 'up',
          vlan,
          redundant: n.type === 'server_pc' || n.type === 'radio_link'
        });
      });
    }

    // 3. Rack Zones metadata for physical mode (central cabinets + dynamic Nodos/Zonas)
    const rackZones: RackZone[] = [];
    const baseGroupOrder = ['rack_a1', 'rack_a4', 'rack_b2', 'rack_c1', 'sala_ups', 'rack_exp'];
    const dynamicGroups = Array.from(
      new Set(nodeList.map(n => n.rackGroup).filter(g => !baseGroupOrder.includes(g)))
    );
    const groupOrder = [...baseGroupOrder, ...dynamicGroups];

    groupOrder.forEach(gKey => {
      const gNodes = nodeList.filter(n => n.rackGroup === gKey);
      if (gNodes.length > 0) {
        const first = gNodes[0].device;
        const info = getRackGroup(first);
        rackZones.push({
          id: gKey,
          title: info.title,
          subtitle: info.subtitle,
          location: info.location,
          x: 0,
          y: 0,
          width: 220,
          height: 120,
          nodeIds: gNodes.map(n => n.id)
        });
      }
    });

    return { nodes: nodeList, links: linkList, rackZones };
  }, [devices, locations, getRackGroup]);

  // Render SVG elements in D3
  const renderGraphElements = useCallback(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    const nodeById = new Map<string, MapNode>(nodes.map(n => [n.id, n]));
    const linkById = new Map<string, MapLink>(links.map(l => [l.id, l]));
    const rackById = new Map<string, RackZone>(rackZones.map(r => [r.id, r]));

    // Update Rack Enclosures (physical_rack mode)
    svg.selectAll<SVGGElement, unknown>('g.rack-zone').each(function () {
      const rackId = this.getAttribute('data-rack-id');
      const rz = rackId ? rackById.get(rackId) : undefined;
      if (!rz) return;
      const group = d3.select(this);
      group.attr('transform', `translate(${rz.x}, ${rz.y})`);
      group.select('.rack-zone-box').attr('width', rz.width).attr('height', rz.height);
      group.select('.rack-zone-header').attr('width', rz.width);
      group.select('.rack-zone-count').attr('x', rz.width - 10);
    });

    // Update Links (Visible lines + hit areas)
    svg.selectAll<SVGLineElement, MapLink>('line.topo-link, line.topo-link-hit').each(function (datum) {
      const linkId = this.getAttribute('data-link-id');
      const d = (linkId ? linkById.get(linkId) : undefined) ?? datum;
      if (!d) return;
      const s = typeof d.source === 'object' ? d.source : nodeById.get(d.source);
      const t = typeof d.target === 'object' ? d.target : nodeById.get(d.target);
      if (s && t && s.x != null && s.y != null && t.x != null && t.y != null) {
        d3.select(this).attr('x1', s.x).attr('y1', s.y).attr('x2', t.x).attr('y2', t.y);
      }
    });

    // Update Link Badges (bandwidth label in the middle)
    svg.selectAll<SVGGElement, MapLink>('g.topo-link-badge').each(function (datum) {
      const linkId = this.getAttribute('data-link-id');
      const d = (linkId ? linkById.get(linkId) : undefined) ?? datum;
      if (!d) return;
      const s = typeof d.source === 'object' ? d.source : nodeById.get(d.source);
      const t = typeof d.target === 'object' ? d.target : nodeById.get(d.target);
      if (s && t && s.x != null && s.y != null && t.x != null && t.y != null) {
        const midX = (s.x + t.x) / 2;
        const midY = (s.y + t.y) / 2;
        d3.select(this).attr('transform', `translate(${midX}, ${midY})`);
      }
    });

    // Update Port Labels at line ends
    svg.selectAll<SVGGElement, MapLink>('g.topo-port-labels').each(function (datum) {
      const linkId = this.getAttribute('data-link-id');
      const d = (linkId ? linkById.get(linkId) : undefined) ?? datum;
      if (!d) return;
      const s = typeof d.source === 'object' ? d.source : nodeById.get(d.source);
      const t = typeof d.target === 'object' ? d.target : nodeById.get(d.target);
      if (s && t && s.x != null && s.y != null && t.x != null && t.y != null) {
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const ux = dx / len;
        const uy = dy / len;

        // Source port position (38px from source node)
        const spX = s.x + ux * 38;
        const spY = s.y + uy * 38;

        // Target port position (38px from target node)
        const tpX = t.x - ux * 38;
        const tpY = t.y - uy * 38;

        d3.select(this).select('.port-source').attr('transform', `translate(${spX}, ${spY})`);
        d3.select(this).select('.port-target').attr('transform', `translate(${tpX}, ${tpY})`);
      }
    });

    // Update Nodes
    svg.selectAll<SVGGElement, MapNode>('g.topo-node').each(function (datum) {
      const nodeId = this.getAttribute('data-node-id');
      const d = (nodeId ? nodeById.get(nodeId) : undefined) ?? datum;
      if (d && d.x != null && d.y != null) {
        d3.select(this).attr('transform', `translate(${d.x}, ${d.y})`);
      }
    });
  }, [nodes, links, rackZones]);

  const renderGraphElementsRef = useRef(renderGraphElements);
  useEffect(() => {
    renderGraphElementsRef.current = renderGraphElements;
  }, [renderGraphElements]);

  // Compute Layout Positions (Physical, Hierarchical, Radial, Force)
  const applyLayout = useCallback(
    (mode: TopologyLayoutMode, width: number, height: number, customPositions?: Record<string, { x: number; y: number }>) => {
      const padding = 60;
      const effectiveW = Math.max(width, 950);
      const effectiveH = Math.max(height, 620);

      // Stop previous simulation
      if (simulationRef.current) {
        simulationRef.current.stop();
      }

      if (mode === 'physical_rack') {
        // Physical Rack Cabinets layout (organized in structured columns/bays)
        const cols = Math.max(1, rackZones.length <= 4 ? rackZones.length : 3);
        const rackWidth = Math.floor((effectiveW - padding * 2 - (cols - 1) * 35) / cols);
        const rackHeight = Math.floor((effectiveH - 120) / (cols > 3 ? 2 : 1));

        rackZones.forEach((rz, rIdx) => {
          const col = rIdx % cols;
          const row = Math.floor(rIdx / cols);
          rz.x = padding + col * (rackWidth + 35);
          rz.y = 80 + row * (rackHeight + 40);
          rz.width = rackWidth;
          rz.height = rackHeight;

          const rNodes = nodes.filter(n => rz.nodeIds.includes(n.id));
          const nodeSpacing = (rz.height - 70) / Math.max(rNodes.length, 1);

          rNodes.forEach((node, nIdx) => {
            const override = customPositions?.[node.id];
            node.x = override ? override.x : rz.x + rz.width / 2;
            node.y = override ? override.y : rz.y + 60 + nIdx * nodeSpacing;
            if (override) {
              node.fx = override.x;
              node.fy = override.y;
            } else if (isPinModeActive) {
              node.fx = node.x;
              node.fy = node.y;
            } else {
              node.fx = null;
              node.fy = null;
            }
          });
        });
      } else if (mode === 'hierarchical') {
        // Spine & Leaf Layers: Layer 0 (WAN) -> Layer 1 (Core) -> Layer 2 (Servers/UPS) -> Layer 3 (Access)
        const layers = [0, 1, 2, 3];
        const layerY = [110, 260, 420, 560];

        layers.forEach((lNum, lIdx) => {
          const lNodes = nodes.filter(n => n.layer === lNum);
          const stepX = effectiveW / (lNodes.length + 1);

          lNodes.forEach((node, nIdx) => {
            const override = customPositions?.[node.id];
            node.x = override ? override.x : (nIdx + 1) * stepX;
            node.y = override ? override.y : layerY[lIdx];
            if (override) {
              node.fx = override.x;
              node.fy = override.y;
            } else if (isPinModeActive) {
              node.fx = node.x;
              node.fy = node.y;
            } else {
              node.fx = null;
              node.fy = null;
            }
          });
        });
      } else if (mode === 'radial') {
        // Circular / Star layout around the Core Switch
        const cx = effectiveW / 2;
        const cy = effectiveH / 2 + 10;
        const coreNode = nodes.find(n => n.layer === 1) || nodes[0];

        if (coreNode) {
          coreNode.x = cx;
          coreNode.y = cy;
          coreNode.fx = cx;
          coreNode.fy = cy;
        }

        const outerNodes = nodes.filter(n => n.id !== coreNode?.id);
        const radius = Math.min(effectiveW, effectiveH) * 0.36;

        outerNodes.forEach((node, idx) => {
          const angle = (idx / Math.max(outerNodes.length, 1)) * 2 * Math.PI - Math.PI / 2;
          const override = customPositions?.[node.id];
          node.x = override ? override.x : cx + radius * Math.cos(angle);
          node.y = override ? override.y : cy + radius * Math.sin(angle);
          if (override) {
            node.fx = override.x;
            node.fy = override.y;
          } else if (isPinModeActive) {
            node.fx = node.x;
            node.fy = node.y;
          } else {
            node.fx = null;
            node.fy = null;
          }
        });
      } else if (mode === 'force') {
        // D3 Force-Directed Simulation
        nodes.forEach(node => {
          const override = customPositions?.[node.id];
          if (override) {
            node.fx = override.x;
            node.fy = override.y;
          } else {
            node.fx = null;
            node.fy = null;
          }
        });

        const sim = d3
          .forceSimulation<MapNode, MapLink>(nodes)
          .force(
            'link',
            d3
              .forceLink<MapNode, MapLink>(links)
              .id(d => d.id)
              .distance(d => (d.speed === '10 Gbps' ? 140 : 180))
          )
          .force('charge', d3.forceManyBody().strength(-480))
          .force('center', d3.forceCenter(effectiveW / 2, effectiveH / 2))
          .force('collision', d3.forceCollide<MapNode>().radius(d => d.radius + 35))
          .alphaDecay(0.04);

        sim.on('tick', () => {
          renderGraphElementsRef.current();
        });

        simulationRef.current = sim;
      }
    },
    [nodes, links, rackZones, isPinModeActive]
  );

  // Initialize and redraw the D3 canvas whenever layoutMode, dimensions, or filters change
  useEffect(() => {
    if (!svgRef.current) return;

    let customPositions: Record<string, { x: number; y: number }> | undefined;
    try {
      const saved = localStorage.getItem(STORAGE_KEY_POSITIONS);
      if (saved) customPositions = JSON.parse(saved);
    } catch {
      // ignore
    }

    applyLayout(layoutMode, dimensions.width, dimensions.height, customPositions);

    const svg = d3.select(svgRef.current);
    const g = svg.select<SVGGElement>('g.main-topology-stage');

    // Attach Zoom & Pan
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.4, 3.0])
      .on('zoom', event => {
        g.attr('transform', event.transform);
      });

    svg.call(zoom);
    zoomBehaviorRef.current = zoom;

    if (dimensions.width < 920) {
      const fitScale = Math.max(0.4, Math.min(0.95, (dimensions.width - 16) / 960));
      svg.call(zoom.transform, d3.zoomIdentity.translate(8, 8).scale(fitScale));
    } else {
      svg.call(zoom.transform, d3.zoomIdentity);
    }

    // Bind D3 datum onto React-rendered nodes so drag & drop receives valid MapNode objects
    const nodeById = new Map(nodes.map(n => [n.id, n]));
    const nodeSelection = svg.selectAll<SVGGElement, MapNode>('g.topo-node');
    nodeSelection.each(function () {
      const nodeId = this.getAttribute('data-node-id');
      const node = nodeId ? nodeById.get(nodeId) : undefined;
      if (node) {
        d3.select(this).datum(node);
      }
    });

    // Attach Drag & Drop to Nodes
    const drag = d3
      .drag<SVGGElement, MapNode>()
      .on('start', (event, d) => {
        if (!d) return;
        if (simulationRef.current) simulationRef.current.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on('drag', (event, d) => {
        if (!d) return;
        d.fx = event.x;
        d.fy = event.y;
        d.x = event.x;
        d.y = event.y;
        renderGraphElementsRef.current();
      })
      .on('end', (event, d) => {
        if (!d) return;
        if (simulationRef.current) simulationRef.current.alphaTarget(0);
        if (!isPinModeActive && layoutMode !== 'physical_rack' && layoutMode !== 'hierarchical') {
          d.fx = null;
          d.fy = null;
        }
      });

    nodeSelection.call(drag);

    // Trigger initial render
    renderGraphElementsRef.current();

    return () => {
      if (simulationRef.current) {
        simulationRef.current.stop();
      }
    };
  }, [layoutMode, dimensions, nodes, applyLayout, renderGraphElements, isPinModeActive, showPortLabels, showBandwidthBadges]);

  // Filtered nodes & links
  const filteredNodes = useMemo(() => {
    return nodes.filter(n => {
      const matchesSearch =
        searchQuery.trim() === '' ||
        n.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.ip.includes(searchQuery) ||
        n.model.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.vendor.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.locationName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.rackPosition.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === 'all' || n.status === statusFilter;
      const matchesLocGroup = locationGroupFilter === 'all' || n.locationGroup === locationGroupFilter;
      const matchesLocId = locationIdFilter === 'all' || n.locationId === locationIdFilter;

      let matchesType = true;
      if (typeFilter === 'switches') matchesType = n.type === 'switch' || (n.type === 'switch_router' && !n.isRouter);
      else if (typeFilter === 'routers') matchesType = n.isRouter;
      else if (typeFilter !== 'all') matchesType = n.type === typeFilter;

      return matchesSearch && matchesStatus && matchesLocGroup && matchesLocId && matchesType;
    });
  }, [nodes, searchQuery, statusFilter, locationGroupFilter, locationIdFilter, typeFilter]);

  const filteredNodeIds = useMemo(() => new Set(filteredNodes.map(n => n.id)), [filteredNodes]);

  // Zoom Action Helpers
  const handleZoomIn = () => {
    if (svgRef.current && zoomBehaviorRef.current) {
      d3.select(svgRef.current).transition().duration(250).call(zoomBehaviorRef.current.scaleBy, 1.3);
    }
  };

  const handleZoomOut = () => {
    if (svgRef.current && zoomBehaviorRef.current) {
      d3.select(svgRef.current).transition().duration(250).call(zoomBehaviorRef.current.scaleBy, 0.75);
    }
  };

  const handleResetZoom = () => {
    if (svgRef.current && zoomBehaviorRef.current) {
      d3.select(svgRef.current).transition().duration(350).call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
    }
  };

  // Node Selection Handlers
  const handleNodeClick = (node: MapNode, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedNodeId(node.id);
    setSelectedLinkId(null);
  };

  const handleLinkClick = (link: MapLink, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedLinkId(link.id);
    setSelectedNodeId(null);
  };

  const handleCanvasClick = () => {
    setSelectedNodeId(null);
    setSelectedLinkId(null);
  };

  // Pin & Save Custom Positions
  const handlePinNode = (nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;

    node.isPinned = !node.isPinned;
    if (node.isPinned) {
      node.fx = node.x;
      node.fy = node.y;
    } else {
      node.fx = null;
      node.fy = null;
    }
    renderGraphElements();
  };

  const handleSavePositions = () => {
    const positions: Record<string, { x: number; y: number; isPinned: boolean }> = {};
    nodes.forEach(n => {
      if (n.x != null && n.y != null) {
        positions[n.id] = {
          x: Math.round(n.x),
          y: Math.round(n.y),
          isPinned: true
        };
      }
    });

    try {
      localStorage.setItem(STORAGE_KEY_POSITIONS, JSON.stringify(positions));
      setSavedPositionsCount(Object.keys(positions).length);
      setIsPinModeActive(true);
    } catch {
      // ignore
    }
  };

  const handleResetPositions = () => {
    try {
      localStorage.removeItem(STORAGE_KEY_POSITIONS);
      setSavedPositionsCount(0);
      setIsPinModeActive(false);
      nodes.forEach(n => {
        n.isPinned = false;
        n.fx = null;
        n.fy = null;
      });
      applyLayout(layoutMode, dimensions.width, dimensions.height);
      renderGraphElements();
      handleResetZoom();
    } catch {
      // ignore
    }
  };

  // Export Topology Map as PNG image or SVG
  const handleExportMap = (format: 'png' | 'svg') => {
    if (!svgRef.current) return;

    if (format === 'svg') {
      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(svgRef.current);
      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `topologia_red_${new Date().toISOString().split('T')[0]}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      // Export as PNG via canvas
      const svg = svgRef.current;
      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(svg);
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();

      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = dimensions.width * 2;
        canvas.height = dimensions.height * 2;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.scale(2, 2);
          ctx.fillStyle = themeColors.bg;
          ctx.fillRect(0, 0, dimensions.width, dimensions.height);
          ctx.drawImage(img, 0, 0, dimensions.width, dimensions.height);
          const pngUrl = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `topologia_red_fisica_${new Date().toISOString().split('T')[0]}.png`;
          a.click();
        }
        URL.revokeObjectURL(url);
      };
      img.src = url;
    }
  };

  // Selected Node Details
  const selectedNode = useMemo(() => {
    return nodes.find(n => n.id === selectedNodeId) || null;
  }, [nodes, selectedNodeId]);

  // Selected Link Details
  const selectedLink = useMemo(() => {
    return links.find(l => l.id === selectedLinkId) || null;
  }, [links, selectedLinkId]);

  // Connected links for selected node
  const selectedNodeLinks = useMemo(() => {
    if (!selectedNodeId) return [];
    return links.filter(l => l.sourceId === selectedNodeId || l.targetId === selectedNodeId);
  }, [links, selectedNodeId]);

  // Helper to render Device Icon in UI
  const getDeviceIconComponent = (dev: NetworkDevice) => {
    return renderDeviceIcon(dev, 'w-4 h-4 text-[#141414]');
  };

  return (
    <div className="space-y-3 pb-8">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER & STUDIO CONTROLS BAR */}
      {/* ========================================================================= */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 shadow-none">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#141414]/15 pb-3">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-[#141414] text-[#FFFFFF] rounded-sm border border-[#141414] shrink-0">
              <GitFork className="w-5 h-5 text-[#38BDF8]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-serif font-bold text-[#141414] tracking-tight">
                  Mapa de Red & Topología Física
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 bg-[#E0F2FE] text-[#0284C7] font-bold border border-[#BAE6FD] rounded-xs">
                  INTERACTIVO
                </span>
                {savedPositionsCount > 0 && (
                  <span className="text-[10px] font-mono px-2 py-0.5 bg-[#FEF3C7] text-[#92400E] font-bold border border-[#FDE68A] rounded-xs flex items-center space-x-1">
                    <Pin className="w-2.5 h-2.5" />
                    <span>{savedPositionsCount} Fijados</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[#555555] font-sans mt-0.5">
                Organización visual de equipos, enlaces de fibra/cobre, puertos físicos e interconexiones de infraestructura.
              </p>
            </div>
          </div>

          {/* Export & Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSavePositions}
              className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] rounded-sm text-xs font-serif font-bold flex items-center space-x-1.5 transition-all cursor-pointer group"
              title="Guardar coordenadas actuales de los nodos en este navegador"
            >
              <Save className="w-3.5 h-3.5 text-[#0284C7] group-hover:text-[#FFFFFF]" />
              <span>Guardar Disposición</span>
            </button>

            {savedPositionsCount > 0 && (
              <button
                onClick={handleResetPositions}
                className="px-2.5 py-1.5 bg-[#FFFFFF] hover:bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C] rounded-sm text-xs font-serif font-bold flex items-center space-x-1 transition-all cursor-pointer"
                title="Restablecer posiciones al cálculo automático"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restablecer</span>
              </button>
            )}

            <div className="relative group/export">
              <button
                onClick={() => setExportMenuOpen(prev => !prev)}
                className="px-3 py-1.5 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] border border-[#141414] rounded-sm text-xs font-serif font-bold flex items-center space-x-1.5 transition-all cursor-pointer shadow-xs"
                title="Descargar diagrama de topología"
              >
                <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Exportar Mapa</span>
                <ChevronDown className="w-3 h-3 text-[#CCCCCC]" />
              </button>
              <div className={`absolute right-0 top-full mt-1 w-44 bg-[#FFFFFF] border border-[#141414] rounded-sm shadow-xl z-40 py-1 text-xs font-mono ${exportMenuOpen ? 'block' : 'hidden group-hover/export:block'}`}>
                <button
                  onClick={() => {
                    handleExportMap('png');
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#F6F5F2] text-[#141414] flex items-center justify-between"
                >
                  <span>Imagen PNG (.png)</span>
                  <span className="text-[10px] text-[#555555]">2x HD</span>
                </button>
                <button
                  onClick={() => {
                    handleExportMap('svg');
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#F6F5F2] text-[#141414] flex items-center justify-between border-t border-[#141414]/10"
                >
                  <span>Vectorial SVG (.svg)</span>
                  <span className="text-[10px] text-[#555555]">Escalable</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Controls & Modes Toolbar */}
        <div className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Layout Mode Selector (4 modes) */}
          <div className="md:col-span-6 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-serif font-bold text-[#141414] mr-1 flex items-center space-x-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Modo de Organización:</span>
            </span>

            <button
              onClick={() => {
                setLayoutMode('physical_rack');
                applyLayout('physical_rack', dimensions.width, dimensions.height);
                handleResetZoom();
              }}
              className={`px-2.5 py-1 text-xs font-serif font-bold rounded-sm border transition-all cursor-pointer ${
                layoutMode === 'physical_rack'
                  ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] shadow-xs'
                  : 'bg-[#F6F5F2] text-[#141414] border-[#141414]/20 hover:border-[#141414]'
              }`}
              title="Organizar equipos según sus Racks y Gabinetes físicos reales"
            >
              🏢 Física por Racks
            </button>

            <button
              onClick={() => {
                setLayoutMode('hierarchical');
                applyLayout('hierarchical', dimensions.width, dimensions.height);
                handleResetZoom();
              }}
              className={`px-2.5 py-1 text-xs font-serif font-bold rounded-sm border transition-all cursor-pointer ${
                layoutMode === 'hierarchical'
                  ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] shadow-xs'
                  : 'bg-[#F6F5F2] text-[#141414] border-[#141414]/20 hover:border-[#141414]'
              }`}
              title="Organizar en capas de telecomunicaciones: WAN → Core → Servidores → Terminales"
            >
              🌲 Jerárquica L2/L3
            </button>

            <button
              onClick={() => {
                setLayoutMode('radial');
                applyLayout('radial', dimensions.width, dimensions.height);
                handleResetZoom();
              }}
              className={`px-2.5 py-1 text-xs font-serif font-bold rounded-sm border transition-all cursor-pointer ${
                layoutMode === 'radial'
                  ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] shadow-xs'
                  : 'bg-[#F6F5F2] text-[#141414] border-[#141414]/20 hover:border-[#141414]'
              }`}
              title="Distribución orbital concéntrica alrededor del switch central"
            >
              ⭕ Radial / Estrella
            </button>

            <button
              onClick={() => {
                setLayoutMode('force');
                applyLayout('force', dimensions.width, dimensions.height);
              }}
              className={`px-2.5 py-1 text-xs font-serif font-bold rounded-sm border transition-all cursor-pointer ${
                layoutMode === 'force'
                  ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] shadow-xs'
                  : 'bg-[#F6F5F2] text-[#141414] border-[#141414]/20 hover:border-[#141414]'
              }`}
              title="Fuerzas dinámicas elásticas con simulación gravitacional en tiempo real"
            >
              ⚛️ Fuerza D3
            </button>
          </div>

          {/* Quick Filter & Display Toggles */}
          <div className="md:col-span-6 flex flex-wrap items-center justify-start md:justify-end gap-2">
            {/* Search Input */}
            <div className="relative w-full sm:w-44">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#555555]" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar nodo o IP..."
                className="w-full pl-8 pr-3 py-1 bg-[#F6F5F2] border border-[#141414]/20 rounded-sm text-xs font-mono text-[#141414] placeholder-[#888888] focus:bg-[#FFFFFF] focus:border-[#141414] focus:outline-none"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#888888] hover:text-[#141414]"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Toggle Port Labels */}
            <button
              onClick={() => setShowPortLabels(!showPortLabels)}
              className={`px-2.5 py-1 text-xs font-mono rounded-sm border flex items-center space-x-1 transition-all cursor-pointer ${
                showPortLabels
                  ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                  : 'bg-[#F6F5F2] text-[#555555] border-[#141414]/20'
              }`}
              title="Mostrar u ocultar nombres de puertos en los extremos de los enlaces"
            >
              <Cable className="w-3 h-3" />
              <span>Puertos</span>
            </button>

            {/* Toggle Traffic Flow */}
            <button
              onClick={() => setShowTrafficAnimation(!showTrafficAnimation)}
              className={`px-2.5 py-1 text-xs font-mono rounded-sm border flex items-center space-x-1 transition-all cursor-pointer ${
                showTrafficAnimation
                  ? 'bg-[#E2F7E8] text-[#0A5C28] border-[#0A5C28]'
                  : 'bg-[#F6F5F2] text-[#555555] border-[#141414]/20'
              }`}
              title="Activar o pausar pulsos de tráfico sobre los enlaces"
            >
              <Activity className="w-3 h-3" />
              <span>Flujo</span>
            </button>

            {/* Toggle Bandwidth Badges */}
            <button
              onClick={() => setShowBandwidthBadges(!showBandwidthBadges)}
              className={`px-2.5 py-1 text-xs font-mono rounded-sm border flex items-center space-x-1 transition-all cursor-pointer ${
                showBandwidthBadges
                  ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                  : 'bg-[#F6F5F2] text-[#555555] border-[#141414]/20'
              }`}
              title="Mostrar u ocultar etiquetas de Mbps en los enlaces"
            >
              <span>Mbps</span>
            </button>
          </div>
        </div>

        {/* 3. Sub-filter Pills Row */}
        <div className="mt-2.5 pt-2 border-t border-[#141414]/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#555555] font-serif font-bold text-xs mr-1">Ubicación:</span>
            {([
              { id: 'all', label: 'Todas' },
              { id: 'nodo', label: 'Nodos' },
              { id: 'zona', label: 'Zonas' }
            ] as const).map(grp => (
              <button
                key={grp.id}
                onClick={() => {
                  setLocationGroupFilter(grp.id);
                  setLocationIdFilter('all');
                }}
                className={`px-2 py-0.5 rounded-xs border text-[11px] cursor-pointer transition-all ${
                  locationGroupFilter === grp.id
                    ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] font-bold'
                    : 'bg-[#FFFFFF] text-[#555555] border-[#141414]/20 hover:border-[#141414]'
                }`}
              >
                {grp.label}
              </button>
            ))}

            <select
              value={locationIdFilter}
              onChange={(e) => setLocationIdFilter(e.target.value)}
              className="px-2 py-0.5 bg-[#FFFFFF] border border-[#141414]/30 rounded-xs text-[11px] font-serif text-[#141414] cursor-pointer"
            >
              <option value="all">Todos los sitios ({locations.length})</option>
              {locations
                .filter(l => locationGroupFilter === 'all' || l.groupType === locationGroupFilter)
                .map(loc => (
                  <option key={loc.id} value={loc.id}>
                    [{loc.groupType === 'zona' ? 'Zona' : 'Nodo'}] {loc.name}
                  </option>
                ))}
            </select>

            <span className="text-[#CCCCCC] mx-1">|</span>

            <span className="text-[#555555] font-serif font-bold text-xs mr-1">Tipo:</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-2 py-0.5 bg-[#FFFFFF] border border-[#141414]/30 rounded-xs text-[11px] font-serif text-[#141414] cursor-pointer"
            >
              <option value="all">Todos los tipos</option>
              <option value="routers">Routers</option>
              <option value="switches">Switches</option>
              {DEVICE_TYPE_CATALOG.filter(m => m.type !== 'router' && m.type !== 'switch').map(meta => (
                <option key={meta.type} value={meta.type}>{meta.label}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#555555] font-serif font-bold text-xs mr-1">Estado:</span>
            {[
              { id: 'all', label: 'Todos' },
              { id: 'online', label: 'Normal', color: 'text-[#0A5C28]' },
              { id: 'warning', label: 'Aviso', color: 'text-[#B45309]' },
              { id: 'offline', label: 'Crítico', color: 'text-[#9B1C1C]' }
            ].map(item => (
              <button
                key={item.id}
                onClick={() => setStatusFilter(item.id as any)}
                className={`px-2 py-0.5 rounded-xs border text-[11px] cursor-pointer transition-all ${
                  statusFilter === item.id
                    ? 'bg-[#141414] text-[#FFFFFF] border-[#141414] font-bold'
                    : `bg-[#FFFFFF] ${item.color || 'text-[#555555]'} border-[#141414]/20 hover:border-[#141414]`
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. MAIN MAP CANVAS & TOPOLOGY INSPECTOR STAGE */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Interactive SVG Canvas Area */}
        <div
          ref={containerRef}
          className="lg:col-span-8 xl:col-span-9 min-w-0 h-[440px] sm:h-[540px] lg:h-[660px] xl:h-[720px] bg-[#FFFFFF] border border-[#141414] rounded-sm relative overflow-hidden flex flex-col shadow-none select-none"
        >
          {/* Floating Canvas Camera Controls */}
          <div className="absolute top-3 left-3 z-20 flex items-center space-x-1 bg-[#FFFFFF]/95 backdrop-blur-xs p-1 rounded-sm border border-[#141414] shadow-xs">
            <button
              onClick={handleZoomIn}
              className="p-1.5 hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] rounded-xs transition-colors"
              title="Acercar Zoom (+)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleZoomOut}
              className="p-1.5 hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] rounded-xs transition-colors"
              title="Alejar Zoom (-)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <div className="w-[1px] h-4 bg-[#141414]/20 mx-0.5"></div>
            <button
              onClick={handleResetZoom}
              className="p-1.5 hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] rounded-xs transition-colors flex items-center space-x-1 text-[11px] font-mono"
              title="Centrar y reajustar escala"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Centrar</span>
            </button>
          </div>

          {/* Floating Instructions & Status Badge */}
          <div className="absolute top-3 right-3 z-20 bg-[#FFFFFF]/95 backdrop-blur-xs px-2.5 py-1 rounded-sm border border-[#141414] text-[11px] font-mono text-[#555555] shadow-xs hidden sm:flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-[#0A5C28] animate-pulse"></span>
            <span>{nodes.length} Nodos</span>
            <span>•</span>
            <span>{links.length} Enlaces Físicos</span>
            <span>•</span>
            <span className="text-[#141414] font-bold">Arrastra los nodos libremente</span>
          </div>

          {/* SVG Canvas Element */}
          <svg
            ref={svgRef}
            width="100%"
            height="100%"
            className="w-full h-full block cursor-grab active:cursor-grabbing"
            onClick={handleCanvasClick}
          >
            <defs>
              {/* Pattern for Engineering Grid Background */}
              <pattern id="network-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke={themeColors.gridLines} strokeWidth="1" />
                <circle cx="0" cy="0" r="1.5" fill={themeColors.gridLines} />
              </pattern>

              {/* Marker Arrow for Directed Links */}
              <marker
                id="arrow-head"
                viewBox="0 0 10 10"
                refX="28"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9 5 L 0 9 z" fill={themeColors.border} />
              </marker>

              {/* Marker Glow Filter */}
              <filter id="node-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#0284C7" floodOpacity="0.4" />
              </filter>
            </defs>

            {/* Background Grid */}
            <rect width="100%" height="100%" fill="url(#network-grid)" />

            {/* Main Transformable Topology Stage */}
            <g className="main-topology-stage">
              {/* 1. PHYSICAL RACK ENCLOSURES (Only shown in physical_rack layout) */}
              {layoutMode === 'physical_rack' && (
                <g className="rack-enclosures">
                  {rackZones.map(rz => (
                    <g key={rz.id} data-rack-id={rz.id} className="rack-zone" transform={`translate(${rz.x}, ${rz.y})`}>
                      {/* Rack Cabinet Outer Box */}
                      <rect
                        className="rack-zone-box"
                        width={rz.width}
                        height={rz.height}
                        rx="4"
                        fill={themeColors.rackBg}
                        stroke={themeColors.rackBorder}
                        strokeWidth="1.5"
                        strokeDasharray="4 2"
                      />
                      {/* Rack Top Header Plate */}
                      <rect
                        className="rack-zone-header"
                        width={rz.width}
                        height="26"
                        rx="3"
                        fill="#141414"
                        stroke="#141414"
                      />
                      <text
                        x="10"
                        y="17"
                        fill="#FFFFFF"
                        fontSize="11"
                        fontFamily="serif"
                        fontWeight="bold"
                        letterSpacing="0.5"
                      >
                        {rz.title}
                      </text>
                      <text
                        className="rack-zone-count"
                        x={rz.width - 10}
                        y="17"
                        textAnchor="end"
                        fill="#94A3B8"
                        fontSize="9"
                        fontFamily="monospace"
                      >
                        {rz.nodeIds.length} Equipos
                      </text>

                      {/* Rack Location Subtitle */}
                      <text
                        x="10"
                        y="42"
                        fill={themeColors.textSecondary}
                        fontSize="9.5"
                        fontFamily="monospace"
                      >
                        {rz.subtitle}
                      </text>
                    </g>
                  ))}
                </g>
              )}

              {/* 2. PHYSICAL INTERCONNECTION LINKS */}
              <g className="links-group">
                {links.map(link => {
                  const s = typeof link.source === 'object' ? link.source : nodes.find(n => n.id === link.source);
                  const t = typeof link.target === 'object' ? link.target : nodes.find(n => n.id === link.target);
                  if (!s || !t) return null;

                  const isFilteredOut = !filteredNodeIds.has(s.id) || !filteredNodeIds.has(t.id);
                  const isSelected = selectedLinkId === link.id;
                  const isHighlighted =
                    selectedNodeId === s.id ||
                    selectedNodeId === t.id ||
                    hoveredNodeId === s.id ||
                    hoveredNodeId === t.id;

                  // Stroke styling based on speed and cable
                  const strokeWidth = link.speed === '10 Gbps' ? 3.5 : link.speed === '1 Gbps' ? 2.2 : 1.5;
                  const strokeColor =
                    link.status === 'down'
                      ? themeColors.linkDown
                      : link.status === 'warning'
                      ? themeColors.linkWarning
                      : isSelected || isHighlighted
                      ? '#0284C7'
                      : link.cableType.includes('Fibra')
                      ? '#2563EB'
                      : themeColors.border;

                  const strokeDash = link.status === 'down' ? '6 4' : link.redundant ? 'none' : 'none';

                  return (
                    <g
                      key={link.id}
                      className="cursor-pointer group"
                      onClick={e => handleLinkClick(link, e)}
                      opacity={isFilteredOut ? 0.2 : 1}
                    >
                      {/* Invisible fat hit area for easy link clicking */}
                      <line
                        data-link-id={link.id}
                        className="topo-link-hit"
                        x1={s.x ?? 0}
                        y1={s.y ?? 0}
                        x2={t.x ?? 0}
                        y2={t.y ?? 0}
                        stroke="transparent"
                        strokeWidth="16"
                      />

                      {/* Visible Link Line */}
                      <line
                        data-link-id={link.id}
                        className="topo-link transition-colors"
                        x1={s.x ?? 0}
                        y1={s.y ?? 0}
                        x2={t.x ?? 0}
                        y2={t.y ?? 0}
                        stroke={strokeColor}
                        strokeWidth={isSelected ? strokeWidth + 2 : strokeWidth}
                        strokeDasharray={strokeDash}
                      />

                      {/* Animated traffic flow pulse (moving circle along the link) */}
                      {showTrafficAnimation && link.status === 'up' && s.x != null && t.x != null && (
                        <circle
                          r={link.speed === '10 Gbps' ? 3.5 : 2.5}
                          fill={link.cableType.includes('Fibra') ? '#38BDF8' : '#0A5C28'}
                          opacity="0.85"
                        >
                          <animate
                            attributeName="cx"
                            from={s.x}
                            to={t.x}
                            dur={link.speed === '10 Gbps' ? '1.2s' : '2.2s'}
                            repeatCount="indefinite"
                          />
                          <animate
                            attributeName="cy"
                            from={s.y ?? 0}
                            to={t.y ?? 0}
                            dur={link.speed === '10 Gbps' ? '1.2s' : '2.2s'}
                            repeatCount="indefinite"
                          />
                        </circle>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* 3. PORT LABELS ON LINK ENDS */}
              {showPortLabels && (
                <g className="port-labels-group pointer-events-none">
                  {links.map(link => {
                    const s = typeof link.source === 'object' ? link.source : nodes.find(n => n.id === link.source);
                    const t = typeof link.target === 'object' ? link.target : nodes.find(n => n.id === link.target);
                    if (!s || !t || s.x == null || t.x == null) return null;

                    const isFilteredOut = !filteredNodeIds.has(s.id) || !filteredNodeIds.has(t.id);
                    if (isFilteredOut) return null;

                    const dx = (t.x ?? 0) - (s.x ?? 0);
                    const dy = (t.y ?? 0) - (s.y ?? 0);
                    const len = Math.sqrt(dx * dx + dy * dy) || 1;
                    const ux = dx / len;
                    const uy = dy / len;

                    const spX = (s.x ?? 0) + ux * 42;
                    const spY = (s.y ?? 0) + uy * 42;
                    const tpX = (t.x ?? 0) - ux * 42;
                    const tpY = (t.y ?? 0) - uy * 42;

                    return (
                      <g key={`ports-${link.id}`} data-link-id={link.id} className="topo-port-labels">
                        {/* Source Port */}
                        <g className="port-source" transform={`translate(${spX}, ${spY})`}>
                          <rect
                            x="-24"
                            y="-8"
                            width="48"
                            height="16"
                            rx="2"
                            fill="#FFFFFF"
                            stroke="#141414"
                            strokeWidth="0.8"
                          />
                          <text
                            x="0"
                            y="3.5"
                            textAnchor="middle"
                            fontSize="8"
                            fontFamily="monospace"
                            fontWeight="bold"
                            fill="#141414"
                          >
                            {link.sourcePort.split(' ')[0]}
                          </text>
                        </g>

                        {/* Target Port */}
                        <g className="port-target" transform={`translate(${tpX}, ${tpY})`}>
                          <rect
                            x="-24"
                            y="-8"
                            width="48"
                            height="16"
                            rx="2"
                            fill="#FFFFFF"
                            stroke="#141414"
                            strokeWidth="0.8"
                          />
                          <text
                            x="0"
                            y="3.5"
                            textAnchor="middle"
                            fontSize="8"
                            fontFamily="monospace"
                            fontWeight="bold"
                            fill="#141414"
                          >
                            {link.targetPort.split(' ')[0]}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </g>
              )}

              {/* 4. BANDWIDTH BADGES (CENTER OF LINK) */}
              {showBandwidthBadges && (
                <g className="bandwidth-badges-group pointer-events-none">
                  {links.map(link => {
                    const s = typeof link.source === 'object' ? link.source : nodes.find(n => n.id === link.source);
                    const t = typeof link.target === 'object' ? link.target : nodes.find(n => n.id === link.target);
                    if (!s || !t || s.x == null || t.x == null) return null;

                    const isFilteredOut = !filteredNodeIds.has(s.id) || !filteredNodeIds.has(t.id);
                    if (isFilteredOut) return null;

                    const midX = ((s.x ?? 0) + (t.x ?? 0)) / 2;
                    const midY = ((s.y ?? 0) + (t.y ?? 0)) / 2;

                    return (
                      <g
                        key={`badge-${link.id}`}
                        data-link-id={link.id}
                        className="topo-link-badge"
                        transform={`translate(${midX}, ${midY})`}
                      >
                        <rect
                          x="-28"
                          y="-9"
                          width="56"
                          height="18"
                          rx="2"
                          fill="#FFFFFF"
                          stroke={link.speed === '10 Gbps' ? '#2563EB' : '#141414'}
                          strokeWidth="1"
                        />
                        <text
                          x="0"
                          y="3.5"
                          textAnchor="middle"
                          fontSize="8.5"
                          fontFamily="monospace"
                          fontWeight="bold"
                          fill={link.speed === '10 Gbps' ? '#2563EB' : '#141414'}
                        >
                          {link.speed}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}

              {/* 5. TOPOLOGY NODES */}
              <g className="nodes-group">
                {nodes.map(node => {
                  const isFiltered = filteredNodeIds.has(node.id);
                  const isSelected = selectedNodeId === node.id;
                  const isHovered = hoveredNodeId === node.id;

                  const statusColor =
                    node.status === 'online'
                      ? themeColors.nodeOnline
                      : node.status === 'warning'
                      ? themeColors.nodeWarning
                      : themeColors.nodeCritical;

                  return (
                    <g
                      key={node.id}
                      data-node-id={node.id}
                      className="topo-node cursor-grab active:cursor-grabbing"
                      transform={`translate(${node.x ?? 0}, ${node.y ?? 0})`}
                      onClick={e => handleNodeClick(node, e)}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      opacity={isFiltered ? 1 : 0.25}
                    >
                      {/* Selection Halo */}
                      {isSelected && (
                        <circle
                          r={node.radius + 7}
                          fill="none"
                          stroke="#0284C7"
                          strokeWidth="2.5"
                          strokeDasharray="4 2"
                        />
                      )}

                      {/* Pin indicator badge */}
                      {node.isPinned && (
                        <circle
                          cx={node.radius - 4}
                          cy={-node.radius + 4}
                          r="5"
                          fill="#B45309"
                          stroke="#FFFFFF"
                          strokeWidth="1"
                        />
                      )}

                      {/* Main Node Circle */}
                      <circle
                        r={node.radius}
                        fill="#FFFFFF"
                        stroke={isSelected ? '#0284C7' : '#141414'}
                        strokeWidth={isSelected ? '2.5' : '1.8'}
                        filter={isSelected ? 'url(#node-glow)' : 'none'}
                      />

                      {/* Status Indicator Ring */}
                      <circle
                        r={node.radius - 3}
                        fill="none"
                        stroke={statusColor}
                        strokeWidth="2.5"
                      />

                      {/* Inner Icon Background */}
                      <circle
                        r={node.radius - 6}
                        fill={node.layer === 0 ? '#141414' : node.layer === 1 ? '#2b2b2b' : '#F6F5F2'}
                      />

                      {/* Device Type Label/Monogram */}
                      <text
                        x="0"
                        y="4"
                        textAnchor="middle"
                        fill={node.layer <= 1 ? '#FFFFFF' : '#141414'}
                        fontSize="10"
                        fontFamily="serif"
                        fontWeight="bold"
                      >
                        {node.isRouter
                          ? 'R'
                          : node.type === 'switch' || node.type === 'switch_router'
                          ? 'SW'
                          : node.type === 'generator'
                          ? 'GEN'
                          : node.type === 'battery_bank'
                          ? 'BAT'
                          : node.type === 'access_point'
                          ? 'AP'
                          : node.type === 'access_control'
                          ? 'ACC'
                          : node.type === 'radio_link'
                          ? 'RF'
                          : node.type === 'ont'
                          ? 'ONT'
                          : node.type === 'server_pc'
                          ? 'SRV'
                          : node.type === 'ups'
                          ? 'UPS'
                          : node.type === 'ip_phone'
                          ? 'TEL'
                          : node.type === 'onu'
                          ? 'ONU'
                          : 'PRN'}
                      </text>

                      {/* Device Name Label Box */}
                      <g transform={`translate(0, ${node.radius + 8})`}>
                        <rect
                          x={-Math.max(node.name.length * 3.8, 35)}
                          y="0"
                          width={Math.max(node.name.length * 7.6, 70)}
                          height="16"
                          rx="2"
                          fill="#FFFFFF"
                          stroke="#141414"
                          strokeWidth="0.8"
                        />
                        <text
                          x="0"
                          y="11.5"
                          textAnchor="middle"
                          fontSize="9.5"
                          fontFamily="serif"
                          fontWeight="bold"
                          fill="#141414"
                        >
                          {node.name}
                        </text>
                      </g>

                      {/* Device IP Address Label */}
                      <text
                        x="0"
                        y={node.radius + 33}
                        textAnchor="middle"
                        fontSize="8.5"
                        fontFamily="monospace"
                        fontWeight="bold"
                        fill="#555555"
                      >
                        {node.ip}
                      </text>
                    </g>
                  );
                })}
              </g>
            </g>
          </svg>

          {/* Floating Bottom Legend */}
          <div className="p-2.5 bg-[#EAE9E5] border-t border-[#141414] flex flex-wrap items-center justify-between text-xs font-mono text-[#555555] gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0A5C28]"></span>
                <span className="text-[#141414]">Normal</span>
              </span>
              <span className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#B45309]"></span>
                <span className="text-[#141414]">Aviso</span>
              </span>
              <span className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#9B1C1C]"></span>
                <span className="text-[#141414]">Crítico / Caído</span>
              </span>
              <span className="hidden md:inline text-[#CCCCCC]">|</span>
              <span className="flex items-center space-x-1.5">
                <span className="w-4 h-1 bg-[#2563EB] inline-block"></span>
                <span>Fibra 10G</span>
              </span>
              <span className="flex items-center space-x-1.5">
                <span className="w-4 h-0.5 bg-[#141414] inline-block"></span>
                <span>Cobre Cat6A 1G</span>
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-[11px]">
                Modo: <strong className="text-[#141414]">{layoutMode === 'physical_rack' ? 'Racks Físicos' : layoutMode === 'hierarchical' ? 'Jerarquía Spine-Leaf' : layoutMode === 'radial' ? 'Estrella Radial' : 'Fuerza D3'}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 3. TOPOLOGY SIDE INSPECTOR PANEL (RIGHT DRAWER) */}
        {/* ========================================================================= */}
        <div className="lg:col-span-4 xl:col-span-3 min-w-0 space-y-3">
          {/* A. If a NODE is selected */}
          {selectedNode ? (
            <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 shadow-none">
              <div className="flex items-start justify-between border-b border-[#141414]/15 pb-2.5 mb-3">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 bg-[#EAE9E5] rounded-sm border border-[#141414]/20">
                    {getDeviceIconComponent(selectedNode.device)}
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-sm text-[#141414] leading-tight">
                      {selectedNode.name}
                    </h3>
                    <p className="text-[10px] text-[#555555] font-mono">{selectedNode.vendor} • {selectedNode.model}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedNodeId(null)}
                  className="text-xs text-[#888888] hover:text-[#141414] font-mono"
                >
                  ✕
                </button>
              </div>

              {/* Status Badge & Pin Button */}
              <div className="flex items-center justify-between gap-2 mb-3">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-xs text-[11px] font-mono font-bold uppercase tracking-wider ${
                    selectedNode.status === 'online'
                      ? 'bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]'
                      : selectedNode.status === 'warning'
                      ? 'bg-[#FEF5E7] text-[#B45309] border border-[#B45309]'
                      : 'bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5"></span>
                  {selectedNode.status}
                </span>

                <button
                  onClick={() => handlePinNode(selectedNode.id)}
                  className={`px-2 py-1 rounded-xs text-xs font-mono flex items-center space-x-1 border transition-all cursor-pointer ${
                    selectedNode.isPinned
                      ? 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A] font-bold'
                      : 'bg-[#F6F5F2] text-[#555555] border-[#141414]/20 hover:border-[#141414]'
                  }`}
                  title="Bloquear la posición de este nodo para que no se mueva"
                >
                  <Pin className="w-3 h-3" />
                  <span>{selectedNode.isPinned ? 'Fijado' : 'Fijar Posición'}</span>
                </button>
              </div>

              {/* Physical Specifications */}
              <div className="space-y-2 text-xs font-mono bg-[#F6F5F2] p-2.5 rounded-sm border border-[#141414]/15">
                <div className="flex justify-between">
                  <span className="text-[#555555]">Dirección IP:</span>
                  <span className="text-[#141414] font-bold">{selectedNode.ip}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#555555]">Tipo de Equipo:</span>
                  <span className="text-[#141414] font-sans font-bold">{getDeviceTypeLabel(selectedNode.device)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#555555]">{selectedNode.locationGroup === 'zona' ? 'Zona:' : 'Nodo:'}</span>
                  <span className="text-[#141414] font-sans font-bold truncate max-w-[140px]">{selectedNode.locationName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#555555]">MAC Address:</span>
                  <span className="text-[#141414]">{selectedNode.mac}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#555555]">Sub-ubicación:</span>
                  <span className="text-[#141414] font-sans truncate max-w-[130px]">{selectedNode.location}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#555555]">Capa Topológica:</span>
                  <span className="text-[#0284C7] font-bold">{selectedNode.layerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#555555]">Latencia RTT:</span>
                  <span className="text-[#141414] font-bold">{selectedNode.latency.toFixed(1)} ms</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#555555]">Uptime:</span>
                  <span className="text-[#141414]">{selectedNode.uptimeDays.toFixed(1)} días</span>
                </div>
              </div>

              {/* Connected Physical Links for this node */}
              <div className="mt-3 pt-2.5 border-t border-[#141414]/15">
                <h4 className="font-serif font-bold text-xs text-[#141414] mb-2 flex items-center justify-between">
                  <span>Enlaces Físicos ({selectedNodeLinks.length})</span>
                  <span className="text-[10px] text-[#555555] font-mono">CDP / LLDP</span>
                </h4>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {selectedNodeLinks.map(lnk => {
                    const peerId = lnk.sourceId === selectedNode.id ? lnk.targetId : lnk.sourceId;
                    const peer = nodes.find(n => n.id === peerId);
                    const localPort = lnk.sourceId === selectedNode.id ? lnk.sourcePort : lnk.targetPort;
                    const remotePort = lnk.sourceId === selectedNode.id ? lnk.targetPort : lnk.sourcePort;

                    return (
                      <div
                        key={lnk.id}
                        onClick={() => setSelectedLinkId(lnk.id)}
                        className="p-2 bg-[#FFFFFF] border border-[#141414]/20 hover:border-[#141414] rounded-sm text-[11px] font-mono cursor-pointer transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#141414]">{localPort}</span>
                          <ArrowRight className="w-3 h-3 text-[#555555]" />
                          <span className="text-[#0284C7] font-bold truncate max-w-[90px]">{peer?.name}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[#555555]">
                          <span>{lnk.cableType.split(' ')[0]} • {lnk.speed}</span>
                          <span className="text-[#0A5C28] font-bold">{lnk.trafficMbps.toFixed(0)} Mbps</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Button to Open SNMP Deep-dive */}
              <button
                onClick={() => setSelectedDevice(selectedNode.device)}
                className="mt-3 w-full py-2 bg-[#141414] hover:bg-[#2b2b2b] text-[#FFFFFF] font-serif font-bold text-xs rounded-sm flex items-center justify-center space-x-2 transition-all cursor-pointer shadow-xs"
              >
                <span>Diagnóstico Completo SNMP</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#38BDF8]" />
              </button>
            </div>
          ) : selectedLink ? (
            /* B. If a LINK is selected */
            <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 shadow-none">
              <div className="flex items-start justify-between border-b border-[#141414]/15 pb-2.5 mb-3">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 bg-[#EAE9E5] rounded-sm border border-[#141414]/20">
                    <Cable className="w-4 h-4 text-[#0284C7]" />
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-sm text-[#141414]">
                      Enlace Físico de Red
                    </h3>
                    <p className="text-[10px] text-[#555555] font-mono">{selectedLink.speed} • {selectedLink.cableType}</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedLinkId(null)}
                  className="text-xs text-[#888888] hover:text-[#141414] font-mono"
                >
                  ✕
                </button>
              </div>

              {/* Link Endpoints Interconnection */}
              <div className="space-y-3 text-xs font-mono">
                {/* Endpoint A */}
                <div className="p-2.5 bg-[#F6F5F2] border border-[#141414]/20 rounded-sm">
                  <div className="text-[10px] text-[#555555] uppercase font-serif">Extremo Local (A)</div>
                  <div className="text-sm font-serif font-bold text-[#141414]">
                    {nodes.find(n => n.id === selectedLink.sourceId)?.name}
                  </div>
                  <div className="mt-1 flex justify-between text-[11px]">
                    <span className="text-[#555555]">Puerto:</span>
                    <strong className="text-[#0284C7]">{selectedLink.sourcePort}</strong>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#555555]">IP:</span>
                    <span>{nodes.find(n => n.id === selectedLink.sourceId)?.ip}</span>
                  </div>
                </div>

                <div className="flex items-center justify-center">
                  <div className="px-3 py-0.5 bg-[#141414] text-[#FFFFFF] rounded-full text-[10px] font-mono font-bold">
                    {selectedLink.speed} DÚPLEX
                  </div>
                </div>

                {/* Endpoint B */}
                <div className="p-2.5 bg-[#F6F5F2] border border-[#141414]/20 rounded-sm">
                  <div className="text-[10px] text-[#555555] uppercase font-serif">Extremo Remoto (B)</div>
                  <div className="text-sm font-serif font-bold text-[#141414]">
                    {nodes.find(n => n.id === selectedLink.targetId)?.name}
                  </div>
                  <div className="mt-1 flex justify-between text-[11px]">
                    <span className="text-[#555555]">Puerto:</span>
                    <strong className="text-[#0284C7]">{selectedLink.targetPort}</strong>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#555555]">IP:</span>
                    <span>{nodes.find(n => n.id === selectedLink.targetId)?.ip}</span>
                  </div>
                </div>

                {/* Link Telemetry Details */}
                <div className="space-y-1.5 pt-2 border-t border-[#141414]/15">
                  <div className="flex justify-between">
                    <span className="text-[#555555]">Medio de Transmisión:</span>
                    <span className="text-[#141414] font-bold">{selectedLink.cableType}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#555555]">VLAN Troncal:</span>
                    <span className="text-[#2563EB] font-bold">VLAN {selectedLink.vlan}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#555555]">Tráfico Actual:</span>
                    <span className="text-[#0A5C28] font-bold">{selectedLink.trafficMbps.toFixed(1)} Mbps</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#555555]">Estado Operativo:</span>
                    <span className={`font-bold ${selectedLink.status === 'up' ? 'text-[#0A5C28]' : 'text-[#9B1C1C]'}`}>
                      {selectedLink.status === 'up' ? 'ACTIVO (UP)' : 'CAÍDO (DOWN)'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* C. Default Overview Inspector */
            <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 shadow-none space-y-3">
              <div className="flex items-center space-x-2 border-b border-[#141414]/15 pb-2">
                <Info className="w-4 h-4 text-[#141414]" />
                <h3 className="font-serif font-bold text-sm text-[#141414]">
                  Resumen de Topología
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center font-mono">
                <div className="p-2 bg-[#F6F5F2] rounded-sm border border-[#141414]/10">
                  <span className="block text-lg font-bold text-[#141414]">{nodes.length}</span>
                  <span className="text-[10px] text-[#555555] font-serif">Equipos Físicos</span>
                </div>
                <div className="p-2 bg-[#F6F5F2] rounded-sm border border-[#141414]/10">
                  <span className="block text-lg font-bold text-[#0284C7]">{links.length}</span>
                  <span className="text-[10px] text-[#555555] font-serif">Enlaces Físicos</span>
                </div>
                <div className="p-2 bg-[#F6F5F2] rounded-sm border border-[#141414]/10">
                  <span className="block text-lg font-bold text-[#0A5C28]">
                    {nodes.filter(n => n.status === 'online').length}
                  </span>
                  <span className="text-[10px] text-[#555555] font-serif">Nodos Online</span>
                </div>
                <div className="p-2 bg-[#F6F5F2] rounded-sm border border-[#141414]/10">
                  <span className="block text-lg font-bold text-[#9B1C1C]">
                    {nodes.filter(n => n.status === 'offline' || n.status === 'critical').length}
                  </span>
                  <span className="text-[10px] text-[#555555] font-serif">Incidentes</span>
                </div>
              </div>

              <div className="p-2.5 bg-[#EAE9E5] rounded-sm border border-[#141414]/20 text-xs font-mono text-[#555555] space-y-1.5">
                <div className="font-serif font-bold text-[#141414] text-xs">Instrucciones de Uso:</div>
                <p>• <strong>Haz clic</strong> en cualquier nodo o enlace para ver sus especificaciones y puertos.</p>
                <p>• <strong>Arrastra</strong> los nodos para personalizar tu distribución física en la pantalla.</p>
                <p>• Pulsa <strong>"Guardar Disposición"</strong> para conservar las coordenadas modificadas.</p>
              </div>

              <button
                onClick={() => setShowAdjacencyTable(!showAdjacencyTable)}
                className="w-full py-2 bg-[#FFFFFF] hover:bg-[#F0EFEA] text-[#141414] border border-[#141414] rounded-sm font-serif font-bold text-xs flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
              >
                <span>{showAdjacencyTable ? 'Ocultar Tabla de Enlaces' : 'Ver Matriz de Enlaces (CDP)'}</span>
                {showAdjacencyTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. COLLAPSIBLE PHYSICAL LINK ADJACENCY MATRIX (CDP / LLDP) */}
      {/* ========================================================================= */}
      {showAdjacencyTable && (
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-4 shadow-none">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#141414]/15 pb-2.5 mb-3">
            <div>
              <h3 className="font-serif font-bold text-sm text-[#141414] flex items-center space-x-2">
                <Cable className="w-4 h-4 text-[#0284C7]" />
                <span>Matriz de Interconexiones Físicas & Adyacencias (CDP / LLDP)</span>
              </h3>
              <p className="text-xs text-[#555555]">
                Inventario detallado de puertos de conmutador, cables de parcheo y interfaces de destino.
              </p>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 bg-[#EAE9E5] text-[#141414] rounded-sm border border-[#141414]/20">
              {links.length} Enlaces Mapeados
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="bg-[#F6F5F2] border-b border-[#141414] text-[#141414] font-serif font-bold">
                  <th className="px-3 py-2">Dispositivo Origen</th>
                  <th className="px-3 py-2">Puerto Local</th>
                  <th className="px-3 py-2">Dispositivo Destino</th>
                  <th className="px-3 py-2">Puerto Remoto</th>
                  <th className="px-3 py-2">Tipo de Medio</th>
                  <th className="px-3 py-2">Velocidad</th>
                  <th className="px-3 py-2">Tráfico Rx/Tx</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141414]/15">
                {links.map(lnk => {
                  const src = nodes.find(n => n.id === lnk.sourceId);
                  const dst = nodes.find(n => n.id === lnk.targetId);

                  return (
                    <tr
                      key={lnk.id}
                      className="hover:bg-[#F9F8F5] transition-colors cursor-pointer"
                      onClick={() => setSelectedLinkId(lnk.id)}
                    >
                      <td className="px-3 py-2 font-bold font-serif text-[#141414]">
                        {src?.name}
                      </td>
                      <td className="px-3 py-2 text-[#0284C7] font-bold">
                        {lnk.sourcePort}
                      </td>
                      <td className="px-3 py-2 font-bold font-serif text-[#141414]">
                        {dst?.name}
                      </td>
                      <td className="px-3 py-2 text-[#0284C7] font-bold">
                        {lnk.targetPort}
                      </td>
                      <td className="px-3 py-2 text-[#555555]">
                        {lnk.cableType}
                      </td>
                      <td className="px-3 py-2 font-bold text-[#141414]">
                        {lnk.speed}
                      </td>
                      <td className="px-3 py-2 text-[#0A5C28] font-bold">
                        {lnk.trafficMbps.toFixed(1)} Mbps
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.2 rounded-xs text-[10px] font-bold uppercase ${
                            lnk.status === 'up'
                              ? 'bg-[#E2F7E8] text-[#0A5C28] border border-[#0A5C28]'
                              : 'bg-[#FDE8E8] text-[#9B1C1C] border border-[#9B1C1C]'
                          }`}
                        >
                          {lnk.status === 'up' ? 'UP' : 'DOWN'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLinkId(lnk.id);
                          }}
                          className="px-2 py-0.5 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414] rounded-xs text-[10px] font-serif"
                        >
                          Inspeccionar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
