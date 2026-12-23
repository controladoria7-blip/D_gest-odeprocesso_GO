import { useRef, useState } from 'react';
import { Download, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { ProcessItem } from '../types/bpm';
import { exportElementToPNG } from '../utils/exports';
import { Modal } from './Modal';

interface ProcessMapModalProps {
  process: ProcessItem | null;
  macroName: string;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function ProcessMapModal({ process, macroName, onClose, onNotify }: ProcessMapModalProps) {
  const [zoom, setZoom] = useState(1);
  const mapContainerRef = useRef<HTMLDivElement>(null);

  if (!process) return null;

  const hasImageMap =
    process.anexoMapa?.dataUrl && process.anexoMapa.type.startsWith('image/');

  const lanes =
    process.swimlanes.length > 0
      ? process.swimlanes
      : [process.area || 'Área Responsável'];

  const steps = process.mapaEtapas ?? [];
  const maxCol = steps.reduce((acc, s) => Math.max(acc, s.col), 2);
  const laneHeaderW = 148;
  const colW = 152;
  const laneH = 102;
  const headerH = 42;
  const svgW = laneHeaderW + (maxCol + 1) * colW + 24;
  const svgH = headerH + lanes.length * laneH + 12;

  // Compute coordinates for each step
  const stepCoords: Record<string, { x: number; y: number; w: number; h: number; type: string; col: number }> = {};
  const laneColCounts: Record<string, number> = {};

  for (const s of steps) {
    const laneIdx = Math.max(0, lanes.indexOf(s.lane));
    const key = `${laneIdx}-${s.col}`;
    const offset = laneColCounts[key] ?? 0;
    laneColCounts[key] = offset + 1;

    const w = s.type === 'decision' ? 106 : s.type === 'start' || s.type === 'end' ? 118 : 126;
    const h = s.type === 'decision' ? 62 : 50;
    const centerX = laneHeaderW + s.col * colW + colW / 2 + 8;
    const centerY = headerH + laneIdx * laneH + laneH / 2 + (offset > 0 ? 18 : 0);

    stepCoords[s.id] = { x: centerX, y: centerY, w, h, type: s.type, col: s.col };
  }

  const handleDownload = async () => {
    if (hasImageMap && process.anexoMapa?.dataUrl) {
      const a = document.createElement('a');
      a.href = process.anexoMapa.dataUrl;
      a.download = process.anexoMapa.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify('Mapa de processo baixado.');
      return;
    }
    if (!mapContainerRef.current) return;
    try {
      await exportElementToPNG(mapContainerRef.current, `mapa-${process.codigo}.png`);
      onNotify('Mapa de processo exportado em PNG.');
    } catch {
      onNotify('Não foi possível exportar o mapa em PNG.');
    }
  };

  return (
    <Modal
      open={Boolean(process)}
      onClose={onClose}
      title={`Mapa do processo — ${process.subprocesso}`}
      subtitle={`${process.codigo} · ${macroName} / ${process.processo} · Fluxograma em raias`}
      size="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              aria-label="Reduzir zoom"
              className="p-2 rounded-lg border border-[#D5E4DA] bg-white text-[#346A47] hover:bg-[#EBF4EE]"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold tabular-nums text-[#346A47] min-w-[46px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
              aria-label="Aumentar zoom"
              className="p-2 rounded-lg border border-[#D5E4DA] bg-white text-[#346A47] hover:bg-[#EBF4EE]"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Redefinir zoom"
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-lg border border-[#D5E4DA] bg-white text-[#346A47] hover:bg-[#EBF4EE]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ajustar
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#3B4B41] bg-white border border-[#D5E4DA] rounded-lg hover:bg-[#F1F6F3]"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#346A47] rounded-lg hover:bg-[#295538]"
            >
              <Download className="w-4 h-4" />
              Baixar PNG
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#526458]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-full bg-[#EBF4EE] border border-[#346A47]" />
            Início / Fim
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3 rounded bg-white border border-[#4B9866]" />
            Atividade
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rotate-45 bg-[#F8F3E4] border border-[#C2A24E] inline-block" />
            Decisão
          </span>
          {process.anexoMapa && (
            <span className="text-[#346A47] font-medium">
              Anexo: {process.anexoMapa.name}
            </span>
          )}
        </div>

        <div className="overflow-auto border border-[#D5E4DA] rounded-xl bg-[#F6F8F6] p-3 min-h-[360px]">
          <div
            ref={mapContainerRef}
            style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
            className="inline-block transition-transform duration-150 bg-white rounded-lg"
          >
            {hasImageMap ? (
              <img
                src={process.anexoMapa!.dataUrl}
                alt={`Mapa do processo ${process.subprocesso}`}
                referrerPolicy="no-referrer"
                className="max-w-full rounded-lg border border-[#D5E4DA]"
              />
            ) : (
              <svg
                width={svgW}
                height={svgH}
                viewBox={`0 0 ${svgW} ${svgH}`}
                xmlns="http://www.w3.org/2000/svg"
                className="block font-sans"
              >
                <defs>
                  <marker
                    id="arrow-ggo"
                    markerWidth="7"
                    markerHeight="7"
                    refX="6"
                    refY="3.5"
                    orient="auto"
                  >
                    <path d="M0,0 L7,3.5 L0,7 Z" fill="#4B9866" />
                  </marker>
                </defs>

                {/* Header Bar */}
                <rect x="0" y="0" width={svgW} height={headerH} fill="#346A47" />
                <rect x="10" y="6" width="30" height="30" rx="5" fill="#E6F0E6" />
                <image
                  href="/assets/aistudio/geraldo_oliveira_logo_fd939443.jpg"
                  x="12"
                  y="8"
                  width="26"
                  height="26"
                  preserveAspectRatio="xMidYMid meet"
                />
                <text
                  x="48"
                  y="26"
                  fill="#FFFFFF"
                  fontSize="12.5"
                  fontWeight="700"
                >
                  {process.codigo} · {process.subprocesso}
                </text>
                <text
                  x={svgW - 16}
                  y="26"
                  fill="#D4EAD9"
                  fontSize="10.5"
                  textAnchor="end"
                >
                  Grupo Geraldo Oliveira
                </text>

                {/* Swimlanes */}
                {lanes.map((lane, idx) => {
                  const y = headerH + idx * laneH;
                  const bg = idx % 2 === 0 ? '#FFFFFF' : '#F6F8F6';
                  return (
                    <g key={lane}>
                      <rect
                        x="0"
                        y={y}
                        width={svgW}
                        height={laneH}
                        fill={bg}
                        stroke="#D5E4DA"
                        strokeWidth="1"
                      />
                      <rect
                        x="0"
                        y={y}
                        width={laneHeaderW}
                        height={laneH}
                        fill="#EBF4EE"
                        stroke="#D5E4DA"
                        strokeWidth="1"
                      />
                      <text
                        x={laneHeaderW / 2}
                        y={y + laneH / 2 + 4}
                        fill="#346A47"
                        fontSize="11.5"
                        fontWeight="600"
                        textAnchor="middle"
                      >
                        {lane.length > 20 ? `${lane.slice(0, 19)}…` : lane}
                      </text>
                    </g>
                  );
                })}

                {/* Connectors */}
                {steps.map((step) =>
                  (step.next ?? []).map((edge, idx) => {
                    const from = stepCoords[step.id];
                    const to = stepCoords[edge.targetId];
                    if (!from || !to) return null;

                    let path = '';
                    let labelX = (from.x + to.x) / 2;
                    let labelY = (from.y + to.y) / 2;

                    if (from.x === to.x) {
                      // Same column vertical arrow
                      const goingDown = from.y < to.y;
                      const x = from.x;
                      const y1 = goingDown ? from.y + from.h / 2 : from.y - from.h / 2;
                      const y2 = goingDown ? to.y - to.h / 2 : to.y + to.h / 2;
                      path = `M ${x} ${y1} L ${x} ${y2}`;
                      labelX = x + 18;
                      labelY = (y1 + y2) / 2 + 3;
                    } else if (to.x < from.x) {
                      // Backward loop arrow — route cleanly above source and target
                      const loopY = Math.min(from.y, to.y) - Math.max(from.h, to.h) / 2 - 14;
                      path = `M ${from.x} ${from.y - from.h / 2} L ${from.x} ${loopY} L ${to.x} ${loopY} L ${to.x} ${to.y - to.h / 2}`;
                      labelX = (from.x + to.x) / 2;
                      labelY = loopY - 4;
                    } else {
                      // Forward left-to-right orthogonal arrow
                      const x1 = from.x + from.w / 2;
                      const y1 = from.y;
                      const x2 = to.x - to.w / 2;
                      const y2 = to.y;
                      const midX = (x1 + x2) / 2;
                      path =
                        y1 === y2
                          ? `M ${x1} ${y1} L ${x2} ${y2}`
                          : `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
                      labelX = midX;
                      labelY = (y1 + y2) / 2 - 6;
                    }

                    return (
                      <g key={`${step.id}-${edge.targetId}-${idx}`}>
                        <path
                          d={path}
                          fill="none"
                          stroke="#4B9866"
                          strokeWidth="1.7"
                          markerEnd="url(#arrow-ggo)"
                        />
                        {edge.label && (
                          <g>
                            <rect
                              x={labelX - 16}
                              y={labelY - 10}
                              width="32"
                              height="14"
                              rx="4"
                              fill="#FFFFFF"
                              stroke="#D5E4DA"
                              strokeWidth="0.8"
                            />
                            <text
                              x={labelX}
                              y={labelY + 1}
                              fill="#346A47"
                              fontSize="9.5"
                              fontWeight="700"
                              textAnchor="middle"
                            >
                              {edge.label}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })
                )}

                {/* Nodes */}
                {steps.map((step) => {
                  const c = stepCoords[step.id];
                  if (!c) return null;
                  const words = step.label.split(' ');
                  const line1 = words.slice(0, Math.ceil(words.length / 2)).join(' ');
                  const line2 = words.slice(Math.ceil(words.length / 2)).join(' ');
                  const twoLines = step.label.length > 16 && line2.length > 0;

                  if (step.type === 'decision') {
                    return (
                      <g key={step.id}>
                        <polygon
                          points={`${c.x},${c.y - c.h / 2} ${c.x + c.w / 2},${c.y} ${c.x},${c.y + c.h / 2} ${c.x - c.w / 2},${c.y}`}
                          fill="#FBF7EA"
                          stroke="#C2A24E"
                          strokeWidth="2"
                        />
                        <text
                          x={c.x}
                          y={twoLines ? c.y - 2 : c.y + 4}
                          fill="#5B4610"
                          fontSize="10.5"
                          fontWeight="600"
                          textAnchor="middle"
                        >
                          {twoLines ? line1 : step.label}
                        </text>
                        {twoLines && (
                          <text
                            x={c.x}
                            y={c.y + 11}
                            fill="#5B4610"
                            fontSize="10.5"
                            fontWeight="600"
                            textAnchor="middle"
                          >
                            {line2}
                          </text>
                        )}
                      </g>
                    );
                  }

                  const isTerminal = step.type === 'start' || step.type === 'end';
                  return (
                    <g key={step.id}>
                      <rect
                        x={c.x - c.w / 2}
                        y={c.y - c.h / 2}
                        width={c.w}
                        height={c.h}
                        rx={isTerminal ? c.h / 2 : 8}
                        fill={isTerminal ? '#EBF4EE' : '#FFFFFF'}
                        stroke={isTerminal ? '#346A47' : '#4B9866'}
                        strokeWidth={isTerminal ? 2.2 : 1.6}
                      />
                      <text
                        x={c.x}
                        y={twoLines ? c.y - 3 : c.y + 4}
                        fill="#1E2B22"
                        fontSize="11"
                        fontWeight={isTerminal ? '700' : '600'}
                        textAnchor="middle"
                      >
                        {twoLines ? line1 : step.label}
                      </text>
                      {twoLines && (
                        <text
                          x={c.x}
                          y={c.y + 12}
                          fill="#1E2B22"
                          fontSize="11"
                          fontWeight={isTerminal ? '700' : '600'}
                          textAnchor="middle"
                        >
                          {line2}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
