import React, { useMemo, useState } from 'react';
import katex from 'katex';
import { Plus } from 'lucide-react';
import { useBoardStore } from '@/core/boardStore';
import { uid } from '@/core/defaults';
import { escapeXml } from '@/core/sanitize';

const TEMPLATES: Record<string, { label: string; latex: string }[]> = {
  'Cơ bản': [
    { label: 'Phân số', latex: '\\frac{a}{b}' },
    { label: 'Căn bậc 2', latex: '\\sqrt{x^2 + y^2}' },
    { label: 'Căn bậc n', latex: '\\sqrt[n]{x}' },
    { label: 'Lũy thừa', latex: 'x^{n+1}' },
    { label: 'Chỉ số dưới', latex: 'a_{n}' },
    { label: 'Trị tuyệt đối', latex: '|x - 1|' },
  ],
  'Giải tích': [
    { label: 'Giới hạn', latex: '\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1' },
    { label: 'Đạo hàm', latex: "f'(x) = \\frac{dy}{dx}" },
    { label: 'Tích phân', latex: '\\int_{a}^{b} f(x)\\,dx' },
    { label: 'Tổng Sigma', latex: '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}' },
    { label: 'Tích Pi', latex: '\\prod_{i=1}^{n} a_i' },
    { label: 'Vi phân', latex: '\\frac{d^2y}{dx^2} + \\omega^2 y = 0' },
  ],
  'Đại số / Ma trận': [
    { label: 'Nghiệm bậc 2', latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
    { label: 'Hệ phương trình', latex: '\\begin{cases} ax + by = c \\\\ dx + ey = f \\end{cases}' },
    { label: 'Ma trận 2×2', latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
    { label: 'Định thức', latex: '\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix} = ad - bc' },
    { label: 'Vectơ', latex: '\\vec{u} = (x; y; z)' },
    { label: 'Tổ hợp', latex: 'C_n^k = \\frac{n!}{k!(n-k)!}' },
  ],
  'Lượng giác / Tập hợp': [
    { label: 'Sin²+Cos²', latex: '\\sin^2\\alpha + \\cos^2\\alpha = 1' },
    { label: 'Logarit', latex: '\\log_a(b \\cdot c) = \\log_a b + \\log_a c' },
    { label: 'Tập hợp', latex: 'A \\cup B = \\{x \\mid x \\in A \\lor x \\in B\\}' },
    { label: 'Số phức', latex: 'z = a + bi, \\quad |z| = \\sqrt{a^2 + b^2}' },
    { label: 'Xác suất', latex: 'P(A|B) = \\frac{P(A \\cap B)}{P(B)}' },
    { label: 'Kỳ vọng', latex: 'E(X) = \\sum x_i p_i' },
  ],
};

function renderLatexToDataUrl(latex: string, color: string, fontSize: number): { dataUrl: string; w: number; h: number } {
  const html = katex.renderToString(latex, { throwOnError: false, displayMode: true });
  const w = Math.max(220, Math.min(920, latex.length * fontSize * 0.55 + 100));
  const h = Math.max(84, fontSize * 3.2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <foreignObject width="100%" height="100%">
      <div xmlns="http://www.w3.org/1999/xhtml" style="color:${escapeXml(color)};font-size:${fontSize}px;display:flex;align-items:center;justify-content:center;height:100%;font-family:KaTeX_Main,serif;">
        ${html}
      </div>
    </foreignObject>
  </svg>`;
  const encoded = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return { dataUrl: encoded, w, h };
}

export const MathStudio: React.FC = () => {
  const [tab, setTab] = useState<'formula' | 'numberline' | 'tables'>('formula');
  const [cat, setCat] = useState<string>('Cơ bản');
  const [latex, setLatex] = useState('\\int_{0}^{1} x^2\\,dx = \\frac{1}{3}');
  const [fontSize, setFontSize] = useState(28);
  const [color, setColor] = useState('#0f172a');
  const [nlMin, setNlMin] = useState(-5);
  const [nlMax, setNlMax] = useState(5);

  const addObject = useBoardStore((s) => s.addObject);
  const activeLayerId = useBoardStore((s) => s.activeLayerId);
  const pushToast = useBoardStore((s) => s.pushToast);

  const previewHtml = useMemo(() => {
    try {
      return katex.renderToString(latex, { throwOnError: false, displayMode: true });
    } catch {
      return '<span style="color:red">Lỗi cú pháp LaTeX</span>';
    }
  }, [latex]);

  const insertFormula = () => {
    const { dataUrl, w, h } = renderLatexToDataUrl(latex, color, fontSize);
    addObject({
      id: uid('frm'),
      type: 'formula',
      layerId: activeLayerId,
      x: 340,
      y: 220,
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      latex,
      color,
      fontSize,
      imageSrc: dataUrl,
      timestamp: Date.now(),
    });
    pushToast('Đã chèn công thức lên bảng!', 'success');
  };

  const insertNumberLine = () => {
    const w = 680;
    const h = 110;
    const count = Math.max(2, Math.min(20, nlMax - nlMin));
    const stepPx = (w - 80) / count;
    const ticks: string[] = [];
    for (let i = 0; i <= count; i++) {
      const x = 40 + i * stepPx;
      const val = nlMin + i;
      ticks.push(`<line x1="${x}" y1="44" x2="${x}" y2="66" stroke="${color}" stroke-width="2"/>`);
      ticks.push(`<text x="${x}" y="88" text-anchor="middle" font-size="14" font-family="sans-serif" fill="${color}">${val}</text>`);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <line x1="20" y1="55" x2="${w - 20}" y2="55" stroke="${color}" stroke-width="2.5"/>
      <polygon points="${w - 16},55 ${w - 30},48 ${w - 30},62" fill="${color}"/>
      ${ticks.join('')}
    </svg>`;
    addObject({
      id: uid('img'),
      type: 'image',
      layerId: activeLayerId,
      x: 240,
      y: 300,
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
      alt: 'Trục số',
      timestamp: Date.now(),
    });
    pushToast('Đã chèn trục số lên bảng!', 'success');
  };

  return (
    <div className="flex flex-col h-full text-xs">
      <div className="flex border-b border-slate-200 bg-slate-50 px-2 pt-2 gap-1">
        {([['formula', 'Soạn công thức LaTeX'], ['numberline', 'Trục số'], ['tables', 'Bảng công thức']] as const).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-t border border-b-0 px-3 py-1.5 font-medium ${tab === id ? 'bg-white border-slate-300 text-blue-700' : 'border-transparent text-slate-600 hover:bg-slate-200/60'}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'formula' && (
        <div className="flex-1 p-3 space-y-3 overflow-auto">
          <div className="flex flex-wrap gap-1">
            {Object.keys(TEMPLATES).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setCat(k)}
                className={`rounded px-2.5 py-1 border ${cat === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-slate-200 text-slate-700'}`}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {TEMPLATES[cat].map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => setLatex(t.latex)}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-left hover:border-blue-400 hover:bg-blue-50"
              >
                <div className="font-medium text-slate-700">{t.label}</div>
                <div className="truncate text-[10px] font-mono text-slate-400">{t.latex}</div>
              </button>
            ))}
          </div>

          <textarea
            value={latex}
            onChange={(e) => setLatex(e.target.value)}
            rows={3}
            className="w-full rounded border border-slate-300 p-2 font-mono text-xs"
            placeholder="Nhập mã LaTeX..."
          />

          <div
            className="min-h-[82px] rounded border border-slate-200 bg-slate-50 flex items-center justify-center p-3 overflow-auto"
            style={{ color, fontSize }}
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5">
              <span>Cỡ chữ:</span>
              <input type="number" min={14} max={72} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-16 rounded border px-1.5 py-1" />
            </label>
            <label className="flex items-center gap-1.5">
              <span>Màu:</span>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-7 w-10 rounded border" />
            </label>
            <button type="button" onClick={insertFormula} className="ml-auto flex items-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700">
              <Plus className="h-3.5 w-3.5" /> Chèn vào bảng
            </button>
          </div>
        </div>
      )}

      {tab === 'numberline' && (
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span>Giá trị nhỏ nhất</span>
              <input type="number" value={nlMin} onChange={(e) => setNlMin(Number(e.target.value))} className="rounded border px-2 py-1.5" />
            </label>
            <label className="flex flex-col gap-1">
              <span>Giá trị lớn nhất</span>
              <input type="number" value={nlMax} onChange={(e) => setNlMax(Number(e.target.value))} className="rounded border px-2 py-1.5" />
            </label>
          </div>
          <button type="button" onClick={insertNumberLine} className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">
            Chèn trục số [{nlMin}; {nlMax}] vào bảng
          </button>
        </div>
      )}

      {tab === 'tables' && (
        <div className="p-3 overflow-auto space-y-2">
          <h4 className="font-semibold text-slate-800">Bảng giá trị lượng giác đặc biệt</h4>
          <table className="w-full border-collapse text-center">
            <thead>
              <tr className="bg-slate-100">
                <th className="border p-1.5">Góc</th>
                <th className="border p-1.5">0° (0)</th>
                <th className="border p-1.5">30° (π/6)</th>
                <th className="border p-1.5">45° (π/4)</th>
                <th className="border p-1.5">60° (π/3)</th>
                <th className="border p-1.5">90° (π/2)</th>
              </tr>
            </thead>
            <tbody>
              <tr><td className="border p-1.5 font-semibold">sin</td><td className="border p-1.5">0</td><td className="border p-1.5">1/2</td><td className="border p-1.5">√2/2</td><td className="border p-1.5">√3/2</td><td className="border p-1.5">1</td></tr>
              <tr><td className="border p-1.5 font-semibold">cos</td><td className="border p-1.5">1</td><td className="border p-1.5">√3/2</td><td className="border p-1.5">√2/2</td><td className="border p-1.5">1/2</td><td className="border p-1.5">0</td></tr>
              <tr><td className="border p-1.5 font-semibold">tan</td><td className="border p-1.5">0</td><td className="border p-1.5">√3/3</td><td className="border p-1.5">1</td><td className="border p-1.5">√3</td><td className="border p-1.5">KXĐ</td></tr>
            </tbody>
          </table>
          <h4 className="font-semibold text-slate-800 pt-2">7 hằng đẳng thức đáng nhớ</h4>
          <ul className="space-y-1 font-mono text-[11px] bg-slate-50 p-2 rounded border">
            <li>(a + b)² = a² + 2ab + b²</li>
            <li>(a - b)² = a² - 2ab + b²</li>
            <li>a² - b² = (a - b)(a + b)</li>
            <li>(a + b)³ = a³ + 3a²b + 3ab² + b³</li>
            <li>(a - b)³ = a³ - 3a²b + 3ab² - b³</li>
            <li>a³ + b³ = (a + b)(a² - ab + b²)</li>
            <li>a³ - b³ = (a - b)(a² + ab + b²)</li>
          </ul>
        </div>
      )}
    </div>
  );
};
export default MathStudio;
