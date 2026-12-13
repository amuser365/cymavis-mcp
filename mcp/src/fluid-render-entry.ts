// Browser side of cymavis_fluid_preview: plays a validated work with the website's own solver and draws chosen moments.
import { FluidGPU } from '../../src/components/fluid-lab/FluidGPU';
import { FLUID_DT } from '../../src/lib/fluid-lab';
import { fluidScore, type FluidWork } from '../../src/lib/fluid-work';

declare global {
  interface Window {
    renderFluidPreview: (job: { work: FluidWork; times: number[]; size: number; grid: number; dye: number }) => void;
  }
}

window.renderFluidPreview = ({ work, times, size, grid, dye }) => {
  const output = document.createElement('output');
  output.id = 'cymavis-fluid';
  try {
    const gpu = new FluidGPU(grid, dye);
    gpu.reset(work.start);
    const cols = times.length > 1 ? 2 : 1, rows = Math.ceil(times.length / cols);
    const sheet = document.createElement('canvas');
    sheet.width = cols * size;
    sheet.height = rows * size;
    const frame = document.createElement('canvas');
    frame.width = frame.height = size;
    const ctx = frame.getContext('2d')!, out = sheet.getContext('2d')!;
    times.forEach((time, i) => {
      while (gpu.steps < Math.round(time / FLUID_DT)) gpu.step(work.start, work.settings, fluidScore(work.strokes, gpu.steps * FLUID_DT));
      gpu.draw(ctx, work.settings);
      out.drawImage(frame, (i % cols) * size, Math.floor(i / cols) * size);
    });
    output.textContent = JSON.stringify({ jpeg: sheet.toDataURL('image/jpeg', 0.88).split(',')[1], width: sheet.width, height: sheet.height });
    gpu.dispose();
  } catch (e) {
    output.textContent = `RENDER_FAILED ${e instanceof Error ? e.message.slice(0, 200) : ''}`;
  }
  document.body.appendChild(output);
};
