import React from 'react';
import { ScanLine, FileSpreadsheet, BookOpen, Store, X } from 'lucide-react';
import { StoreProfile } from '../types/gst';

export type WorkspaceTab = 'scanner' | 'register' | 'hsn' | 'profile';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  voucherCount: number;
  storeProfile: StoreProfile;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'scanner', label: 'Scanner & Billing', icon: ScanLine },
  { id: 'register', label: 'Voucher Register', icon: FileSpreadsheet },
  { id: 'hsn', label: 'HSN & GST Slabs', icon: BookOpen },
  { id: 'profile', label: 'Store Profile', icon: Store },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  voucherCount,
  storeProfile,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      <div>
        <div className="flex items-center justify-between h-14 px-5 border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            VyaparLedger
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="p-3 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'register' && (
                  <span className="font-mono text-xs tabular-nums text-slate-500 ml-2">
                    {voucherCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 text-xs text-slate-600 space-y-1">
        <div className="font-medium text-slate-900 truncate">{storeProfile.business_name}</div>
        <div className="font-mono text-[11px] text-slate-500 tabular-nums truncate">
          GSTIN {storeProfile.gstin || 'Unregistered'}
        </div>
        <div className="text-slate-500 truncate">
          {storeProfile.state} · Code {storeProfile.state_code}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 no-print">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-50">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
