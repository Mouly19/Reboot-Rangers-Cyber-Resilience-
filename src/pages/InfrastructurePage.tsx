import { useState } from 'react';
import { Search, ShieldAlert } from 'lucide-react';
import { StatusLabel } from '../components/StatusText';
import type { ResourceRecord, SystemState } from '../types';

type FilterType = 'all' | 'healthy' | 'isolated' | 'VM' | 'Container';

export function InfrastructurePage({
  state,
  onInjectThreat,
}: {
  state: SystemState;
  onInjectThreat: (resourceId: string, scenario: 'compromise' | 'validation_failure') => void;
}) {
  const [filter, setFilter] = useState<FilterType>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(
    state.resources[0]?.resource_id ?? ''
  );

  const filtered = state.resources.filter((res) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      res.resource_id.toLowerCase().includes(q) ||
      res.service_name.toLowerCase().includes(q) ||
      res.image.toLowerCase().includes(q) ||
      res.ip_address.includes(q);

    if (!matchesSearch) return false;
    if (filter === 'healthy') return res.status === 'HEALTHY';
    if (filter === 'isolated') return !res.in_load_balancer || res.network_isolated;
    if (filter === 'VM' || filter === 'Container') return res.resource_type === filter;
    return true;
  });

  const selected: ResourceRecord | undefined =
    state.resources.find((r) => r.resource_id === selectedId) ?? filtered[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Infrastructure Monitoring
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Live telemetry across all virtual machines and containers: CPU, memory, open ports, processes, and load balancer membership.
        </p>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {(
            [
              ['all', 'All Workloads'],
              ['healthy', 'Healthy'],
              ['isolated', 'Isolated'],
              ['VM', 'VMs'],
              ['Container', 'Containers'],
            ] as Array<[FilterType, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by ID, service, IP, image..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Main Inventory Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Resource ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">IP Address</th>
                <th className="px-4 py-3">CPU</th>
                <th className="px-4 py-3">Memory</th>
                <th className="px-4 py-3">Open Ports</th>
                <th className="px-4 py-3">Running Processes</th>
                <th className="px-5 py-3">Health Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((res) => {
                const isSelected = selected?.resource_id === res.resource_id;
                return (
                  <tr
                    key={res.resource_id}
                    onClick={() => setSelectedId(res.resource_id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/90'
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {res.resource_id}
                      </div>
                      <div className="text-xs text-slate-500">{res.service_name}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{res.resource_type}</td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-600">
                      {res.ip_address}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full ${
                              res.cpu_percent >= 80 ? 'bg-amber-600' : 'bg-blue-600'
                            }`}
                            style={{ width: `${Math.min(100, Math.round(res.cpu_percent))}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs tabular-nums text-slate-800">
                          {res.cpu_percent.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full bg-slate-600"
                            style={{ width: `${Math.min(100, Math.round(res.memory_percent))}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs tabular-nums text-slate-800">
                          {res.memory_percent.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700">
                      {res.open_ports.join(', ')}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700 max-w-[230px] truncate">
                      {res.running_processes.join(', ')}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusLabel status={res.status} />
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-xs text-slate-500">
                    No workloads match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Node Detail & Threat Simulation Triggers */}
      {selected && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="font-mono text-base font-semibold text-slate-900">
                  {selected.resource_id}
                </h2>
                <StatusLabel status={selected.status} />
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {selected.service_name} · {selected.region} · Image{' '}
                <span className="font-mono text-slate-800">{selected.image}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onInjectThreat(selected.resource_id, 'compromise')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                <span>Simulate Compromise</span>
              </button>
              <button
                type="button"
                onClick={() => onInjectThreat(selected.resource_id, 'validation_failure')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100 whitespace-nowrap shrink-0"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-red-700" />
                <span>Simulate Unrecoverable Drift</span>
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div>
              <div className="text-xs font-medium text-slate-500">Configuration Hash</div>
              <div className="mt-1.5 break-all font-mono text-xs text-slate-800">
                {selected.config_hash}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Running Services</div>
              <div className="mt-1.5 font-mono text-xs text-slate-800 leading-relaxed">
                {selected.running_processes.join(', ')}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Health Probes</div>
              <div className="mt-1.5 space-y-1.5">
                {Object.entries(selected.health_checks).map(([probe, val]) => (
                  <div key={probe} className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-600">{probe}</span>
                    <span
                      className={
                        val === 'PASS' ? 'font-medium text-emerald-700' : 'font-semibold text-red-700'
                      }
                    >
                      {val}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
            Telemetry note: {selected.event_note}
          </p>
        </div>
      )}
    </div>
  );
}
