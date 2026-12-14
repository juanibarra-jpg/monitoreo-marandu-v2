/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { NetworkProvider, useNetwork } from './context/NetworkContext';
import { Header } from './components/Header';
import { DashboardOverview } from './components/DashboardOverview';
import { DeviceList } from './components/DeviceList';
import { NetworkMapView } from './components/NetworkMapView';
import { ServicesMonitor } from './components/ServicesMonitor';
import { AlertsManager } from './components/AlertsManager';
import { DiscoveryScanner } from './components/DiscoveryScanner';
import { EventHistory } from './components/EventHistory';
import { ArchitectureDocs } from './components/ArchitectureDocs';
import { DeviceDetailModal } from './components/DeviceDetailModal';
import { AuditReportModal } from './components/AuditReportModal';
import { QuickDiagnosticDrawer } from './components/QuickDiagnosticDrawer';

const AppContent: React.FC = () => {
  const {
    activeTab,
    selectedDevice,
    setSelectedDevice,
    manualPoll,
    isAuditModalOpen,
    setIsAuditModalOpen,
    auditTargetDevice,
    isDiagnosticDrawerOpen,
    closeQuickDiagnostic,
    diagnosticTargetDevice
  } = useNetwork();

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-[#0F172A] flex flex-col font-sans selection:bg-[#093549] selection:text-white">
      {/* Top Institutional Header */}
      <Header />

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 lg:px-8 py-4 sm:py-6 min-w-0">
        {activeTab === 'dashboard' && <DashboardOverview />}
        {activeTab === 'devices' && <DeviceList />}
        {activeTab === 'topology' && <NetworkMapView />}
        {activeTab === 'services' && <ServicesMonitor />}
        {activeTab === 'alerts' && <AlertsManager />}
        {activeTab === 'discovery' && <DiscoveryScanner />}
        {activeTab === 'events' && <EventHistory />}
        {activeTab === 'architecture' && <ArchitectureDocs />}
      </main>

      {/* Device Detail Deep-dive Modal */}
      {selectedDevice && (
        <DeviceDetailModal
          device={selectedDevice}
          onClose={() => setSelectedDevice(null)}
          onManualPoll={manualPoll}
        />
      )}

      {/* Network Audit Report PDF Generator Modal */}
      <AuditReportModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        initialDevice={auditTargetDevice}
      />

      {/* Simultaneous Quick Diagnostic Side Drawer */}
      <QuickDiagnosticDrawer
        isOpen={isDiagnosticDrawerOpen}
        onClose={closeQuickDiagnostic}
        device={diagnosticTargetDevice}
      />

      {/* Institutional Telecom Footer */}
      <footer className="border-t border-[#DCE4EE] bg-[#FFFFFF] py-3.5 text-xs text-[#64748B]">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <span className="inline-flex items-center space-x-1" aria-hidden="true">
              <span className="w-2 h-2 rounded-full bg-[#007B4F]"></span>
              <span className="w-2 h-2 rounded-full bg-[#0095D9]"></span>
              <span className="w-2 h-2 rounded-full bg-[#7F227E]"></span>
              <span className="w-2 h-2 rounded-full bg-[#F39200]"></span>
            </span>
            <span className="font-semibold tracking-tight text-[#093549] text-xs">
              Monitoreo de Red - Marandu Comunicaciones
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#64748B]">
            marandu.com.ar • Infraestructura de Telecomunicaciones
          </span>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <NetworkProvider>
      <AppContent />
    </NetworkProvider>
  );
}
