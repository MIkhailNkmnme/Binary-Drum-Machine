/* v0.003 · Bounded explicit phase requests for cancellable batch selection. */
'use strict';

importScripts('../mayatnik-core.js', '../mayatnik-construction.js',
  '../mayatnik-axis-cone-bits.js?v=1', '../mayatnik-scale-stack-view.js?v=1031', 'source.js?v=3');

const {phasePlan, phaseSourceIndex} = MayatnikScaleStackView;
const {create, sample, pageSize, LARGE_ROWS} = MayatnikScaleAtlasSource;
const frames = create(MAYATNIK, MayatnikConstruction, () => {
  if (!self.MayatnikAxisArchive) {
    self.window = self;
    importScripts('../mayatnik-axis-512-data.js?v=1087', '../mayatnik-axis-512.js?v=1092');
  }
  return {size: MayatnikAxis512Data.size, bank: MayatnikAxisArchive};
}, MayatnikAxisConeBits);

self.onmessage = ({data: {id, rows, frame, factor, page, requests}}) => {
  try {
    if (requests) {
      if (!Array.isArray(requests) || !requests.length || requests.length > 8) throw Error('Недопустимая порция фаз.');
      const items = [];
      let bytes = 0;
      for (const request of requests) {
        if (!Number.isSafeInteger(request.index) || request.index < 0 || request.index >= factor * factor) throw Error('Номер фазы вне диапазона.');
        const source = frames.read(rows, request.frame);
        const compact = rows >= LARGE_ROWS;
        const phase = phasePlan(source.width, source.height, factor, request.index, 1).items[0];
        bytes += phase.width * phase.height * (compact ? 1 : 4);
        if (bytes > 16 * 1024 * 1024) throw Error('Порция превышает 16 МиБ.');
        items.push({...sample(source, phase, phaseSourceIndex, compact), frame: request.frame});
      }
      self.postMessage({id, items}, items.map(item => item.raster.buffer));
      return;
    }
    const source = frames.read(rows, frame);
    const compact = rows >= LARGE_ROWS;
    const plan = phasePlan(source.width, source.height, factor, page, compact ? pageSize(source, factor, true) : 32);
    const items = plan.items.map(item => sample(source, item, phaseSourceIndex, compact));
    self.postMessage({id, plan: {...plan, items}}, items.map(item => item.raster.buffer));
  } catch (error) {
    self.postMessage({id, error: error.message || String(error)});
  }
};
