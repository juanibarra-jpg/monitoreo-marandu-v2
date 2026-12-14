import React, { useState } from 'react';
import {
  Layers,
  Globe,
  Database,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCw,
  Search,
  Server,
  Zap,
  Clock
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { ServiceCheck } from '../types';

interface ServiceItemWithHost extends ServiceCheck {
  hostName: string;
  hostIp: string;
  deviceId: string;
}

export const ServicesMonitor: React.FC = () => {
  const { devices, setSelectedDevice } = useNetwork();
  const [filterProtocol, setFilterProtocol] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [refreshingId, setRefreshingId] = useState<string | null>(null);

  // Extract all services across servers
  const allServices: ServiceItemWithHost[] = [];
  devices.forEach(dev => {
    if (dev.serverMetrics) {
      dev.serverMetrics.services.forEach(srv => {
        allServices.push({
          ...srv,
          hostName: dev.name,
          hostIp: dev.ipAddress,
          deviceId: dev.id
        });
      });
    }
  });

  const handleTestService = (srvId: string) => {
    setRefreshingId(srvId);
    setTimeout(() => {
      setRefreshingId(null);
    }, 600);
  };

  const filteredServices = allServices.filter(srv => {
    if (filterProtocol !== 'all' && srv.protocol !== filterProtocol) return false;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase();
      const matchName = srv.name.toLowerCase().includes(q);
      const matchHost = srv.hostName.toLowerCase().includes(q);
      const matchPort = srv.port.toString().includes(q);
      if (!matchName && !matchHost && !matchPort) return false;
    }
    return true;
  });

  const runningCount = allServices.filter(s => s.status === 'running').length;
  const degradedCount = allServices.filter(s => s.status === 'degraded').length;
  const stoppedCount = allServices.filter(s => s.status === 'stopped').length;
  const avgResponseTime = (allServices.reduce((acc, s) => acc + s.latencyMs, 0) / (allServices.length || 1)).toFixed(1);

  return (
    <div className="space-y-4">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3.5">
          <div className="flex justify-between items-center text-xs text-[#555555]">
            <span className="uppercase font-serif font-bold text-[10px]">Servicios Monitoreados</span>
            <Layers className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-[#141414]">{allServices.length}</div>
          <div className="mt-0.5 text-[11px] text-[#555555] font-mono">HTTP/S, DNS, DHCP, DB & SSH</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3.5">
          <div className="flex justify-between items-center text-xs text-[#555555]">
            <span className="uppercase font-serif font-bold text-[10px]">Salud de Servicios</span>
            <CheckCircle2 className="w-4 h-4 text-[#0A5C28]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-[#0A5C28]">
            {runningCount} <span className="text-xs font-normal text-[#555555]">Operativos</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#555555] font-serif">
            {degradedCount > 0 ? <span className="text-[#8C5302] font-bold">{degradedCount} degradados</span> : 'Todos los servicios al 100%'}
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3.5">
          <div className="flex justify-between items-center text-xs text-[#555555]">
            <span className="uppercase font-serif font-bold text-[10px]">Tiempo Respuesta Medio</span>
            <Zap className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-[#141414]">
            {avgResponseTime} <span className="text-xs font-normal text-[#555555]">ms</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#555555] font-mono">Pruebas sintéticas de socket</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3.5">
          <div className="flex justify-between items-center text-xs text-[#555555]">
            <span className="uppercase font-serif font-bold text-[10px]">SLA Promedio Uptime</span>
            <Clock className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono text-[#0A5C28]">99.98%</div>
          <div className="mt-0.5 text-[11px] text-[#555555] font-mono">Ventana móvil de 30 días</div>
        </div>
      </div>

      {/* Filter and search bar */}
      <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3 flex flex-col sm:flex-row gap-2.5 items-center justify-between text-xs">
        <div className="relative flex-1 w-full">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#777777]" />
          <input
            type="text"
            placeholder="Filtrar por Servicio, Servidor Host o Puerto..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-[#FFFFFF] border border-[#141414] rounded-sm text-[#141414] placeholder-[#777777] font-mono focus:outline-none"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <select
            value={filterProtocol}
            onChange={(e) => setFilterProtocol(e.target.value)}
            className="w-full sm:w-auto bg-[#FFFFFF] border border-[#141414] rounded-sm px-3 py-1.5 text-[#141414] font-serif focus:outline-none"
          >
            <option value="all">Todos los Protocolos</option>
            <option value="HTTP">HTTP</option>
            <option value="HTTPS">HTTPS</option>
            <option value="TCP">TCP (Bases de Datos / SSH)</option>
            <option value="UDP">UDP (DNS / DHCP)</option>
          </select>
        </div>
      </div>

      {/* Services Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filteredServices.map(srv => (
          <div
            key={srv.id}
            className="bg-[#FFFFFF] border border-[#141414] rounded-sm p-3.5 shadow-none flex flex-col justify-between"
          >
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="p-2 bg-[#EAE9E5] border border-[#141414] rounded-sm text-[#141414] shrink-0">
                    {srv.protocol.includes('HTTP') ? (
                      <Globe className="w-4 h-4" />
                    ) : srv.port === 5432 || srv.port === 6379 ? (
                      <Database className="w-4 h-4" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-serif font-bold text-[#141414] truncate">{srv.name}</h4>
                    <p className="text-xs text-[#555555] font-mono break-words">
                      Puerto <strong className="text-[#141414]">{srv.port}/{srv.protocol}</strong> • Host: <strong className="text-[#141414]">{srv.hostName}</strong>
                    </p>
                  </div>
                </div>

                <span className={`px-2 py-0.5 rounded-sm font-mono text-[10px] font-bold uppercase tracking-wider border ${
                  srv.status === 'running'
                    ? 'bg-[#E2F7E8] text-[#0A5C28] border-[#0A5C28]'
                    : srv.status === 'degraded'
                    ? 'bg-[#FEF5E7] text-[#8C5302] border-[#8C5302]'
                    : 'bg-[#FDE8E8] text-[#9B1C1C] border-[#9B1C1C]'
                }`}>
                  {srv.status}
                </span>
              </div>

              {srv.details && (
                <div className="mt-2.5 bg-[#F6F5F2] p-2 rounded-sm border border-[#141414]/20 text-xs font-mono text-[#141414]">
                  {srv.details}
                </div>
              )}
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#141414]/15 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[#555555]">
                <span>Latencia: <strong className="text-[#141414]">{srv.latencyMs}ms</strong></span>
                <span>Uptime: <strong className="text-[#0A5C28]">{srv.uptimePercent}%</strong></span>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => {
                    const dev = devices.find(d => d.id === srv.deviceId);
                    if (dev) setSelectedDevice(dev);
                  }}
                  className="px-2 py-1 bg-[#EAE9E5] hover:bg-[#dedcd8] text-[#141414] border border-[#141414] rounded-sm font-serif font-bold text-xs"
                >
                  Ver Host
                </button>
                <button
                  onClick={() => handleTestService(srv.id)}
                  disabled={refreshingId === srv.id}
                  className={`p-1 bg-[#FFFFFF] hover:bg-[#141414] hover:text-[#FFFFFF] border border-[#141414] rounded-sm text-[#141414] transition-colors ${
                    refreshingId === srv.id ? 'animate-spin' : ''
                  }`}
                  title="Sondear socket de servicio"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
