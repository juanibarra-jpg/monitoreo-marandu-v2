import React, { useState } from 'react';
import {
  Bell,
  Mail,
  MessageSquare,
  Send,
  Volume2,
  Radio,
  Server,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  XCircle,
  Play,
  RotateCcw,
  Download,
  Search,
  Filter,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
  Check
} from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { NotificationChannel, NotificationChannelType, AlertSeverity } from '../types';

export const NotificationChannelsPanel: React.FC = () => {
  const {
    notificationChannels,
    notificationDispatches,
    addNotificationChannel,
    updateNotificationChannel,
    deleteNotificationChannel,
    toggleNotificationChannel,
    testNotificationChannel,
    clearNotificationDispatches,
    playAcousticChime
  } = useNetwork();

  const [activeSubTab, setActiveSubTab] = useState<'channels' | 'history'>('channels');
  const [testingChannelId, setTestingChannelId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ id: string; success: boolean; message: string; details?: string } | null>(null);

  // Modal State for New/Edit Channel
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [channelType, setChannelType] = useState<NotificationChannelType>('email');
  const [name, setName] = useState('');
  const [minSeverity, setMinSeverity] = useState<AlertSeverity>('warning');

  // Config field states
  const [recipients, setRecipients] = useState('juan.ibarra@marandu.com.ar');
  const [smtpServer, setSmtpServer] = useState('smtp.marandu.com.ar');
  const [smtpPort, setSmtpPort] = useState(587);
  const [useTls, setUseTls] = useState(true);

  const [webhookUrl, setWebhookUrl] = useState('https://hooks.slack.com/services/T00/B00/XXXXXX');
  const [webhookHeaders, setWebhookHeaders] = useState('{"Content-Type": "application/json"}');

  const [botToken, setBotToken] = useState('7198234819:AAHq_m93jks...7q');
  const [chatId, setChatId] = useState('-1002847291049');

  const [phoneNumbers, setPhoneNumbers] = useState('+54 376 411-2233');
  const [syslogHost, setSyslogHost] = useState('192.168.10.50');
  const [syslogPort, setSyslogPort] = useState(514);

  const [soundTone, setSoundTone] = useState<'alarm' | 'chime' | 'subtle'>('alarm');
  const [soundVolume, setSoundVolume] = useState(0.8);

  // History Filter State
  const [historySearch, setHistorySearch] = useState('');
  const [historyChannelFilter, setHistoryChannelFilter] = useState('all');

  const handleOpenCreateModal = (type: NotificationChannelType = 'email') => {
    setEditingId(null);
    setChannelType(type);
    setName(
      type === 'email' ? 'Servidor SMTP Marandú' :
      type === 'webhook' || type === 'slack_teams' ? 'Canal #noc-alertas Slack' :
      type === 'telegram' ? 'Bot Telegram Guardia Redes' :
      type === 'sms' ? 'Gateway SMS Celulares' :
      type === 'syslog' ? 'SIEM Syslog Central' :
      'Alarma Sonora Consola NOC'
    );
    setMinSeverity(type === 'sound' ? 'critical' : 'warning');
    setShowModal(true);
  };

  const handleOpenEditModal = (channel: NotificationChannel) => {
    setEditingId(channel.id);
    setChannelType(channel.type);
    setName(channel.name);
    setMinSeverity(channel.minSeverity);

    if (channel.config.recipients) setRecipients(channel.config.recipients);
    if (channel.config.smtpServer) setSmtpServer(channel.config.smtpServer);
    if (channel.config.smtpPort) setSmtpPort(channel.config.smtpPort);
    if (channel.config.useTls !== undefined) setUseTls(channel.config.useTls);
    if (channel.config.webhookUrl) setWebhookUrl(channel.config.webhookUrl);
    if (channel.config.chatId) setChatId(channel.config.chatId);
    if (channel.config.phoneNumbers) setPhoneNumbers(channel.config.phoneNumbers);
    if (channel.config.syslogHost) setSyslogHost(channel.config.syslogHost);
    if (channel.config.syslogPort) setSyslogPort(channel.config.syslogPort);
    if (channel.config.soundTone) setSoundTone(channel.config.soundTone);
    if (channel.config.soundVolume !== undefined) setSoundVolume(channel.config.soundVolume);

    setShowModal(true);
  };

  const handleSaveChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const config: NotificationChannel['config'] = {};
    if (channelType === 'email') {
      config.recipients = recipients;
      config.smtpServer = smtpServer;
      config.smtpPort = Number(smtpPort);
      config.useTls = useTls;
    } else if (channelType === 'webhook' || channelType === 'slack_teams') {
      config.webhookUrl = webhookUrl;
      try {
        config.headers = JSON.parse(webhookHeaders);
      } catch {
        config.headers = { 'Content-Type': 'application/json' };
      }
    } else if (channelType === 'telegram') {
      config.botToken = botToken;
      config.chatId = chatId;
    } else if (channelType === 'sms') {
      config.phoneNumbers = phoneNumbers;
    } else if (channelType === 'syslog') {
      config.syslogHost = syslogHost;
      config.syslogPort = Number(syslogPort);
      config.syslogFacility = 'local0';
    } else if (channelType === 'sound') {
      config.soundTone = soundTone;
      config.soundVolume = Number(soundVolume);
    }

    if (editingId) {
      updateNotificationChannel(editingId, {
        name,
        type: channelType,
        minSeverity,
        config
      });
    } else {
      addNotificationChannel({
        name,
        type: channelType,
        enabled: true,
        minSeverity,
        config
      });
    }

    setShowModal(false);
  };

  const runTest = async (channelId: string) => {
    setTestingChannelId(channelId);
    setTestResult(null);
    try {
      const res = await testNotificationChannel(channelId);
      setTestResult({
        id: channelId,
        success: res.success,
        message: res.message,
        details: res.details
      });
    } catch (err: any) {
      setTestResult({
        id: channelId,
        success: false,
        message: 'Fallo al despachar notificación de prueba',
        details: err.message
      });
    } finally {
      setTestingChannelId(null);
    }
  };

  const exportDispatchesJson = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(notificationDispatches, null, 2));
    const a = document.createElement('a');
    a.setAttribute("href", dataStr);
    a.setAttribute("download", `elektroi-notificaciones-${new Date().toISOString().slice(0,10)}.json`);
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const filteredDispatches = notificationDispatches.filter(disp => {
    if (historyChannelFilter !== 'all' && disp.channelId !== historyChannelFilter) return false;
    if (historySearch.trim()) {
      const q = historySearch.toLowerCase();
      const matchTitle = disp.alertTitle.toLowerCase().includes(q);
      const matchDev = disp.deviceName.toLowerCase().includes(q);
      const matchChan = disp.channelName.toLowerCase().includes(q);
      if (!matchTitle && !matchDev && !matchChan) return false;
    }
    return true;
  });

  const getChannelIcon = (type: NotificationChannelType) => {
    switch (type) {
      case 'email': return <Mail className="w-4 h-4 text-[#141414]" />;
      case 'slack_teams':
      case 'webhook': return <MessageSquare className="w-4 h-4 text-[#2E5BFF]" />;
      case 'telegram': return <Send className="w-4 h-4 text-[#0088cc]" />;
      case 'sound': return <Volume2 className="w-4 h-4 text-[#E63946]" />;
      case 'sms': return <Radio className="w-4 h-4 text-[#2A9D8F]" />;
      case 'syslog': return <Server className="w-4 h-4 text-[#4A5568]" />;
      default: return <Bell className="w-4 h-4 text-[#141414]" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Subtabs Selector Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveSubTab('channels')}
            className={`px-3 py-1.5 rounded-sm text-xs font-serif font-bold transition-all flex items-center space-x-1.5 border ${
              activeSubTab === 'channels'
                ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/30 hover:border-[#141414]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Canales Configurados ({notificationChannels.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('history')}
            className={`px-3 py-1.5 rounded-sm text-xs font-serif font-bold transition-all flex items-center space-x-1.5 border ${
              activeSubTab === 'history'
                ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/30 hover:border-[#141414]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Historial de Despachos ({notificationDispatches.length})</span>
          </button>
        </div>

        {activeSubTab === 'channels' && (
          <button
            onClick={() => handleOpenCreateModal('email')}
            className="px-3 py-1.5 bg-[#141414] text-[#FFFFFF] hover:bg-[#333333] border border-[#141414] rounded-sm text-xs font-serif font-bold transition-colors flex items-center space-x-1.5 shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo Canal de Notificación</span>
          </button>
        )}

        {activeSubTab === 'history' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={exportDispatchesJson}
              className="px-2.5 py-1 bg-[#EAE9E5] hover:bg-[#D5D4CE] border border-[#141414]/30 rounded-sm text-xs font-serif transition-colors flex items-center space-x-1"
            >
              <Download className="w-3 h-3" />
              <span>Exportar JSON</span>
            </button>
            <button
              onClick={clearNotificationDispatches}
              className="px-2.5 py-1 bg-[#EAE9E5] hover:bg-[#E63946]/20 text-[#E63946] border border-[#141414]/30 rounded-sm text-xs font-serif transition-colors"
            >
              Limpiar
            </button>
          </div>
        )}
      </div>

      {/* Test feedback banner if active */}
      {testResult && (
        <div
          className={`p-3 rounded-sm border flex items-start justify-between ${
            testResult.success
              ? 'bg-[#2A9D8F]/10 border-[#2A9D8F] text-[#2A9D8F]'
              : 'bg-[#E63946]/10 border-[#E63946] text-[#E63946]'
          }`}
        >
          <div className="flex items-start space-x-2">
            {testResult.success ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <div>
              <p className="font-serif font-bold text-xs">{testResult.message}</p>
              {testResult.details && (
                <p className="text-[11px] font-mono opacity-90 mt-0.5">{testResult.details}</p>
              )}
            </div>
          </div>
          <button
            onClick={() => setTestResult(null)}
            className="text-xs font-bold px-1.5 py-0.5 hover:bg-black/10 rounded"
          >
            ✕
          </button>
        </div>
      )}

      {/* TAB 1: CHANNELS CARDS */}
      {activeSubTab === 'channels' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {notificationChannels.map((channel) => {
            const isTesting = testingChannelId === channel.id;

            return (
              <div
                key={channel.id}
                className={`bg-[#FFFFFF] border rounded-sm p-4 space-y-3 transition-shadow ${
                  channel.enabled ? 'border-[#141414] shadow-xs' : 'border-[#141414]/30 opacity-75'
                }`}
              >
                {/* Card Header: Icon, Name, Switch */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="p-2 bg-[#EAE9E5] border border-[#141414]/20 rounded-sm shrink-0">
                      {getChannelIcon(channel.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-serif font-bold text-sm text-[#141414] truncate">
                        {channel.name}
                      </h4>
                      <span className="text-[10px] font-mono uppercase text-[#141414]/60 block">
                        {channel.type} • Severidad Min: {channel.minSeverity}
                      </span>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <button
                    onClick={() => toggleNotificationChannel(channel.id)}
                    className={`w-9 h-5 rounded-full transition-colors relative inline-flex items-center px-0.5 shrink-0 ${
                      channel.enabled ? 'bg-[#141414]' : 'bg-[#CCCCCC]'
                    }`}
                    title={channel.enabled ? 'Canal activado' : 'Canal pausado'}
                  >
                    <span
                      className={`w-4 h-4 rounded-full bg-[#FFFFFF] transition-transform shadow-sm ${
                        channel.enabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Specific Config Preview */}
                <div className="bg-[#EAE9E5]/60 border border-[#141414]/15 rounded-sm p-2.5 space-y-1 text-xs font-serif">
                  {channel.type === 'email' && (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Destinatarios:</span>
                        <span className="font-mono font-bold text-[#141414] truncate max-w-[160px]" title={channel.config.recipients}>
                          {channel.config.recipients}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Servidor SMTP:</span>
                        <span className="font-mono text-[#141414]">
                          {channel.config.smtpServer}:{channel.config.smtpPort} {channel.config.useTls ? '(TLS)' : ''}
                        </span>
                      </div>
                    </>
                  )}

                  {(channel.type === 'webhook' || channel.type === 'slack_teams') && (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Endpoint URL:</span>
                        <span className="font-mono font-bold text-[#141414] truncate max-w-[160px]" title={channel.config.webhookUrl}>
                          {channel.config.webhookUrl?.slice(0, 24)}...
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Protocolo:</span>
                        <span className="font-mono text-[#141414]">HTTPS POST JSON</span>
                      </div>
                    </>
                  )}

                  {channel.type === 'telegram' && (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Chat ID:</span>
                        <span className="font-mono font-bold text-[#141414]">
                          {channel.config.chatId}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Bot Token:</span>
                        <span className="font-mono text-[#141414]">●●●●●●●●●●●●●</span>
                      </div>
                    </>
                  )}

                  {channel.type === 'sms' && (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Destinatarios:</span>
                        <span className="font-mono font-bold text-[#141414] truncate max-w-[160px]">
                          {channel.config.phoneNumbers}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Proveedor:</span>
                        <span className="font-mono text-[#141414]">GSM Modem / Twilio</span>
                      </div>
                    </>
                  )}

                  {channel.type === 'syslog' && (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Host SIEM:</span>
                        <span className="font-mono font-bold text-[#141414]">
                          {channel.config.syslogHost}:{channel.config.syslogPort}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Estándar:</span>
                        <span className="font-mono text-[#141414]">RFC 5424 UDP</span>
                      </div>
                    </>
                  )}

                  {channel.type === 'sound' && (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Tono Seleccionado:</span>
                        <span className="font-mono font-bold text-[#141414] capitalize">
                          {channel.config.soundTone || 'alarm'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#141414]/60">Volumen Consola:</span>
                        <span className="font-mono text-[#141414]">
                          {Math.round((channel.config.soundVolume ?? 0.8) * 100)}%
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Dispatch Stats Footer */}
                <div className="flex items-center justify-between text-[11px] font-mono text-[#141414]/60 border-t border-[#141414]/10 pt-2">
                  <span>Envíos: <strong className="text-[#141414]">{channel.dispatchesCount}</strong></span>
                  <span>Último: {channel.lastDispatchedAt || 'Nunca'}</span>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-1 gap-2">
                  <button
                    onClick={() => runTest(channel.id)}
                    disabled={isTesting}
                    className="flex-1 px-2.5 py-1.5 bg-[#EAE9E5] hover:bg-[#141414] hover:text-[#FFFFFF] text-[#141414] border border-[#141414]/40 rounded-sm text-xs font-serif font-bold transition-colors flex items-center justify-center space-x-1"
                  >
                    <Play className="w-3 h-3 text-[#2E5BFF] fill-[#2E5BFF]" />
                    <span>{isTesting ? 'Probando...' : 'Probar Envío'}</span>
                  </button>

                  <button
                    onClick={() => handleOpenEditModal(channel)}
                    className="p-1.5 hover:bg-[#EAE9E5] text-[#141414]/70 hover:text-[#141414] border border-[#141414]/20 rounded-sm transition-colors"
                    title="Editar configuración del canal"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => deleteNotificationChannel(channel.id)}
                    className="p-1.5 hover:bg-[#E63946]/10 text-[#141414]/50 hover:text-[#E63946] border border-[#141414]/20 rounded-sm transition-colors"
                    title="Eliminar canal"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: DISPATCH HISTORY */}
      {activeSubTab === 'history' && (
        <div className="space-y-3">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFFFFF] border border-[#141414] rounded-sm p-3">
            <div className="relative flex-1 w-full sm:max-w-sm">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#141414]/50" />
              <input
                type="text"
                placeholder="Buscar por alerta, dispositivo o canal..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1 bg-[#EAE9E5] text-xs font-serif border border-[#141414]/30 rounded-sm outline-none focus:border-[#141414]"
              />
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-xs font-serif text-[#141414]/60">Filtrar Canal:</span>
              <select
                value={historyChannelFilter}
                onChange={(e) => setHistoryChannelFilter(e.target.value)}
                className="bg-[#EAE9E5] border border-[#141414]/30 rounded-sm px-2 py-1 text-xs font-serif outline-none focus:border-[#141414]"
              >
                <option value="all">Todos los Canales</option>
                {notificationChannels.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Dispatches Table */}
          <div className="bg-[#FFFFFF] border border-[#141414] rounded-sm overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#141414] bg-[#EAE9E5]">
                  <th className="p-3 font-serif font-bold text-[#141414]">Hora</th>
                  <th className="p-3 font-serif font-bold text-[#141414]">Canal</th>
                  <th className="p-3 font-serif font-bold text-[#141414]">Alerta Disparada</th>
                  <th className="p-3 font-serif font-bold text-[#141414]">Dispositivo / IP</th>
                  <th className="p-3 font-serif font-bold text-[#141414]">Métrica vs Umbral</th>
                  <th className="p-3 font-serif font-bold text-[#141414]">Estado</th>
                  <th className="p-3 font-serif font-bold text-[#141414]">Detalle Técnico</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141414]/10 font-serif">
                {filteredDispatches.map((disp) => (
                  <tr key={disp.id} className="hover:bg-[#EAE9E5]/40 transition-colors">
                    <td className="p-3 font-mono text-[11px] text-[#141414]/70 whitespace-nowrap">
                      {disp.timestamp}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center space-x-1.5">
                        {getChannelIcon(disp.channelType)}
                        <span className="font-bold text-[#141414]">{disp.channelName}</span>
                      </div>
                    </td>
                    <td className="p-3">
                      <span className={`font-bold ${
                        disp.alertSeverity === 'critical' ? 'text-[#E63946]' :
                        disp.alertSeverity === 'warning' ? 'text-[#D35400]' : 'text-[#2E5BFF]'
                      }`}>
                        {disp.alertTitle}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-[11px]">
                      <span className="font-bold text-[#141414] block">{disp.deviceName}</span>
                      <span className="text-[#141414]/60">{disp.deviceIp}</span>
                    </td>
                    <td className="p-3 font-mono text-[11px] text-[#141414]">
                      {disp.metricInfo}
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                        disp.status === 'sent'
                          ? 'bg-[#2A9D8F]/10 text-[#2A9D8F]'
                          : 'bg-[#2E5BFF]/10 text-[#2E5BFF]'
                      }`}>
                        <Check className="w-2.5 h-2.5" />
                        <span>{disp.status === 'sent' ? 'Enviado OK' : 'Simulado'}</span>
                      </span>
                    </td>
                    <td className="p-3 font-mono text-[10px] text-[#141414]/70 max-w-xs truncate" title={disp.details}>
                      {disp.details || '—'}
                    </td>
                  </tr>
                ))}

                {filteredDispatches.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-[#141414]/60 font-serif">
                      No hay registros de despachos que coincidan con el filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: New / Edit Notification Channel */}
      {showModal && (
        <div className="fixed inset-0 bg-[#141414]/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] border-2 border-[#141414] rounded-sm max-w-lg w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start sm:items-center justify-between gap-2 border-b border-[#141414]/20 pb-3">
              <div className="flex items-center space-x-2">
                <Bell className="w-5 h-5 text-[#141414]" />
                <h3 className="font-serif font-bold text-base text-[#141414]">
                  {editingId ? 'Editar Canal de Notificación' : 'Nuevo Canal de Notificación'}
                </h3>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-[#141414]/60 hover:text-[#141414] font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveChannel} className="space-y-4">
              {/* Channel Type Picker */}
              <div className="space-y-1">
                <label className="text-xs font-serif font-bold text-[#141414]">
                  Tipo de Canal de Notificación
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { type: 'email' as const, label: 'Correo SMTP', icon: Mail },
                    { type: 'slack_teams' as const, label: 'Slack / Teams', icon: MessageSquare },
                    { type: 'telegram' as const, label: 'Telegram Bot', icon: Send },
                    { type: 'sms' as const, label: 'SMS Gateway', icon: Radio },
                    { type: 'syslog' as const, label: 'Syslog SIEM', icon: Server },
                    { type: 'sound' as const, label: 'Alarma Sonora', icon: Volume2 }
                  ].map(item => {
                    const Icon = item.icon;
                    const isSel = channelType === item.type;
                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => {
                          setChannelType(item.type);
                          if (!editingId) {
                            setName(
                              item.type === 'email' ? 'Servidor SMTP Marandú' :
                              item.type === 'slack_teams' ? 'Canal #noc-alertas Slack' :
                              item.type === 'telegram' ? 'Bot Telegram Guardia Redes' :
                              item.type === 'sms' ? 'Gateway SMS Celulares' :
                              item.type === 'syslog' ? 'SIEM Syslog Central' :
                              'Alarma Sonora Consola NOC'
                            );
                          }
                        }}
                        className={`p-2 rounded-sm border text-xs font-serif flex flex-col items-center justify-center space-y-1 transition-colors ${
                          isSel
                            ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                            : 'bg-[#EAE9E5] text-[#141414] border-[#141414]/30 hover:border-[#141414]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-[11px] font-bold">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Channel Name */}
              <div className="space-y-1">
                <label className="text-xs font-serif font-bold text-[#141414]">
                  Nombre Identificador del Canal
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-serif outline-none focus:border-[#141414]"
                />
              </div>

              {/* Minimum Severity */}
              <div className="space-y-1">
                <label className="text-xs font-serif font-bold text-[#141414]">
                  Filtro por Criticidad Mínima para Notificar
                </label>
                <select
                  value={minSeverity}
                  onChange={(e) => setMinSeverity(e.target.value as any)}
                  className="w-full bg-[#EAE9E5] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-serif outline-none focus:border-[#141414]"
                >
                  <option value="info">Informativa o Superior (Cualquier Evento)</option>
                  <option value="warning">Advertencia o Crítica (Recomendado)</option>
                  <option value="critical">Únicamente Alertas Críticas (Cortes/Saturación Extrema)</option>
                </select>
              </div>

              {/* Channel Specific Inputs */}
              {channelType === 'email' && (
                <div className="space-y-3 bg-[#EAE9E5]/50 p-3 rounded-sm border border-[#141414]/20">
                  <div className="space-y-1">
                    <label className="text-xs font-serif font-bold text-[#141414]">
                      Destinatarios (separados por coma)
                    </label>
                    <input
                      type="text"
                      required
                      value={recipients}
                      onChange={(e) => setRecipients(e.target.value)}
                      placeholder="juan.ibarra@marandu.com.ar, noc@marandu.com.ar"
                      className="w-full bg-[#FFFFFF] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono outline-none focus:border-[#141414]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-serif font-bold text-[#141414]">
                        Servidor SMTP Relay
                      </label>
                      <input
                        type="text"
                        value={smtpServer}
                        onChange={(e) => setSmtpServer(e.target.value)}
                        className="w-full bg-[#FFFFFF] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono outline-none focus:border-[#141414]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-serif font-bold text-[#141414]">
                        Puerto SMTP
                      </label>
                      <input
                        type="number"
                        value={smtpPort}
                        onChange={(e) => setSmtpPort(Number(e.target.value))}
                        className="w-full bg-[#FFFFFF] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono outline-none focus:border-[#141414]"
                      />
                    </div>
                  </div>

                  <label className="flex items-center space-x-2 text-xs font-serif text-[#141414] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useTls}
                      onChange={(e) => setUseTls(e.target.checked)}
                      className="accent-[#141414]"
                    />
                    <span>Habilitar encriptación STARTTLS</span>
                  </label>
                </div>
              )}

              {(channelType === 'webhook' || channelType === 'slack_teams') && (
                <div className="space-y-3 bg-[#EAE9E5]/50 p-3 rounded-sm border border-[#141414]/20">
                  <div className="space-y-1">
                    <label className="text-xs font-serif font-bold text-[#141414]">
                      Webhook URL (Slack, Microsoft Teams, Discord o API personalizada)
                    </label>
                    <input
                      type="url"
                      required
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      placeholder="https://hooks.slack.com/services/..."
                      className="w-full bg-[#FFFFFF] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono outline-none focus:border-[#141414]"
                    />
                  </div>
                </div>
              )}

              {channelType === 'telegram' && (
                <div className="space-y-3 bg-[#EAE9E5]/50 p-3 rounded-sm border border-[#141414]/20">
                  <div className="space-y-1">
                    <label className="text-xs font-serif font-bold text-[#141414]">
                      Bot Token (de @BotFather)
                    </label>
                    <input
                      type="text"
                      required
                      value={botToken}
                      onChange={(e) => setBotToken(e.target.value)}
                      className="w-full bg-[#FFFFFF] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono outline-none focus:border-[#141414]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-serif font-bold text-[#141414]">
                      Chat ID del Grupo o Canal
                    </label>
                    <input
                      type="text"
                      required
                      value={chatId}
                      onChange={(e) => setChatId(e.target.value)}
                      placeholder="-1002847291049"
                      className="w-full bg-[#FFFFFF] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono outline-none focus:border-[#141414]"
                    />
                  </div>
                </div>
              )}

              {channelType === 'sms' && (
                <div className="space-y-3 bg-[#EAE9E5]/50 p-3 rounded-sm border border-[#141414]/20">
                  <div className="space-y-1">
                    <label className="text-xs font-serif font-bold text-[#141414]">
                      Números Telefónicos de Guardia (+Código de País)
                    </label>
                    <input
                      type="text"
                      required
                      value={phoneNumbers}
                      onChange={(e) => setPhoneNumbers(e.target.value)}
                      placeholder="+54 376 411-2233, +54 376 499-8877"
                      className="w-full bg-[#FFFFFF] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono outline-none focus:border-[#141414]"
                    />
                  </div>
                </div>
              )}

              {channelType === 'syslog' && (
                <div className="space-y-3 bg-[#EAE9E5]/50 p-3 rounded-sm border border-[#141414]/20">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-serif font-bold text-[#141414]">
                        Servidor Host Syslog
                      </label>
                      <input
                        type="text"
                        required
                        value={syslogHost}
                        onChange={(e) => setSyslogHost(e.target.value)}
                        className="w-full bg-[#FFFFFF] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono outline-none focus:border-[#141414]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-serif font-bold text-[#141414]">
                        Puerto UDP
                      </label>
                      <input
                        type="number"
                        value={syslogPort}
                        onChange={(e) => setSyslogPort(Number(e.target.value))}
                        className="w-full bg-[#FFFFFF] border border-[#141414]/40 rounded-sm px-3 py-1.5 text-xs font-mono outline-none focus:border-[#141414]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {channelType === 'sound' && (
                <div className="space-y-3 bg-[#EAE9E5]/50 p-3 rounded-sm border border-[#141414]/20">
                  <div className="space-y-1">
                    <label className="text-xs font-serif font-bold text-[#141414]">
                      Tono Acústico
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['alarm', 'chime', 'subtle'] as const).map(t => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            setSoundTone(t);
                            playAcousticChime(t, soundVolume);
                          }}
                          className={`py-1.5 px-2 rounded-sm border text-xs font-serif capitalize transition-colors ${
                            soundTone === t
                              ? 'bg-[#141414] text-[#FFFFFF] border-[#141414]'
                              : 'bg-[#FFFFFF] text-[#141414] border-[#141414]/30'
                          }`}
                        >
                          🔊 {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-serif text-[#141414]">
                      <span>Volumen de Salida</span>
                      <span className="font-mono font-bold">{Math.round(soundVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.1"
                      max="1"
                      step="0.05"
                      value={soundVolume}
                      onChange={(e) => setSoundVolume(Number(e.target.value))}
                      className="w-full accent-[#141414] cursor-pointer"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#141414]/20">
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
                  {editingId ? 'Actualizar Canal' : 'Guardar Canal de Notificación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
