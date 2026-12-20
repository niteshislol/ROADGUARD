import { useCallback, useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import { Map as MapIcon, WifiOff } from 'lucide-react';
import { api } from '@/lib/api';
import { GEOMETRY_LABELS, formatDateTime, riskColorHex } from '@/lib/format';
import type { ConnectivityMode, SegmentSummary } from '@/types/api';
import {
  DisclosureCallout,
  ErrorState,
  LoadingState,
  PageHeader,
  Panel,
  StatusPill,
} from '@/components/ui';

function OfflineSvgSchematic({
  segments,
  selectedId,
  onSelect,
}: {
  segments: SegmentSummary[];
  selectedId: string | null;
  onSelect: (seg: SegmentSummary) => void;
}) {
  return (
    <div className="relative h-[460px] w-full overflow-hidden rounded-lg border border-line bg-slate-900">
      <div className="absolute left-3 top-3 z-10 rounded bg-slate-800/90 px-2.5 py-1 text-[11px] font-medium text-amber-300">
        Local SVG Schematic View (Offline / Zero External Tiles)
      </div>
      <svg viewBox="0 0 100 90" className="h-full w-full" role="img" aria-label="Illustrative rural road corridor schematic">
        {/* Subtle grid */}
        {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((g) => (
          <line key={`v-${g}`} x1={g} y1={0} x2={g} y2={90} stroke="rgba(148,163,184,0.1)" strokeWidth={0.2} />
        ))}
        {[15, 30, 45, 60, 75].map((g) => (
          <line key={`h-${g}`} x1={0} y1={g} x2={100} y2={g} stroke="rgba(148,163,184,0.1)" strokeWidth={0.2} />
        ))}
        {/* Illustrative corridor paths */}
        <path
          d="M 10 76 Q 22 65 30 54 T 58 28 T 84 42"
          fill="none"
          stroke="#475569"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <path
          d="M 30 54 Q 48 64 66 66 T 88 74"
          fill="none"
          stroke="#334155"
          strokeWidth={1.6}
          strokeDasharray="1.8 1.2"
        />
        <path
          d="M 42 24 L 58 28"
          fill="none"
          stroke="#334155"
          strokeWidth={1.4}
        />

        {/* Segment nodes */}
        {segments.map((seg) => {
          const color = riskColorHex(seg.risk_score);
          const active = seg.id === selectedId;
          const labelOffsetY =
            seg.id === 'seg-north-bridge'
              ? -5.6
              : seg.id === 'seg-blind-curve'
                ? -6.4
                : seg.id === 'seg-steep-descent'
                  ? 8.8
                  : -4.8;
          const scoreOffsetY = labelOffsetY > 0 ? labelOffsetY + 3.4 : 6.0;
          const xPos =
            seg.id === 'seg-north-bridge'
              ? seg.schematic_x - 6
              : seg.id === 'seg-blind-curve'
                ? seg.schematic_x + 3
                : seg.schematic_x;
          return (
            <g
              key={seg.id}
              onClick={() => onSelect(seg)}
              className="cursor-pointer"
            >
              {active && (
                <circle cx={seg.schematic_x} cy={seg.schematic_y} r={5.4} fill="none" stroke="#38bdf8" strokeWidth={0.6} />
              )}
              <circle cx={seg.schematic_x} cy={seg.schematic_y} r={3.1} fill={color} stroke="#f8fafc" strokeWidth={0.5} />
              <text
                x={xPos}
                y={seg.schematic_y + labelOffsetY}
                fill="#e2e8f0"
                fontSize={2.35}
                textAnchor="middle"
                fontWeight="600"
              >
                {seg.name}
              </text>
              <text
                x={xPos}
                y={seg.schematic_y + scoreOffsetY}
                fill="#94a3b8"
                fontSize={1.95}
                textAnchor="middle"
                fontFamily="monospace"
              >
                {seg.risk_score !== null ? `Score ${seg.risk_score.toFixed(1)}` : 'CAUTION'}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function MapPage({
  connectivityMode,
  refreshToken,
  forceSchematic = false,
}: {
  connectivityMode: ConnectivityMode;
  refreshToken: number;
  forceSchematic?: boolean;
}) {
  const [segments, setSegments] = useState<SegmentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'auto' | 'leaflet' | 'schematic'>(
    forceSchematic ? 'schematic' : 'auto',
  );

  useEffect(() => {
    if (forceSchematic) setViewMode('schematic');
  }, [forceSchematic]);
  const [tileFailed, setTileFailed] = useState(false);
  const [selected, setSelected] = useState<SegmentSummary | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.mapData();
      setSegments(res.segments);
      if (!selected && res.segments.length > 0) {
        setSelected(res.segments[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load map data.');
    } finally {
      setLoading(false);
    }
  }, [selected]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshToken]);

  const useSchematic =
    viewMode === 'schematic' ||
    (viewMode === 'auto' && (connectivityMode === 'offline' || tileFailed));

  if (loading && segments.length === 0) return <LoadingState />;
  if (error && segments.length === 0) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <div>
      <PageHeader
        title="Road Network Map"
        description="Illustrative rural corridor overview with risk-coded demo nodes and automatic offline SVG schematic fallback."
        actions={
          <div className="flex rounded-md border border-line bg-white p-0.5 text-xs">
            {[
              { key: 'auto', label: 'Auto' },
              { key: 'leaflet', label: 'OSM Tiles' },
              { key: 'schematic', label: 'SVG Schematic' },
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setTileFailed(false);
                  setViewMode(m.key as 'auto' | 'leaflet' | 'schematic');
                }}
                className={`rounded px-2.5 py-1 font-medium ${
                  viewMode === m.key ? 'bg-navy-900 text-white' : 'text-ink-secondary hover:bg-surface-muted'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="mb-4">
        <DisclosureCallout tone="amber">
          <strong>Illustrative demo coordinates only:</strong> Map pins represent fictional rural
          corridor scenarios — NOT real crash locations, field surveys, or active roadside
          deployments.
        </DisclosureCallout>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {useSchematic ? (
            <OfflineSvgSchematic
              segments={segments}
              selectedId={selected?.id ?? null}
              onSelect={setSelected}
            />
          ) : (
            <div className="relative h-[460px] overflow-hidden rounded-lg border border-line bg-surface">
              <MapContainer
                center={[18.628, 73.776]}
                zoom={12}
                className="h-full w-full"
                scrollWheelZoom
              >
                <TileLayer
                  attribution="&copy; OpenStreetMap contributors"
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  eventHandlers={{
                    tileerror: () => setTileFailed(true),
                  }}
                />
                {segments.map((seg) => (
                  <CircleMarker
                    key={seg.id}
                    center={[seg.illustrative_lat, seg.illustrative_lng]}
                    radius={11}
                    pathOptions={{
                      color: '#ffffff',
                      weight: 2,
                      fillColor: riskColorHex(seg.risk_score),
                      fillOpacity: 0.9,
                    }}
                    eventHandlers={{
                      click: () => setSelected(seg),
                    }}
                  >
                    <Popup>
                      <div className="text-xs">
                        <div className="font-semibold">{seg.name}</div>
                        <div className="text-slate-600">
                          Limit {seg.speed_limit_kmh} km/h · Score{' '}
                          {seg.risk_score !== null ? seg.risk_score.toFixed(1) : 'CAUTION'}
                        </div>
                        <div className="mt-1 text-[10px] text-amber-800">
                          Illustrative demo pin only
                        </div>
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}
              </MapContainer>
            </div>
          )}

          {/* Legend */}
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#15803d]" /> Normal (&lt; 40)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#b45309]" /> Advisory (40–69.9)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#c2410c]" /> High Risk (≥ 70)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#64748b]" /> Sensor Fault (CAUTION)
            </span>
            {useSchematic && (
              <span className="ml-auto inline-flex items-center gap-1 text-amber-800">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                Offline-safe fallback active
              </span>
            )}
          </div>
        </div>

        <Panel
          title={selected ? selected.name : 'Select a Segment'}
          subtitle="Illustrative node details"
          className="lg:col-span-4"
        >
          {!selected ? (
            <div className="flex h-48 items-center justify-center text-xs text-ink-muted">
              <MapIcon className="mr-2 h-4 w-4" aria-hidden="true" />
              Click any corridor marker to inspect details.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-md border border-line bg-surface-muted p-3">
                <div>
                  <div className="text-ink-muted">Latest prototype score</div>
                  <div className="mt-0.5 font-medium text-ink">{selected.risk_label}</div>
                </div>
                <div
                  className="font-mono text-2xl font-bold tabular-nums"
                  style={{ color: riskColorHex(selected.risk_score) }}
                >
                  {selected.risk_score !== null ? selected.risk_score.toFixed(1) : '—'}
                </div>
              </div>

              <dl className="divide-y divide-line">
                <div className="flex justify-between py-2">
                  <dt className="text-ink-muted">Geometry</dt>
                  <dd className="font-medium text-ink">{GEOMETRY_LABELS[selected.geometry_type]}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-ink-muted">Speed limit</dt>
                  <dd className="font-mono font-medium">{selected.speed_limit_kmh} km/h</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-ink-muted">Demo node</dt>
                  <dd className="font-mono">{selected.node_code ?? '—'}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-ink-muted">Node status</dt>
                  <dd>
                    <StatusPill
                      status={selected.node_sensor_status !== 'ok' ? 'fault' : selected.node_connectivity}
                    />
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-ink-muted">Battery</dt>
                  <dd className="font-mono">{selected.node_battery_pct ?? '—'}%</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-ink-muted">Latest event</dt>
                  <dd className="text-ink-secondary">{formatDateTime(selected.last_event_time)}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-ink-muted">Demo coordinates</dt>
                  <dd className="font-mono text-[11px] text-ink-muted">
                    {selected.illustrative_lat.toFixed(3)}, {selected.illustrative_lng.toFixed(3)}
                  </dd>
                </div>
              </dl>

              <div className="rounded-md border border-line bg-surface-muted p-3">
                <div className="font-medium text-ink">Recommended planning treatment</div>
                <p className="mt-1 text-ink-secondary">{selected.recommended_treatment}</p>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
